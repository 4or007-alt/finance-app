# ניהול פיננסי אישי – אפליקציה לטלפון

- `public/`: האפליקציה (דף אחד, אייקונים, עבודה בלי אינטרנט). הנתונים נשמרים רק במכשיר.
- `functions/api/quote.js`: שרת קטן שמביא מחירי מניות מ-Yahoo Finance לפי סימול בלבד.

הגדרות ב-Cloudflare Pages: Build output directory: `public`. אין צורך במשתני סביבה או מסד נתונים.

## אבטחה
- מדיניות CSP מחמירה נשמרת כתג meta ב-`public/index.html` (GitHub Pages לא שולח כותרות). אחרי כל עריכה של הסקריפט מריצים: `python3 tools/csp.py`.
- אין ספריות חיצוניות. הנתונים הכספיים נשמרים רק ב-localStorage של המכשיר.

## סנכרון בין מכשירים (Google Drive, בלי שרת)
הנתונים נשמרים בקובץ בתיקיית האפליקציה הנסתרת (appDataFolder) בדרייב של המשתמש. עובד על GitHub Pages.
1. Google Cloud Console → פרויקט (אפשר הקיים) → APIs & Services → Enable APIs → Google Drive API.
2. Credentials → OAuth client ID (Web). ב-Authorized JavaScript origins: `https://4or007-alt.github.io`.
3. OAuth consent screen: להוסיף את המייל שלך כ-Test user. Scope: `drive.appdata`.
4. באפליקציה: נכסים והשקעות → סנכרון בין מכשירים → להדביק Client ID ולהתחבר (בכל מכשיר).
