# Changelog — SRU NetPulse

## v4.6 — 2026-12-29
- Speed test: resilient engine — long warm-up, slow/lost probes skipped, per-chunk guards, automatic fallback server (GitHub Pages) when Cloudflare is blocked, clearer error messages

## v4.5 — 2026-12-27
- New and reopened ticket e-mails: To n.nawaz@sr.edu.sa, Cc m.elmahdy@sr.edu.sa (configurable via NEW_TICKET_TO / NEW_TICKET_CC)

## v4.4 — 2026-12-24
- Policy page always shows the repo PDF (ICTD-025P) — the Drive copy from POLICY_URL is no longer used

## v4.3 — 2026-12-24
- Report form: label «نوع المشكلة / حالة الشبكة»

## v4.2 — 2026-12-24
- Fair-use policy ICTD-025P: status «مفعّلة»; section 13 «اعتماد الوثيقة» removed (TOC and page 6)

## v4.1 — 2026-12-24
- Issue type «الشبكة مستقرة» (default): saved as a closed positive note, thank-you e-mail, no team alert, excluded from all KPIs and the weekly report

## v4.0 — 2026-12-24
- Report form: department field removed; issue type defaults to «بطء الإنترنت»; server no longer requires department

## v3.9 — 2026-12-24
- Staff tab «الملصقات»: print or save the A4 poster (office + print-shop bleed) and the 16:9 screen design (PDF, Full HD and 4K PNG)

## v3.8 — 2026-12-24
### Added — automatic sign-in
- **GitHub page:** after the first sign-in the server issues a NetPulse session (30 days) kept in the browser; later visits open the platform directly, with no Google step and no click.
- **First visit:** Google One Tap with `auto_select` (FedCM) signs in with the university account already signed in to the browser (@sr.edu.sa or @srcolleges.org); the Google button stays as a fallback.
- Branded ITOC sign-in screen shows «جارٍ الدخول تلقائيًا…», plus «الدخول بحساب جامعي آخر» and «إيقاف الدخول التلقائي».
- Sign-out ends the session on the server and pauses automatic sign-in on that browser until the user signs in again.
- Every automatic entry is still written to `SignInLog`.
- Backend: `Sessions` tab gains Name, Picture, Via (added automatically); only the SHA-256 of each token is stored; new `logout` action; expired sessions are purged by the daily trigger. Apps Script page (@sr.edu.sa) was already automatic and is unchanged.
### Changed — interface aligned with the other ITOC platforms
- SRU shell: white brand bar (SRU logo right, ICTD logo left, 40 px) → «SRU Tech Background · Network» band with the NetPulse mark, version badge and user chip → horizontal tabs (the side menu is removed) → dark tech footer with «For Support itoc@sr.edu.sa» and the ITOC logo.
- **One-screen pages:** on laptops and desktops (tested 1280×620, 1366×650, 1920×950) no page scrolls; long lists (tickets, buildings, policy viewer) scroll inside their own panel.
  - Report form: 4-column grid, description and attachments side by side, «إرسال البلاغ» always visible.
  - Speed test: three panels — gauge & controls · speed, verdict and quality score · connection details.
  - Team dashboard: KPI row + 3×2 grid (trend, open by building, speed by building, latest tickets, not-resolved feedback, building status).
- Phones keep normal page scrolling (a full form cannot fit a phone screen).
### Added — automatic release & deploy
- `.github/workflows/release.yml`: every push to `main` bumps the version when the current one is already released (x.9 → (x+1).0), rebuilds `backend/Index.html`, pushes `backend/` to Apps Script with clasp and redeploys the same `/exec` URL, then tags `vX.Y` and publishes a GitHub Release with `SRU-NetPulse-vX.Y.zip`.
- `scripts/release.py`: version marks (Code.gs, index.html, privacy.html, README), CHANGELOG entries from commit messages, release package.
- Repository secrets: `CLASPRC_JSON` · `SCRIPT_ID` · `DEPLOYMENT_ID`.

## v3.7 — 2026-11-02
### Added — attachments on reports
- «المرفقات» field on «الإبلاغ عن مشكلة»: up to **3 files**, **5 MB each / 10 MB total** — images (JPG, PNG, WEBP, GIF, HEIC), PDF, text/log, Word (.docx), Excel (.xlsx).
- Choose a file, drag-and-drop, or paste a screenshot (Ctrl+V); on phones the picker offers the camera. Thumbnails with a remove button before sending.
- Large photos/screenshots are compressed in the browser (max 1600 px, JPEG) before upload.
- Files are saved in Google Drive — folder «SRU NetPulse — مرفقات البلاغات», one sub-folder per ticket — viewable with the link by @sr.edu.sa accounts; the reporter is added as viewer when outside sr.edu.sa.
- Attachments appear in the ticket view (reporter and team), the confirmation e-mail and the team e-mail; the ticket log notes the number of files.
- New `Attachments` column in `Tickets` (added automatically). Server re-checks count, type and size.
### Setup
- New Drive permission (`auth/drive`). After pasting the code: replace **appsscript.json** too, run **`setupAttachments`** once from the editor and approve, then deploy a new version.

## v3.6 — 2026-11-02
### Added — detailed speed test (Cloudflare-style)
- **Latency (idle)** from 20 probes (server processing time subtracted when Cloudflare reports it), plus **loaded latency** during download and during upload.
- **Jitter** (mean difference between consecutive probes) shown in its own tile.
- **Packet loss (estimate)** — 40 quick requests with a 2-second timeout; % that did not arrive. Browsers cannot send raw ICMP/UDP, so this is an HTTP-level estimate and is labelled as such.
- **Server location & ISP** (Cloudflare data centre, city, ISP name, public IP) from `speed.cloudflare.com/meta`.
- **Network quality score** — Video streaming / Online gaming / Video calls: جيد · مقبول · ضعيف.
- Live sparklines inside the download and upload cards; gauge shows ms / % during the latency and loss phases.
- Colour-coded tiles (green / amber / red) for latency, jitter and loss.
### Changed
- Overall verdict now also considers packet loss.
- `SpeedTests` sheet: new columns PacketLossPct, LoadedLatencyDownMs, LoadedLatencyUpMs, ServerColo, ISP (added automatically). The public IP is shown to the user only and is not stored.
- Results attached to a report now include jitter and packet loss (shown in the ticket and the team e-mail).

## v3.5 — 2026-11-01
### Changed
- **@srcolleges.org accounts:** «الكلية / الجهة» lists only the four colleges — كلية الطب، كلية التمريض، كلية العلوم التطبيقية، كلية الأعمال (verbatim from sru-departments.json), placeholder «— اختر الكلية —». The server rejects any other value for these accounts. @sr.edu.sa accounts keep the full grouped list.
- A remembered department is only pre-selected if it exists in the user's list.

## v3.4 — 2026-11-01
### Added
- **«Sign in with Google» for @sr.edu.sa and @srcolleges.org** on the GitHub page (https://ictsru.github.io/NetPulse/). OAuth Client ID `839186324818-8il0q3v9im62jn2vho8p89s227nb245g.apps.googleusercontent.com` (Google Cloud project «NetPulse», External, origin `https://ictsru.github.io`). The server verifies every Google ID token (audience, verified e-mail, Workspace domain).
- Client ID and GitHub URL set as defaults in `Code.gs` (`DEFAULT_CLIENT_ID`, `DEFAULT_APP_URL`); Script properties `CLIENT_ID` / `APP_URL` still override them.
- `privacy.html` — bilingual privacy policy (required by Google for the consent screen), linked from the sign-in footer.
- Apps Script page: when Google does not identify the user, the card offers «الدخول بحساب Google الجامعي» (→ GitHub page) above the e-mail code option.
### Changed
- E-mail links (ticket, feedback buttons, weekly report) now open the GitHub page.
- Web app must be deployed with **Who has access: Anyone** so the GitHub page can reach it; access is enforced by the Google sign-in check.

## v3.3 — 2026-11-01
### Fixed
- **@srcolleges.org accounts could not sign in** («يرجى تسجيل الدخول»). srcolleges.org is a separate Google Workspace; with *Execute as: Me*, Apps Script returns a blank e-mail for users outside the owner's Workspace, so the platform could not identify them.
### Added
- **Sign-in by e-mail verification code** — shown automatically when Google does not identify the user: enter the university e-mail (allowed domains only) → 6-digit code by e-mail (branded, valid 10 min) → signed in for 14 days on that browser.
  - Security: codes and session tokens stored only as SHA-256 hashes; max 5 wrong attempts per code; max 5 codes per e-mail per hour; one-time codes; «تسجيل الخروج» deletes the session.
  - New `Sessions` tab (TokenHash, Email, Created, Expires), created automatically.
- @sr.edu.sa users still sign in automatically through Google (no change).
### Changed
- Manifest web-app access `ANYONE` (Google account required); the deployment must allow users outside SRU's Workspace: **Who has access: Anyone with a Google account**.

## v3.2 — 2026-10-29
### Added
- **University and ICTD logos in every e-mail:** new white brand bar at the top (Sulaiman Al Rajhi University right, ICTD left, as on official letterhead), above the «نبض الشبكة» band; ITOC logo stays in the footer. Logos embedded as inline images (`Brand.gs`: `sru`, `ictd`), about 65 KB per message; they scale down on phones.
### Fixed
- «تم الحل» e-mail was wider than phone screens (Yes/No buttons, since v1.8); buttons resized — all e-mails now fit a 390 px screen.

## v3.1 — 2026-10-29
### Changed
- Policy page (approved layout): removed the «بيانات الوثيقة» and «محتويات السياسة» side cards; the PDF viewer now spans the full page width and nearly the full screen height.
- «لديك ملاحظة…» is now a full-width strip just above the viewer; policy code and version shown under the title (ICTD-025P · v1.1).

## v3.0 — 2026-10-29
### Changed
- «سياسة الاستخدام العادل» menu item now **glows**: cyan border, tinted background and a pulsing cyan glow (2.2 s cycle); static glow for users who prefer reduced motion.
- «قبل الإرسال» card: text enlarged to 16 px (title 19 px), dark text instead of grey hint, an icon for each tip, and dividers between tips.
### Added
- Tip highlighted in red: «استخدام شبكة VPN محظور على شبكة الجامعة.»
- Tip: «تحقق من سياسة الاستخدام العادل…» with a link to the policy page.

## v2.9 — 2026-10-28
### Fixed
- **Frozen sign-in screen — definitive fix, verified against the live deployment.** Decoding the page Apps Script actually delivers showed that its `//`-comment stripper cut line 564 (`'https://drive.google.com/…'`) even inside an ordinary quoted string, while other URLs survived, so its quote tracking is unreliable. v2.8 removed one trigger but not the mechanism.
- `backend/Index.html` is now **hardened at build time** with a real JavaScript tokenizer (acorn): all comments are removed, and every `/` that forms `//` or is written `\/` inside strings, templates and regex literals is written as `\x2F` (identical value). The scripts contain **no `//` at all**, so there is nothing left for Apps Script to strip.
### Verified
- A crude stripper that cuts at every `//` regardless of quotes leaves v2.9 **byte-identical**; the same stripper reproduces the live v2.8 error.
- All nine screens, report validation, ticket creation and status update work in the hardened file; the policy page builds its Drive links correctly.
### Build
- `tools/build-index.py` (+ `tools/jsguard.py`, `tools/node/harden.js`, needs `npm install` in `tools/node`) — generates and hardens `backend/Index.html`; fails if any `//` remains.

## v2.8 — 2026-10-28
### Fixed
- **Actual root cause of the frozen sign-in screen (since v2.3), confirmed on the live deployment.** Apps Script strips `//` line comments from inline scripts but does not recognise JavaScript template literals. In `policyLinks()` the URL `` `https://drive.google.com/…` `` (inside backticks) was cut at `//`, leaving an unclosed backtick, so the next `<span class=…>` was parsed as code → `SyntaxError: Unexpected token 'class'`. The v2.7 rename (`classification` → `docClass`) was based on a wrong diagnosis and did not address this.
### Changed
- Policy page moved to static HTML (`<template id="tplPolicy">`); JavaScript only fills in the PDF links, built with plain `'…'` strings.
### Added
- `tools/jsguard.py` + build guard: the build fails if any `//` appears inside a template literal. Verified: flags v2.3/v2.7, passes v2.2 and v2.8. The v2.7 `class` guard was removed.

## v2.7 — 2026-10-28
### Fixed
- **Root cause of the frozen sign-in screen (since v2.3).** Apps Script writes the page with `document.write`, and that step corrupted the object key `classification:` in the policy data, raising `SyntaxError: Unexpected token 'class'` and stopping the whole page script. Renamed to `docClass`.
- Image `onerror` fallbacks rewritten to avoid `{className:` (same risk).
### Added
- Build guard in `tools/build-index.py`: the build fails if `index.html` contains a word beginning with `class` that is not preceded by `.`.

## v2.6 — 2026-10-28
### Added
- Sign-in screen diagnostics: the first JavaScript error (message + line:column) is captured and shown on the card when the page fails to start (watchdog after 6 s).
### Changed
- Global `POLICY` renamed to `NP_POLICY` to avoid a possible name clash with code Google injects into the Apps Script page.

## v2.5 — 2026-10-28
### Fixed
- **False «المنصة غير جاهزة» page.** The v2.4 integrity check looked for an HTML-comment marker at the end of `Index`, but HtmlService strips HTML comments, so a complete file was reported as incomplete. The check now uses markers inside script code: `initSignin();` (file not cut) and `window.NP_END = 'x.y'` (version match). An `Index` without `NP_END` is served normally.

## v2.4 — 2026-10-28
### Fixed
- **Sign-in stuck on the ITOC screen (Apps Script hosting).** `backend/Index.html` carried each logo twice as single lines of up to 59,000 characters; copying it into the Apps Script editor could silently cut a line, which broke the page script (empty version badge, no sign-in, missing university logo).
  - `Index.html` rebuilt paste-safe: 152 KB instead of 465 KB, longest line 826 characters, each logo stored once in short chunks.
  - Logos load from a separate script **after** the main script, so a logo problem can never block sign-in.
### Added
- **Integrity check in `doGet`:** if `Index` is incomplete or its version differs from `Code.gs`, the platform shows a clear Arabic message explaining the fix instead of a frozen screen (end marker `<!-- NP-END-OF-FILE vX.Y -->`).
- **Boot watchdog** on the sign-in screen: if the page script has not started within 8 seconds, a message appears instead of an endless wait.
- `tools/build-index.py` — regenerates `backend/Index.html` from `index.html`.

## v2.3 — 2026-10-28
### Added
- **«سياسة الاستخدام العادل»** in the side menu (visible to all users) → page for policy **ICTD-025P — سياسة الاستخدام العادل والتحكم في الوصول إلى الإنترنت** (v1.1): document details (code, version, issue/review dates, owner, classification, status), 13-section table of contents, four key-point cards, embedded PDF viewer (desktop), «فتح السياسة» and «تحميل PDF» buttons, and a link to report a blocked service or request an exception (section 7).
- `assets/docs/ICTD-025P-Fair-Use-Internet-Access-Policy.pdf` (GitHub hosting uses it directly).
- Script property `POLICY_URL` (Apps Script hosting): Google Drive link to the PDF; Drive links are converted automatically to preview/download URLs.

## v2.2 — 2026-10-28
### Fixed
- **«الإبلاغ عن مشكلة» on mobile:** the form and the tips card were forced side by side, squeezing the form into a narrow strip; they now stack on screens ≤ 820 px. Inputs use 16 px text on mobile (no iOS zoom), cards have tighter padding, and the active tab scrolls into view in the mobile menu.
- Mobile-number field now has the same styling as the other fields.
### Changed
- **وصف المشكلة is optional** (frontend and backend); empty descriptions show «—» in e-mails and the ticket panel.
- **Missing required fields are highlighted:** red border and light-red background, label in red, a «هذا الحقل مطلوب» message under each field (or a format hint for an invalid mobile number), a summary alert at the top, and the page scrolls to the first missing field. The highlight clears as soon as the field is filled. Required: الكلية / الجهة، نوع المشكلة، المبنى، رقم الجوال.

## v2.1 — 2026-10-28
### Changed
- University buildings updated to: مبنى 1 · مبنى 2 · مبنى 3 · مبنى 4 · شطر الطالبات · سكن الطلاب · سكن الطالبات (`setup` seed, demo data, monitoring example).
- `Locations-v2.1.tsv` — ready-to-paste rows for the live Sheet's `Locations` tab (cell A2).

## v2.0 — 2026-10-13
### Added
- **«المسؤول» is now a dropdown** of the ICTD team, grouped by unit (ICTD / ITOC / NOC / DSSC / AAU), showing name — title; «— غير مُسند —» option; «تعيين لي» picks your own entry.
- New `Team` tab (Name, Title, Unit, Email, Active, SortOrder) seeded by `setup` with the 14-member ICTD list; edit the tab to add, remove (Active = FALSE) or reorder people — no code change.
- Team members are **automatically given the tech-team role** (access to لوحة الفريق الفني / إدارة البلاغات); an explicit `Users` role still takes priority.
- **Assignment e-mail** «أُسند إليك بلاغ» to the assignee (location, priority, reporter + tap-to-call mobile, description, button to open the ticket).
- Ticket list filter by assignee: كل المسؤولين / المسندة إليّ / غير مُسندة / each member.
- `Tickets` column `AssigneeEmail` (added automatically).

## v1.9 — 2026-10-13
### Added
- **Weekly KPI report** (`sendWeeklyReport`, trigger every Sunday 07:00 Riyadh, installed by `setup`) to `REPORT_EMAILS` (default m.elmahdy@sr.edu.sa): new/resolved/open/auto-closed tiles with week-over-week change; KPI table vs targets (satisfaction, first response, resolution time, reopen %, survey response rate) marked محقق / غير محقق; top buildings with bars; issue-type mix; reopened tickets; user speed-test median; CSV of the week's tickets attached.
- `WeeklyKPIs` tab — one row per week, a cumulative evidence log for the operational plan.
- KPI targets configurable via Script properties `TARGET_SAT`, `TARGET_RESPONSE_MIN`, `TARGET_RESOLVE_HOURS`, `TARGET_REOPEN_PCT`.
- Admin button «إرسال التقرير الآن» (تحديث حالة الشبكة page).
### Changed
- **Ticket management made explicit:** «معالجة» button on every row; panel redesigned with one-click status buttons (استلام البلاغ / بدء المعالجة / تم الحل / إغلاق / مفتوح), «تعيين لي», and a **«الرد على المُبلِّغ»** field that is e-mailed even when the status does not change (new «رد من الفريق الفني» e-mail).
- «تم الحل» now requires the action taken (sent to the reporter with the Yes/No question).
- Unexpected errors are shown as a message instead of failing silently.

## v1.8 — 2026-10-13
### Added
- **«هل حُلّت مشكلتك؟»** — the «تم الحل» e-mail now carries two buttons (✓ نعم، حُلّت / ✗ لا، ما زالت المشكلة); the same question appears in the ticket panel.
  - **Yes** → ticket closed, answer recorded.
  - **No** → optional comment, ticket **reopened automatically** (status مفتوح, priority raised to at least «عالية», reopen counter +1) and the NOC receives a «أُعيد فتح البلاغ» e-mail.
- **Auto-close:** daily trigger `autoCloseResolved` (installed by `setup`) closes tickets left «تم الحل» with no answer after `AUTOCLOSE_DAYS` (default 3).
- **Satisfaction KPI** on the tech dashboard: satisfaction % (yes ÷ answers, 30 days, colour-coded ≥85% green / ≥70% amber / below red), response rate and reopened count; plus a table of the latest «لم تُحل» answers with user comments.
- New `Feedback` tab (Timestamp, TicketId, Email, Answer, Note, Building, IssueType, Cycle) and `Tickets` columns `Feedback`, `FeedbackAt`, `ReopenCount` — added automatically to the existing Sheet.
- Timeline labels for confirmed / reopened / auto-closed events; feedback and reopen count shown to staff and exported to CSV.
### Changed
- Manifest: added scopes for the auto-close trigger and the signed-in user's e-mail; web-app access set to `DOMAIN`.

## v1.7 — 2026-10-13
### Changed
- **Redesigned e-mails** (reporter confirmation, status update, resolved, NOC alert): branded header with the «نبض الشبكة» logo, progress tracker (مفتوح → قيد المراجعة → قيد المعالجة → تم الحل), coloured status badge, details table, call-to-action button and ITOC footer. Table-based layout for Outlook/Gmail; sender name «نبض الشبكة — SRU NetPulse»; no-reply.
- NOC alert now shows reporter, tap-to-call mobile, department, location, attached speed test and suggested priority.
### Added
- **Link in every e-mail** — opens the ticket directly (`/exec?ticket=NP-1001`); the platform opens that ticket after sign-in. Optional Script property `APP_URL` overrides the link.
- `backend/Brand.gs` — logo images embedded for e-mails (inline cid images, no external hosting).

## v1.6 — 2026-10-13
### Added
- **No-Client-ID mode (default):** the platform page is served directly by Apps Script (`doGet` → `backend/Index.html`); Google signs the user in and `Session.getActiveUser()` identifies them. No Google Cloud project or OAuth Client ID is needed.
- GitHub page keeps the branded ITOC sign-in card; its button «الدخول بالبريد الجامعي» opens the Apps Script page.
- `apiCall()` server entry point used through `google.script.run`; shared `route_()` for both hosting modes.
- Profile prompt now also asks for the **full name** when it is not on file (Apps Script does not expose the Google display name).
- `backend/Index.html`: generated copy of `index.html` with all logos embedded (Apps Script cannot serve the `assets/` folder).
### Changed
- Health check moved to `?health=1`; plain `/exec` now returns the platform page.
- Google Sign-In (Client ID) mode is kept as an option and activates automatically if `CONFIG.CLIENT_ID` is set.

## v1.5 — 2026-10-13
### Changed
- `CONFIG.API_URL` updated to the new Web App deployment: `https://script.google.com/macros/s/AKfycbzkYXiwgENHM9WlCBCsuYkMDK347diwDi_aJPLrPHy7zTFO6OERgpIRVf3OrngYUwdDuw/exec` (replaces the v1.4 URL).
- Version bumped to 1.5 in frontend and backend.

## v1.4 — 2026-10-13
### Changed
- Backend Web App URL hard-coded in `CONFIG.API_URL`: `https://script.google.com/macros/s/AKfycbwNQJ7YyuuCc9grSfxDYrvz04e4-zOBKMKG3aa19pPc7fV8lEBXu473KOMp7X8hLVNIsQ/exec`.
- Demo mode now runs only when `API_URL` is empty; with the URL set the platform always uses the live Google Sheet.
### Added
- Startup reachability check: the sign-in screen shows a clear message if the Web App is not deployed with access "Anyone" or if `CLIENT_ID` is missing.

## v1.3 — 2026-10-13
### Added
- Sign-in now accepts **@sr.edu.sa and @srcolleges.org** (frontend `CONFIG.DOMAINS`; backend Script property `ALLOWED_DOMAINS`, default `sr.edu.sa,srcolleges.org`). The Google ID token's `hd` must match one of them.
- **Mobile number**: required once at first sign-in (profile prompt), editable from the top-bar phone icon, pre-filled and required on every report. Saudi numbers normalised to `+9665XXXXXXXX`; international `+E.164` accepted; Arabic-Indic digits accepted.
- `Mobile` column in `Users`, `Tickets` and `SignInLog`; mobile shown (tap-to-call) in the ticket panel, included in CSV export and in the NOC new-ticket e-mail.
- Automatic schema migration: the backend appends any missing header to existing tabs, so the v1.2 Sheet upgrades in place.
### Changed
- Version bumped to 1.3.

## v1.2 — 2026-10-13
### Added
- Official platform logo (approved option 6 — «نبض الشبكة» ring + pulse badge) as a full brand pack in `assets/brand/`: SVG (mark, white, mono, lockup, white lockup, app icon), PNG sizes, `favicon.svg`, `favicon.ico`, `apple-touch-icon.png`, `site.webmanifest`.
### Changed
- Logo integrated in the header band (centre), the top bar, the sign-in card and the browser tab (favicon + theme colour); installable on mobile home screens via the web manifest.
- Sign-in card now shows the platform lockup with a "managed by ITOC" line.
- Page title and e-mail header use the Arabic name «نبض الشبكة».
- Version bumped to 1.2 in frontend and backend.

## v1.1 — 2026-10-13
### Changed
- Added official logos to `assets/`: `sru-logo.png` (header right), `ictd-logo.png` (header left), `itoc-logo.png` (sign-in card + footer bottom-left, linked to the ITOC forms hub).
- Version bumped to 1.1 in frontend and backend.

## v1.0 — 2026-10-13
### Added
- Arabic RTL single-page frontend (`index.html`) in SRU visual identity, with ITOC-branded sign-in screen (@sr.edu.sa only) and ITOC footer link.
- Speed test (download / upload / ping / jitter) with live gauge, verdict, and "report with this result".
- Problem reporting with canonical SRU departments (grouped), building, spot, issue type, connection type, attached speed result.
- Ticket tracking with status stepper and processing timeline.
- Network & buildings status: monitoring push → manual update → labelled estimate (tests + tickets).
- Tech-team dashboard (KPIs, trend, by-building charts), ticket management (filters, CSV export), manual network status.
- Apps Script backend: token verification, sign-in log, roles, auto-priority, e-mail notifications, `pushStatus` endpoint, `setup()`.
- Demo mode (localStorage) when API is not configured.
