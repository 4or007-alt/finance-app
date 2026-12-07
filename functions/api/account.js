// סנכרון בין מכשירים: כניסה עם Google ושמירת מסמך אחד לכל משתמש ב-D1 (מחובר בשם DB).
// משתנה סביבה חובה: GOOGLE_CLIENT_ID.  נתיבים: /api/account?a=cfg|me|login|logout|get|put
const COOKIE = "fin_s", DAY = 86400, SESSION_DAYS = 60;
const MAX_BODY = 1_000_000;           // גודל מסמך מקסימלי
const RATE = { login: 20, sync: 120 }; // בקשות לדקה
const json = (d, status = 200, h = {}) => new Response(JSON.stringify(d), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...h } });
const now = () => Math.floor(Date.now() / 1000);
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const sha = async s => hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));

let ready = false;
async function init(db) {
  if (ready) return;
  await db.batch([
    db.prepare("CREATE TABLE IF NOT EXISTS fin_users(id TEXT PRIMARY KEY, email TEXT, created INTEGER)"),
    db.prepare("CREATE TABLE IF NOT EXISTS fin_sessions(hash TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires INTEGER NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS fin_docs(user_id TEXT PRIMARY KEY, data TEXT NOT NULL, rev INTEGER NOT NULL, updated INTEGER NOT NULL)"),
    db.prepare("CREATE TABLE IF NOT EXISTS fin_rl(k TEXT PRIMARY KEY, win INTEGER NOT NULL, n INTEGER NOT NULL)"),
  ]);
  ready = true;
}
async function tooMany(db, key, max) {
  const win = Math.floor(Date.now() / 60000);
  const r = await db.prepare("INSERT INTO fin_rl(k,win,n) VALUES(?,?,1) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN fin_rl.win = excluded.win THEN fin_rl.n + 1 ELSE 1 END, win = excluded.win RETURNING n").bind(key, win).first();
  if (Math.random() < 0.01) await db.prepare("DELETE FROM fin_rl WHERE win < ?").bind(win - 5).run();
  return r && r.n > max;
}
async function readText(req) {
  if (!req.body) return "";
  const rd = req.body.getReader(); let size = 0; const parts = [];
  for (;;) {
    const { done, value } = await rd.read(); if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY) { try { await rd.cancel(); } catch {} throw Object.assign(new Error("too large"), { status: 413 }); }
    parts.push(value);
  }
  const buf = new Uint8Array(size); let o = 0; for (const p of parts) { buf.set(p, o); o += p.byteLength; }
  return new TextDecoder().decode(buf);
}

// ----- בדיקת טוקן Google -----
let keys = null, keysAt = 0;
async function googleKeys(force) {
  if (!force && keys && Date.now() - keysAt < 3600e3) return keys;
  keys = (await (await fetch("https://www.googleapis.com/oauth2/v3/certs")).json()).keys; keysAt = Date.now();
  return keys;
}
function b64u(s) { s = s.replace(/-/g, "+").replace(/_/g, "/"); s += "=".repeat((4 - s.length % 4) % 4); return Uint8Array.from(atob(s), c => c.charCodeAt(0)); }
async function verifyGoogle(token, clientId) {
  const [h, p, sig] = String(token).split(".");
  if (!h || !p || !sig) throw new Error("bad token");
  const head = JSON.parse(new TextDecoder().decode(b64u(h))), pl = JSON.parse(new TextDecoder().decode(b64u(p)));
  let jwk = (await googleKeys()).find(k => k.kid === head.kid);
  if (!jwk && Date.now() - keysAt > 60e3) jwk = (await googleKeys(true)).find(k => k.kid === head.kid);
  if (!jwk || head.alg !== "RS256") throw new Error("unknown key");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  if (!await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64u(sig), new TextEncoder().encode(h + "." + p))) throw new Error("bad signature");
  if (pl.aud !== clientId) throw new Error("wrong app");
  if (!["accounts.google.com", "https://accounts.google.com"].includes(pl.iss)) throw new Error("wrong issuer");
  if (!pl.exp || pl.exp < now() || !pl.sub || !pl.email || pl.email_verified === false) throw new Error("expired");
  return pl;
}

// ----- סשן: עוגייה אקראית, במסד נשמרת רק הטביעה -----
async function user(db, req) {
  const m = (req.headers.get("cookie") || "").match(/(?:^|;\s*)fin_s=([a-f0-9]{64})/);
  if (!m) return null;
  return db.prepare("SELECT u.id, u.email FROM fin_sessions s JOIN fin_users u ON u.id = s.user_id WHERE s.hash = ? AND s.expires > ?").bind(await sha(m[1]), now()).first();
}

export async function onRequest({ request, env }) {
  const url = new URL(request.url), a = url.searchParams.get("a") || "";
  if (a === "cfg") return json({ clientId: env.GOOGLE_CLIENT_ID && env.DB ? env.GOOGLE_CLIENT_ID : null });
  if (!env.DB || !env.GOOGLE_CLIENT_ID) return json({ error: "not configured" }, 503);
  // הגנת CSRF: בקשות שמשנות מידע חייבות להגיע מאותו אתר
  if (request.method !== "GET") {
    const o = request.headers.get("origin");
    if (!o || new URL(o).host !== url.host) return json({ error: "bad origin" }, 403);
  }
  try {
    const db = env.DB; await init(db);
    const ip = request.headers.get("cf-connecting-ip") || "x";
    if (a === "login" && request.method === "POST") {
      if (await tooMany(db, "login:" + ip, RATE.login)) return json({ error: "slow down" }, 429);
      let b; try { b = JSON.parse(await readText(request)); } catch { return json({ error: "bad json" }, 400); }
      let pl; try { pl = await verifyGoogle(b && b.credential, env.GOOGLE_CLIENT_ID); } catch (e) { return json({ error: "login failed" }, 401); }
      const allow = (env.ALLOWED_EMAILS || "").toLowerCase().split(",").map(s => s.trim()).filter(Boolean);
      if (allow.length && !allow.includes(String(pl.email).toLowerCase())) return json({ error: "not allowed" }, 403);
      const id = "g" + pl.sub;
      await db.prepare("INSERT INTO fin_users(id,email,created) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email").bind(id, pl.email, now()).run();
      const raw = new Uint8Array(32); crypto.getRandomValues(raw); const tok = hex(raw);
      await db.batch([
        db.prepare("DELETE FROM fin_sessions WHERE expires < ?").bind(now()),
        db.prepare("INSERT INTO fin_sessions(hash,user_id,expires) VALUES(?,?,?)").bind(await sha(tok), id, now() + SESSION_DAYS * DAY),
      ]);
      return json({ email: pl.email }, 200, { "set-cookie": `${COOKIE}=${tok}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * DAY}` });
    }
    const u = await user(db, request);
    if (a === "me") return json({ user: u ? { email: u.email } : null });
    if (a === "logout" && request.method === "POST") {
      const m = (request.headers.get("cookie") || "").match(/(?:^|;\s*)fin_s=([a-f0-9]{64})/);
      if (m) await db.prepare("DELETE FROM fin_sessions WHERE hash = ?").bind(await sha(m[1])).run();
      return json({ ok: true }, 200, { "set-cookie": `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0` });
    }
    if (!u) return json({ error: "auth" }, 401);
    if (await tooMany(db, "sync:" + u.id, RATE.sync)) return json({ error: "slow down" }, 429);
    if (a === "get" && request.method === "GET") {
      const d = await db.prepare("SELECT data, rev FROM fin_docs WHERE user_id = ?").bind(u.id).first();
      return json(d ? { rev: d.rev, data: JSON.parse(d.data) } : { rev: 0, data: null });
    }
    if (a === "put" && request.method === "POST") {
      let b; try { b = JSON.parse(await readText(request)); } catch (e) { return e.status === 413 ? json({ error: "too large" }, 413) : json({ error: "bad json" }, 400); }
      if (!b || typeof b.data !== "object" || !b.data || Array.isArray(b.data) || !Number.isInteger(b.rev) || b.rev < 0) return json({ error: "bad request" }, 400);
      const text = JSON.stringify(b.data);
      // כתיבה רק אם המכשיר ראה את הגרסה האחרונה (אחרת מחזירים 409 והמכשיר ימזג)
      if (b.rev === 0) {
        const r = await db.prepare("INSERT INTO fin_docs(user_id,data,rev,updated) VALUES(?,?,1,?) ON CONFLICT(user_id) DO NOTHING").bind(u.id, text, now()).run();
        if (r.meta.changes) return json({ rev: 1 });
      } else {
        const r = await db.prepare("UPDATE fin_docs SET data=?, rev=rev+1, updated=? WHERE user_id=? AND rev=?").bind(text, now(), u.id, b.rev).run();
        if (r.meta.changes) return json({ rev: b.rev + 1 });
      }
      const d = await db.prepare("SELECT data, rev FROM fin_docs WHERE user_id = ?").bind(u.id).first();
      return json({ conflict: true, rev: d.rev, data: JSON.parse(d.data) }, 409);
    }
    return json({ error: "not found" }, 404);
  } catch (e) {
    return json({ error: "server error" }, 500);
  }
}
