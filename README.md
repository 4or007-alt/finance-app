# ניהול פיננסי אישי – אפליקציה לטלפון

- `public/`: האפליקציה (דף אחד, אייקונים, עבודה בלי אינטרנט). הנתונים נשמרים רק במכשיר.
- `functions/api/quote.js`: שרת קטן שמביא מחירי מניות מ-Yahoo Finance לפי סימול בלבד.

הגדרות ב-Cloudflare Pages: Build output directory: `public`. אין צורך במשתני סביבה או מסד נתונים.

## אבטחה
- מדיניות CSP מחמירה נשמרת כתג meta ב-`public/index.html` (GitHub Pages לא שולח כותרות). אחרי כל עריכה של הסקריפט מריצים: `python3 tools/csp.py`.
- אין ספריות חיצוניות. הנתונים הכספיים נשמרים רק ב-localStorage של המכשיר.

## סנכרון בין מכשירים (Cloudflare Pages + D1 + Google)
GitHub Pages לא יכול להריץ שרת, לכן הסנכרון עובד רק כשהאתר רץ ב-Cloudflare Pages:
1. Cloudflare → Workers & Pages → Create → Pages → Connect to Git → הריפו `finance-app`. Build command ריק, Build output directory: `public`.
2. D1: Storage & Databases → D1 → Create database (למשל `finance`). בפרויקט: Settings → Bindings → Add → D1 database → שם משתנה `DB`.
3. Google Cloud Console → Credentials → OAuth client (Web). ב-Authorized JavaScript origins להוסיף את כתובת ה-`pages.dev` של הפרויקט.
4. Settings → Variables: `GOOGLE_CLIENT_ID` = ה-Client ID. אופציונלי: `ALLOWED_EMAILS` = המייל שלך (רק הוא יוכל להתחבר).
5. Deployments → Retry deployment. הטבלאות נוצרות אוטומטית. בכרטיס "סנכרון בין מכשירים" בלשונית נכסים מתחברים עם Google, בכל מכשיר.
הסנכרון: local-first, הגרסה העדכנית יותר (לפי updatedAt) מנצחת; מפתח Finnhub לא מסונכרן.
