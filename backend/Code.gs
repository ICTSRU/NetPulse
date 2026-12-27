/**
 * ============================================================
 *  نبض الشبكة — SRU NetPulse (منصة جودة الإنترنت)
 *  Backend: Google Apps Script + Google Sheets
 *  Version: 4.4  (2026-12-24)
 *  Owner:   ICTD — IT Operations Center (ITOC)
 * ============================================================
 *  Script Properties (Project Settings → Script properties):
 *  HOSTING MODES
 *    A) Apps Script-hosted (default, no Client ID needed): the platform page is served by
 *       doGet() from the file "Index"; deploy Execute as: Me, Who has access:
 *       "Anyone within Sulaiman Al Rajhi University". Google signs the user in and
 *       Session.getActiveUser() identifies them.
 *    B) GitHub-hosted with Google Sign-In: needs CLIENT_ID and access "Anyone" (doPost path).
 *
 *    CLIENT_ID       (mode B only) Google OAuth Web Client ID used by the frontend
 *    ALLOWED_DOMAINS (optional) comma-separated, default: sr.edu.sa,srcolleges.org
 *    ADMIN_EMAILS    (optional) comma-separated bootstrap admins
 *    NEW_TICKET_TO   (optional) To: for every new/reopened ticket — default n.nawaz@sr.edu.sa
 *    NEW_TICKET_CC   (optional) Cc: for every new/reopened ticket — default m.elmahdy@sr.edu.sa
 *    NOTIFY_EMAIL    (optional) extra mailbox added to the To: line
 *    MONITOR_KEY     (optional) shared secret for the monitoring push endpoint
 *    STALE_HOURS     (optional) hours before a monitoring status is considered stale (default 6)
 *    AUTOCLOSE_DAYS  (optional) days after «تم الحل» with no reply before auto-close (default 3)
 *    REPORT_EMAILS   (optional) weekly report recipients, comma-separated (default m.elmahdy@sr.edu.sa)
 *    TARGET_SAT / TARGET_RESPONSE_MIN / TARGET_RESOLVE_HOURS / TARGET_REOPEN_PCT  (optional) KPI targets
 *                    defaults: 85 (%) / 60 (min) / 24 (h) / 10 (%)
 *    SEND_EMAILS     (optional) "false" to disable all e-mails (default true)
 *    POLICY_URL      (optional) Google Drive link to the fair-use policy PDF (ICTD-025P) shown in «سياسة الاستخدام العادل»
 *    APP_URL         (optional) link used in e-mails; default = this Web App's /exec URL
 *
 *  First run: select function `setup` → Run (creates all tabs + seed data).
 * ============================================================
 */

// Google Sign-In (GitHub page). Script properties CLIENT_ID / APP_URL override these defaults.
const DEFAULT_CLIENT_ID = '839186324818-8il0q3v9im62jn2vho8p89s227nb245g.apps.googleusercontent.com';
const DEFAULT_APP_URL = 'https://ictsru.github.io/NetPulse/';

const APP = { NAME: 'SRU NetPulse', VERSION: '4.4' };

const SHEETS = {
  SIGNIN:   { name: 'SignInLog',     headers: ['Timestamp', 'Email', 'Name', 'Date', 'Time', 'Role', 'Client', 'Mobile'] },
  USERS:    { name: 'Users',         headers: ['Email', 'Name', 'Role', 'Active', 'Notes', 'Mobile'] },
  LOCS:     { name: 'Locations',     headers: ['Building', 'College', 'Active', 'SortOrder'] },
  NETSTAT:  { name: 'NetworkStatus', headers: ['Building', 'Status', 'Source', 'Note', 'UpdatedAt', 'UpdatedBy'] },
  TESTS:    { name: 'SpeedTests',    headers: ['Timestamp', 'Email', 'Building', 'DownloadMbps', 'UploadMbps', 'PingMs', 'JitterMs', 'Connection', 'Server', 'Client', 'PacketLossPct', 'LoadedLatencyDownMs', 'LoadedLatencyUpMs', 'ServerColo', 'ISP'] },
  TICKETS:  { name: 'Tickets',       headers: ['TicketId', 'CreatedAt', 'Email', 'Name', 'Department', 'Building', 'Spot', 'IssueType', 'Connection', 'OccurredAt', 'Description', 'Status', 'Priority', 'Assignee', 'FirstResponseAt', 'ResolvedAt', 'UpdatedAt', 'Resolution', 'DownloadMbps', 'UploadMbps', 'PingMs', 'Mobile', 'Feedback', 'FeedbackAt', 'ReopenCount', 'AssigneeEmail', 'Attachments'] },
  LOG:      { name: 'TicketLog',     headers: ['Timestamp', 'TicketId', 'Action', 'Status', 'Note', 'By'] },
  FEEDBACK: { name: 'Feedback',      headers: ['Timestamp', 'TicketId', 'Email', 'Answer', 'Note', 'Building', 'IssueType', 'Cycle'] },
  SESS:     { name: 'Sessions',      headers: ['TokenHash', 'Email', 'Created', 'Expires', 'Name', 'Picture', 'Via'] },
  TEAM:     { name: 'Team',          headers: ['Name', 'Title', 'Unit', 'Email', 'Active', 'SortOrder'] },
  WEEKLY:   { name: 'WeeklyKPIs',    headers: ['WeekStart', 'WeekEnd', 'NewTickets', 'Resolved', 'OpenAtEnd', 'SatisfactionPct', 'ResponseRatePct', 'Answers', 'AvgFirstResponseMin', 'AvgResolveHours', 'Reopened', 'ReopenPct', 'AutoClosed', 'TopBuilding', 'TopIssue', 'SpeedTests', 'MedianDownMbps', 'SentTo', 'SentAt'] }
};

const TICKET_STATUS = ['open', 'review', 'progress', 'resolved', 'closed'];
const NET_STATUS    = ['ok', 'warn', 'slow', 'down', 'maintenance', 'unknown'];
const PRIORITIES    = ['low', 'medium', 'high', 'critical'];
const ROLES         = ['user', 'tech', 'admin'];

/** v4.1: «الشبكة مستقرة» is a positive note, not a problem — saved closed and kept out of every KPI. */
const DEFAULT_NEW_TICKET_TO = 'n.nawaz@sr.edu.sa';
const DEFAULT_NEW_TICKET_CC = 'm.elmahdy@sr.edu.sa';
const POSITIVE_ISSUE = 'الشبكة مستقرة';
const isPositive_ = r => String(r.IssueType || r.issueType || '') === POSITIVE_ISSUE;

const STATUS_AR = { open: 'مفتوح', review: 'قيد المراجعة', progress: 'قيد المعالجة', resolved: 'تم الحل', closed: 'مغلق' };

/* ---------------- Entry points ---------------- */

function doGet(e) {
  if (e && e.parameter && e.parameter.health) {
    return json_({ ok: true, app: APP.NAME, version: APP.VERSION, time: new Date().toISOString() });
  }
  const page = HtmlService.createHtmlOutputFromFile('Index');
  // Integrity check. HtmlService strips HTML comments, so the markers live inside <script> code:
  //   'initSignin();' — the last statement of the main script (missing → the file was cut)
  //   window.NP_END = 'x.y' — the very last script line (used for the version check)
  const html = page.getContent();
  if (html.indexOf('initSignin();') === -1) return setupProblem_('ملف الصفحة <b>Index</b> غير مكتمل — يبدو أن جزءًا منه لم يُنسخ.',
    'افتح ملف Index.html المرفق، انسخ محتواه <b>كاملًا</b> (Ctrl+A ثم Ctrl+C)، والصقه بدل كل محتوى ملف Index في Apps Script، ثم احفظ وانشر إصدارًا جديدًا.');
  const m = html.match(/NP_END\s*=\s*'([\d.]+)'/);
  if (m && m[1] !== APP.VERSION) return setupProblem_('إصدار ملف <b>Index</b> (' + m[1] + ') لا يطابق إصدار <b>Code.gs</b> (' + APP.VERSION + ').',
    'استبدل الملفين معًا من الحزمة نفسها، ثم انشر إصدارًا جديدًا.');
  return page
    .setTitle('نبض الشبكة — SRU NetPulse')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function setupProblem_(what, fix) {
  return HtmlService.createHtmlOutput(
    '<div dir="rtl" style="font-family:Tahoma,Arial;max-width:560px;margin:60px auto;padding:24px;border:1px solid #e4dcef;border-radius:10px;color:#241436">' +
    '<h2 style="color:#c62828;margin-top:0">نبض الشبكة — المنصة غير جاهزة</h2><p>' + what + '</p>' +
    '<p style="background:#f0ebf8;padding:12px;border-radius:6px"><b>الحل:</b> ' + fix + '</p>' +
    '<p style="color:#6b5a80;font-size:12px">رسالة للمسؤول عن تثبيت المنصة · Code.gs v' + APP.VERSION + '</p></div>')
    .setTitle('نبض الشبكة — إعداد غير مكتمل');
}

/** Mode A entry point — called from the page with google.script.run.apiCall(action, payload). */
function apiCall(action, payload) {
  try {
    payload = payload || {};
    if (action === 'pushStatus') return { ok: false, error: 'UNKNOWN_ACTION' };
    if (action === 'otpSend') return otpSend_(payload.email);
    if (action === 'otpVerify') return otpVerify_(payload.email, payload.code);
    if (action === 'otpLogout') { otpLogout_(payload.otpToken); return { ok: true }; }
    return route_(String(action || ''), sessionUser_(payload.otpToken), payload);
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
}

/** Mode A identity: the Google account signed in to the Apps Script page. */
function sessionUser_(otpToken) {
  // 1) Google session (same Workspace as the script owner, e.g. @sr.edu.sa)
  let email = String(Session.getActiveUser().getEmail() || '').toLowerCase();
  let via = 'google';
  // 2) E-mail verification code session (other allowed domains, e.g. @srcolleges.org — Google hides their e-mail)
  if (!email && otpToken) { email = otpSessionEmail_(otpToken); via = 'otp'; }
  if (!email) throw new Error('AUTH_REQUIRED');
  const domain = email.split('@')[1] || '';
  if (allowedDomains_().indexOf(domain) === -1) throw new Error('AUTH_DOMAIN');
  const row = userRow_(email);
  const name = row && row.Name ? String(row.Name) : '';
  return { email: email, name: name || email.split('@')[0], nameMissing: !name, picture: '', role: roleOf_(email), via: via };
}

/* ---------------- E-mail verification code sign-in (v3.3) ---------------- */
const OTP_TTL_SEC = 600;          // code valid 10 minutes
const OTP_MAX_TRIES = 5;          // wrong attempts per code
const OTP_MAX_SENDS = 5;          // codes per e-mail per hour
const SESSION_DAYS = 30;          // automatic sign-in period (v3.8: Google sign-in on the GitHub page and e-mail code)

function sha_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(s))
    .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
}

function otpSend_(rawEmail) {
  const email = String(rawEmail || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(email)) throw new Error('BAD_EMAIL');
  if (allowedDomains_().indexOf(email.split('@')[1]) === -1) throw new Error('AUTH_DOMAIN');
  const cache = CacheService.getScriptCache();
  const sentKey = 'otp_n_' + sha_(email);
  const sent = Number(cache.get(sentKey) || 0);
  if (sent >= OTP_MAX_SENDS) throw new Error('OTP_TOO_MANY');
  cache.put(sentKey, String(sent + 1), 3600);
  const code = String(Math.floor(100000 + Math.random() * 900000));
  cache.put('otp_' + sha_(email), JSON.stringify({ h: sha_(email + ':' + code), t: 0 }), OTP_TTL_SEC);
  sendMail_(email, 'رمز الدخول إلى نبض الشبكة: ' + code,
    mailShell_({
      preheader: 'رمز الدخول: ' + code + ' — صالح لمدة 10 دقائق',
      title: 'رمز الدخول إلى المنصة',
      intro: 'استخدم الرمز التالي لتسجيل الدخول إلى منصة نبض الشبكة. الرمز صالح لمدة <b>10 دقائق</b>.',
      extra: '<p style="margin:22px 0;text-align:center"><span dir="ltr" style="display:inline-block;font-family:Tahoma,Arial,sans-serif;font-size:34px;font-weight:bold;letter-spacing:10px;color:#3a1464;background:#f0ebf8;border:1px dashed #501e8c;border-radius:8px;padding:12px 22px">' + code + '</span></p>',
      note: 'إن لم تطلب هذا الرمز فتجاهل هذه الرسالة؛ لن يتمكن أحد من الدخول دون الرمز.'
    }), 'رمز الدخول: ' + code);
  return { ok: true, ttl: OTP_TTL_SEC };
}

function otpVerify_(rawEmail, rawCode) {
  const email = String(rawEmail || '').trim().toLowerCase();
  const code = String(rawCode || '').replace(/[^0-9٠-٩]/g, '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  const cache = CacheService.getScriptCache();
  const key = 'otp_' + sha_(email);
  const rec = JSON.parse(cache.get(key) || 'null');
  if (!rec) throw new Error('OTP_EXPIRED');
  if (rec.t >= OTP_MAX_TRIES) { cache.remove(key); throw new Error('OTP_EXPIRED'); }
  if (sha_(email + ':' + code) !== rec.h) {
    rec.t++; cache.put(key, JSON.stringify(rec), OTP_TTL_SEC);
    throw new Error('OTP_WRONG');
  }
  cache.remove(key);
  return { ok: true, token: issueSession_({ email: email, name: '', picture: '' }, 'otp'), days: SESSION_DAYS };
}

/** Creates a NetPulse session (v3.8). Only the SHA-256 of the token is stored. */
function issueSession_(user, via) {
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  const now = new Date(), exp = new Date(now.getTime() + SESSION_DAYS * 86400000);
  appendRow_(SHEETS.SESS, { TokenHash: sha_(token), Email: user.email, Created: now, Expires: exp,
    Name: clean_(user.name || '', 120), Picture: clean_(user.picture || '', 300), Via: via || '' });
  CacheService.getScriptCache().put('sess_' + sha_(token), user.email, 21600);
  return token;
}

/** GitHub page with a saved session: identifies the user without Google (automatic sign-in). */
function sessionAuth_(token) {
  const email = otpSessionEmail_(String(token || ''));
  if (!email) throw new Error('AUTH_INVALID');
  const domain = email.split('@')[1] || '';
  if (allowedDomains_().indexOf(domain) === -1) throw new Error('AUTH_DOMAIN');
  const row = userRow_(email);
  const th = sha_(token);
  const cache = CacheService.getScriptCache();
  let meta = JSON.parse(cache.get('sessm_' + th) || 'null');
  if (!meta) {
    const r = readAll_(SHEETS.SESS).find(x => x.TokenHash === th) || {};
    meta = { name: String(r.Name || ''), picture: String(r.Picture || '') };
    cache.put('sessm_' + th, JSON.stringify(meta), 21600);
  }
  const name = (row && row.Name) ? String(row.Name) : meta.name;
  return { email: email, name: name || email.split('@')[0], nameMissing: !name, picture: meta.picture, role: roleOf_(email), via: 'session' };
}

function otpSessionEmail_(token) {
  const th = sha_(token);
  const cache = CacheService.getScriptCache();
  const hit = cache.get('sess_' + th);
  if (hit) return hit;
  const r = readAll_(SHEETS.SESS).find(x => x.TokenHash === th && x.Expires && new Date(x.Expires) > new Date());
  if (!r) return '';
  cache.put('sess_' + th, String(r.Email), 21600);
  return String(r.Email);
}

function otpLogout_(token) {
  if (!token) return;
  const th = sha_(token);
  CacheService.getScriptCache().remove('sess_' + th);
  const sh = sheet_(SHEETS.SESS); const v = sh.getDataRange().getValues();
  for (let i = v.length - 1; i >= 1; i--) if (v[i][0] === th) sh.deleteRow(i + 1);
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = String(body.action || '');

    // Machine-to-machine endpoint for monitoring tools (n8n / Zabbix / PRTG / Meraki webhooks)
    if (action === 'pushStatus') return json_(pushStatus_(body));

    if (action === 'logout') { otpLogout_(body.sessionToken); return json_({ ok: true }); }

    // v3.8 automatic sign-in: a saved session token, otherwise a fresh Google ID token
    const fromGoogle = !body.sessionToken;
    const user = fromGoogle ? authenticate_(body.idToken) : sessionAuth_(body.sessionToken);
    const out = route_(action, user, body);
    if (fromGoogle && action === 'login' && out && out.ok) out.sessionToken = issueSession_(user, 'google');
    return json_(out);
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function route_(action, user, body) {
    switch (action) {
      case 'login':          return login_(user, body);
      case 'saveProfile':    return saveProfile_(user, body.data || {});
      case 'getStatus':      return { ok: true, buildings: buildingStatus_() };
      case 'saveSpeedTest':  return saveSpeedTest_(user, body.data || {});
      case 'createTicket':   return createTicket_(user, body.data || {});
      case 'myTickets':      return { ok: true, tickets: myTickets_(user) };
      case 'getTicket':      return getTicket_(user, body.ticketId);
      case 'teamData':       requireRole_(user, ['tech', 'admin']); return teamData_();
      case 'updateTicket':   requireRole_(user, ['tech', 'admin']); return updateTicket_(user, body.data || {});
      case 'feedback':       return feedback_(user, body.data || {});
      case 'sendWeeklyReport': requireRole_(user, ['admin']); return { ok: true, sentTo: sendWeeklyReport() };
      case 'setBuildingStatus': requireRole_(user, ['tech', 'admin']); return setBuildingStatus_(user, body.data || {});
      default: return { ok: false, error: 'UNKNOWN_ACTION' };
    }
}

/* ---------------- Authentication (Google ID token, @sr.edu.sa only) ---------------- */

function authenticate_(idToken) {
  if (!idToken) throw new Error('AUTH_REQUIRED');
  const cache = CacheService.getScriptCache();
  const key = 'tok_' + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, idToken)).slice(0, 40);
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);

  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(idToken),
    { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) throw new Error('AUTH_INVALID');
  const info = JSON.parse(res.getContentText());

  const clientId = prop_('CLIENT_ID') || DEFAULT_CLIENT_ID;
  const domains = allowedDomains_();
  const email = String(info.email || '').toLowerCase();
  const domain = email.split('@')[1] || '';

  if (!clientId || info.aud !== clientId) throw new Error('AUTH_AUDIENCE');
  if (String(info.email_verified) !== 'true') throw new Error('AUTH_UNVERIFIED');
  if (domains.indexOf(domain) === -1 || String(info.hd || '').toLowerCase() !== domain) throw new Error('AUTH_DOMAIN');

  const user = { email: email, name: info.name || email, picture: info.picture || '', role: roleOf_(email) };
  const ttl = Math.max(60, Math.min(600, Number(info.exp) - Math.floor(Date.now() / 1000)));
  cache.put(key, JSON.stringify(user), ttl);
  return user;
}

function allowedDomains_() {
  return (prop_('ALLOWED_DOMAINS') || 'sr.edu.sa,srcolleges.org').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
}

function userRow_(email) {
  return readAll_(SHEETS.USERS).find(r => String(r.Email).toLowerCase() === email) || null;
}

/** Saudi mobiles → +9665XXXXXXXX; other international numbers accepted in +E.164 form. */
function normalizeMobile_(v) {
  let s = String(v || '').replace(/[\s\-().]/g, '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  if (/^00/.test(s)) s = '+' + s.slice(2);
  let m;
  if ((m = s.match(/^(?:\+?966|0)?(5\d{8})$/))) return '+966' + m[1];
  if (/^\+\d{8,15}$/.test(s)) return s;
  throw new Error('BAD_MOBILE');
}

function saveProfile_(user, d) {
  const mobile = normalizeMobile_(d.mobile);
  const name = clean_(d.name, 120);
  if (name) user.name = name;
  upsertUserMobile_(user, mobile, name);
  return { ok: true, mobile: mobile, name: user.name };
}

function upsertUserMobile_(user, mobile, name) {
  const sh = sheet_(SHEETS.USERS);
  const data = sh.getDataRange().getValues();
  const H = data[0];
  const ce = H.indexOf('Email'), cm = H.indexOf('Mobile'), cn = H.indexOf('Name');
  const idx = data.findIndex((r, i) => i > 0 && String(r[ce]).toLowerCase() === user.email);
  if (idx > 0) {
    sh.getRange(idx + 1, cm + 1).setValue("'" + mobile);
    if (name) sh.getRange(idx + 1, cn + 1).setValue(name);
  }
  else appendRow_(SHEETS.USERS, { Email: user.email, Name: user.name, Role: 'user', Active: true, Notes: 'self-registered', Mobile: "'" + mobile });
}

function roleOf_(email) {
  const admins = (prop_('ADMIN_EMAILS') || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
  if (admins.indexOf(email) > -1) return 'admin';
  const u = userRow_(email);
  const active = u && String(u.Active).toLowerCase() !== 'false';
  if (active && (u.Role === 'admin' || u.Role === 'tech')) return String(u.Role);
  if (u && !active) return 'user';
  // Members of the ICTD team list (Team tab) automatically get the tech-team role
  if (team_().some(m => m.email === email)) return 'tech';
  return 'user';
}

/** ICTD team list for the «المسؤول» dropdown — edit the Team tab to change it. */
function team_() {
  return readAll_(SHEETS.TEAM)
    .filter(r => r.Name && String(r.Active).toLowerCase() !== 'false')
    .sort((a, b) => (Number(a.SortOrder) || 99) - (Number(b.SortOrder) || 99))
    .map(r => ({ name: String(r.Name), title: String(r.Title || ''), unit: String(r.Unit || ''),
                 email: String(r.Email || '').toLowerCase().replace(/^—$/, '') }));
}

function requireRole_(user, roles) {
  if (roles.indexOf(user.role) === -1) throw new Error('FORBIDDEN');
}

/* ---------------- Actions ---------------- */

function login_(user, body) {
  const now = new Date();
  const row = userRow_(user.email);
  user.mobile = row && row.Mobile ? String(row.Mobile).replace(/^'/, '') : '';
  const tz = Session.getScriptTimeZone();
  appendRow_(SHEETS.SIGNIN, {
    Timestamp: now, Email: user.email, Name: user.name,
    Date: Utilities.formatDate(now, tz, 'yyyy-MM-dd'),
    Time: Utilities.formatDate(now, tz, 'HH:mm:ss'),
    Role: user.role, Client: clean_(body.client, 200), Mobile: user.mobile ? "'" + user.mobile : ''
  });
  return {
    ok: true, user: user, version: APP.VERSION,
    locations: readAll_(SHEETS.LOCS)
      .filter(r => String(r.Active).toLowerCase() !== 'false' && r.Building)
      .sort((a, b) => (Number(a.SortOrder) || 99) - (Number(b.SortOrder) || 99))
      .map(r => ({ building: String(r.Building), college: String(r.College || '') })),
    buildings: buildingStatus_(),
    tickets: myTickets_(user),
    team: (user.role === 'tech' || user.role === 'admin') ? team_() : [],
    policyUrl: prop_('POLICY_URL') || ''
  };
}

function saveSpeedTest_(user, d) {
  const row = {
    Timestamp: new Date(), Email: user.email, Building: clean_(d.building, 120),
    DownloadMbps: num_(d.download), UploadMbps: num_(d.upload),
    PingMs: num_(d.ping), JitterMs: num_(d.jitter),
    Connection: clean_(d.connection, 40), Server: clean_(d.server, 80), Client: clean_(d.client, 200),
    PacketLossPct: d.loss == null ? '' : num_(d.loss), LoadedLatencyDownMs: d.loadedDown == null ? '' : num_(d.loadedDown), LoadedLatencyUpMs: d.loadedUp == null ? '' : num_(d.loadedUp),
    ServerColo: clean_(d.colo, 10), ISP: clean_(d.isp, 80)
  };
  if (!(row.DownloadMbps >= 0) || row.DownloadMbps > 20000) throw new Error('INVALID_TEST');
  appendRow_(SHEETS.TESTS, row);
  return { ok: true };
}

function createTicket_(user, d) {
  const desc = clean_(d.description, 500);
  if (!d.building || !d.issueType) throw new Error('MISSING_FIELDS');   // description and department are optional (v4.0: department field removed from the form)
  // @srcolleges.org accounts may only choose one of the four colleges
  const mobile = normalizeMobile_(d.mobile);
  const row0 = userRow_(user.email);
  if (!row0 || !row0.Mobile) upsertUserMobile_(user, mobile);
  d.mobile = mobile;

  const files = checkAttachments_(d.attachments);   // validate before a ticket number is used

  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let id;
  try {
    const props = PropertiesService.getScriptProperties();
    const next = (Number(props.getProperty('TICKET_SEQ')) || 1000) + 1;
    props.setProperty('TICKET_SEQ', String(next));
    id = 'NP-' + next;
  } finally { lock.releaseLock(); }

  const attachments = files.length ? saveAttachments_(id, user, files) : [];
  d.attachmentsSaved = attachments;
  const positive = isPositive_(d);
  {
    const now = new Date();
    appendRow_(SHEETS.TICKETS, {
      TicketId: id, CreatedAt: now, Email: user.email, Name: user.name,
      Department: clean_(d.department, 150), Building: clean_(d.building, 120), Spot: clean_(d.spot, 120),
      IssueType: clean_(d.issueType, 80), Connection: clean_(d.connection, 40),
      OccurredAt: d.occurredAt ? new Date(d.occurredAt) : now, Description: desc,
      Status: positive ? 'closed' : 'open', Priority: positive ? 'low' : suggestPriority_(d), Assignee: '', FirstResponseAt: '',
      ResolvedAt: positive ? now : '', UpdatedAt: now, Resolution: positive ? 'ملاحظة إيجابية — الشبكة مستقرة' : '',
      DownloadMbps: d.test ? num_(d.test.download) : '', UploadMbps: d.test ? num_(d.test.upload) : '',
      PingMs: d.test ? num_(d.test.ping) : '', Mobile: "'" + mobile,
      Attachments: attachments.length ? JSON.stringify(attachments) : ''
    });
    appendRow_(SHEETS.LOG, { Timestamp: now, TicketId: id, Action: positive ? 'positive' : 'created', Status: positive ? 'closed' : 'open',
      Note: attachments.length ? 'مرفقات: ' + attachments.length : '', By: user.email });
  }

  if (positive) notifyPositive_(id, user, d);
  else notifyNewTicket_(id, user, d, desc);
  return { ok: true, ticketId: id, positive: positive };
}

/* ---------------- Attachments (v3.7) ----------------
 * Up to 3 files per report, 5 MB each, 10 MB in total. Images, PDF, text/log, Word, Excel.
 * Stored in a Drive folder owned by the script owner («SRU NetPulse — مرفقات البلاغات»),
 * one sub-folder per ticket; viewable by @sr.edu.sa accounts with the link (team) and shared
 * with the reporter when he is outside sr.edu.sa (e.g. @srcolleges.org).
 */
const ATTACH = {
  MAX_FILES: 3, MAX_BYTES: 5 * 1024 * 1024, MAX_TOTAL: 10 * 1024 * 1024,
  TYPES: {
    'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/heic': 'heic', 'image/heif': 'heif',
    'application/pdf': 'pdf', 'text/plain': 'txt',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx'
  }
};

function checkAttachments_(list) {
  if (!list || !list.length) return [];
  if (!Array.isArray(list) || list.length > ATTACH.MAX_FILES) throw new Error('ATTACH_COUNT');
  let total = 0;
  return list.map(f => {
    const type = String(f && f.type || '').toLowerCase();
    if (!ATTACH.TYPES[type]) throw new Error('ATTACH_TYPE');
    const bytes = Utilities.base64Decode(String(f.data || '').replace(/^data:[^,]*,/, ''));
    if (!bytes.length || bytes.length > ATTACH.MAX_BYTES) throw new Error('ATTACH_SIZE');
    total += bytes.length;
    if (total > ATTACH.MAX_TOTAL) throw new Error('ATTACH_SIZE');
    let name = String(f.name || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(0, 80);
    if (!/\.[a-z0-9]{2,5}$/i.test(name)) name += '.' + ATTACH.TYPES[type];
    return { name: name, type: type, bytes: bytes };
  });
}

function attachRoot_() {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty('ATTACH_FOLDER_ID');
  if (id) { try { return DriveApp.getFolderById(id); } catch (e) {} }
  const f = DriveApp.createFolder('SRU NetPulse — مرفقات البلاغات');
  props.setProperty('ATTACH_FOLDER_ID', f.getId());
  return f;
}

function saveAttachments_(ticketId, user, files) {
  const folder = attachRoot_().createFolder(ticketId);
  try { folder.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
  const outside = !/@sr\.edu\.sa$/i.test(user.email);
  return files.map((f, i) => {
    const file = folder.createFile(Utilities.newBlob(f.bytes, f.type, (i + 1) + '-' + f.name));
    try { file.setSharing(DriveApp.Access.DOMAIN_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) {}
    if (outside) { try { file.addViewer(user.email); } catch (e) {} }
    return { id: file.getId(), name: f.name, type: f.type, size: f.bytes.length, url: file.getUrl() };
  });
}

function parseAttachments_(v) {
  if (!v) return [];
  try { const a = JSON.parse(v); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}

function attachHtml_(list) {
  if (!list || !list.length) return '—';
  return list.map(a => '<a href="' + esc_(a.url) + '" style="color:#0a6eaa;text-decoration:none">📎 ' + esc_(a.name) + '</a>' +
    ' <span style="color:#6b5a80;font-size:12px" dir="ltr">(' + Math.max(1, Math.round(a.size / 1024)) + ' KB)</span>').join('<br>');
}

/** Run once from the editor after updating: grants Drive access and creates the attachments folder. */
function setupAttachments() {
  const f = attachRoot_();
  Logger.log('Attachments folder: ' + f.getUrl());
}

/** Auto-triage: full outage or very slow measured speed → higher priority. */
function suggestPriority_(d) {
  const t = String(d.issueType || '');
  if (t.indexOf('انقطاع كامل') > -1) return 'high';
  if (d.test && Number(d.test.download) > 0 && Number(d.test.download) < 2) return 'high';
  return 'medium';
}

function myTickets_(user) {
  return readAll_(SHEETS.TICKETS)
    .filter(r => String(r.Email).toLowerCase() === user.email)
    .map(publicTicket_)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function getTicket_(user, ticketId) {
  const t = readAll_(SHEETS.TICKETS).find(r => r.TicketId === ticketId);
  if (!t) throw new Error('NOT_FOUND');
  const isStaff = user.role === 'tech' || user.role === 'admin';
  if (!isStaff && String(t.Email).toLowerCase() !== user.email) throw new Error('FORBIDDEN');
  const log = readAll_(SHEETS.LOG).filter(r => r.TicketId === ticketId).map(r => ({
    at: iso_(r.Timestamp), action: r.Action, status: r.Status, note: r.Note,
    by: isStaff ? r.By : (String(r.By).toLowerCase() === user.email ? r.By : 'الفريق الفني')
  }));
  return { ok: true, ticket: publicTicket_(t), log: log };
}

function teamData_() {
  const since = Date.now() - 90 * 86400000;
  const tickets = readAll_(SHEETS.TICKETS)
    .filter(r => r.CreatedAt && new Date(r.CreatedAt).getTime() >= since || ['open', 'review', 'progress'].indexOf(r.Status) > -1)
    .map(publicTicket_)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const testsSince = Date.now() - 30 * 86400000;
  const tests = readAll_(SHEETS.TESTS)
    .filter(r => r.Timestamp && new Date(r.Timestamp).getTime() >= testsSince)
    .map(r => ({ at: iso_(r.Timestamp), building: r.Building, down: Number(r.DownloadMbps) || 0, up: Number(r.UploadMbps) || 0, ping: Number(r.PingMs) || 0 }));
  const feedback = readAll_(SHEETS.FEEDBACK)
    .filter(r => r.Timestamp && new Date(r.Timestamp).getTime() >= since)
    .map(r => ({ at: iso_(r.Timestamp), ticketId: r.TicketId, answer: r.Answer, note: r.Note, building: r.Building, issueType: r.IssueType }));
  return { ok: true, tickets: tickets, tests: tests, feedback: feedback, team: team_(), buildings: buildingStatus_() };
}

function updateTicket_(user, d) {
  if (d.status && TICKET_STATUS.indexOf(d.status) === -1) throw new Error('BAD_STATUS');
  if (d.priority && PRIORITIES.indexOf(d.priority) === -1) throw new Error('BAD_PRIORITY');
  const sh = sheet_(SHEETS.TICKETS);
  const data = sh.getDataRange().getValues();
  const H = data[0];
  const c = name => H.indexOf(name);
  const rowIdx = data.findIndex((r, i) => i > 0 && r[c('TicketId')] === d.ticketId);
  if (rowIdx < 1) throw new Error('NOT_FOUND');

  const row = data[rowIdx];
  const now = new Date();
  const prevStatus = row[c('Status')];
  if (d.status) row[c('Status')] = d.status;
  if (d.priority) row[c('Priority')] = d.priority;
  const prevAssignee = row[c('Assignee')];
  if (d.assignee !== undefined) {
    row[c('Assignee')] = clean_(d.assignee, 120);
    const m = team_().find(x => x.name === row[c('Assignee')]);
    row[c('AssigneeEmail')] = m && m.email ? m.email : '';
  }
  if (d.resolution !== undefined) row[c('Resolution')] = clean_(d.resolution, 500);
  if (!row[c('FirstResponseAt')] && d.status && d.status !== 'open') row[c('FirstResponseAt')] = now;
  if ((d.status === 'resolved' || d.status === 'closed') && !row[c('ResolvedAt')]) row[c('ResolvedAt')] = now;
  if (d.status === 'resolved' && prevStatus !== 'resolved') { row[c('Feedback')] = ''; row[c('FeedbackAt')] = ''; }
  row[c('UpdatedAt')] = now;
  sh.getRange(rowIdx + 1, 1, 1, row.length).setValues([row]);

  const note = clean_(d.note, 500);
  appendRow_(SHEETS.LOG, { Timestamp: now, TicketId: d.ticketId, Action: 'updated', Status: row[c('Status')], Note: note, By: user.email });

  if (row[c('Assignee')] && row[c('Assignee')] !== prevAssignee && row[c('AssigneeEmail')] && row[c('AssigneeEmail')] !== user.email) {
    notifyAssignee_(row[c('AssigneeEmail')], row[c('Assignee')], user, row, c);
  }
  if (d.status && d.status !== prevStatus) {
    notifyReporter_(row[c('Email')], d.ticketId, row[c('Status')], note || row[c('Resolution')]);
  } else if (note) {
    notifyReply_(row[c('Email')], d.ticketId, row[c('Status')], note);   // reply only, status unchanged
  }
  return { ok: true, status: row[c('Status')] };
}

/**
 * «هل حُلّت مشكلتك؟» — answer from the reporter (e-mail buttons or ticket panel).
 *  yes → ticket closed;  no → ticket reopened (status open, priority raised, NOC alerted).
 */
function feedback_(user, d) {
  const answer = d.answer === 'yes' ? 'yes' : d.answer === 'no' ? 'no' : '';
  if (!answer) throw new Error('BAD_ANSWER');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = sheet_(SHEETS.TICKETS);
    const data = sh.getDataRange().getValues(); const H = data[0]; const c = n => H.indexOf(n);
    const i = data.findIndex((r, k) => k > 0 && r[c('TicketId')] === d.ticketId);
    if (i < 1) throw new Error('NOT_FOUND');
    const row = data[i];
    if (String(row[c('Email')]).toLowerCase() !== user.email) throw new Error('FORBIDDEN');
    if (row[c('Status')] !== 'resolved') {
      return { ok: true, already: true, status: row[c('Status')], feedback: row[c('Feedback')] || '' };
    }
    const now = new Date(); const note = clean_(d.note, 500);
    const cycle = (Number(row[c('ReopenCount')]) || 0) + 1;
    row[c('Feedback')] = answer; row[c('FeedbackAt')] = now; row[c('UpdatedAt')] = now;
    if (answer === 'yes') {
      row[c('Status')] = 'closed';
    } else {
      row[c('Status')] = 'open';
      row[c('ResolvedAt')] = '';
      row[c('ReopenCount')] = cycle;
      const order = ['low', 'medium', 'high', 'critical'];
      row[c('Priority')] = order[Math.min(3, Math.max(2, order.indexOf(row[c('Priority')]) + 1))];
    }
    sh.getRange(i + 1, 1, 1, row.length).setValues([row]);
    appendRow_(SHEETS.FEEDBACK, { Timestamp: now, TicketId: d.ticketId, Email: user.email, Answer: answer, Note: note,
      Building: row[c('Building')], IssueType: row[c('IssueType')], Cycle: cycle });
    appendRow_(SHEETS.LOG, { Timestamp: now, TicketId: d.ticketId, Action: answer === 'yes' ? 'confirmed' : 'reopened',
      Status: row[c('Status')], Note: note || (answer === 'yes' ? 'أكّد المستخدم حل المشكلة' : 'أفاد المستخدم بأن المشكلة لم تُحل'), By: user.email });
    if (answer === 'no') notifyReopen_(d.ticketId, user, row[c('Building')], row[c('IssueType')], note, row[c('Assignee')]);
    return { ok: true, status: row[c('Status')], feedback: answer };
  } finally { lock.releaseLock(); }
}

/** Daily trigger: close tickets left «تم الحل» with no answer for AUTOCLOSE_DAYS. */
/** Daily (v3.8): removes expired sign-in sessions from the Sessions tab. */
function purgeSessions_() {
  const sh = sheet_(SHEETS.SESS); const v = sh.getDataRange().getValues(); const ce = v[0].indexOf('Expires');
  const now = new Date();
  for (let i = v.length - 1; i >= 1; i--) if (v[i][ce] && new Date(v[i][ce]) < now) sh.deleteRow(i + 1);
}

function autoCloseResolved() {
  try { purgeSessions_(); } catch (e) {}
  const days = Number(prop_('AUTOCLOSE_DAYS')) || 3;
  const limit = Date.now() - days * 86400000;
  const sh = sheet_(SHEETS.TICKETS);
  const data = sh.getDataRange().getValues(); const H = data[0]; const c = n => H.indexOf(n);
  const now = new Date(); let n = 0;
  for (let i = 1; i < data.length; i++) {
    const r = data[i];
    if (r[c('Status')] === 'resolved' && !r[c('Feedback')] && r[c('ResolvedAt')] && new Date(r[c('ResolvedAt')]).getTime() < limit) {
      r[c('Status')] = 'closed'; r[c('Feedback')] = 'none'; r[c('UpdatedAt')] = now;
      sh.getRange(i + 1, 1, 1, r.length).setValues([r]);
      appendRow_(SHEETS.LOG, { Timestamp: now, TicketId: r[c('TicketId')], Action: 'auto-closed', Status: 'closed',
        Note: 'أُغلق تلقائيًا لعدم الرد خلال ' + days + ' أيام', By: 'system' });
      n++;
    }
  }
  return n;
}

function setBuildingStatus_(user, d) {
  upsertStatus_(d.building, d.status, 'manual', d.note, user.email);
  return { ok: true, buildings: buildingStatus_() };
}

/**
 * Monitoring push — POST JSON:
 * { "action":"pushStatus", "key":"<MONITOR_KEY>", "items":[{"building":"مبنى 1","status":"slow","note":"Uplink 92%"}] }
 */
function pushStatus_(body) {
  const key = prop_('MONITOR_KEY');
  if (!key || body.key !== key) return { ok: false, error: 'BAD_KEY' };
  const items = Array.isArray(body.items) ? body.items.slice(0, 100) : [];
  items.forEach(it => upsertStatus_(it.building, it.status, 'monitoring', it.note, clean_(body.source || 'monitoring', 60)));
  return { ok: true, updated: items.length };
}

function upsertStatus_(building, status, source, note, by) {
  building = clean_(building, 120);
  if (!building || NET_STATUS.indexOf(status) === -1) throw new Error('BAD_STATUS');
  const sh = sheet_(SHEETS.NETSTAT);
  const data = sh.getDataRange().getValues();
  const idx = data.findIndex((r, i) => i > 0 && r[0] === building);
  const row = [building, status, source, clean_(note, 300), new Date(), by];
  if (idx > 0) sh.getRange(idx + 1, 1, 1, row.length).setValues([row]);
  else sh.appendRow(row);
}

/**
 * Effective building status:
 *  1) monitoring/manual entry newer than STALE_HOURS → used as-is (source shown to users)
 *  2) otherwise an estimate from the last 24h of speed tests + open tickets (source = "estimate")
 */
function buildingStatus_() {
  const staleMs = (Number(prop_('STALE_HOURS')) || 6) * 3600000;
  const now = Date.now();
  const locs = readAll_(SHEETS.LOCS).filter(r => String(r.Active).toLowerCase() !== 'false' && r.Building);
  const stat = readAll_(SHEETS.NETSTAT);
  const tests = readAll_(SHEETS.TESTS).filter(r => r.Timestamp && now - new Date(r.Timestamp).getTime() < 86400000);
  const open = readAll_(SHEETS.TICKETS).filter(r => ['open', 'review', 'progress'].indexOf(r.Status) > -1);

  return locs.map(l => {
    const b = String(l.Building);
    const bt = tests.filter(t => t.Building === b).map(t => Number(t.DownloadMbps) || 0);
    const med = median_(bt);
    const openCount = open.filter(t => t.Building === b).length;
    const s = stat.find(r => r.Building === b);
    const fresh = s && s.UpdatedAt && (now - new Date(s.UpdatedAt).getTime() < staleMs);

    let status = 'unknown', source = 'estimate', note = '', updatedAt = '';
    if (fresh) {
      status = s.Status; source = s.Source; note = s.Note; updatedAt = iso_(s.UpdatedAt);
    } else {
      if (openCount >= 3 || (bt.length >= 3 && med < 5)) status = 'slow';
      else if (openCount >= 1 || (bt.length >= 3 && med < 15)) status = 'warn';
      else if (bt.length) status = 'ok';
      updatedAt = bt.length ? iso_(new Date()) : '';
    }
    return { building: b, college: String(l.College || ''), status: status, source: source, note: note,
             updatedAt: updatedAt, tests24h: bt.length, medianDown: Math.round(med * 10) / 10, openTickets: openCount };
  });
}

/* ---------------- Notifications (v1.7 branded e-mails) ---------------- */

const STATUS_STYLE = {
  open:     { bg: '#fdecec', fg: '#c62828' },
  review:   { bg: '#e6f3fa', fg: '#0a6eaa' },
  progress: { bg: '#fff4e0', fg: '#a35f00' },
  resolved: { bg: '#e7f6ee', fg: '#1a7a43' },
  closed:   { bg: '#f0eef4', fg: '#5f5872' }
};

function appUrl_() {
  return prop_('APP_URL') || DEFAULT_APP_URL || ScriptApp.getService().getUrl() || '';
}
function ticketUrl_(id) {
  const u = appUrl_();
  return u ? u + (u.indexOf('?') > -1 ? '&' : '?') + 'ticket=' + encodeURIComponent(id) : '';
}
function fmtDate_(d) {
  return d ? Utilities.formatDate(new Date(d), 'Asia/Riyadh', 'yyyy/MM/dd — hh:mm a').replace('AM', 'ص').replace('PM', 'م') : '—';
}

function sendMail_(to, subject, html, preheader, cc) {
  if (prop_('SEND_EMAILS') === 'false' || !to) return;
  try {
    MailApp.sendEmail({
      to: to, cc: cc || '', subject: subject, name: 'نبض الشبكة — SRU NetPulse',
      noReply: true, htmlBody: html, inlineImages: brandBlobs_(),
      body: preheader + '\n' + appUrl_()
    });
  } catch (e) {
    // noReply is only allowed for Google Workspace accounts — retry without it
    try { MailApp.sendEmail({ to: to, cc: cc || '', subject: subject, name: 'نبض الشبكة — SRU NetPulse', htmlBody: html, inlineImages: brandBlobs_(), body: preheader }); }
    catch (e2) { console.warn('mail failed', e2); }
  }
}

/** Thank-you e-mail for a positive note (no team alert). */
function notifyPositive_(id, user, d) {
  sendMail_(user.email, 'شكرًا لملاحظتك ' + id + ' — نبض الشبكة',
    mailShell_({
      preheader: 'سجّلنا ملاحظتك بأن الشبكة مستقرة في ' + d.building,
      title: 'شكرًا لملاحظتك',
      intro: 'مرحبًا ' + esc_(user.name) + '، سجّلنا ملاحظتك بأن الشبكة مستقرة. ملاحظاتك الإيجابية تساعدنا على معرفة ما يعمل جيدًا.',
      rows: [['رقم الملاحظة', '<b style="font-size:16px;color:#501e8c">' + esc_(id) + '</b>'],
             ['الموقع', esc_(d.building) + (d.spot ? ' — ' + esc_(d.spot) : '')],
             ['الوقت', fmtDate_(new Date())]],
      note: 'إن واجهت أي مشكلة لاحقًا فأرسل بلاغًا جديدًا من المنصة واختر نوع المشكلة المناسب.'
    }), 'شكرًا لملاحظتك ' + id);
}

function notifyNewTicket_(id, user, d, desc) {
  const rows = [
    ['رقم البلاغ', '<b style="font-size:16px;color:#501e8c">' + esc_(id) + '</b>'],
    ['الحالة', badge_('open')],
    ['الموقع', esc_(d.building) + (d.spot ? ' — ' + esc_(d.spot) : '')],
    ['نوع المشكلة', esc_(d.issueType)],
    ['وقت البلاغ', fmtDate_(new Date())],
    ['الوصف', esc_(desc || '—')]
  ];
  if (d.attachmentsSaved && d.attachmentsSaved.length) rows.push(['المرفقات', attachHtml_(d.attachmentsSaved)]);
  sendMail_(user.email, 'تم استلام بلاغك ' + id + ' — نبض الشبكة',
    mailShell_({
      preheader: 'تم استلام بلاغك ' + id + ' وتحويله إلى الفريق الفني.',
      title: 'تم استلام بلاغك',
      intro: 'مرحبًا ' + esc_(user.name) + '، شكرًا لك. تم استلام بلاغك وتحويله إلى الفريق الفني، وسنوافيك بأي تحديث على حالته.',
      steps: 'open', rows: rows,
      button: { text: 'متابعة البلاغ', url: ticketUrl_(id) },
      note: 'لتسريع المعالجة، يمكنك إجراء قياس للسرعة من المنصة وإرفاقه بالبلاغ.'
    }), 'تم استلام بلاغك ' + id);

  // v4.5: every new ticket → NEW_TICKET_TO (default n.nawaz@sr.edu.sa), cc NEW_TICKET_CC (default m.elmahdy@sr.edu.sa);
  // NOTIFY_EMAIL, if set, is added to the To line.
  const noc = [prop_('NEW_TICKET_TO') || DEFAULT_NEW_TICKET_TO, prop_('NOTIFY_EMAIL')].filter(String).join(',');
  const nocCc = prop_('NEW_TICKET_CC') || DEFAULT_NEW_TICKET_CC;
  if (noc) {
    const t = d.test ? num_(d.test.download) + ' ↓ / ' + num_(d.test.upload) + ' ↑ Mbps · ' + num_(d.test.ping) + ' ms' + (d.test.jitter != null && d.test.jitter !== '' ? ' · Jitter ' + num_(d.test.jitter) + ' ms' : '') + (d.test.loss != null && d.test.loss !== '' ? ' · Loss ' + num_(d.test.loss) + '%' : '') : 'لم يُرفق قياس';
    sendMail_(noc, '[NetPulse] بلاغ جديد ' + id + ' — ' + d.building + ' — ' + d.issueType,
      mailShell_({
        preheader: 'بلاغ جديد ' + id + ' في ' + d.building,
        title: 'بلاغ جديد يحتاج متابعة',
        intro: 'وصل بلاغ جديد إلى منصة نبض الشبكة. الأولوية المقترحة: <b>' + (suggestPriority_(d) === 'high' ? 'عالية' : 'متوسطة') + '</b>.',
        steps: 'open',
        rows: [
          ['رقم البلاغ', '<b style="font-size:16px;color:#501e8c">' + esc_(id) + '</b>'],
          ['المُبلِّغ', esc_(user.name) + '<br><span style="color:#6b5a80" dir="ltr">' + esc_(user.email) + '</span>'],
          ['الجوال', '<a href="tel:' + esc_(d.mobile) + '" style="color:#0a6eaa;text-decoration:none" dir="ltr">' + esc_(d.mobile) + '</a>'],
          ['الموقع', esc_(d.building) + (d.spot ? ' — ' + esc_(d.spot) : '')],
          ['نوع المشكلة', esc_(d.issueType) + ' <span style="color:#6b5a80">(' + esc_(d.connection || '') + ')</span>'],
          ['آخر قياس', '<span dir="ltr">' + esc_(t) + '</span>'],
          ['الوصف', esc_(desc || '—')],
          ['المرفقات', attachHtml_(d.attachmentsSaved)]
        ],
        button: { text: 'فتح البلاغ في المنصة', url: ticketUrl_(id) }
      }), 'بلاغ جديد ' + id, nocCc);
  }
}

function notifyReporter_(email, id, status, note) {
  if (status === 'resolved') return notifyResolved_(email, id, note);
  const done = status === 'closed';
  sendMail_(email, (done ? 'تم حل بلاغك ' : 'تحديث على بلاغك ') + id + ': ' + (STATUS_AR[status] || status),
    mailShell_({
      preheader: 'حالة بلاغك ' + id + ' الآن: ' + (STATUS_AR[status] || status),
      title: done ? 'تم حل بلاغك ✓' : 'تحديث على بلاغك',
      intro: done ? 'يسعدنا إبلاغك بأن الفريق الفني أنهى معالجة بلاغك. إن استمرت المشكلة يمكنك إرسال بلاغ جديد من المنصة.'
                  : 'قام الفريق الفني بتحديث حالة بلاغك.',
      steps: status,
      rows: [
        ['رقم البلاغ', '<b style="font-size:16px;color:#501e8c">' + esc_(id) + '</b>'],
        ['الحالة الحالية', badge_(status)],
        ['وقت التحديث', fmtDate_(new Date())]
      ].concat(note ? [['ملاحظة الفريق الفني', esc_(note)]] : []),
      button: { text: 'عرض تفاصيل البلاغ', url: ticketUrl_(id) }
    }), 'تحديث على بلاغك ' + id);
}

function notifyResolved_(email, id, note) {
  const days = Number(prop_('AUTOCLOSE_DAYS')) || 3;
  const yes = ticketUrl_(id) + '&fb=yes', no = ticketUrl_(id) + '&fb=no';
  const btn = (url, text, bg) => '<td align="center" style="padding:0 4px"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="' + bg + '" style="border-radius:6px">' +
    '<a href="' + url + '" target="_blank" style="display:inline-block;min-width:100px;padding:12px 10px;font-family:Tahoma,Arial,sans-serif;font-size:14px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:6px">' + text + '</a></td></tr></table></td>';
  sendMail_(email, 'تم حل بلاغك ' + id + ' — هل حُلّت مشكلتك؟',
    mailShell_({
      preheader: 'أنهى الفريق الفني معالجة بلاغك ' + id + '. أخبرنا: هل حُلّت مشكلتك؟',
      title: 'تم حل بلاغك ✓',
      intro: 'أنهى الفريق الفني معالجة بلاغك. نرجو تأكيد النتيجة بضغطة واحدة — إجابتك تساعدنا على قياس جودة الخدمة وتحسينها.',
      steps: 'resolved',
      rows: [
        ['رقم البلاغ', '<b style="font-size:16px;color:#501e8c">' + esc_(id) + '</b>'],
        ['الحالة الحالية', badge_('resolved')],
        ['وقت الحل', fmtDate_(new Date())]
      ].concat(note ? [['الإجراء المتخذ', esc_(note)]] : []),
      extra: '<p style="margin:24px 0 10px;text-align:center;font-size:17px;font-weight:bold;color:#3a1464;font-family:Tahoma,Arial,sans-serif">هل حُلّت مشكلتك؟</p>' +
        '<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:0 auto 8px"><tr>' +
        btn(yes, '✓ نعم، حُلّت', '#1a7a43') + btn(no, '✗ لا، ما زالت المشكلة', '#c62828') + '</tr></table>' +
        '<p style="margin:8px 0 0;text-align:center;font-size:12px;color:#6b5a80;font-family:Tahoma,Arial,sans-serif">عند اختيار «لا» يُعاد فتح البلاغ تلقائيًا بأولوية أعلى. وإن لم يصلنا رد خلال ' + days + ' أيام يُغلق البلاغ تلقائيًا.</p>'
    }), 'هل حُلّت مشكلتك؟ ' + id);
}

function notifyReopen_(id, user, building, issueType, note, assignee) {
  const noc = [prop_('NEW_TICKET_TO') || DEFAULT_NEW_TICKET_TO, prop_('NOTIFY_EMAIL')].filter(String).join(',');
  const nocCc = prop_('NEW_TICKET_CC') || DEFAULT_NEW_TICKET_CC;
  if (!noc) return;
  sendMail_(noc, '[NetPulse] أُعيد فتح البلاغ ' + id + ' — المشكلة لم تُحل',
    mailShell_({
      preheader: 'أفاد المستخدم بأن المشكلة في البلاغ ' + id + ' لم تُحل',
      title: 'أُعيد فتح بلاغ',
      intro: 'أفاد المُبلِّغ بأن المشكلة <b>لم تُحل</b> بعد إغلاقها، فأُعيد فتح البلاغ تلقائيًا ورُفعت أولويته.',
      steps: 'open',
      rows: [
        ['رقم البلاغ', '<b style="font-size:16px;color:#501e8c">' + esc_(id) + '</b>'],
        ['المُبلِّغ', esc_(user.name) + '<br><span style="color:#6b5a80" dir="ltr">' + esc_(user.email) + '</span>'],
        ['الموقع', esc_(building)], ['نوع المشكلة', esc_(issueType)],
        ['المسؤول السابق', esc_(assignee || '—')],
        ['تعليق المستخدم', esc_(note || '—')]
      ],
      button: { text: 'فتح البلاغ في المنصة', url: ticketUrl_(id) }
    }), 'أُعيد فتح البلاغ ' + id, nocCc);
}

function notifyAssignee_(email, name, by, row, c) {
  const id = row[c('TicketId')];
  sendMail_(email, '[NetPulse] أُسند إليك البلاغ ' + id + ' — ' + row[c('Building')],
    mailShell_({
      preheader: 'أُسند إليك البلاغ ' + id + ' بواسطة ' + by.name,
      title: 'أُسند إليك بلاغ',
      intro: 'مرحبًا ' + esc_(name) + '، أسند إليك ' + esc_(by.name) + ' البلاغ التالي للمتابعة.',
      steps: row[c('Status')],
      rows: [
        ['رقم البلاغ', '<b style="font-size:16px;color:#501e8c">' + esc_(id) + '</b>'],
        ['الأولوية', esc_(({ low: 'منخفضة', medium: 'متوسطة', high: 'عالية', critical: 'حرجة' })[row[c('Priority')]] || row[c('Priority')])],
        ['الموقع', esc_(row[c('Building')]) + (row[c('Spot')] ? ' — ' + esc_(row[c('Spot')]) : '')],
        ['نوع المشكلة', esc_(row[c('IssueType')])],
        ['المُبلِّغ', esc_(row[c('Name')]) + ' — <a href="tel:' + esc_(String(row[c('Mobile')]).replace(/^'/, '')) + '" dir="ltr" style="color:#0a6eaa;text-decoration:none">' + esc_(String(row[c('Mobile')]).replace(/^'/, '')) + '</a>'],
        ['الوصف', esc_(row[c('Description')] || '—')]
      ],
      button: { text: 'فتح البلاغ ومعالجته', url: ticketUrl_(id) }
    }), 'أُسند إليك البلاغ ' + id);
}

function notifyReply_(email, id, status, note) {
  sendMail_(email, 'رد جديد على بلاغك ' + id + ' — نبض الشبكة',
    mailShell_({
      preheader: 'رد من الفريق الفني على بلاغك ' + id,
      title: 'رد من الفريق الفني',
      intro: 'أضاف الفريق الفني ردًا على بلاغك:',
      steps: status,
      rows: [
        ['رقم البلاغ', '<b style="font-size:16px;color:#501e8c">' + esc_(id) + '</b>'],
        ['الحالة الحالية', badge_(status)],
        ['الرد', '<span style="color:#241436">' + esc_(note) + '</span>'],
        ['وقت الرد', fmtDate_(new Date())]
      ],
      button: { text: 'عرض البلاغ', url: ticketUrl_(id) }
    }), 'رد جديد على بلاغك ' + id);
}

/* ---------------- Weekly KPI report (every Sunday 07:00, Asia/Riyadh) ---------------- */

function weekStats_(from, to, tickets, feedback, tests, log) {
  const inR = d => d && new Date(d) >= from && new Date(d) < to;
  const created = tickets.filter(t => inR(t.CreatedAt));
  const resolved = tickets.filter(t => inR(t.ResolvedAt));
  const fb = feedback.filter(f => inR(f.Timestamp));
  const yes = fb.filter(f => f.Answer === 'yes').length, no = fb.filter(f => f.Answer === 'no').length;
  const autoClosed = log.filter(l => l.Action === 'auto-closed' && inR(l.Timestamp)).length;
  const reopenedIds = {}; log.filter(l => l.Action === 'reopened' && inR(l.Timestamp)).forEach(l => reopenedIds[l.TicketId] = 1);
  const fr = created.filter(t => t.FirstResponseAt).map(t => (new Date(t.FirstResponseAt) - new Date(t.CreatedAt)) / 60000);
  const rs = resolved.map(t => (new Date(t.ResolvedAt) - new Date(t.CreatedAt)) / 3600000);
  const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
  const count = (arr, k) => { const m = {}; arr.forEach(t => { const v = t[k] || '—'; m[v] = (m[v] || 0) + 1; }); return Object.keys(m).map(x => [x, m[x]]).sort((a, b) => b[1] - a[1]); };
  const wt = tests.filter(t => inR(t.Timestamp)).map(t => Number(t.DownloadMbps) || 0);
  const answered = yes + no, asked = answered + autoClosed;
  return {
    created: created.length, resolved: resolved.length,
    openAtEnd: tickets.filter(t => new Date(t.CreatedAt) < to && ['open', 'review', 'progress'].indexOf(t.Status) > -1).length,
    sat: answered ? Math.round(yes * 100 / answered) : null, answers: answered,
    respRate: asked ? Math.round(answered * 100 / asked) : null,
    firstResp: avg(fr), resolveH: avg(rs),
    reopened: Object.keys(reopenedIds).length,
    reopenPct: resolved.length ? Math.round(Object.keys(reopenedIds).length * 100 / resolved.length) : null,
    autoClosed: autoClosed,
    byBuilding: count(created, 'Building'), byIssue: count(created, 'IssueType'),
    reopenList: tickets.filter(t => reopenedIds[t.TicketId]),
    tests: wt.length, medianDown: wt.length ? Math.round(median_(wt) * 10) / 10 : null
  };
}

function sendWeeklyReport() {
  const tz = 'Asia/Riyadh';
  const end = new Date(Utilities.formatDate(new Date(), tz, "yyyy-MM-dd'T'00:00:00") + '+03:00');   // today 00:00 Riyadh
  const start = new Date(end.getTime() - 7 * 86400000), prevStart = new Date(start.getTime() - 7 * 86400000);
  const T = readAll_(SHEETS.TICKETS).filter(r => !isPositive_(r)), F = readAll_(SHEETS.FEEDBACK), S = readAll_(SHEETS.TESTS), L = readAll_(SHEETS.LOG);
  const w = weekStats_(start, end, T, F, S, L), p = weekStats_(prevStart, start, T, F, S, L);
  const tg = { sat: Number(prop_('TARGET_SAT')) || 85, resp: Number(prop_('TARGET_RESPONSE_MIN')) || 60,
               res: Number(prop_('TARGET_RESOLVE_HOURS')) || 24, reo: Number(prop_('TARGET_REOPEN_PCT')) || 10 };
  const d = x => Utilities.formatDate(x, tz, 'yyyy/MM/dd');
  const period = d(start) + ' — ' + d(new Date(end.getTime() - 1));
  const fmtMin = m => m === null ? '—' : (m < 60 ? Math.round(m) + ' دقيقة' : (m / 60).toFixed(1) + ' ساعة');
  const fmtH = h => h === null ? '—' : (h < 48 ? h.toFixed(1) + ' ساعة' : (h / 24).toFixed(1) + ' يوم');
  const pct = v => v === null ? '—' : v + '%';
  const delta = (a, b, goodUp, unit) => {
    if (a === null || b === null || a === b) return '<span style="color:#9a90aa">● ثابت</span>';
    const up = a > b, good = goodUp ? up : !up;
    return '<span style="color:' + (good ? '#1a7a43' : '#c62828') + '">' + (up ? '▲' : '▼') + ' ' + Math.abs(Math.round((a - b) * 10) / 10) + (unit || '') + '</span>';
  };
  const status = (ok) => ok === null ? '<span style="color:#9a90aa">لا بيانات</span>' :
    ok ? '<span style="background:#e7f6ee;color:#1a7a43;padding:2px 10px;border-radius:10px;font-weight:bold">محقق</span>'
       : '<span style="background:#fdecec;color:#c62828;padding:2px 10px;border-radius:10px;font-weight:bold">غير محقق</span>';
  const cell = 'padding:9px 10px;border-bottom:1px solid #eee8f5;font-size:13px;font-family:Tahoma,Arial,sans-serif';
  const th = 'padding:9px 10px;background:#f0ebf8;color:#501e8c;font-size:12px;font-weight:bold;font-family:Tahoma,Arial,sans-serif;text-align:right';
  const kpiRows = [
    ['نسبة رضا المستفيدين', pct(w.sat), tg.sat + '% فأكثر', delta(w.sat, p.sat, true, '%'), status(w.sat === null ? null : w.sat >= tg.sat)],
    ['متوسط زمن الاستجابة الأولى', fmtMin(w.firstResp), tg.resp + ' دقيقة أو أقل', delta(w.firstResp && Math.round(w.firstResp), p.firstResp && Math.round(p.firstResp), false, ' د'), status(w.firstResp === null ? null : w.firstResp <= tg.resp)],
    ['متوسط زمن الحل', fmtH(w.resolveH), tg.res + ' ساعة أو أقل', delta(w.resolveH && Math.round(w.resolveH * 10) / 10, p.resolveH && Math.round(p.resolveH * 10) / 10, false, ' س'), status(w.resolveH === null ? null : w.resolveH <= tg.res)],
    ['نسبة البلاغات المُعاد فتحها', pct(w.reopenPct), tg.reo + '% أو أقل', delta(w.reopenPct, p.reopenPct, false, '%'), status(w.reopenPct === null ? null : w.reopenPct <= tg.reo)],
    ['معدل الاستجابة لاستبيان الحل', pct(w.respRate), '—', delta(w.respRate, p.respRate, true, '%'), '—']
  ];
  const kpiTable = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #eee8f5;border-collapse:collapse;margin-top:6px">' +
    '<tr><th style="' + th + '">المؤشر</th><th style="' + th + '">القيمة</th><th style="' + th + '">المستهدف</th><th style="' + th + '">مقارنة بالأسبوع السابق</th><th style="' + th + '">الحالة</th></tr>' +
    kpiRows.map(r => '<tr>' + r.map((v, i) => '<td style="' + cell + (i === 1 ? ';font-weight:bold;color:#3a1464' : '') + '">' + v + '</td>').join('') + '</tr>').join('') + '</table>';
  const tile = (label, val, sub) => '<td width="25%" align="center" style="padding:12px 4px;background:#faf8fd;border:1px solid #eee8f5;font-family:Tahoma,Arial,sans-serif">' +
    '<div style="font-size:24px;font-weight:bold;color:#3a1464">' + val + '</div><div style="font-size:12px;color:#6b5a80">' + label + '</div>' +
    (sub ? '<div style="font-size:11px;margin-top:2px">' + sub + '</div>' : '') + '</td>';
  const tiles = '<table role="presentation" width="100%" cellpadding="0" cellspacing="6" style="margin:10px 0"><tr>' +
    tile('بلاغات جديدة', w.created, delta(w.created, p.created, false)) + tile('بلاغات محلولة', w.resolved, delta(w.resolved, p.resolved, true)) +
    tile('مفتوحة بنهاية الأسبوع', w.openAtEnd, '') + tile('أُغلقت تلقائيًا', w.autoClosed, '') + '</tr></table>';
  const maxB = w.byBuilding.length ? w.byBuilding[0][1] : 1;
  const bTable = w.byBuilding.length ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + w.byBuilding.slice(0, 6).map(r =>
    '<tr><td width="38%" style="' + cell + '">' + esc_(r[0]) + '</td><td style="' + cell + '"><div style="background:#501e8c;height:12px;border-radius:6px;width:' + Math.max(6, Math.round(r[1] * 100 / maxB)) + '%"></div></td>' +
    '<td width="70" style="' + cell + ';font-weight:bold">' + r[1] + ' <span style="color:#9a90aa;font-weight:normal">(' + Math.round(r[1] * 100 / (w.created || 1)) + '%)</span></td></tr>').join('') + '</table>'
    : '<p style="color:#9a90aa;font-size:13px">لا توجد بلاغات هذا الأسبوع.</p>';
  const iTable = w.byIssue.length ? '<p style="margin:6px 0 0;font-size:13px;line-height:2;font-family:Tahoma,Arial,sans-serif">' +
    w.byIssue.slice(0, 6).map(r => '<span style="display:inline-block;background:#e6f3fa;color:#0a5a8a;border-radius:12px;padding:2px 10px;margin:2px">' + esc_(r[0]) + ' · <b>' + r[1] + '</b></span>').join(' ') + '</p>' : '';
  const rTable = w.reopenList.length ? '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #eee8f5;border-collapse:collapse">' +
    '<tr><th style="' + th + '">رقم البلاغ</th><th style="' + th + '">المبنى</th><th style="' + th + '">نوع المشكلة</th><th style="' + th + '">مرات إعادة الفتح</th></tr>' +
    w.reopenList.map(t => '<tr><td style="' + cell + '"><a href="' + ticketUrl_(t.TicketId) + '" style="color:#0a6eaa">' + esc_(t.TicketId) + '</a></td><td style="' + cell + '">' + esc_(t.Building) + '</td><td style="' + cell + '">' + esc_(t.IssueType) + '</td><td style="' + cell + '">' + (Number(t.ReopenCount) || 1) + '</td></tr>').join('') + '</table>'
    : '<p style="color:#1a7a43;font-size:13px">لا توجد بلاغات أُعيد فتحها هذا الأسبوع ✓</p>';
  const h = (t) => '<h2 style="margin:22px 0 6px;font-size:16px;color:#3a1464;font-family:Tahoma,Arial,sans-serif;border-right:4px solid #1ba3d6;padding-right:8px">' + t + '</h2>';
  const html = mailShell_({
    preheader: 'التقرير الأسبوعي لنبض الشبكة ' + period + ' — الرضا ' + pct(w.sat) + ' · بلاغات ' + w.created,
    title: 'التقرير الأسبوعي لجودة الإنترنت',
    intro: 'ملخص أداء خدمة الإنترنت ومعالجة البلاغات للفترة <b dir="ltr">' + period + '</b>، مع مؤشرات الأداء مقابل المستهدفات لاستخدامها دليلًا في الخطة التشغيلية.',
    extra: tiles + h('مؤشرات الأداء الرئيسية (KPIs)') + kpiTable +
      h('أكثر المباني بلاغات') + bTable + iTable +
      h('البلاغات المُعاد فتحها') + rTable +
      h('جودة الاتصال من قياسات المستخدمين') +
      '<p style="font-size:13px;color:#3d2f52;font-family:Tahoma,Arial,sans-serif;line-height:1.9">عدد القياسات: <b>' + w.tests + '</b> · وسيط سرعة التحميل: <b dir="ltr">' + (w.medianDown === null ? '—' : w.medianDown + ' Mbps') + '</b> (الأسبوع السابق: <span dir="ltr">' + (p.medianDown === null ? '—' : p.medianDown + ' Mbps') + '</span>)</p>' +
      '<p style="margin-top:14px;font-size:12px;color:#6b5a80;font-family:Tahoma,Arial,sans-serif">📎 مرفق: سجل بلاغات الأسبوع (CSV). تُحفظ مؤشرات كل أسبوع تلقائيًا في تبويب <b>WeeklyKPIs</b> كسجل تراكمي للأدلة.</p>',
    button: { text: 'فتح لوحة الفريق الفني', url: appUrl_() ? appUrl_() + '#team' : '' }, extraFirst: true
  });
  // CSV attachment of the week's tickets
  const cols = ['TicketId', 'CreatedAt', 'Name', 'Email', 'Mobile', 'Department', 'Building', 'IssueType', 'Status', 'Priority', 'Assignee', 'FirstResponseAt', 'ResolvedAt', 'Feedback', 'ReopenCount', 'Description', 'Resolution'];
  const wk = T.filter(t => t.CreatedAt && new Date(t.CreatedAt) >= start && new Date(t.CreatedAt) < end);
  const csv = '﻿' + cols.join(',') + '\n' + wk.map(t => cols.map(c => '"' + String(t[c] instanceof Date ? Utilities.formatDate(t[c], tz, 'yyyy-MM-dd HH:mm') : (t[c] === undefined ? '' : t[c])).replace(/^'/, '').replace(/"/g, '""') + '"').join(',')).join('\n');
  const att = Utilities.newBlob(csv, 'text/csv', 'NetPulse-tickets-' + Utilities.formatDate(start, tz, 'yyyy-MM-dd') + '.csv');
  const to = prop_('REPORT_EMAILS') || 'm.elmahdy@sr.edu.sa';
  MailApp.sendEmail({ to: to, subject: '📊 التقرير الأسبوعي — نبض الشبكة (' + period + ')', name: 'نبض الشبكة — SRU NetPulse',
    htmlBody: html, inlineImages: brandBlobs_(), attachments: [att], body: 'التقرير الأسبوعي لنبض الشبكة ' + period });
  appendRow_(SHEETS.WEEKLY, { WeekStart: start, WeekEnd: new Date(end.getTime() - 1), NewTickets: w.created, Resolved: w.resolved, OpenAtEnd: w.openAtEnd,
    SatisfactionPct: w.sat === null ? '' : w.sat, ResponseRatePct: w.respRate === null ? '' : w.respRate, Answers: w.answers,
    AvgFirstResponseMin: w.firstResp === null ? '' : Math.round(w.firstResp), AvgResolveHours: w.resolveH === null ? '' : Math.round(w.resolveH * 10) / 10,
    Reopened: w.reopened, ReopenPct: w.reopenPct === null ? '' : w.reopenPct, AutoClosed: w.autoClosed,
    TopBuilding: w.byBuilding.length ? w.byBuilding[0][0] : '', TopIssue: w.byIssue.length ? w.byIssue[0][0] : '',
    SpeedTests: w.tests, MedianDownMbps: w.medianDown === null ? '' : w.medianDown, SentTo: to, SentAt: new Date() });
  return to;
}

function badge_(st) {
  const c = STATUS_STYLE[st] || STATUS_STYLE.closed;
  return '<span style="display:inline-block;background:' + c.bg + ';color:' + c.fg + ';font-weight:bold;font-size:13px;padding:3px 12px;border-radius:12px">' + (STATUS_AR[st] || st) + '</span>';
}

/** Progress tracker: مفتوح → قيد المراجعة → قيد المعالجة → تم الحل */
function steps_(st) {
  const order = ['open', 'review', 'progress', 'resolved'];
  const idx = st === 'closed' ? 3 : Math.max(0, order.indexOf(st));
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:18px 0 6px"><tr>' +
    order.map((k, i) => {
      const on = i <= idx;
      return '<td width="25%" align="center" style="padding:0 3px;font-family:Tahoma,Arial,sans-serif">' +
        '<div style="height:6px;border-radius:3px;background:' + (on ? '#501e8c' : '#e4dcef') + '"></div>' +
        '<div style="font-size:12px;padding-top:6px;color:' + (on ? '#501e8c' : '#9a90aa') + ';font-weight:' + (i === idx ? 'bold' : 'normal') + '">' + STATUS_AR[k] + '</div></td>';
    }).join('') + '</tr></table>';
}

function mailShell_(o) {
  const rows = (o.rows || []).map((r, i) =>
    '<tr><td width="120" valign="top" style="padding:10px 14px;background:' + (i % 2 ? '#ffffff' : '#faf8fd') + ';color:#6b5a80;font-size:13px;font-family:Tahoma,Arial,sans-serif;border-bottom:1px solid #eee8f5">' + r[0] + '</td>' +
    '<td valign="top" style="padding:10px 14px;background:' + (i % 2 ? '#ffffff' : '#faf8fd') + ';color:#241436;font-size:14px;line-height:1.7;font-family:Tahoma,Arial,sans-serif;border-bottom:1px solid #eee8f5">' + r[1] + '</td></tr>').join('');
  const btn = o.button && o.button.url ?
    '<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="margin:24px auto 8px"><tr><td align="center" bgcolor="#501e8c" style="border-radius:6px">' +
    '<a href="' + o.button.url + '" target="_blank" style="display:inline-block;padding:13px 36px;font-family:Tahoma,Arial,sans-serif;font-size:15px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:6px">' + o.button.text + ' ←</a></td></tr></table>' +
    '<div style="text-align:center;font-size:11px;color:#9a90aa;font-family:Tahoma,Arial,sans-serif">أو انسخ الرابط: <a href="' + o.button.url + '" style="color:#0a6eaa;word-break:break-all" dir="ltr">' + o.button.url + '</a></div>' : '';
  return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>' +
    '<body style="margin:0;padding:0;background:#f3eff9" dir="rtl">' +
    '<div style="display:none;max-height:0;overflow:hidden;opacity:0">' + esc_(o.preheader || '') + '</div>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f3eff9"><tr><td align="center" style="padding:24px 12px">' +
    '<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #e4dcef" dir="rtl">' +
    // brand bar: university (right) · ICTD (left)
    '<tr><td style="background:#ffffff;padding:14px 18px;border-bottom:1px solid #eee8f5">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
      '<td align="right" valign="middle" width="64%"><img src="cid:srulogo" width="240" alt="جامعة سليمان الراجحي" style="display:block;border:0;width:100%;max-width:240px;height:auto"></td>' +
      '<td align="left" valign="middle" width="36%"><img src="cid:ictdlogo" width="110" alt="الإدارة التنفيذية للاتصالات وتقنية المعلومات" style="display:block;border:0;width:100%;max-width:110px;height:auto;margin-right:auto"></td>' +
      '</tr></table></td></tr>' +
    // header
    '<tr><td bgcolor="#3a1464" style="background:#3a1464;padding:22px 26px" align="right">' +
      '<img src="cid:nplogo" width="210" alt="نبض الشبكة — SRU NetPulse" style="display:block;border:0;width:210px;height:auto"></td></tr>' +
    '<tr><td style="height:4px;background:#1ba3d6;font-size:0;line-height:0">&nbsp;</td></tr>' +
    // body
    '<tr><td style="padding:26px 28px 8px;font-family:Tahoma,Arial,sans-serif" align="right">' +
      '<h1 style="margin:0 0 10px;font-size:21px;color:#3a1464;font-family:Tahoma,Arial,sans-serif">' + o.title + '</h1>' +
      '<p style="margin:0;font-size:14px;line-height:1.9;color:#3d2f52">' + o.intro + '</p>' +
      (o.steps ? steps_(o.steps) : '') +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;border:1px solid #eee8f5;border-radius:8px;overflow:hidden">' + rows + '</table>' +
      (o.extraFirst ? (o.extra || '') + btn : btn + (o.extra || '')) +
      (o.note ? '<p style="margin:18px 0 0;padding:10px 14px;background:#e6f3fa;border-radius:6px;font-size:13px;color:#0a5a8a;line-height:1.8">💡 ' + o.note + '</p>' : '') +
    '</td></tr>' +
    // footer
    '<tr><td style="padding:22px 28px 24px;font-family:Tahoma,Arial,sans-serif;border-top:1px solid #eee8f5" align="right">' +
      '<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>' +
      '<td align="right" style="font-size:12px;color:#6b5a80;line-height:1.8;font-family:Tahoma,Arial,sans-serif">' +
        '<b style="color:#3a1464">جامعة سليمان الراجحي</b><br>الإدارة التنفيذية للاتصالات وتقنية المعلومات<br>مركز عمليات تقنية المعلومات (ITOC)</td>' +
      '<td align="left" valign="middle" width="110"><a href="https://ictsru.github.io/ITOC/#forms" target="_blank"><img src="cid:itoclogo" width="100" alt="ITOC" style="display:block;border:0;width:100px;height:auto"></a></td>' +
      '</tr></table>' +
      '<p style="margin:14px 0 0;font-size:11px;color:#9a90aa;font-family:Tahoma,Arial,sans-serif">هذه رسالة آلية من منصة نبض الشبكة — يرجى عدم الرد عليها. الإصدار ' + APP.VERSION + '</p>' +
    '</td></tr></table></td></tr></table></body></html>';
}

/* ---------------- Setup ---------------- */

function setup() {
  Object.keys(SHEETS).forEach(k => sheet_(SHEETS[k]));
  const team = sheet_(SHEETS.TEAM);
  if (team.getLastRow() < 2) {
    const t = [
      ['Dr. Nasser Abounar', 'الرئيس التنفيذي', 'ICTD', 'nabounar@sr.edu.sa', true, 1],
      ['Mohamed ElMahdy', 'مدير التشغيل', 'ITOC', 'm.elmahdy@sr.edu.sa', true, 2],
      ['Mohamed Nawaz', 'مدير الشبكات والأمن السيبراني', 'NOC', 'n.nawaz@sr.edu.sa', true, 3],
      ['Mohamed Omar', 'مدير مركز الدعم والخدمات الرقمية', 'DSSC', 'm.omar@sr.edu.sa', true, 4],
      ['Mohamed Saleh', 'مطور تطبيقات', 'AAU', 'm.saleh@sr.edu.sa', true, 5],
      ['Ammar Alrowedan', 'مسئول الدعم الفني - التعليم الألكتروني', 'DSSC', 'a.alrowedan@sr.edu.sa', true, 6],
      ['Nayed Alrashidi', 'مسئول الدعم الفني', 'DSSC', 'n.alrashidi@sr.edu.sa', true, 7],
      ['Abd Alazez Alawaji', 'مسئول الدعم الفني', 'DSSC', 'a.alawaji@sr.edu.sa', true, 8],
      ['Azzam Alaqeel', 'مسئول الدعم الفني - الصوتيات والمرئيات', 'DSSC', 'a.alaqeel@sr.edu.sa', true, 9],
      ['Asma Alolayan', 'مسئول الدعم الفني - شطر الطالبات', 'DSSC', 'a.alolayan@sr.edu.sa', true, 10],
      ['Shath Albusyli', 'مسئول الدعم الفني - شطر الطالبات', 'DSSC', 's.albusayli@sr.edu.sa', true, 11],
      ['Inshrah Almutairi', 'مسئول الدعم الفني - شطر الطالبات', 'DSSC', 'i.almutairi@sr.edu.sa', true, 12],
      ['عاطف النادي', 'مسئول الشبكات', 'NOC', 'a.elnadi@sr.edu.sa', true, 13],
      ['سراج', 'فني صوتيات ومرئيات', 'DSSC', '', true, 14]
    ];
    team.getRange(2, 1, t.length, 6).setValues(t);
  }
  const locs = sheet_(SHEETS.LOCS);
  if (locs.getLastRow() < 2) {
    // Seed buildings — EDIT this tab to match SRU's real buildings/zones.
    const seed = [
      ['مبنى 1', '', true, 1],
      ['مبنى 2', '', true, 2],
      ['مبنى 3', '', true, 3],
      ['مبنى 4', '', true, 4],
      ['شطر الطالبات', 'شطر الطالبات', true, 5],
      ['سكن الطلاب', '', true, 6],
      ['سكن الطالبات', '', true, 7]
    ];
    locs.getRange(2, 1, seed.length, 4).setValues(seed);
  }
  const p = PropertiesService.getScriptProperties();
  if (!p.getProperty('TICKET_SEQ')) p.setProperty('TICKET_SEQ', '1000');
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'autoCloseResolved')) {
    ScriptApp.newTrigger('autoCloseResolved').timeBased().everyDays(1).atHour(6).create();
  }
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'sendWeeklyReport')) {
    ScriptApp.newTrigger('sendWeeklyReport').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(7).create();
  }
  ss_().toast('SRU NetPulse: setup complete (v' + APP.VERSION + ')');
}

/* ---------------- Helpers ---------------- */

function ss_() {
  const id = prop_('SHEET_ID');
  return id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActive();
}

function sheet_(def) {
  const ss = ss_();
  let sh = ss.getSheetByName(def.name);
  if (!sh) {
    sh = ss.insertSheet(def.name);
    sh.getRange(1, 1, 1, def.headers.length).setValues([def.headers])
      .setFontWeight('bold').setBackground('#501e8c').setFontColor('#ffffff');
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
  } else {
    // Schema migration: append any header the current version expects but the sheet lacks.
    const have = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String);
    const missing = def.headers.filter(h => have.indexOf(h) === -1);
    if (missing.length) {
      sh.getRange(1, have.filter(Boolean).length + 1, 1, missing.length).setValues([missing])
        .setFontWeight('bold').setBackground('#501e8c').setFontColor('#ffffff');
    }
  }
  return sh;
}

function readAll_(def) {
  const sh = sheet_(def);
  const v = sh.getDataRange().getValues();
  if (v.length < 2) return [];
  const H = v[0];
  return v.slice(1).map(r => { const o = {}; H.forEach((h, i) => o[h] = r[i]); return o; });
}

function appendRow_(def, obj) {
  const sh = sheet_(def);
  const H = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
  sh.appendRow(H.map(h => obj[h] === undefined ? '' : obj[h]));
}

function publicTicket_(r) {
  return {
    id: r.TicketId, createdAt: iso_(r.CreatedAt), email: r.Email, name: r.Name, department: r.Department,
    building: r.Building, spot: r.Spot, issueType: r.IssueType, connection: r.Connection,
    occurredAt: iso_(r.OccurredAt), description: r.Description, status: r.Status, priority: r.Priority,
    assignee: r.Assignee, firstResponseAt: iso_(r.FirstResponseAt), resolvedAt: iso_(r.ResolvedAt),
    updatedAt: iso_(r.UpdatedAt), resolution: r.Resolution,
    mobile: String(r.Mobile || '').replace(/^'/, ''),
    feedback: r.Feedback || '', feedbackAt: iso_(r.FeedbackAt), reopenCount: Number(r.ReopenCount) || 0,
    test: r.DownloadMbps !== '' ? { download: Number(r.DownloadMbps), upload: Number(r.UploadMbps), ping: Number(r.PingMs) } : null,
    attachments: parseAttachments_(r.Attachments).map(a => ({ name: a.name, type: a.type, size: a.size, url: a.url, id: a.id }))
  };
}

/** Strip control chars, cap length, neutralise spreadsheet formula injection. */
function clean_(v, max) {
  let s = String(v === undefined || v === null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max || 200);
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return s;
}
function num_(v) { const n = Number(v); return isFinite(n) ? Math.round(n * 100) / 100 : ''; }
function iso_(d) { return d instanceof Date ? d.toISOString() : (d ? String(d) : ''); }
function median_(a) { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
function esc_(s) { return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function prop_(k) { return PropertiesService.getScriptProperties().getProperty(k); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
