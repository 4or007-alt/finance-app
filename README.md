# ניהול פיננסי אישי – אפליקציה לטלפון

- `public/`: האפליקציה (דף אחד, אייקונים, עבודה בלי אינטרנט). הנתונים נשמרים רק במכשיר.
- `functions/api/quote.js`: שרת קטן שמביא מחירי מניות מ-Yahoo Finance לפי סימול בלבד.

הגדרות ב-Cloudflare Pages: Build output directory: `public`. אין צורך במשתני סביבה או מסד נתונים.

## אבטחה
- מדיניות CSP מחמירה נשמרת כתג meta ב-`public/index.html` (GitHub Pages לא שולח כותרות). אחרי כל עריכה של הסקריפט מריצים: `python3 tools/csp.py`.
- אין ספריות חיצוניות. הנתונים הכספיים נשמרים רק ב-localStorage של המכשיר.
