# نبض الشبكة — SRU NetPulse · v3.8

منصة جودة الإنترنت لجامعة سليمان الراجحي: قياس السرعة، وحالة الشبكة في المباني، والإبلاغ عن مشكلات الاتصال ومتابعة معالجتها.
تُديرها الإدارة التنفيذية للاتصالات وتقنية المعلومات — مركز عمليات تقنية المعلومات (ITOC).

**الرابط:** https://ictsru.github.io/NetPulse/

## المكونات
| الجزء | الملف |
|---|---|
| الواجهة (GitHub Pages) | `index.html` · `privacy.html` · `assets/` |
| الخلفية (Google Apps Script) | `backend/Code.gs` · `backend/Brand.gs` · `backend/appsscript.json` |
| نسخة الواجهة داخل Apps Script | `backend/Index.html` (تُولَّد بالأمر `python3 tools/build-index.py .`) |
| سجل التغييرات | `CHANGELOG.md` |

## الدخول التلقائي (v3.8)
- **صفحة GitHub:** في أول زيارة يختار Google One Tap حسابك الجامعي المسجّل في المتصفح تلقائيًا (@sr.edu.sa أو @srcolleges.org). بعدها تبقى جلسة المنصة 30 يومًا، فتفتح المنصة مباشرة دون أي خطوة.
- **صفحة Apps Script:** حسابات @sr.edu.sa تدخل تلقائيًا عبر Google.
- «تسجيل الخروج» ينهي الجلسة ويوقف الدخول التلقائي على ذلك المتصفح حتى تدخل مرة أخرى.
- كل دخول، تلقائيًا كان أو يدويًا، يُسجَّل في تبويب `SignInLog`.

## التحديث
1. في Apps Script: استبدل `Code.gs` و`Index`، ثم **Deploy ← Manage deployments ← Edit ← New version**.
2. ارفع ملفات الواجهة إلى المستودع (GitHub Pages).

## البيانات
Google Sheet «SRU NetPulse DB — نبض الشبكة»: SignInLog · Users · Locations · NetworkStatus · SpeedTests · Tickets · TicketLog · Feedback · Sessions · Team · WeeklyKPIs.
