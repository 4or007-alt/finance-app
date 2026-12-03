// מחזיר מחיר עדכני של נייר ערך מ-Yahoo Finance. מקבל רק סימול, לא שומר כלום.
export async function onRequestGet({ request }) {
  const s = (new URL(request.url).searchParams.get("s") || "").trim().toUpperCase();
  const head = { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=120" };
  if (!/^[A-Z0-9.^=\-]{1,24}$/.test(s)) return new Response('{"error":"bad symbol"}', { status: 400, headers: head });
  const path = "/v8/finance/chart/" + encodeURIComponent(s) + "?range=1d&interval=1d";
  for (const host of ["query1.finance.yahoo.com", "query2.finance.yahoo.com"]) {
    try {
      const r = await fetch("https://" + host + path, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" }, cf: { cacheTtl: 120 } });
      if (r.ok) return new Response(await r.text(), { headers: head });
    } catch (e) {}
  }
  return new Response('{"error":"unavailable"}', { status: 502, headers: head });
}
