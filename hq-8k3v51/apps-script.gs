/**
 * CLPPS Lead Tracker backend — paste this whole file into a new project at
 * script.google.com, then Deploy → New deployment → Web app →
 * Execute as: Me → Access: Anyone. Nothing needs to be edited.
 *
 * On its first use it automatically creates a spreadsheet named
 * "CLPPS Leads" in your Google Drive and stores everything there.
 */

/* ---- ONE-TIME INSTALL ----------------------------------------------------
   Fill in the values below, pick install in the toolbar, press Run, read the
   log. It saves them as Script Properties (where the code reads them from),
   checks the Sweep&Go token, schedules every job, runs the first sync and
   tells you the two things it cannot do itself: publish the new version and
   paste the webhook address into Sweep&Go.

   Blank values change nothing, so pasting a fresh copy of this file over
   the old one later is safe: what was saved stays saved. The copy of this
   file in the repository is always blank here. Never commit a filled one. */
var INSTALL = {
  SG_TOKEN:    '',   // Sweep&Go > Settings > Integrations > Open API: a NEW token
  SG_HOOK:     '',   // the secret word in the webhook address
  TRACKER_KEY: '',   // the tracker password everyone types once per phone
  NTFY_TOPIC:  '',   // the topic the phones already follow in the ntfy app
  MAIL_FROM:   '',   // the office mailbox, info@...
  MS_TENANT:   '',   // from Corey's Microsoft app registration (Directory ID)
  MS_CLIENT:   '',   // Application (client) ID
  MS_SECRET:   '',   // the client secret's Value
  PLACES_KEY:  '',   // optional: Google Places key, for the review count
  PLACE_ID:    ''    // optional: the business's Place ID
};
function install() {
  var L = function(t) { Logger.log(t); };
  var p = PropertiesService.getScriptProperties(), saved = [];
  Object.keys(INSTALL).forEach(function(k) {
    var v = String(INSTALL[k] == null ? '' : INSTALL[k]).trim();
    if (v && !/paste|here|xxx/i.test(v)) { p.setProperty(k, v); saved.push(k); }
  });
  L('1. Saved to Script Properties: ' + (saved.length ? saved.join(', ') : 'nothing new (blank lines keep what was already saved)'));
  if (!sgToken_()) { L('STOP: there is no Sweep&Go token. Put the new token in INSTALL.SG_TOKEN and run install again.'); return { ok:false, step:'token' }; }
  if (!sgHookWord_()) L('   Note: no SG_HOOK, so the Sweep&Go webhook will be refused until one is set.');
  if (/no-key-set/.test(pin_())) L('   Note: no TRACKER_KEY, so nobody can open the tracker until one is set.');
  var who;
  try { who = sgFetch_('/api/v2/welcome'); } catch (e) {
    // "Too Many Attempts" is Sweep&Go asking for a pause, not a bad token
    if (/\b429\b|too many/i.test(String(e && e.message))) { L('STOP: Sweep&Go is busy and asked us to slow down ("too many attempts"). Your token is FINE: do not make a new one. Step 1 above was saved. Nothing else needs doing for an ordinary code update; if this was a first-time set-up, wait an hour and run install once more.'); return { ok:false, step:'busy' }; }
    L('STOP: Sweep&Go did not accept the token: ' + e.message + '. Make a new token in Sweep&Go, put it in INSTALL.SG_TOKEN, run install again. Nothing was written.'); return { ok:false, step:'token', error: e.message }; }
  L('2. Sweep&Go accepts the token.');
  setupSweepAndGo();
  L('3. Jobs scheduled: the customer sync at 4am daily, the invoice pull right after it (and the mileage log back to last January, a hundred days a run), the Monday 7am push, the 9am daily emails, the hourly and 5pm lead nudges, the month in review on the 1st, the year in review each January. The FIRST sync starts by itself in about a minute and the invoice history a minute after that, each in its own window. In five minutes pick sgStatus and press Run to read the result.');
  try { setupBackupTrigger(); var tidied = tidySheet(); L('4. Backups: every Sunday night to the Drive folder "CLPPS Backups", one made now, and the sheet tidied: ' + tidied.removed + ' duplicate or stale rows folded away, ' + tidied.kept + ' kept.'); }
  catch (e) { L('4. Backup trigger scheduled; the first copy or tidy failed: ' + e.message); }
  if (placesKey_() && placeId_()) { try { setupReviews(); L('5. Reviews: refreshing every Monday.'); } catch (e) { L('5. Reviews not set up: ' + e.message); } }
  else L('5. Reviews: skipped (no PLACES_KEY / PLACE_ID). Optional.');
  if (msCfg_()) L('6. Office mailbox test: ' + testOfficeMail());
  else L('6. Office mailbox: not set up yet, so NO customer email goes out (follow-ups, welcome, price notices, the blast) - nothing is ever sent from a Gmail address. Fill in MS_TENANT, MS_CLIENT, MS_SECRET and MAIL_FROM when Corey has them, and run install again.');
  if (pushTopic_()) { try { UrlFetchApp.fetch('https://ntfy.sh/' + encodeURIComponent(pushTopic_()), { method:'post', contentType:'text/plain; charset=utf-8', payload:'The new tracker script is installed. New leads keep arriving here.', headers: { 'Title': 'CLPPS Lead Tracker', 'Tags': 'white_check_mark' }, muteHttpExceptions:true }); L('7. Push: a test went to the phones.'); } catch (e) { L('7. Push test failed: ' + e.message); } }
  else L('7. Push: no NTFY_TOPIC, so no phone pushes until one is set.');
  var url = ''; try { url = ScriptApp.getService().getUrl() || ''; } catch (e) {}
  L('');
  L('DONE HERE. Two things left, by hand:');
  L('  A. Publish: Deploy > Manage deployments > pencil on the existing deployment > Version: New version > Deploy. (Not "New deployment": that changes the address.)');
  L('  B. In Sweep&Go, Settings > Integrations > Open API, paste the webhook address and tick the client and subscription events:');
  L('     ' + (url || '(your /exec address)') + '?hook=' + (sgHookWord_() || '(SG_HOOK)'));
  L('Then open the tracker on your phone and type the password once.');
  return { ok:true, saved: saved, scheduled: true, webhook: url ? url + '?hook=' + sgHookWord_() : '' };
}
/* The tracker password. Run setupTrackerKey() once (pick it in the toolbar,
   press Run, read the key in the execution log) and type that key into the
   tracker on each phone. Until it has been run, the old built-in key still
   works so nothing breaks on the day the new code goes live. */
function pin_() {
  try { var k = PropertiesService.getScriptProperties().getProperty('TRACKER_KEY'); if (k) return k; } catch (e) {}
  return '\u0000no-key-set';   // nothing a browser can send: until TRACKER_KEY is set, nobody gets in
}
function setupTrackerKey() {
  var key = Utilities.getUuid().replace(/-/g, '').slice(0, 20);
  PropertiesService.getScriptProperties().setProperty('TRACKER_KEY', key);
  Logger.log('TRACKER PASSWORD (type this into the tracker on each phone, once): ' + key);
  return key;
}
/* Limits on what an anonymous post can do. The lead endpoint has to be open
   (the public quote form uses it), so it is kept small and slow instead. */
var MAX_POST_BYTES = 20000, MAX_LEADS_PER_MINUTE = 200;
function clip_(v, n) { v = v == null ? '' : String(v); return v.length > n ? v.slice(0, n) : v; }
/* The markers a public page may write: where they came from, their answer,
   the waived fee a deal carries, why a price was not shown, a referral. */
var PUBLIC_MARKERS = { SID:1, SRC:1, QA:1, IC:1, MR:1, RF:1, CAMP:1, AD:1, HH:1, TM:1, LB:1 };   // LB: a litter box exchange asked for on the site
function publicNotes_(notes) {
  var s = String(notes == null ? '' : notes), out = '', hit, re = /^\[([A-Z0-9]{1,6}):([^\]]*)\]\s*/;
  while ((hit = s.match(re))) { if (PUBLIC_MARKERS[hit[1]]) out += '[' + hit[1] + ':' + hit[2].slice(0, 80) + '] '; s = s.slice(hit[0].length); }
  // free text after the markers stays, but cannot smuggle a marker in further along
  return out + s.replace(/\[([A-Z0-9]{1,6}):/g, '($1:');
}
/* A price as the site writes it ("$85/mo, weekly service, 1 dog") has no
   need of a link, an address or a second line. */
function plainPrice_(p) {
  return String(p == null ? '' : p).replace(/[\r\n]+/g, ' ').replace(/https?:\/\/\S*/gi, '').replace(/\bwww\.\S*/gi, '').replace(/\S+\.(com|net|org|io|co|ru|cn|info|biz|xyz|top|link|app|site|shop)\b\S*/gi, '').replace(/[<>@]/g, '').slice(0, 260);   // long enough for a yard price with a litter box exchange in it
}
/* Automatic sign-up in Sweep&Go runs on a stranger's click, so it is capped:
   more than a handful in a day is not a good day, it is somebody's script. */
var AUTO_CREATE_PER_DAY = 6;
function autoCreateOk_() {
  try { var c = CacheService.getScriptCache(), k = 'ac_' + new Date().toISOString().slice(0, 10), n = parseInt(c.get(k) || '0', 10) + 1; c.put(k, String(n), 26 * 3600);
    if (n === AUTO_CREATE_PER_DAY + 1) { try { var tp = pushTopic_(); if (tp) UrlFetchApp.fetch('https://ntfy.sh/' + encodeURIComponent(tp), { method: 'post', contentType: 'text/plain; charset=utf-8', payload: 'More than ' + AUTO_CREATE_PER_DAY + ' automatic Sweep&Go sign-ups today. The rest wait for you on the tracker.', headers: { Title: 'Automatic sign-up paused for today' }, muteHttpExceptions: true }); } catch (e2) {} }
    return n <= AUTO_CREATE_PER_DAY; } catch (e) { return false; }
}
function floodGate_() {
  try {
    var cache = CacheService.getScriptCache(), k = 'rl_' + Math.floor(Date.now() / 60000);
    var n = parseInt(cache.get(k) || '0', 10) + 1;
    cache.put(k, String(n), 120);
    return n > MAX_LEADS_PER_MINUTE;
  } catch (e) { return false; }
}

var HEADERS = ['id','created','type','name','phone','email','address','zip','service',
               'dogs','yard','deodorize','hero','price','manual','honored','notes',
               'status','crmnotes','updated'];

function sheet_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SHEET_ID');
  var ss;
  if (id) {
    try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; }
  }
  if (!ss) {
    ss = SpreadsheetApp.create('CLPPS Leads');
    props.setProperty('SHEET_ID', ss.getId());
  }
  var sh = ss.getSheets()[0];
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    // Belt and braces alongside safeCell_: tell the sheet the whole thing is
    // text, so nothing that lands in it is ever read as a formula.
    try { sh.getRange(1, 1, sh.getMaxRows(), HEADERS.length).setNumberFormat('@'); } catch (e) {}
  }
  return sh;
}

/* Customer-facing emails (follow-ups, welcome, price notices, the blast)
   go out through this, and ONLY as the office mailbox,
   info@clpropetservices.com, through Microsoft 365. Nothing to a customer
   is ever sent from a Gmail address. Four Script Properties turn it on:
     MS_TENANT  the Directory (tenant) ID of the app registration
     MS_CLIENT  its Application (client) ID
     MS_SECRET  a client secret (note the expiry; make a new one before it)
     MAIL_FROM  info@clpropetservices.com
   The app needs the Microsoft Graph application permission Mail.Send
   with admin consent. Until those are set, every customer email simply
   does not go: the switches stay quiet, the buttons say why. The office's
   own lead alerts are separate and unaffected. Run testOfficeMail from
   the editor to check the Microsoft path. */
var MS_LOGIN = 'https://login.microsoftonline.com/';
var MS_DAILY_LIMIT = 10000;   // Exchange Online's recipients-a-day limit for one mailbox
var MS_GRAPH = 'https://graph.microsoft.com/v1.0/';
function msCfg_() {
  try {
    var p = PropertiesService.getScriptProperties(), c = { tenant: p.getProperty('MS_TENANT') || '', client: p.getProperty('MS_CLIENT') || '', secret: p.getProperty('MS_SECRET') || '', from: p.getProperty('MAIL_FROM') || '' };
    return c.tenant && c.client && c.secret && /@/.test(c.from) ? c : null;
  } catch (e) { return null; }
}
function msToken_(c) {
  var cache = null; try { cache = CacheService.getScriptCache(); var hit = cache.get('ms_token'); if (hit) return hit; } catch (e) {}
  var r = UrlFetchApp.fetch(MS_LOGIN + encodeURIComponent(c.tenant) + '/oauth2/v2.0/token', {
    method: 'post', muteHttpExceptions: true,
    payload: { client_id: c.client, client_secret: c.secret, scope: 'https://graph.microsoft.com/.default', grant_type: 'client_credentials' }
  });
  if (r.getResponseCode() !== 200) throw new Error('Microsoft sign-in failed: ' + String(r.getContentText()).slice(0, 200));
  var tok = JSON.parse(r.getContentText()).access_token;
  if (!tok) throw new Error('Microsoft sign-in returned no token');
  try { cache.put('ms_token', tok, 3000); } catch (e) {}
  return tok;
}
/* Send as the office mailbox through Microsoft Graph. Returns true when
   Microsoft took it (202), throws otherwise so the caller can fall back. */
function msSend_(c, o) {
  var msg = {
    message: {
      subject: String(o.subject || ''),
      body: o.html ? { contentType: 'HTML', content: String(o.html) } : { contentType: 'Text', content: String(o.body || '') },
      toRecipients: String(o.to).split(',').map(function(a) { return { emailAddress: { address: a.trim() } }; }).filter(function(x) { return x.emailAddress.address; }),
      replyTo: [{ emailAddress: { address: o.replyTo || c.from, name: o.name || 'CL Professional Pet Services' } }]
    },
    saveToSentItems: true
  };
  if (o.attachments && o.attachments.length) msg.message.attachments = o.attachments.map(function(a) { var x = { '@odata.type': '#microsoft.graph.fileAttachment', name: a.name, contentType: a.type || 'text/plain', contentBytes: a.b64 ? a.b64 : a.bytes ? Utilities.base64Encode(a.bytes) : Utilities.base64Encode(a.content, Utilities.Charset.UTF_8) };
    // a picture shown inside a designed email: the HTML points at it as cid:<name>
    if (a.cid) { x.isInline = true; x.contentId = a.cid; }
    return x; });
  var r = UrlFetchApp.fetch(MS_GRAPH + 'users/' + encodeURIComponent(c.from) + '/sendMail', {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + msToken_(c) }, payload: JSON.stringify(msg)
  });
  var code = r.getResponseCode();
  if (code === 401) { try { CacheService.getScriptCache().remove('ms_token'); } catch (e) {} }
  if (code < 200 || code >= 300) throw new Error('Microsoft would not send (' + code + '): ' + String(r.getContentText()).slice(0, 200));
  return true;
}
/* Mail to the office itself (reports, alerts): the office mailbox when it
   is connected, else the Google account. Never to a customer. */
function sendOfficeMail_(o) {
  var c = msCfg_();
  if (c) { try { msSend_(c, o); return 'microsoft'; } catch (e) { try { Logger.log('Office report fell back to Google: ' + e.message); } catch (e2) {} } }
  var opts = { to: o.to, subject: o.subject, body: o.body, name: 'CLPPS Lead Tracker' };
  if (o.attachments && o.attachments.length) opts.attachments = o.attachments.map(function(a) { return Utilities.newBlob(a.content, a.type || 'text/plain', a.name); });
  MailApp.sendEmail(opts);
  return 'google';
}
var NO_OFFICE_MAIL = 'office mailbox not set up';
function officeMailReady_() { return !!msCfg_(); }
function sendCustomerMail_(o) {
  var c = msCfg_();
  if (!c) throw new Error(NO_OFFICE_MAIL);
  msSend_(c, o);   // throws if Microsoft will not take it: the caller records it, nothing else is tried
  return 'microsoft';
}
/* Run this from the editor after setting the four properties: it sends
   one test email from the office mailbox to the office mailbox and logs
   which way it went. */
function testOfficeMail() {
  var c = msCfg_();
  if (!c) { Logger.log('Not set up: MS_TENANT, MS_CLIENT, MS_SECRET and MAIL_FROM all need to be in Script Properties.'); return 'not configured'; }
  try {
    msSend_(c, { to: c.from, subject: 'Tracker test: this came from the office mailbox', body: 'If you are reading this in Outlook, the tracker can send as ' + c.from + '. A copy is in Sent, and replies to customer emails will land here.\n\nSent ' + new Date().toString() });
    Logger.log('Sent from ' + c.from + ' through Microsoft. Check the Outlook inbox and Sent folder.');
    return 'ok';
  } catch (e) { Logger.log(e.message); return e.message; }
}
var NOTIFY_TO = 'clpropetservices@gmail.com';
var NOTIFY_CC = 'info@clpropetservices.com';

/* ============================================================
   PHONE NOTIFICATIONS.

   A real notification from an app on your phone, the moment a lead
   lands - not an email you have to go and look at.

   Pick ONE and fill it in. Both are set up on the phone, not here.

   ntfy  - free, no account, open source. Install "ntfy" from the App
           Store or Play Store, tap +, and subscribe to a topic. The
           topic name IS the password, so use the long random one below
           and do not share it - anybody who knows it can read your
           notifications. Then paste the same topic here.

   Pushover - $5 once per phone, more polished, has a proper account.
           Install Pushover, register, and it shows you a user key.
           Create an application on pushover.net for the API token.

   Leave both blank and nothing is sent; the emails carry on as normal.
   ============================================================ */
/* Push notifications go through ntfy.sh, which is free and needs no account:
   the phone's ntfy app subscribes to a topic name, and anything posted to
   that name arrives as a notification. The topic name is the only secret -
   whoever knows it can read the leads - so it lives in a script property,
   never in this file. Run setupPush() once: it makes a random topic, stores
   it and prints it in the execution log; type that into the ntfy app on
   each phone. */
var PUSH_NTFY_TOPIC    = '';   // left blank on purpose: see setupPush()
function pushTopic_() {
  try { var t = PropertiesService.getScriptProperties().getProperty('NTFY_TOPIC'); if (t) return t; } catch (e) {}
  return PUSH_NTFY_TOPIC;
}
function setupPush() {
  var topic = 'clpps-' + Utilities.getUuid().replace(/-/g, '').slice(0, 16);
  PropertiesService.getScriptProperties().setProperty('NTFY_TOPIC', topic);
  Logger.log('PUSH TOPIC (subscribe to this in the ntfy app on each phone): ' + topic);
  try {
    UrlFetchApp.fetch('https://ntfy.sh/' + encodeURIComponent(topic), { method: 'post', contentType: 'text/plain; charset=utf-8',
      payload: 'Push is on. New leads will arrive here, with one tap to the tracker.', headers: { 'Title': 'CLPPS Lead Tracker', 'Tags': 'white_check_mark' }, muteHttpExceptions: true });
  } catch (e) {}
  return topic;
}
var PUSH_OVER_USER     = '';   // Pushover user key
var PUSH_OVER_TOKEN    = '';   // Pushover application token
var PUSH_TRACKER_URL   = 'https://www.clpropetservices.com/hq-8k3v51/';

/* One line for the lock screen. It has to be readable without opening
   anything, because that is the whole point of a notification. */
function pushTitle_(l) {
  var t = String(l.type || ''), who = l.name || 'Someone';
  var price = l.price ? String(l.price).split(',')[0] : '';
  if (t === 'ACTIVATE')   return '\ud83d\udd25 ' + who + ' wants to start' + (price ? ' \u2014 ' + price : '');
  if (t === 'ENQUIRY')    return '\ud83d\udcdd ' + who + ' asked for a quote' + (price ? ' \u2014 ' + price : '');
  if (t === 'DECLINED')   return '\ud83d\udc4e ' + who + ' said no' + (price ? ' to ' + price : '');
  if (t === 'COMMERCIAL') return '\ud83c\udfe2 Commercial enquiry: ' + who;
  if (t === 'WAITLIST')   return '\ud83d\udccd Out of area: ' + who;
  if (t === 'AUTH')       return '\u2705 ' + who + ' authorized their quote';
  return '\ud83d\udc3e New lead: ' + who;
}
function pushBody_(l) {
  var bits = [];
  if (l.phone) bits.push(l.phone);
  if (l.zip) bits.push(l.zip);
  if (l.dogs) bits.push(l.dogs + (String(l.dogs) === '1' ? ' dog' : ' dogs'));
  if (l.service) bits.push(l.service);
  return bits.join(' \u00b7 ') || 'Open the tracker for the details.';
}

/* Never let a notification problem stop a lead being saved. Every call is
   muted and wrapped - if the phone service is down, the row is still in
   the sheet and the email still goes. */
function pushLead_(l) {
  var t = String(l.type || '');
  if (t === 'VIEW' || t === 'QVIEW' || t === 'OUTAREA' || t === 'CONFIG' ||
      t === 'SPEND' || l.silent) return;
  var title = pushTitle_(l), body = pushBody_(l);
  // an activation is worth waking somebody up for; a refusal is not
  var urgent = (t === 'ACTIVATE' || t === 'AUTH');

  var topic = pushTopic_();
  if (topic) {
    try {
      UrlFetchApp.fetch('https://ntfy.sh/' + encodeURIComponent(topic), {
        method: 'post',
        contentType: 'text/plain; charset=utf-8',
        payload: body,
        headers: {
          'Title': title,
          'Priority': urgent ? 'high' : 'default',
          'Tags': urgent ? 'fire' : 'paw_prints',
          'Click': PUSH_TRACKER_URL
        },
        muteHttpExceptions: true
      });
    } catch (e) {}
  }

  if (PUSH_OVER_USER && PUSH_OVER_TOKEN) {
    try {
      UrlFetchApp.fetch('https://api.pushover.net/1/messages.json', {
        method: 'post',
        payload: {
          token: PUSH_OVER_TOKEN, user: PUSH_OVER_USER,
          title: title, message: body,
          url: PUSH_TRACKER_URL, url_title: 'Open the lead tracker',
          priority: urgent ? '1' : '0'
        },
        muteHttpExceptions: true
      });
    } catch (e) {}
  }
}

/* Corey, 23 Dec 2026: "he gets multiple emails; the Gmail email need to only
   get emails when someone first signs up and when they want to start and
   that's it. Not from my personal." Every lead was reaching that inbox
   twice: once from the website's form, and once from here, sent by the
   Google account this script runs under. This copy is the one switched
   off. The website's own email for a quote request and for a start is the
   one email each; the phones still get their push. */
var LEAD_EMAILS = false;
/* The office's email for a new lead, sent from here (30 Dec 2026). It used
   to be sent by FormSubmit from the customer's own browser, apart from the
   tracker save, and three of ten in two days never arrived: the Facebook
   in-app browser blocks it, or the page closes first, and nothing retried.
   Now the script that saves the lead sends the email, from the office
   mailbox, to both inboxes, and tells the website it has, so the website
   sends none of its own. Corey's rule stands: one email for a quote request
   and one when they want to start, and nothing else. Returns true when an
   email went. */
function notifyLead_(l) {
  var t = String(l.type || '');
  if (!LEAD_EMAILS && t !== 'ENQUIRY' && t !== 'ACTIVATE') return false;
  // only the quote form asks for this email (mail: 1). The gift page, the litter box page and the other forms still send their own, and would double it.
  if (!LEAD_EMAILS && !l.mail) return false;
  if (/\[TM:1\]/.test(String(l.crmnotes || ''))) return false;   // a test from a team phone
  // Analytics pings, no email. OUTAREA fires every time somebody types a ZIP
  // we do not cover, so mailing it would bury the real leads.
  if (t === 'VIEW' || t === 'QVIEW' || t === 'OUTAREA') return false;
  // A re-write of a row we have already been told about: somebody changing
  // their answers before accepting, or an edit saved in the tracker. The row
  // still has to be written so the sheet stays current, but mailing it again
  // means one undecided customer fills the inbox on their own.
  if (l.silent) return false;
  // Belt and braces: whatever asked for this email, the same lead's same
  // kind of email goes out at most once every six hours. A customer who
  // reloads the quote page four times is one lead, not four.
  try {
    var cache = CacheService.getScriptCache(), nk = 'ntf_' + String(l.id || '') + '_' + t;
    if (l.id && cache.get(nk)) return false;
    if (l.id) cache.put(nk, '1', 6 * 3600);
    // and never more than sixty lead emails in an hour, whoever is posting:
    // past that it is a flood, and the daily mail quota is what keeps the
    // real ones arriving
    var hk = 'ntf_h' + Math.floor(Date.now() / 3600000), hn = parseInt(cache.get(hk) || '0', 10) + 1;
    cache.put(hk, String(hn), 7200);
    if (hn > 60) return false;
  } catch (e) {}
  var subject, intro;
  if (t === 'AUTH') {
    subject = '\u2705 QUOTE AUTHORIZED: ' + (l.name || 'Customer') + (l.price ? ' at ' + l.price : '');
    intro = 'This customer AUTHORIZED their emailed quote and accepted the Terms of Service. Add them in Sweep&Go and send their start date!';
  } else if (t === 'COMMERCIAL') {
    subject = '\ud83c\udfe2 NEW COMMERCIAL LEAD: ' + (l.name || '');
    intro = 'New commercial inquiry from the website. No pricing quoted; call back personally.';
  } else if (t === 'WAITLIST') {
    subject = '\ud83d\udccd OUT OF AREA: ' + (l.name || '') + ' wants service in ' + (l.address || l.zip || '');
    intro = 'Somebody outside our routes asked us to come to them. They were promised a personal call back, ' +
            'so ring them even if the answer is not yet. Their ZIP and what they told us is below.';
  } else if (t === 'ACTIVATE') {
    subject = '\u2705 ACTIVATE SERVICE: ' + (l.name || '') + (l.price ? ' at ' + String(l.price).split(',')[0] : '');
    intro = 'This lead activated through the website quote wizard and accepted the Terms of Service.';
  } else if (t === 'ENQUIRY') {
    subject = '\ud83d\udcdd NEW QUOTE REQUEST: ' + (l.name || '') + (l.price ? ' at ' + String(l.price).split(',')[0] : '');
    intro = 'Somebody filled in the quote form and has just been shown this price. They have NOT answered yet - ' +
            'a second email follows if they accept or decline. Their details are real either way, so this is worth ' +
            'a call even if nothing else arrives.';
  } else if (t === 'DECLINED') {
    subject = '\ud83d\udc4e SAID NO: ' + (l.name || '') + (l.price ? ' to ' + String(l.price).split(',')[0] : '');
    intro = 'They saw the price and turned it down. The reason they gave is in the notes below. Their quote is held ' +
            'for 6 months, and the tracker will offer to email them a follow-up tomorrow.';
  } else {
    subject = '\ud83d\udc3e NEW LEAD: ' + (l.name || '') + (l.price ? ' - ' + String(l.price).split(',')[0] : '');
    intro = 'New lead captured.';
  }
  var lines = [intro, ''];
  var fields = [['Name','name'],['Phone','phone'],['Email','email'],['Address','address'],['ZIP','zip'],
                ['Service','service'],['Dogs','dogs'],['Yard','yard'],['Deodorize','deodorize'],
                ['Hero discount','hero'],['Price','price'],['Manual review','manual'],
                ['Quote honored until','honored'],['Customer notes','notes']];
  fields.forEach(function(f){ if (l[f[1]]) lines.push(f[0] + ': ' + l[f[1]]); });
  // where they came from, so the inbox alone says whether the ads are working
  var srcM = String(l.crmnotes || '').match(/\[SRC:([^\]]*)\]/);
  if (srcM && srcM[1]) lines.push('How they found us: ' + srcM[1]);
  lines.push('');
  lines.push('Lead tracker: https://www.clpropetservices.com/hq-8k3v51/');
  // The email goes out from the account the script runs under, which is a
  // personal Gmail. The sender NAME is ours to set, so the inbox reads
  // "CLPPS Lead Tracker" rather than somebody's address, and Reply goes to
  // the customer.
  var to = NOTIFY_CC + (NOTIFY_TO && NOTIFY_TO !== NOTIFY_CC ? ',' + NOTIFY_TO : '');
  var mail = { to: to, subject: subject, body: lines.join('\n'), name: (l.name ? String(l.name) + ' via ' : '') + 'CLPPS website' };
  if (l.email && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(String(l.email))) mail.replyTo = String(l.email);
  sendOfficeMail_(mail);
  return true;
}

/* The newest row the sheet holds for an id, as an object, or null. Newest
   by created; on a tie the row lower down the sheet (appended later). */
function latestRow_(sh, id) {
  if (!id) return null;
  var rows = sh.getDataRange().getValues();
  var iId = HEADERS.indexOf('id'), iC = HEADERS.indexOf('created');
  var best = null, bestKey = '';
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][iId]) !== String(id)) continue;
    var key = String(rows[i][iC] || '');
    if (!best || key >= bestKey) { best = rows[i]; bestKey = key; }
  }
  if (!best) return null;
  var o = {};
  for (var j = 0; j < HEADERS.length; j++) o[HEADERS[j]] = best[j];
  return o;
}

/* The notes column carries markers like [FU:date] [ATT:2@date] and then free
   text. Some the SITE owns and rewrites every time (where they came from,
   their answer); the rest the OFFICE wrote (follow-up date, attempts, close
   date, notes) and a fresh row from the site must not lose them. */
function mergeNotes_(fresh, old) {
  fresh = String(fresh || ''); old = String(old || '');
  if (!old) return fresh;
  var SITE = { SID:1, SRC:1, QA:1, IC:1, MR:1, TM:1 };
  var re = /^\[([A-Z0-9]+):([^\]]*)\]\s*/;
  var parse = function(s){ var ms = [], hit; while ((hit = s.match(re))) { ms.push([hit[1], hit[2]]); s = s.slice(hit[0].length); } return { markers: ms, text: s }; };
  var f = parse(fresh), o = parse(old);
  var have = {}; f.markers.forEach(function(m){ have[m[0]] = 1; });
  var carried = o.markers.filter(function(m){ return !SITE[m[0]] && !have[m[0]]; });
  var text = f.text && o.text && f.text !== o.text ? f.text + ' | ' + o.text : (f.text || o.text || '');
  return f.markers.concat(carried).map(function(m){ return '[' + m[0] + ':' + m[1] + '] '; }).join('') + text;
}

/* Google Sheets treats a cell starting with =, +, - or @ as a FORMULA.
   A customer typing their number as +16365550143 - which phones offer as
   the standard international format - made Sheets try to evaluate it and
   store #ERROR! instead. The number was simply gone, on a live lead, and
   nothing anywhere said so.

   A leading apostrophe forces Sheets to treat the cell as text. It is not
   part of the value: getValues() reads it back without, so the tracker and
   the CSV see exactly what the customer typed. */
function safeCell_(v) {
  var s = v == null ? '' : String(v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

/* OPTIONAL, run by hand once. safeCell_ protects every lead from here on,
   but the sheet that already exists was created before any of this and is
   still on default formatting. Open the script editor, pick this function
   from the drop-down and press Run, and the whole sheet is set to plain
   text - after which even a cell written by hand cannot turn into a
   formula. It changes no data, only formatting. Nothing breaks if it is
   never run; it just means the apostrophe is doing all the work. */
function fixSheetFormatting() {
  var sh = sheet_();
  sh.getRange(1, 1, sh.getMaxRows(), HEADERS.length).setNumberFormat('@');
  var broken = [], data = sh.getDataRange().getValues();
  for (var r = 1; r < data.length; r++) {
    for (var c = 0; c < HEADERS.length; c++) {
      if (/^#(ERROR|REF|VALUE|NAME|N\/A|DIV\/0|NUM|NULL)/i.test(String(data[r][c]))) {
        broken.push('row ' + (r + 1) + ', ' + HEADERS[c]);
      }
    }
  }
  // Deliberately NOT cleared. A blank looks like "they never gave us one";
  // #ERROR! is at least honest, and the tracker now explains it.
  Logger.log(broken.length
    ? 'Sheet set to text. Still damaged from before: ' + broken.join('; ')
    : 'Sheet set to text. No damaged cells found.');
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ============================================================
   THE GOOGLE RATING ON THE WEBSITE.

   Every page shows "5.0 · N reviews". That used to be typed into sixteen
   files and drifted from the real number. Now the pages ask here, and this
   returns whatever is in the two CONFIG rows review_rating / review_count.

   Those rows are set either by hand in the tracker (Reviews → ⚙ Link), or
   automatically by refreshReviews() below if a Google Places key is
   pasted in. The key is never sent to the website - only the numbers are.
   The response is cached for an hour so a busy day on the site is not a
   busy day on the spreadsheet.
   ============================================================ */
var PLACES_API_KEY = '';   // Google Cloud → APIs → Places API (New or Legacy). Restrict it to the Places API only.
var PLACE_ID       = '';   // the business's Place ID: https://developers.google.com/maps/documentation/places/web-service/place-id

/* For the quote page: the days we already serve each ZIP, from the route.
   Nothing about anyone: only ZIPs with three or more customers, only days
   with two or more, no counts. Cached for six hours. */
function publicDays_() {
  var cache = CacheService.getScriptCache(), hit = null;
  try { hit = cache.get('public_days'); } catch (e) {}
  if (hit) return JSON.parse(hit);
  var rows = sheet_().getDataRange().getValues(), H = {}; HEADERS.forEach(function(h, i) { H[h] = i; });
  var latest = {}, NOT = { VIEW:1, QVIEW:1, OUTAREA:1, WAITLIST:1, AUTH:1, SPEND:1, CONFIG:1 };
  for (var i = 1; i < rows.length; i++) { var t = String(rows[i][H.type] || ''); if (NOT[t]) continue; var id = String(rows[i][H.id]), key = String(rows[i][H.created] || ''); if (!latest[id] || key >= latest[id].key) latest[id] = { key: key, r: rows[i] }; }
  var byZip = {}, payingD = {}; try { payingD = sgLastInvoices_(); } catch (e0) {}
  Object.keys(latest).forEach(function(id) {
    var r = latest[id].r, notes = String(r[H.crmnotes] || '');
    if (String(r[H.status] || '') !== 'closed' || !/\[SGID:/.test(notes) || /\[(CM:1|TM:1)\]/.test(notes) || sgOutOfCount_(notes, r[H.name], payingD)) return;
    var zip = String(r[H.zip] || '').slice(0, 5), days = ((notes.match(/\[DAY:([^\]]*)\]/) || [])[1] || '').split(',').filter(Boolean);
    if (!/^\d{5}$/.test(zip) || !days.length) return;
    var z = byZip[zip] || (byZip[zip] = { n: 0, days: {} }); z.n++;
    days.forEach(function(d) { z.days[d] = (z.days[d] || 0) + 1; });
  });
  var out = { ok:true, zips: {} }, order = ['mon','tue','wed','thu','fri','sat','sun'];
  Object.keys(byZip).forEach(function(zip) {
    var z = byZip[zip]; if (z.n < 3) return;
    var days = order.filter(function(d) { return (z.days[d] || 0) >= 2; }).sort(function(a, b) { return z.days[b] - z.days[a]; });
    if (days.length) out.zips[zip] = days.slice(0, 3);
  });
  try { cache.put('public_days', JSON.stringify(out), 21600); } catch (e2) {}
  return out;
}
function publicStats_() {
  var cache = CacheService.getScriptCache();
  var hit = cache.get('public_stats');
  if (hit) return JSON.parse(hit);
  var rows = sheet_().getDataRange().getValues();
  var iType = HEADERS.indexOf('type'), iName = HEADERS.indexOf('name'), iNotes = HEADERS.indexOf('notes'), iCreated = HEADERS.indexOf('created');
  var best = {};
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][iType]) !== 'CONFIG') continue;
    var n = String(rows[i][iName] || '');
    if (n !== 'review_rating' && n !== 'review_count' && n !== 'deo_season') continue;
    var when = String(rows[i][iCreated] || '');
    if (!best[n] || when > best[n].when) best[n] = { when: when, value: String(rows[i][iNotes] == null ? '' : rows[i][iNotes]) };
  }
  var rating = best.review_rating ? parseFloat(best.review_rating.value) : NaN;
  var count  = best.review_count  ? parseInt(best.review_count.value, 10) : NaN;
  // Always ok: the deodorize season switch rides along even when the review
  // figures were never set, and the site checks each field for itself.
  var deo = best.deo_season ? String(best.deo_season.value).toLowerCase() : '';
  var out = { ok: true,
              rating: (rating >= 1 && rating <= 5 && count >= 1) ? Math.round(rating * 10) / 10 : null,
              count: (rating >= 1 && rating <= 5 && count >= 1) ? count : null,
              deo: (deo === 'on' || deo === 'off') ? deo : '',
              updated: (best.review_count || {}).when || '' };
  cache.put('public_stats', JSON.stringify(out), 3600);
  return out;
}

/* OPTIONAL. Reads the live rating and count from Google and stores them.
   To turn on: fill in PLACES_API_KEY and PLACE_ID above, then in the left
   sidebar click Triggers (clock icon) → Add Trigger → refreshReviews →
   time-driven → day timer → pick an hour → Save. A Place Details call with
   only these two fields is in Google's free monthly allowance many times
   over at once a day. Leave the key blank and nothing is fetched; the
   numbers come from the tracker instead. */
/* The Places key and the Place ID live in Script Properties (PLACES_KEY,
   PLACE_ID); the two variables above are only a fallback. Run
   setupReviews() once and the count refreshes every Monday on its own. */
function placesKey_() { try { return PropertiesService.getScriptProperties().getProperty('PLACES_KEY') || PLACES_API_KEY; } catch (e) { return PLACES_API_KEY; } }
function placeId_() { try { return PropertiesService.getScriptProperties().getProperty('PLACE_ID') || PLACE_ID; } catch (e) { return PLACE_ID; } }
function setupReviews() {
  if (!placesKey_() || !placeId_()) throw new Error('Add PLACES_KEY and PLACE_ID under Project Settings > Script Properties first');
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'refreshReviews') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('refreshReviews').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(6).create();
  refreshReviews();
}
function refreshReviews() {
  if (!placesKey_() || !placeId_()) { Logger.log('No Places key or Place ID set; nothing fetched.'); return; }
  var url = 'https://maps.googleapis.com/maps/api/place/details/json?place_id=' + encodeURIComponent(placeId_()) +
            '&fields=rating,user_ratings_total&key=' + encodeURIComponent(placesKey_());
  var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  var d = JSON.parse(res.getContentText() || '{}');
  var r = d && d.result;
  if (!r || !(r.rating >= 1) || !(r.user_ratings_total >= 1)) { Logger.log('Google did not return a rating: ' + res.getContentText().slice(0, 200)); return; }
  // one more than last time: a new review to reply to, today
  try { var prev = parseInt(cfg_('review_count'), 10), topicR = pushTopic_();
    if (prev >= 1 && r.user_ratings_total > prev && topicR) UrlFetchApp.fetch('https://ntfy.sh/' + encodeURIComponent(topicR), { method: 'post', contentType: 'text/plain; charset=utf-8', payload: (r.user_ratings_total - prev) + ' new Google review' + (r.user_ratings_total - prev === 1 ? '' : 's') + ': ' + r.user_ratings_total + ' now at ' + r.rating + ' stars. Reply today; people read the replies.', headers: { 'Title': 'New Google review', 'Tags': 'star' }, muteHttpExceptions: true });
  } catch (eR) {}
  var sh = sheet_(), now = new Date().toISOString();
  [['review_rating', String(r.rating)], ['review_count', String(r.user_ratings_total)]].forEach(function(pair) {
    sh.appendRow(HEADERS.map(function(h) {
      if (h === 'id') return 'cfg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      if (h === 'created' || h === 'updated') return now;
      if (h === 'type') return 'CONFIG';
      if (h === 'name') return pair[0];
      if (h === 'notes') return safeCell_(pair[1]);
      if (h === 'status') return 'config';
      return '';
    }));
  });
  CacheService.getScriptCache().remove('public_stats');
  Logger.log('Stored ' + r.rating + ' / ' + r.user_ratings_total + ' reviews.');
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  // Public on purpose: it is the number already printed on the website.
  if (p.action === 'public') return json_(publicStats_());
  if (p.action === 'days') return json_(publicDays_());
  // the customer page: public on purpose, but only to whoever holds the signed link
  if (p.action === 'account') { try { return json_(account_(p.t)); } catch (e) { return json_({ ok:false, error:'not found' }); } }
  if (p.action === 'list') { var refusedG = secGate_({ action: 'list', key: p.key, dev: p.dev, since: p.since }); if (refusedG) return json_(refusedG); return list_(p); }
  if (p.action && SEC_BAIT[String(p.action)]) secGate_({ action: String(p.action), key: p.key, dev: p.dev });
  return json_({ok:true, service:'CLPPS lead tracker'});
}

/* The lead list. Reached by POST from the tracker (the key stays out of
   the address bar and the logs) and by GET for older pages. */
function list_(p) {
  {
    var me = can_(p.key, 'list'); if (!me) return json_({ok:false, error:'bad pin'});
    var sh = sheet_();
    var rows = sh.getDataRange().getValues();
    // Every site visit is a row, so the analytics rows outgrow the real leads
    // by a wide margin. The tracker asks for a window (?days=) and we only
    // send analytics inside it; leads and settings are always sent in full.
    // No days= means everything, so an older tracker page still works.
    var days = parseInt(p.days, 10);
    var cut = days > 0 ? Date.now() - days * 86400000 : 0;
    var BULK = { VIEW:1, QVIEW:1, OUTAREA:1 };
    var iType = HEADERS.indexOf('type'), iCreated = HEADERS.indexOf('created'), iUpdated = HEADERS.indexOf('updated');
    // since= asks for only the rows created or updated after that moment: the
    // phone refreshes every minute and most minutes nothing has changed
    var since = /^\d{4}-\d{2}-\d{2}T/.test(String(p.since || '')) ? String(p.since) : '';
    var leads = [], skipped = 0;
    for (var i = 1; i < rows.length; i++) {
      if (since) { var c0 = String(rows[i][iCreated] || ''), u0 = String(rows[i][iUpdated] || ''); if (c0 < since && (!u0 || u0 < since)) continue; }
      if (cut && BULK[String(rows[i][iType])]) {
        var when = new Date(rows[i][iCreated]).getTime();
        if (when && when < cut) { skipped++; continue; }
      }
      var o = {};
      for (var j = 0; j < HEADERS.length; j++) o[HEADERS[j]] = rows[i][j];
      if (me.role === 'tech') { o = techRow_(o); if (!o) continue; }
      leads.push(o);
    }
    leads.reverse(); // newest first
    return json_({ok:true, leads:leads, windowDays: days > 0 ? days : null, olderRowsSkipped: skipped, delta: !!since, since: since || null, me: { name: me.name, role: me.role }, mailSalt: me.role === 'tech' ? '' : mailSalt_()});
  }
}

function doPost(e) {
  var body;
  // Sweep&Go's webhook: the secret word in the address is the whole handshake
  var qp = (e && e.parameter) || {};
  if (qp.hook) return json_(sgHook_(qp.hook, e));
  if (!e || !e.postData || e.postData.length > MAX_POST_BYTES) return json_({ok:false, error:'too big'});
  try { body = JSON.parse(e.postData.contents); } catch (err) { return json_({ok:false}); }
  if (!body || typeof body !== 'object') return json_({ok:false});
  var refused = secGate_(body); if (refused) return json_(refused);
  if (body.action === 'list') return list_({ key: body.key, days: body.days, since: body.since });
  if (body.action === 'billing') {
    var me = can_(body.key, 'billing'); if (!me) return json_({ok:false, error:'bad pin'});
    return json_(sgBilling_());
  }
  if (body.action === 'jobs') {
    var me = can_(body.key, 'jobs'); if (!me) return json_({ok:false, error:'bad pin'});
    var jb = sgJobs_();
    if (me.role === 'tech') {   // visits, minutes and skips, yes; what a customer pays and what a route earns, no
      delete jb.rate; delete jb.byTech;
      Object.keys(jb.byClient || {}).forEach(function(k) { delete jb.byClient[k].price; });
      Object.keys(jb.byDate || {}).forEach(function(k) { delete jb.byDate[k].price; });
    }
    return json_(jb);
  }
  if (body.action === 'pricemove') {
    var me = can_(body.key, 'pricemove'); if (!me) return json_({ok:false, error:'bad pin'}); audit_(me, 'pricemove', body.id || '', body.kind ? body.kind + (body.sub ? '-' + body.sub : '') : '');
    return json_(priceMove_(body));
  }
  if (body.action === 'billingcsv') {
    var me = can_(body.key, 'billingcsv'); if (!me) return json_({ok:false, error:'bad pin'});
    return json_(billingCsv_());
  }
  if (body.action === 'payremind') {
    var me = can_(body.key, 'payremind'); if (!me) return json_({ok:false, error:'bad pin'}); if (!body.preview) audit_(me, 'payremind', body.id || '', body.kind ? body.kind + (body.sub ? '-' + body.sub : '') : '');
    return json_(payRemind_(body));
  }
  if (body.action === 'outreach') {
    var me = can_(body.key, 'outreach'); if (!me) return json_({ok:false, error:'bad pin'}); if (!body.preview) audit_(me, 'outreach', body.id || '', body.kind ? body.kind + (body.sub ? '-' + body.sub : '') : '');
    return json_(outreach_(body));
  }
  if (body.action === 'acctlink') {
    var me = can_(body.key, 'acctlink'); if (!me) return json_({ok:false, error:'bad pin'});
    var lk = latestRow_(sheet_(), String(body.id || '')); if (!lk) return json_({ok:false, error:'not found'});
    return json_({ ok:true, url: acctLink_(lk.id), ref: refLink_(lk) });
  }
  if (body.action === 'prepayinvite') {
    var me = can_(body.key, 'prepayinvite'); if (!me) return json_({ok:false, error:'bad pin'}); if (!body.preview) audit_(me, 'prepayinvite', '', '');
    return json_(prepayInvite_(body));
  }
  if (body.action === 'security') {
    var meX = can_(body.key, 'security'); if (!meX || meX.role !== 'owner') return json_({ok:false, error:'bad pin'});
    return json_(security_(body, meX));
  }
  if (body.action === 'users') {
    var me = can_(body.key, 'users'); if (!me) return json_({ok:false, error:'bad pin'});
    return json_(users_(body, me));
  }
  if (body.action === 'activity') {
    var me = can_(body.key, 'activity'); if (!me) return json_({ok:false, error:'bad pin'});
    return json_(activity_(body));
  }
  if (body.action === 'sgsubs') {
    var meB = can_(body.key, 'sgsubs'); if (!meB || meB.role !== 'owner') return json_({ok:false, error:'bad pin'});
    try { return json_(sgSubsRecent_(body)); } catch (eB) { return json_({ok:false, error:String(eB && eB.message || eB).slice(0, 200)}); }
  }
  if (body.action === 'sgshape') {
    var meS = can_(body.key, 'sgshape'); if (!meS || meS.role !== 'owner') return json_({ok:false, error:'bad pin'});
    try { return json_(sgShape_()); } catch (eS) { return json_({ok:false, error:String(eS && eS.message || eS).slice(0, 200)}); }
  }
  if (body.action === 'inventory') {
    var me = can_(body.key, 'inventory'); if (!me) return json_({ok:false, error:'bad pin'});
    return json_(inventory_(body, me));
  }
  if (body.action === 'checkin') {
    var me = can_(body.key, 'checkin'); if (!me) return json_({ok:false, error:'bad pin'});
    return json_(checkin_(body, me));
  }
  if (body.action === 'refinvite') {
    var me = can_(body.key, 'refinvite'); if (!me) return json_({ok:false, error:'bad pin'}); if (!body.preview) audit_(me, 'refinvite', body.id || '', body.kind ? body.kind + (body.sub ? '-' + body.sub : '') : '');
    return json_(refInvite_(body));
  }
  if (body.action === 'sgcreate') {
    var me = can_(body.key, 'sgcreate'); if (!me) return json_({ok:false, error:'bad pin'}); audit_(me, 'sgcreate', body.id || '', body.kind ? body.kind + (body.sub ? '-' + body.sub : '') : '');
    try { return json_(sgCreate_(String(body.id || ''), !!body.force)); } catch (e3) { return json_({ok:false, reason:'error', error:String(e3 && e3.message || e3).slice(0, 200)}); }
  }
  if (body.action === 'sgsync') {
    var me = can_(body.key, 'sgsync'); if (!me) return json_({ok:false, error:'bad pin'}); audit_(me, 'sgsync', body.id || '', body.kind ? body.kind + (body.sub ? '-' + body.sub : '') : '');
    try { return json_(sgSync()); } catch (e2) { return json_({ok:false, error:String(e2 && e2.message || e2).slice(0, 200)}); }
  }

  if (body.action === 'unsub') return json_(unsub_(body));
  if (body.action === 'lead' && body.lead) {
    var l = body.lead;
    if (typeof l !== 'object') return json_({ok:false});
    if (floodGate_()) return json_({ok:false, error:'busy'});
    var sh = sheet_();
    // Anyone can post a lead - the public quote form does - so what an
    // unsigned post may say is limited. Only the tracker, which signs with
    // the key, can write settings and spend, set a status, or back-date.
    var me = body.key ? who_(body.key) : null, trusted = !!me && me.role !== 'tech';
    var t0 = String(l.type || '');
    if ((t0 === 'CONFIG' || t0 === 'SPEND') && (!me || me.role !== 'owner')) return json_({ok:false, error:'bad pin'});
    if (trusted) audit_(me, t0 === 'CONFIG' ? 'setting' : 'lead', l.id || '', t0 === 'CONFIG' ? String(l.name || '') + ' = ' + String(l.notes || '').slice(0, 80) : (t0 + ' ' + String(l.status || '')).trim());
    if (!trusted) {
      if (t0 === 'CONFIG' || t0 === 'SPEND') return json_({ok:false, error:'bad pin'});
      delete l.status;
      // the time is the script's own: "newest row wins" compares these as text, and a made-up date sorted above every real one
      l.created = new Date().toISOString();
      // only the markers the public pages write; an office marker (prepaid, no emails, a day, a test flag) is not a stranger's to set
      l.crmnotes = publicNotes_(l.crmnotes);
      // the price goes into emails we send: a dollar figure and plain words, never a link
      l.price = plainPrice_(l.price);
    }
    if (l.id != null && !/^[A-Za-z0-9_-]{1,64}$/.test(String(l.id))) return json_({ok:false, error:'bad id'});
    // The site keys a lead on the phone number, so one person is one card.
    // But a closed customer asking again months later, or somebody new on
    // the same number, is a new lead, not a rewrite of the old one.
    if (!trusted && l.id != null) {
      var prior = latestRow_(sh, l.id), phoneId = /^p\d{10}$/.test(String(l.id));
      if (prior && phoneId && (prior.status === 'closed' || prior.status === 'cancelled' ||
                    Date.now() - new Date(prior.created).getTime() > 180 * 86400000)) {
        l.id = l.id + '-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMM');
        prior = latestRow_(sh, l.id);
        // this month's new card became a customer too: it is not a stranger's to rewrite either
        if (prior && (prior.status === 'closed' || prior.status === 'cancelled')) l.id = l.id + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 6);
      } else if (prior && !phoneId) {
        // Any other id that already exists (a Sweep&Go customer, an earlier
        // month's card, a setting) belongs to the office. An unsigned post
        // used to become that card's newest row: a stranger could replace a
        // customer's email and have their statements sent to it. It gets a
        // card of its own instead.
        l.id = String(l.id).slice(0, 50) + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 8);
      }
    }
    // nothing longer than a sheet cell needs to be; a 10,000-character "name"
    // is somebody's script, not somebody's name
    HEADERS.forEach(function(h){ if (l[h] != null) l[h] = clip_(l[h], h === 'crmnotes' || h === 'notes' ? 4000 : 400); });
    // A row for this id already? The site writes the same person again when
    // they answer, change their mind, or reload; the tracker writes again on
    // an edit. The new row must not wipe out what the office has done on the
    // old one, and the same thing again inside a day is not news.
    var prev = latestRow_(sh, l.id);
    if (prev) {
      // a team phone marks its own test leads; a stranger's post cannot put that mark on a real card and hide it
      if (!trusted && !/\[TM:/.test(String(prev.crmnotes || ''))) l.crmnotes = String(l.crmnotes || '').replace(/\[TM:[^\]]*\]\s*/g, '');
      l.crmnotes = mergeNotes_(l.crmnotes, prev.crmnotes);
      if ((!l.status || l.status === 'new') &&
          (prev.status === 'called' || prev.status === 'closed' || prev.status === 'cancelled')) l.status = prev.status;
      if (!l.silent && String(prev.type) === String(l.type) &&
          Date.now() - new Date(prev.created).getTime() < 86400000) l.silent = 1;
    }
    sh.appendRow(HEADERS.map(function(h){
      if (h === 'status') return /^(new|called|closed|lost|cancelled|config)$/.test(String(l.status || '')) ? String(l.status) : 'new';
      if (h === 'crmnotes') return safeCell_(l.crmnotes != null ? l.crmnotes : '');
      if (h === 'updated') return new Date().toISOString();
      // a row with no timestamp could never be the newest of its kind
      if (h === 'created' && !l.created) return new Date().toISOString();
      return safeCell_(l[h]);
    }));
    var mailed = false; if (!trusted) { try { mailed = notifyLead_(l) === true; } catch (e) {} }
    try { pushLead_(l); } catch (e) {}
    var giftMail = false; try { giftMail = giftConfirm_(l); } catch (e5) {}
    // a yes to a quote: the two steps before the first visit, in writing, from our own mailbox
    if (!giftMail && !trusted) { try { giftMail = startConfirm_(l, prev, sh); } catch (e6) {} }
    // a no, or somebody outside our routes: the website no longer emails the office for these, so their thank-you comes from here
    if (!giftMail && !trusted) { try { publicAck_(l, prev); } catch (e7) {} }
    if (String(l.type) === 'CONFIG') { try { CacheService.getScriptCache().remove('public_stats'); } catch (e) {} }
    // an acceptance, and the office has switched on automatic sign-up:
    // put them in Sweep&Go now, if Sweep&Go's own price agrees with the quote
    if ((t0 === 'ACTIVATE' || t0 === 'AUTH') && cfg_('sg_auto_create') === 'on' && autoCreateOk_()) {
      try { sgCreate_(t0 === 'AUTH' ? String(l.zip || '') : String(l.id || ''), false); } catch (e4) {}
    }
    var ans = { ok:true }; if (giftMail) ans.confirmed = true; if (mailed) ans.mailed = true;   // mailed: the office has its email, so the website sends none
    return json_(ans);
  }

  if (body.action === 'quota') {
    var me = can_(body.key, 'quota'); if (!me) return json_({ok:false, error:'bad pin'});
    var c = msCfg_();
    return json_({ ok:true, office: !!c, from: c ? c.from : '', remaining: c ? MS_DAILY_LIMIT : 0, ref: true });
  }
  if (body.action === 'blast') {
    var me = can_(body.key, 'blast'); if (!me) return json_({ok:false, error:'bad pin'}); audit_(me, 'blast', body.id || '', body.kind ? body.kind + (body.sub ? '-' + body.sub : '') : '');
    return json_(blast_(body));
  }
  if (body.action === 'update') {
    var me = can_(body.key, 'update'); if (!me) return json_({ok:false, error:'bad pin'});
    if (me.id !== 'owner' && typeof body.notes === 'string') body.notes = sgSetMarkers_(body.notes, { BY: me.name + '~' + new Date().toISOString().slice(0, 10) });
    audit_(me, 'update', body.id || '', body.status ? 'status ' + body.status : 'notes');
    var sh2 = sheet_();
    var data = sh2.getDataRange().getValues();
    var idCol = HEADERS.indexOf('id');
    // A lead can appear more than once under the same id: saving an edit
    // appends a fresh row rather than rewriting the old one. The tracker
    // reads the NEWEST of those, so updating only the first match wrote the
    // change into a stale row where nothing could ever see it - a review
    // marked as asked, a status, a follow-up date, all silently lost.
    // Update every row carrying the id so it cannot matter which one is read.
    var hit = 0;
    for (var i = 1; i < data.length; i++) {
      if (String(data[i][idCol]) === String(body.id)) {
        if (body.status != null && /^(new|called|closed|lost|cancelled)$/.test(String(body.status))) sh2.getRange(i+1, HEADERS.indexOf('status')+1).setValue(String(body.status));
        if (body.notes  != null) sh2.getRange(i+1, HEADERS.indexOf('crmnotes')+1).setValue(safeCell_(body.notes));
        sh2.getRange(i+1, HEADERS.indexOf('updated')+1).setValue(new Date().toISOString());
        hit++;
      }
    }
    if (hit) return json_({ok:true, rowsUpdated:hit});
    return json_({ok:false, error:'not found'});
  }

  return json_({ok:false});
}

/* ======================================================================
   SWEEP&GO. Jesse: "Set up everything you can, make it work for me."
   The Open API (https://openapi.sweepandgo.com/docs/) gives everything the
   CSV uploads gave and more: every client with their service day, every
   subscription with its price, every invoice and payment, the dispatch
   board with map coordinates, and Sweep&Go's own route report. The token
   and the webhook secret live in Script Properties (SG_TOKEN, SG_HOOK),
   never in this file. Run setupSweepAndGo() once: it checks the token,
   does the first sync and schedules one every night at 4am.

   What a sync does:
     1. clients (active + inactive) -> customer rows in the lead sheet
        (status Active or Account closed, service day, source, phone,
        email, address), matched by phone, then email, then name; office
        notes are kept, the markers Sweep&Go owns are replaced.
     2. subscriptions -> the monthly price, dogs, plan, start/close dates
        and the reason they left.
     3. dispatch board for the next seven days -> [LL:lat,lng] on each
        customer, so the map and routes use Sweep&Go's own pins.
     4. invoices + payments -> the 'billing' sheet, which the tracker reads
        as billed / collected / unpaid by month.
     5. route planning report for today and tomorrow -> a CONFIG row the
        Day plan shows beside its own estimate.
   The webhook does not carry data we trust blindly: any client or
   subscription event just asks for a sync, at most once every ten
   minutes, so the tracker follows Sweep&Go within minutes of a change.
   ====================================================================== */
var SG_BASE = 'https://openapi.sweepandgo.com';
function sgToken_() { try { return PropertiesService.getScriptProperties().getProperty('SG_TOKEN') || ''; } catch (e) { return ''; } }
function sgHookWord_() { try { return PropertiesService.getScriptProperties().getProperty('SG_HOOK') || ''; } catch (e) { return ''; } }
function sgFetch_(path, method, payload) {
  var token = sgToken_(); if (!token) throw new Error('SG_TOKEN is not set (Project Settings > Script Properties)');
  var opts = { method: method || 'get', headers: { 'Authorization': 'Bearer ' + token, 'Accept': 'application/json' }, muteHttpExceptions: true };
  if (payload) { opts.contentType = 'application/json'; opts.payload = JSON.stringify(payload); }
  // Sweep&Go limits how many calls a minute; past it every answer is 429
  // "Too Many Attempts". Pace the calls to stay under it, and if one still
  // comes back 429, wait and ask again rather than fail the run.
  var now = Date.now(); while (SG_CALLS.length && SG_CALLS[0] < now - 60000) SG_CALLS.shift();
  // Google stops any run at six minutes, and a stopped run saves nothing and
  // leaves the lock held. A run with a deadline gives up on a call it has no
  // time left to wait for, so the rest of the run still finishes and says so.
  var left = function() { return SG_DEADLINE ? SG_DEADLINE - Date.now() : 1e12; };
  if (left() <= 0) throw new Error('out of time before ' + path.split('?')[0]);
  if (SG_CALLS.length >= SG_PER_MIN) { var hold = SG_CALLS[0] + 60000 - now; if (hold > left()) throw new Error('out of time before ' + path.split('?')[0]); if (hold > 0) Utilities.sleep(hold); SG_CALLS.shift(); }
  SG_CALLS.push(Date.now());
  // Sweep&Go has told us to stay away for a while (its daily allowance is used up): do not knock again until then
  var hold0 = 0; try { hold0 = parseInt(CacheService.getScriptCache().get('sg_wait_until'), 10) || 0; } catch (e0) {}
  if (hold0 > Date.now()) throw new Error('Sweep&Go 429 (rate limit, asks for ' + Math.round((hold0 - Date.now()) / 1000) + 's) on ' + path.split('?')[0]);
  var waits = [15, 30, 60], r, code;
  for (var i = 0; ; i++) {
    r = UrlFetchApp.fetch(SG_BASE + path, opts); code = r.getResponseCode();
    if (code !== 429 || i >= waits.length) break;
    var after = 0; try { after = parseInt((r.getAllHeaders() || {})['Retry-After'], 10) || 0; } catch (e) {}
    var wait = Math.min(Math.max(after, waits[i]), 90) * 1000;
    // told to wait longer than a run can, or longer than this run has left: say so now instead of sleeping
    if (after > 300) { try { CacheService.getScriptCache().put('sg_wait_until', String(Date.now() + after * 1000), Math.min(21600, after)); } catch (e9) {} }   // remembered, so the next calls do not spend themselves finding out again
    if (after > 120 || wait > left() - 5000) throw new Error('Sweep&Go 429 (rate limit' + (after ? ', asks for ' + after + 's' : '') + ') on ' + path.split('?')[0]);
    Utilities.sleep(wait);
  }
  if (code >= 400) throw new Error('Sweep&Go ' + code + ' on ' + path + ': ' + r.getContentText().slice(0, 120));
  return JSON.parse(r.getContentText() || '{}');
}
/* Walks every page of a paginated list. Two shapes exist: {data, paginate}
   and {invoices|payments|subscriptions: {data, last_page}}. Sweep&Go allows
   at most 50 a page (it answers 422 to more). */
var SG_PAGE = 50;
var SG_DEADLINE = 0;   // when this run must stop waiting on Sweep&Go (ms); 0 = no limit
var SG_PER_MIN = 40, SG_CALLS = [];   // calls this run has made, newest last; the pace keeps under Sweep&Go's limit
function sgAll_(path, key, maxPages) { return sgAllUntil_(path, key, null, maxPages); }
/* The same, stopping early once a whole page is older than we need (the
   lists come newest first; if a list turns out oldest first the stop is
   ignored and every page is read). */
function sgAllUntil_(path, key, stop, maxPages) {
  var out = [], page = 1, pages = 1, ordered = null;
  do {
    var d = sgFetch_(path + (path.indexOf('?') >= 0 ? '&' : '?') + 'page=' + page + '&length=' + SG_PAGE);
    var box = key && d[key] ? d[key] : d, items = box.data || [];
    items.forEach(function(x) { out.push(x); });
    pages = box.paginate ? (box.paginate.total_pages || 1) : (box.last_page || 1);
    page++;
    if (stop && items.length) {
      if (ordered === null && items.length > 1) { var a = sgWhen_(items[0]), b = sgWhen_(items[items.length - 1]); ordered = a && b ? (a >= b ? 'desc' : 'asc') : null; }
      if (ordered === 'desc' && items.every(stop)) break;
    }
  } while (page <= pages && page <= (maxPages || 100));
  return out;
}
function sgWhen_(x) { return String(x.created_at || x.date || '').slice(0, 10); }
function sgDigits_(p) { var d = String(p || '').replace(/\D/g, ''); return d.length >= 10 ? d.slice(-10) : ''; }
function sgNorm_(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim(); }
/* Sweep&Go's frequency words -> the tracker's plan words. */
function sgPlan_(f) {
  var x = String(f || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (/twotimes|2xw|twice/.test(x)) return 'twice a week';
  if (/biweek|everyother|bw$|2w/.test(x) && !/2xw/.test(x)) return 'every other week';
  if (/onceamonth|monthly|1xm/.test(x)) return 'monthly';
  if (/onceaweek|weekly|1xw/.test(x)) return 'weekly';
  if (/onetime|once$/.test(x)) return 'one-time';
  return '';
}
function sgVisitsPerMonth_(plan) { return plan === 'twice a week' ? 8.67 : plan === 'every other week' ? 2.17 : plan === 'monthly' ? 1 : 4.33; }
/* A subscription's price as dollars a month. Monthly billing is the price;
   other intervals are multiplied up by how often they bill. */
function sgMonthly_(sub, plan) {
  var p = parseFloat(sub.price) || 0, bi = String(sub.billing_interval || 'monthly').toLowerCase();
  if (bi === 'monthly' || bi === 'month') return p;
  if (bi === 'weekly' || bi === 'week') return p * 4.33;
  if (bi === 'biweekly' || bi === 'bi_weekly' || bi === 'two_weeks') return p * 2.17;
  if (bi === 'yearly' || bi === 'annual') return p / 12;
  return p * sgVisitsPerMonth_(plan);   // per cleanup / daily: one charge a visit
}
function sgDayKeys_(days) {
  var seen = {}, order = ['mon','tue','wed','thu','fri','sat','sun'];
  return String(days || '').split(/[,;&\/ ]+/).map(function(x) { return x.trim().slice(0, 3).toLowerCase(); })
    .filter(function(k) { if (order.indexOf(k) < 0 || seen[k]) return false; seen[k] = 1; return true; })
    .sort(function(a, b) { return order.indexOf(a) - order.indexOf(b); }).join(',');
}
var SG_REASONS = { price: 'price', cost: 'price', expensive: 'price', moved: 'moved', moving: 'moved', relocat: 'moved', dog: 'nodog', pet: 'nodog', passed: 'nodog', service: 'service', quality: 'service', unhappy: 'service', pay: 'nonpay', nonpay: 'nonpay', season: 'season', winter: 'season', self: 'diy', myself: 'diy', themselves: 'diy' };
function sgReason_(t) { var x = String(t || '').toLowerCase(); for (var k in SG_REASONS) if (x.indexOf(k) >= 0) return SG_REASONS[k]; return x ? 'other' : ''; }
/* Replace the markers Sweep&Go owns in a notes string, keep everything else. */
/* The day a customer started. Sweep&Go gives a subscription a new start date
   whenever it is replaced (a new price, a new plan, a new day), and on 24 Dec
   2026 seventeen long-standing customers came back from a sync as "started
   today": the bonus tally counted them as new sign-ups and their tenure was
   gone. A start date never moves later: it is the earliest of the date
   already on the card, the earliest subscription Sweep&Go still has for
   them, and the current one. */
function sgStartDate_(oldCd, sub) {
  var ok = function(d) { d = String(d || '').slice(0, 10); return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''; };
  var c = [ok(oldCd), ok(sub && sub.anyStart), ok(sub && sub.start)].filter(Boolean).sort();
  return c[0] || '';
}
/* For the owner, to answer "why does Sweep&Go say they started today?": every
   customer who has a subscription that started in the last few days, with
   ALL of that customer's subscriptions side by side (status, dates, plan,
   price) and whatever date fields Sweep&Go keeps on the record. One request
   to Sweep&Go's subscriptions list; nothing is written. */
function sgSubsRecent_(body) {
  var subs = sgAll_('/api/v2/subscriptions', 'subscriptions');
  var days = Math.min(60, Math.max(1, parseInt(body && body.days, 10) || 4));
  var cut = new Date(Date.now() - days * 86400000).toISOString().slice(0, 10), by = {};
  subs.forEach(function(x) { var k = String(x.client_email || '').trim().toLowerCase() || 'n:' + sgNorm_(x.client_name); (by[k] = by[k] || []).push(x); });
  var dateKeys = {}; subs.slice(0, 40).forEach(function(x) { Object.keys(x).forEach(function(k) { if (/date|_at$|created|updated|period|start|end/i.test(k)) dateKeys[k] = 1; }); });
  var out = [];
  Object.keys(by).forEach(function(k) {
    if (!by[k].some(function(x) { return String(x.start_date || '').slice(0, 10) >= cut; })) return;
    out.push({ name: String(by[k][0].client_name || ''), subs: by[k].map(function(x) { var o = { status: x.status, plan: x.frequency || x.service_plan, price: x.price, name: x.name };
      Object.keys(dateKeys).forEach(function(d) { if (x[d] != null && x[d] !== '') o[d] = String(x[d]).slice(0, 19); }); return o; }) });
  });
  // every live subscription, to square Sweep&Go's own count with the tracker's
  var live = subs.filter(function(x) { return /^(active|paused)$/i.test(String(x.status || '')); }).map(function(x) {
    return { name: String(x.client_name || x.commercial_client || ''), status: String(x.status || ''), plan: x.frequency || x.service_plan || '', price: x.price, what: String(x.name || x.pricing_plan || ''), commercial: !!(x.commercial_client || x.commercial_location), start: String(x.start_date || '').slice(0, 10) }; });
  return { ok:true, total: subs.length, since: cut, dateFields: Object.keys(dateKeys), customers: out.slice(0, 80), live: live };
}
/* A replaced subscription at a different price. Moving a customer to another
   day or tech in Sweep&Go closes their subscription and opens a new one, and
   on 24 Dec 2026 eleven of those came back at Sweep&Go's standard price
   in place of the customer's own ($82 became $55): about $227 a month, found
   by hand four days later. Now every sync says so on the card as
   [PC:was>now@date], for a subscription replaced in the last 60 days. The
   office fixes it in Sweep&Go, or ticks that the new price is right. */
function sgPriceChange_(hist, today) {
  if (!hist || !hist.length) return '';
  var cur = hist.filter(function(h) { return h.a && h.s; }).sort(function(a, b) { return a.s < b.s ? 1 : -1; })[0]; if (!cur) return '';
  var now = today || new Date().toISOString().slice(0, 10);
  if ((new Date(now) - new Date(cur.s)) / 86400000 > 60) return '';
  // what it replaced: the ended subscription that ran at least a day and ended within a week of the new one starting
  var prev = hist.filter(function(h) { return !h.a && h.e && h.s && h.e > h.s && Math.abs((new Date(cur.s) - new Date(h.e)) / 86400000) <= 7; }).sort(function(a, b) { return a.e < b.e ? 1 : -1; })[0];
  if (!prev || Math.abs(prev.m - cur.m) < 1) return '';
  return Math.round(prev.m) + '>' + Math.round(cur.m) + '@' + cur.s;
}
function sgSetMarkers_(notes, set) {
  var s = String(notes || '');
  Object.keys(set).forEach(function(k) {
    s = s.replace(new RegExp('\\[' + k + ':[^\\]]*\\]\\s*', 'g'), '');
    if (set[k] !== '' && set[k] != null) s = '[' + k + ':' + String(set[k]).replace(/[\[\]]/g, '') + '] ' + s;
  });
  return s;
}
/* The same notes, whatever order the markers sit in. */
function sgNotesEqual_(a, b) {
  var split = function(x) { var m = String(x || '').match(/\[[A-Z0-9]+:[^\]]*\]/g) || []; var rest = String(x || '').replace(/\[[A-Z0-9]+:[^\]]*\]\s*/g, '').trim(); return m.sort().join(' ') + '|' + rest; };
  return split(a) === split(b);
}
function sgSource_(c) {
  var t = String(c.tracking_field || '');
  var m = t.match(/utm_source=([^&\s]+)/i);
  if (m) { var u = m[1].toLowerCase(); if (/facebook|meta|instagram|fb/.test(u)) return 'Meta Ads'; if (/google/.test(u)) return 'Google Ads'; if (/yardsign/.test(u)) return 'Yard sign'; return m[1]; }
  var h = String(c.how_heard_answer || c.how_heard_about_us || '').toLowerCase();
  if (!h) return '';
  if (/facebook|instagram|meta/.test(h)) return 'Meta (organic)';
  if (/google/.test(h)) return 'Google (organic)';
  if (/refer|friend|neighbor|word/.test(h)) return 'Referral';
  if (/nextdoor/.test(h)) return 'Nextdoor';
  if (/sign|truck|flyer/.test(h)) return 'Yard sign';
  return String(c.how_heard_answer || c.how_heard_about_us).slice(0, 30);
}
/* The sync. Returns a summary the tracker can show. */
/* Run from the editor before the first real sync: the same work, nothing
   written. The log says what it would add, update and pin, and who it
   could not match to a subscription. */
function sgPreview() {
  var s = sgSync(true);
  Logger.log(JSON.stringify(s, null, 1));
  return s;
}
function sgSync(dry) {
  var lock = LockService.getScriptLock(); if (!lock.tryLock(5000)) return { ok:false, error:'busy' };
  SG_DEADLINE = Date.now() + 270 * 1000;   // four and a half of Google's six minutes
  var summary = { ok:true, dry: !!dry, started: new Date().toISOString(), clients: 0, added: 0, updated: 0, skippedNeverStarted: 0, noSubscription: [], subs: 0, pinned: 0, invoices: 0, payments: 0, routes: 0, errors: [], addedNames: [], updatedNames: [] };
  try {
    var sh = sheet_(), data = sh.getDataRange().getValues();
    var iId = HEADERS.indexOf('id'), iC = HEADERS.indexOf('created');
    // newest row per id, plus lookups by phone, email and name
    var latest = {}, byPhone = {}, byMail = {}, byName = {};
    for (var i = 1; i < data.length; i++) {
      var id = String(data[i][iId]), key = String(data[i][iC] || '');
      if (!latest[id] || key >= latest[id].key) latest[id] = { row: i, key: key };
    }
    Object.keys(latest).forEach(function(id) {
      var r = data[latest[id].row], o = {}; for (var j = 0; j < HEADERS.length; j++) o[HEADERS[j]] = r[j];
      if (o.status === 'deleted' || /^(VIEW|QVIEW|OUTAREA|CONFIG|SPEND|AUTH|WAITLIST)$/.test(String(o.type))) return;
      var d = sgDigits_(o.phone); if (d && !byPhone[d]) byPhone[d] = id;
      var e = String(o.email || '').trim().toLowerCase(); if (e && !byMail[e]) byMail[e] = id;
      var n = sgNorm_(o.name); if (n && !byName[n]) byName[n] = id;
    });
    // ---- subscriptions first: price, dogs, plan, dates, by client email/name ----
    var subs = [];
    try { subs = sgAll_('/api/v2/subscriptions', 'subscriptions'); summary.subs = subs.length; } catch (e1) { summary.errors.push('subscriptions: ' + e1.message); }
    var subBy = {};   // key -> { plan, monthly, deo, dogs, start, end, reason, status, active }
    subs.forEach(function(s) {
      var k = String(s.client_email || '').trim().toLowerCase() || 'n:' + sgNorm_(s.client_name);
      var b = subBy[k] || (subBy[k] = { plan: '', monthly: 0, deo: 0, dogs: '', start: '', end: '', reason: '', comment: '', active: false, paused: false, anyStart: '' });
      var active = /^(active|paused)$/i.test(String(s.status || ''));
      var isDeo = /deodor|sanit/i.test(String(s.name || '') + ' ' + String(s.pricing_plan || '') + ' ' + String(s.service_plan || ''));
      var plan = sgPlan_(s.frequency || s.service_plan);
      if (isDeo) { if (active) b.deo += sgMonthly_(s, plan || b.plan || 'weekly'); return; }
      if (!b.anyStart || (s.start_date && s.start_date < b.anyStart)) b.anyStart = s.start_date || b.anyStart;
      // every subscription this customer has had, so a replaced one can be compared with what replaced it
      (b.hist = b.hist || []).push({ a: active, s: String(s.start_date || '').slice(0, 10), e: String(s.canceled_at || s.end_date || '').slice(0, 10), m: sgMonthly_(s, plan) });
      if (active || !b.active) {
        if (active) { b.active = true; b.paused = /paused/i.test(String(s.status)); if (b.paused || s.pause_start_date) b.pause = String(s.pause_start_date || '').slice(0, 10) + '~' + String(s.pause_end_date || '').slice(0, 10); }
        b.plan = plan || b.plan; b.monthly = sgMonthly_(s, plan); b.dogs = String(s.number_of_dogs || b.dogs || '');
        b.start = s.start_date || b.start; b.end = s.canceled_at ? String(s.canceled_at).slice(0, 10) : (s.end_date || ''); b.reason = s.termination_reason || ''; b.comment = s.termination_comment || '';
      }
    });
    // ---- clients ----
    var clients = [];
    try { clients = sgAll_('/api/v1/clients/active').concat(sgAll_('/api/v1/clients/inactive')); } catch (e2) { summary.errors.push('clients: ' + e2.message); }
    summary.clients = clients.length;
    // active clients with no subscription at all, by Sweep&Go's own list
    var noSub = {}; try { sgAll_('/api/v1/clients/active_no_subscription').forEach(function(c) { if (c.client) noSub[c.client] = 1; }); } catch (e2b) {}
    // what each customer is actually invoiced each month, from the last billing pull
    var lastInv = {}; try { lastInv = sgLastInvoices_(); } catch (e2c) {}
    var today = new Date().toISOString().slice(0, 10), appended = [], liveCard = {};
    clients.forEach(function(c) {
      var phone = sgDigits_(c.cell_phone) || sgDigits_(c.home_phone), email = String(c.email || '').trim().toLowerCase();
      var name = (String(c.first_name || '') + ' ' + String(c.last_name || '')).trim();
      var id = (phone && byPhone[phone]) || (email && byMail[email]) || byName[sgNorm_(name)] || (phone ? 'p' + phone : 'sg' + String(c.client || sgNorm_(name)).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20));
      var sub = subBy[email] || subBy['n:' + sgNorm_(name)] || null;
      /* Who is a customer. This read only Sweep&Go's client record, and two
         things went wrong with that (28 Dec 2026, Sweep&Go showing 120 live
         subscriptions against 117 in the tracker). A person with a live
         subscription whose client record says inactive was filed under
         cancelled while still being serviced and billed; a live subscription
         now counts whatever the client record says. And a person with two
         client records, an old inactive one and the live one, was set active
         by the first and cancelled again by the second, every sync; once the
         live record has spoken for a card, an inactive one is ignored. */
      var active = (String(c.status || '').toLowerCase() === 'active' && !c.one_time_client) || !!(sub && sub.active);
      if (active) liveCard[id] = 1; else if (liveCard[id]) { summary.twoRecords = (summary.twoRecords || 0) + 1; return; }
      var status = active ? 'closed' : 'cancelled';
      // somebody inactive who never had a plan is not a former customer
      if (!active && !sub && !latest[id]) { summary.skippedNeverStarted++; return; }
      if (active && !sub && summary.noSubscription.length < 30) summary.noSubscription.push(name);
      var plan = (sub && sub.plan) || sgPlan_(c.cleanup_frequency) || '';
      // the price: the subscription record, unless the invoices say otherwise.
      // Some old subscriptions carry a per-visit figure ($15) against a
      // monthly invoice ($65); whatever Sweep&Go actually bills is the price.
      var monthly = sub ? sub.monthly : 0, deo = sub ? sub.deo : 0, li = lastInv[sgNorm_(name)];
      if (sub && sub.active && li && li.total > 0) {
        var vpm = sgVisitsPerMonth_(plan || 'weekly');
        if (Math.abs(monthly + deo - li.total) > 0.2 * li.total) {
          if (Math.abs(monthly * vpm + deo - li.total) <= 0.2 * li.total) monthly = monthly * vpm;   // the record was per visit
          else { monthly = li.total - deo; if (monthly <= 0) { monthly = li.total; deo = 0; } }   // the invoice is the truth
        }
      }
      var total = sub ? Math.round(monthly + deo) : 0;
      var price = total ? '$' + total + '/mo' + (deo ? ' (includes $' + Math.round(deo) + ' deodorize)' : '') : '';
      var offSchedule = c.off_schedule === true || c.off_schedule === 1 || c.off_schedule === '1';
      var oldCd = latest[id] && latest[id].row >= 0 ? (String(data[latest[id].row][HEADERS.indexOf('crmnotes')] || '').match(/\[CD:(\d{4}-\d{2}-\d{2})\]/) || [])[1] || '' : '';
      var set = { DAY: sgDayKeys_(c.service_days), CD: sgStartDate_(oldCd, sub), PC: sgPriceChange_(sub && sub.hist), SGID: String(c.client || ''), PZ: (sub && sub.paused && sub.pause) ? sub.pause : '',
                  OS: active && offSchedule ? '1' : '',                                                   // Sweep&Go's own "off schedule" flag
                  SS: active && (!sub || !sub.active || noSub[c.client]) ? 'none' : '' };                  // active client, no live subscription
      // a quoted price still waiting to be set in Sweep&Go: clear the reminder once their price matches
      var qpRow = latest[id] && latest[id].row >= 0 ? String(data[latest[id].row][HEADERS.indexOf('crmnotes')] || '').match(/\[QP:(\d+(?:\.\d+)?)\]/) : null;
      if (qpRow && sub && Math.abs(monthly - parseFloat(qpRow[1])) <= 1) set.QP = '';
      var pmRow = latest[id] && latest[id].row >= 0 ? String(data[latest[id].row][HEADERS.indexOf('crmnotes')] || '').match(/\[PM:(\d+(?:\.\d+)?)@/) : null;
      if (pmRow && sub && monthly >= parseFloat(pmRow[1]) - 1) set.PM = '';
      // Sweep&Go's "marketing allowed" switch is NOT read as an opt-out. It used to
      // be, and twelve active customers who never asked to be left alone missed a
      // snow notice: the switch was simply off on their record. Jesse: "Stop
      // [blocking] emails to them unless they click the stop button on the email."
      // An opt-out is the Unsubscribe link or the office ticking the card, both dated.
      if (!active) { set.CX = (sub && sub.end) || ''; set.CXR = sgReason_(sub && (sub.reason + ' ' + sub.comment)); } else { set.CX = ''; set.CXR = ''; }
      var src = sgSource_(c);
      var existing = latest[id] ? latest[id].row : -1;
      if (existing === -2) return;   // already appended this run (the same person twice in Sweep&Go)
      if (existing >= 0) {
        var row = data[existing], oldNotes = String(row[HEADERS.indexOf('crmnotes')] || ''), oldStatus = String(row[HEADERS.indexOf('status')] || '');
        if (src && oldNotes.indexOf('[SRC:') < 0) set.SRC = src;
        var notes = sgSetMarkers_(oldNotes, set);
        var changes = { status: status, crmnotes: notes };
        if (price) changes.price = price;
        if (plan) changes.service = plan;
        if (sub && sub.dogs) changes.dogs = sub.dogs;
        if (c.address && !row[HEADERS.indexOf('address')]) changes.address = String(c.address) + (c.zip_code ? ', ' + c.zip_code : '');
        if (c.zip_code && !row[HEADERS.indexOf('zip')]) changes.zip = String(c.zip_code);
        if (phone && !row[HEADERS.indexOf('phone')]) changes.phone = phone;
        if (email && !row[HEADERS.indexOf('email')]) changes.email = email;
        if (sub && sub.deo) changes.deodorize = 'every visit ($15/treatment)';
        // a customer the office marked Not interested or deleted is left alone
        if (oldStatus === 'deleted' || oldStatus === 'lost') return;
        var touched = false, newRow = row.slice();
        Object.keys(changes).forEach(function(h) {
          var col = HEADERS.indexOf(h); if (col < 0) return;
          if (h === 'crmnotes' ? sgNotesEqual_(row[col], changes[h]) : String(row[col] || '') === String(changes[h])) return;
          newRow[col] = safeCell_(changes[h]); touched = true;
        });
        if (touched) {
          newRow[HEADERS.indexOf('updated')] = new Date().toISOString();
          if (!dry) sh.getRange(existing + 1, 1, 1, HEADERS.length).setValues([newRow]);
          data[existing] = newRow; summary.updated++; if (summary.updatedNames.length < 40) summary.updatedNames.push(name);
        }
      } else {
        if (src) set.SRC = src;
        var notes2 = sgSetMarkers_('[IC:w] [QA:a] Synced from Sweep&Go ' + today + '.', set);
        var l = { id: id, created: (sub && (sub.start || sub.anyStart) ? (sub.start || sub.anyStart) + 'T12:00:00.000Z' : new Date().toISOString()), type: 'SAVED', name: name, phone: phone, email: email,
                  address: String(c.address || '') + (c.zip_code ? ', ' + c.zip_code : ''), zip: String(c.zip_code || ''), service: plan, dogs: sub ? sub.dogs : '', yard: '',
                  deodorize: sub && sub.deo ? 'every visit ($15/treatment)' : 'no', hero: '', price: price, manual: '', honored: '', notes: '', status: status, crmnotes: notes2, updated: new Date().toISOString() };
        appended.push(HEADERS.map(function(h) { return safeCell_(l[h] == null ? '' : l[h]); }));
        latest[id] = { row: -2, key: l.created }; summary.added++; if (summary.addedNames.length < 40) summary.addedNames.push(name);
      }
    });
    if (appended.length && !dry) sh.getRange(sh.getLastRow() + 1, 1, appended.length, HEADERS.length).setValues(appended);
    // ---- dispatch board: Sweep&Go's own pins for the next seven days ----
    try {
      var pins = {}, dayMs = 86400000;
      for (var k = 0; k < 7; k++) {
        var dt = new Date(Date.now() + k * dayMs).toISOString().slice(0, 10);
        var jobs = sgFetch_('/api/v1/dispatch_board/jobs_for_date?date=' + dt);
        (jobs.data || []).forEach(function(j) {
          if (!j.full_name) return;
          var em = String(j.estimate_time || '').match(/^(\d+):(\d+)/), est = em ? parseInt(em[1], 10) * 60 + parseInt(em[2], 10) : 0;
          var cur = pins[sgNorm_(j.full_name)] || (pins[sgNorm_(j.full_name)] = {});
          if (j.lat && j.lng) { cur.lat = j.lat; cur.lng = j.lng; }
          if (est) cur.est = est;
          cur.phone = cur.phone || sgDigits_(j.cell_phone) || sgDigits_(j.home_phone);
          cur.name = cur.name || String(j.full_name);
          if (cur.phone) pins['t:' + cur.phone] = cur;   // the sheet may spell the name its own way
        });
      }
      var data2 = dry ? data : sh.getDataRange().getValues(), nCol = HEADERS.indexOf('crmnotes'), nameCol = HEADERS.indexOf('name'), phCol = HEADERS.indexOf('phone'), done = {}, notesCol = [], changed = false;
      for (var r2 = 1; r2 < data2.length; r2++) notesCol.push([data2[r2][nCol]]);
      for (var r3 = data2.length - 1; r3 >= 1; r3--) {
        var ph2 = sgDigits_(data2[r3][phCol]), pn = ph2 && pins['t:' + ph2] ? 't:' + ph2 : sgNorm_(data2[r3][nameCol]), pin = pins[pn]; if (!pin || done[pn]) continue;
        if (pin.phone && ph2 && pin.phone !== ph2) continue;
        done[pn] = 1;
        var cur = String(data2[r3][nCol] || ''), set2 = {};
        if (pin.lat && pin.lng) set2.LL = Number(pin.lat).toFixed(5) + ',' + Number(pin.lng).toFixed(5);
        if (pin.est) set2.ET = String(pin.est);   // Sweep&Go's own minutes for this stop
        // matched by phone under another spelling: keep Sweep&Go's, so invoices and visits (names only) still find this card
        if (pn.indexOf('t:') === 0 && pin.name && sgNorm_(pin.name) !== sgNorm_(data2[r3][nameCol])) set2.AKA = pin.name;
        var next = sgSetMarkers_(cur, set2);
        if (sgNotesEqual_(next, cur)) continue;
        notesCol[r3 - 1] = [safeCell_(next)]; changed = true;
        if (set2.LL && cur.indexOf('[LL:' + set2.LL + ']') < 0) summary.pinned++;
      }
      if (changed && !dry && notesCol.length) sh.getRange(2, nCol + 1, notesCol.length, 1).setValues(notesCol);
    } catch (e3) { summary.errors.push('dispatch: ' + e3.message); }
    // ---- billing: fifty-odd pages the first time, so it runs on its own a
    // minute from now (Google stops any one run at six minutes) ----
    if (!dry) { try { sgScheduleBilling_(); summary.billing = 'scheduled'; } catch (e4) { summary.errors.push('billing: ' + e4.message); } }
    // ---- Sweep&Go's route report: the last two weeks and the next two days
    // for the tracker, and every day kept for good in the routes sheet (the
    // mileage log the accountant wants) ----
    try {
      var rep = {}, kept = [];
      for (var k2 = -14; k2 <= 1; k2++) {
        var d2 = new Date(Date.now() + k2 * 86400000).toISOString().slice(0, 10);
        var rr = sgFetch_('/api/v2/report/route_planning_report?date=' + d2);
        var list = (rr.route_reports || []).map(function(x) { return { who: x.assigned_to_name, min: x.duration, drive: x.driving_time, clean: x.cleanup_time, mi: x.distance, jobs: x.number_of_jobs, price: x.price }; });
        if (list.length) { rep[d2] = list; summary.routes += list.length; if (k2 <= 0) list.forEach(function(x) { kept.push([d2, x.who || '', x.mi || 0, x.min || 0, x.drive || 0, x.clean || 0, x.jobs || 0, x.price || 0]); }); }
      }
      if (!dry) { sgConfig_('sg_routes', JSON.stringify(rep)); routesUpsert_(kept); }
    } catch (e5) { summary.errors.push('routes: ' + e5.message); }
    // ---- the work actually done: completed and skipped visits, last 45 days ----
    try { summary.jobs = sgPullJobs_(dry); } catch (e6) { summary.errors.push('jobs: ' + e6.message); }
    // ---- leads from Sweep&Go's own form, if any are new to us ----
    try {
      var sgl = sgAll_('/api/v1/leads/list'), newLeads = [];
      var data3 = sh.getDataRange().getValues(), have = {};
      for (var r3 = 1; r3 < data3.length; r3++) { var dd = sgDigits_(data3[r3][HEADERS.indexOf('phone')]); if (dd) have['p' + dd] = 1; var ee = String(data3[r3][HEADERS.indexOf('email')] || '').trim().toLowerCase(); if (ee) have['e' + ee] = 1; have['s' + String(data3[r3][iId])] = 1; }
      sgl.forEach(function(L) {
        var ph = sgDigits_(L.cell_phone) || sgDigits_(L.home_phone), em = String(L.email || '').trim().toLowerCase();
        var lid = ph ? 'p' + ph : 'sgl' + String(L.lead || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 20);
        if ((ph && have['p' + ph]) || (em && have['e' + em]) || have['s' + lid]) return;
        if (/delet|archiv|convert/i.test(String(L.status || ''))) return;
        have['s' + lid] = 1;
        var l = { id: lid, created: new Date().toISOString(), type: 'ENQUIRY', name: String(L.name || '').trim(), phone: ph, email: em, address: String(L.address || '') + (L.zip_code ? ', ' + L.zip_code : ''), zip: String(L.zip_code || ''),
                  service: '', dogs: '', yard: '', deodorize: '', hero: '', price: '', manual: '', honored: '', notes: 'Came in through Sweep&Go\u2019s own form.', status: 'new', crmnotes: '[SRC:Sweep&Go form] [QA:w] [SGID:' + String(L.lead || '') + '] ', updated: new Date().toISOString() };
        newLeads.push(HEADERS.map(function(h) { return safeCell_(l[h] == null ? '' : l[h]); }));
      });
      if (newLeads.length && !dry) sh.getRange(sh.getLastRow() + 1, 1, newLeads.length, HEADERS.length).setValues(newLeads);
      summary.leads = newLeads.length;
    } catch (e7) { summary.errors.push('leads: ' + e7.message); }
    // ---- commercial accounts: one row per location, with its subscriptions ----
    try { summary.commercial = sgCommercial_(dry, sh, latest, byName); } catch (e8) { summary.errors.push('commercial: ' + e8.message); }
    summary.finished = new Date().toISOString();
    if (!dry) sgConfig_('sg_last_sync', JSON.stringify({ at: summary.finished, clients: summary.clients, added: summary.added, updated: summary.updated, pinned: summary.pinned, invoices: summary.invoices, jobs: summary.jobs || 0, leads: summary.leads || 0, errors: summary.errors.slice(0, 3) }));
  } finally { lock.releaseLock(); }
  return summary;
}
/* ---- the routes sheet: one row per driver per day, kept for good ----
   Miles, minutes, driving minutes, stops and the day's price, from Sweep&Go's
   own route report. The mileage log: at the standard rate a year of these
   is real money off the taxes, and nobody was writing it down. */
var ROUTES_HEADERS = ['date','who','miles','minutes','drive','clean','jobs','price'];
function routesSheet_() {
  var ss = sheet_().getParent(), sh = ss.getSheetByName('routes');
  if (!sh) { sh = ss.insertSheet('routes'); sh.appendRow(ROUTES_HEADERS); try { sh.getRange(1, 1, sh.getMaxRows(), ROUTES_HEADERS.length).setNumberFormat('@'); } catch (e) {} }
  return sh;
}
function routesUpsert_(rows) {
  if (!rows.length) return 0;
  var sh = routesSheet_(), W = ROUTES_HEADERS.length, have = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, W).getValues() : [];
  var key = function(r) { return String(r[0]).slice(0, 10) + '|' + sgNorm_(r[1]); }, fresh = {}; rows.forEach(function(r) { fresh[key(r)] = r; });
  var out = have.filter(function(r) { return !fresh[key(r)]; }).concat(rows).map(function(r) { return r.map(function(v) { return safeCell_(v == null ? '' : v); }); });
  out.sort(function(a, b) { return String(a[0]) < String(b[0]) ? -1 : 1; });
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, W).clearContent();
  sh.getRange(2, 1, out.length, W).setValues(out);
  return out.length;
}
/* Back to the start of last year, a hundred days a run, in its own runs
   after the first billing pull; stops by itself when it reaches the start. */
var ROUTES_BACK_TO = (new Date().getFullYear() - 1) + '-01-01';
function sgRoutesBackfill() {
  try { ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'sgRoutesBackfill') ScriptApp.deleteTrigger(t); }); } catch (e0) {}
  var sh = routesSheet_(), have = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().map(function(r) { return String(r[0]).slice(0, 10); }) : [];
  var oldest = have.length ? have.sort()[0] : new Date().toISOString().slice(0, 10);
  var rows = [], d = new Date(oldest + 'T12:00:00'), n = 0, from = '';
  while (n < 100) {
    d.setDate(d.getDate() - 1); var ds = d.toISOString().slice(0, 10); if (ds < ROUTES_BACK_TO) break;
    from = ds; n++;
    try { var rr = sgFetch_('/api/v2/report/route_planning_report?date=' + ds); (rr.route_reports || []).forEach(function(x) { rows.push([ds, x.assigned_to_name || '', x.distance || 0, x.duration || 0, x.driving_time || 0, x.cleanup_time || 0, x.number_of_jobs || 0, x.price || 0]); }); }
    catch (e) { break; }
  }
  // a day with no route still counts as looked at: mark it so the next run moves on
  if (from && !rows.some(function(r) { return r[0] === from; })) rows.push([from, '', 0, 0, 0, 0, 0, 0]);
  routesUpsert_(rows);
  var done = !from || from <= ROUTES_BACK_TO;
  if (!done) { try { ScriptApp.newTrigger('sgRoutesBackfill').timeBased().after(60 * 1000).create(); } catch (e2) {} }
  Logger.log('Routes backfill: ' + rows.length + ' rows, back to ' + (from || oldest) + (done ? ', done' : ', more in a minute'));
  return { ok:true, rows: rows.length, from: from, done: done };
}
/* Miles by month, from the routes sheet. */
function mileage_() {
  var sh = sheet_().getParent().getSheetByName('routes'), months = {}, days = {};
  if (sh && sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, ROUTES_HEADERS.length).getValues().forEach(function(r) {
    var d = String(r[0] || '').slice(0, 10), mi = parseFloat(r[2]) || 0; if (!/^\d{4}-\d{2}/.test(d) || !mi) return;
    var mk = d.slice(0, 7), m = months[mk] || (months[mk] = { miles: 0, days: {} }); m.miles += mi; m.days[d] = 1;
  });
  var out = {}; Object.keys(months).sort().forEach(function(k) { out[k] = { miles: Math.round(months[k].miles), days: Object.keys(months[k].days).length }; });
  return out;
}
function mileageCsv_() { var m = mileage_(); return 'month,miles,days_driven\n' + Object.keys(m).map(function(k) { return [k, m[k].miles, m[k].days].join(','); }).join('\n') + '\n'; }
/* No subscription by Sweep&Go's own flag AND no recurring invoice inside
   45 days: out of the count. One invoiced this month is real and stays in.
   (Sweep&Go's off_schedule field, kept as [OS:1], is the customer's "off
   schedule" text-notification opt-in, not a schedule status: ignored.) */
function sgOutOfCount_(notes, name, paying) {
  if (!/\[SS:none\]/.test(String(notes || ''))) return false;
  if (/\[BE:[^\]]+\]/.test(String(notes || ''))) return false;   // billed in QuickBooks, or paid for by another customer: Sweep&Go's money says nothing about them
  var k = sgNorm_(name), aka = (String(notes || '').match(/\[AKA:([^\]]*)\]/) || [])[1];
  return !(paying[k] || (aka && paying[sgNorm_(aka)]));
}
/* The last recurring monthly invoice per customer, from the billing sheet
   (yesterday's pull is fine): what Sweep&Go actually charges them. Only
   invoices inside 45 days count, and not initial or prorated ones. */
function sgLastInvoices_() {
  var sh = sheet_().getParent().getSheetByName('billing'); if (!sh || sh.getLastRow() < 2) return {};
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, BILLING_HEADERS.length).getValues(), H = {}; BILLING_HEADERS.forEach(function(h, i) { H[h] = i; });
  var cut = new Date(Date.now() - 45 * 86400000).toISOString().slice(0, 10), out = {};
  rows.forEach(function(r) {
    if (r[H.kind] !== 'invoice' || r[H.type] === 'one-time') return;
    var when = String(r[H.date] || '').slice(0, 10), st = String(r[H.status] || ''), iv = String(r[H.interval] || '').toLowerCase();
    if (when < cut || st === 'voided' || st === 'void' || /initial|prorat/.test(iv) || (iv && iv !== 'monthly')) return;
    var k = sgNorm_(r[H.client]), tot = parseFloat(r[H.total]) || 0; if (!k || !tot) return;
    if (!out[k] || when > out[k].date) out[k] = { date: when, total: tot };
  });
  return out;
}
/* Commercial accounts from Sweep&Go's commercial side: one tracker row per
   location, priced from the commercial subscriptions, typed "commercial".
   Their invoices and visits already come through under the company name. */
function sgCommercial_(dry, sh, latest, byName) {
  var subs = [], clients = [], n = 0;
  try { subs = sgAll_('/api/v2/commercial/subscriptions', 'subscriptions'); } catch (e) { return 0; }   // no commercial side on this account
  try { clients = sgAll_('/api/v2/commercial_clients/active').concat(sgAll_('/api/v2/commercial_clients/inactive')); } catch (e2) {}
  var byLoc = {};
  subs.forEach(function(sb) {
    var k = sgNorm_(sb.commercial_client) + '|' + sgNorm_(sb.commercial_location), b = byLoc[k] || (byLoc[k] = { monthly: 0, start: '', end: '', active: false, reason: '', plan: '' });
    var active = /^(active|paused)$/i.test(String(sb.status || '')), plan = sgPlan_(sb.frequency) || 'weekly';
    if (active) { b.active = true; b.monthly += sgMonthly_(sb, plan); b.plan = plan; }
    if (!b.start || (sb.start_date && sb.start_date < b.start)) b.start = sb.start_date || b.start;
    if (!active) { b.end = sb.canceled_at ? String(sb.canceled_at).slice(0, 10) : (sb.end_date || b.end); b.reason = sb.termination_reason || b.reason; }
  });
  var data = sh.getDataRange().getValues(), today = new Date().toISOString().slice(0, 10), appended = [];
  clients.forEach(function(c) {
    var locs = c.locations && c.locations.length ? c.locations : [{ location: c.client, name: '', status: c.status }];
    locs.forEach(function(L) {
      var name = String(c.name || '').trim() + (locs.length > 1 && L.name ? ' \u2013 ' + String(L.name).trim() : '');
      var b = byLoc[sgNorm_(c.name) + '|' + sgNorm_(L.name)] || byLoc[sgNorm_(c.name) + '|'] || null;
      var active = String(c.status || '').toLowerCase() === 'active' && String(L.status || 'active').toLowerCase() === 'active';
      var id = byName[sgNorm_(name)] || '';
      if (!id) Object.keys(byName).forEach(function(nm) { if (!id && nm.indexOf(sgNorm_(c.name)) === 0 && latest[byName[nm]] && latest[byName[nm]].row >= 0 && String(data[latest[byName[nm]].row][HEADERS.indexOf('service')] || '').toLowerCase() === 'commercial') id = byName[nm]; });
      if (!id) id = 'sg' + String(L.location || c.client || sgNorm_(name)).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 24);
      if (!active && !b && !latest[id]) return;
      var total = b && b.active ? Math.round(b.monthly) : 0, price = total ? '$' + total + '/mo' : '';
      var set = { SGID: String(L.location || c.client || ''), CM: '1', DAY: sgDayKeys_(L.service_days), CD: (b && b.start) || '', CX: active ? '' : ((b && b.end) || ''), CXR: active ? '' : sgReason_(b && b.reason) };
      var status = active ? 'closed' : 'cancelled';
      if (latest[id] && latest[id].row >= 0) {
        var row = data[latest[id].row], notes = sgSetMarkers_(String(row[HEADERS.indexOf('crmnotes')] || ''), set), newRow = row.slice(), touched = false;
        if (sgNorm_(row[HEADERS.indexOf('name')]) !== sgNorm_(c.name) && sgNorm_(row[HEADERS.indexOf('name')]) !== sgNorm_(name)) notes = sgSetMarkers_(notes, { AKA: String(c.name || '').trim() });
        var ch = { status: status, crmnotes: notes, service: 'commercial' }; if (price) ch.price = price; if (!row[HEADERS.indexOf('name')]) ch.name = name;
        if (L.billing_address && !row[HEADERS.indexOf('address')]) ch.address = [L.billing_address, L.billing_city, L.billing_zip].filter(Boolean).join(', ');
        if (L.billing_zip && !row[HEADERS.indexOf('zip')]) ch.zip = String(L.billing_zip);
        Object.keys(ch).forEach(function(h) { var col = HEADERS.indexOf(h); if (col < 0) return; if (h === 'crmnotes' ? sgNotesEqual_(row[col], ch[h]) : String(row[col] || '') === String(ch[h])) return; newRow[col] = safeCell_(ch[h]); touched = true; });
        if (touched) { newRow[HEADERS.indexOf('updated')] = new Date().toISOString(); if (!dry) sh.getRange(latest[id].row + 1, 1, 1, HEADERS.length).setValues([newRow]); data[latest[id].row] = newRow; n++; }
      } else if (!latest[id]) {
        var l = { id: id, created: (b && b.start ? b.start + 'T12:00:00.000Z' : new Date().toISOString()), type: 'SAVED', name: name, phone: '', email: String(L.email || ''), address: [L.billing_address, L.billing_city, L.billing_zip].filter(Boolean).join(', '), zip: String(L.billing_zip || ''),
                  service: 'commercial', dogs: '', yard: '', deodorize: 'no', hero: '', price: price, manual: '', honored: '', notes: '', status: status, crmnotes: sgSetMarkers_('[IC:w] [QA:a] Commercial account, synced from Sweep&Go ' + today + '.', set), updated: new Date().toISOString() };
        appended.push(HEADERS.map(function(h) { return safeCell_(l[h] == null ? '' : l[h]); })); latest[id] = { row: -2, key: l.created }; n++;
      }
    });
  });
  if (appended.length && !dry) sh.getRange(sh.getLastRow() + 1, 1, appended.length, HEADERS.length).setValues(appended);
  return n;
}
/* The billing pull as its own run: invoices and payments into their sheet,
   then a CONFIG row with the result, then its one-off trigger removed. */
function sgScheduleBilling_() {
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'sgBillingSync') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sgBillingSync').timeBased().after(60 * 1000).create();
}
function sgBillingSync() {
  try { ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'sgBillingSync') ScriptApp.deleteTrigger(t); }); } catch (e0) {}
  var lock = LockService.getScriptLock(); if (!lock.tryLock(30000)) return { ok:false, error:'busy' };
  var out = { ok:true, started: new Date().toISOString() };
  try { var r = sgPullBilling_(false); out.rows = r.rows; out.full = r.full; out.fetched = r.fetched; }
  catch (e) { out.ok = false; out.error = String(e && e.message || e).slice(0, 200); }
  finally { lock.releaseLock(); }
  // the mileage log back to last January, a hundred days a run, when there is little of it yet
  try { var rs = sheet_().getParent().getSheetByName('routes'); if (!rs || rs.getLastRow() < 60) { ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'sgRoutesBackfill') ScriptApp.deleteTrigger(t); }); ScriptApp.newTrigger('sgRoutesBackfill').timeBased().after(90 * 1000).create(); out.backfill = 'scheduled'; } } catch (e3) {}
  out.finished = new Date().toISOString();
  try { sgConfig_('sg_last_billing', JSON.stringify(out)); } catch (e2) {}
  Logger.log('Billing pull: ' + JSON.stringify(out));
  return out;
}
/* The first sync after install, in its own run so install itself is quick. */
function sgSyncOnce() {
  try { ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'sgSyncOnce') ScriptApp.deleteTrigger(t); }); } catch (e0) {}
  var s = sgSync();
  Logger.log('First sync: ' + JSON.stringify(s, null, 1));
  return s;
}
/* Read back how the last sync and the last billing pull went. */
function sgStatus() {
  var a = cfg_('sg_last_sync'), b = cfg_('sg_last_billing');
  Logger.log('Last sync: ' + (a || 'none yet'));
  Logger.log('Last billing pull: ' + (b || 'none yet'));
  return { sync: a, billing: b };
}
/* A CONFIG row the tracker reads like any other setting. */
function sgConfig_(name, value) {
  var sh = sheet_(), l = { id: 'cfg_' + name, created: new Date().toISOString(), type: 'CONFIG', name: name, notes: value, status: 'config', crmnotes: '' };
  var data = sh.getDataRange().getValues(), iId = HEADERS.indexOf('id');
  for (var i = data.length - 1; i >= 1; i--) {
    if (String(data[i][iId]) === l.id) { sh.getRange(i + 1, HEADERS.indexOf('notes') + 1).setValue(safeCell_(value)); sh.getRange(i + 1, HEADERS.indexOf('created') + 1).setValue(l.created); return; }
  }
  sh.appendRow(HEADERS.map(function(h) { return safeCell_(l[h] == null ? '' : l[h]); }));
}
/* The billing sheet: one row per invoice, one per payment. Rewritten whole
   on every sync - it is a copy of Sweep&Go, not a record of our own. */
var BILLING_HEADERS = ['kind','number','date','client','type','status','total','paid','remaining','interval','period_start','pay_type','description','period_end','next_try'];
function billingSheet_() {
  var ss = sheet_().getParent(), sh = ss.getSheetByName('billing');
  if (!sh) { sh = ss.insertSheet('billing'); sh.appendRow(BILLING_HEADERS); try { sh.getRange(1, 1, sh.getMaxRows(), BILLING_HEADERS.length).setNumberFormat('@'); } catch (e) {} }
  else if (sh.getLastColumn() < BILLING_HEADERS.length) { try { sh.getRange(1, 1, 1, BILLING_HEADERS.length).setValues([BILLING_HEADERS]); } catch (e) {} }   // older sheet: the new columns get their names; the next full pull fills them
  return sh;
}
function sgPullBilling_(dry, wantFull) {
  var sh = billingSheet_(), W = BILLING_HEADERS.length, H = {}; BILLING_HEADERS.forEach(function(h, i) { H[h] = i; });
  var existing = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, W).getValues() : [];
  // the whole history the first time and every Sunday (self-healing); otherwise the last 60 days of what we already have, refreshed
  var newest = ''; existing.forEach(function(r) { var d = String(r[H.date] || ''); if (d > newest) newest = d; });
  var full = !!wantFull || !existing.length || !newest || new Date().getDay() === 0;
  var cutoff = full ? '' : new Date(new Date(newest + 'T12:00:00').getTime() - 60 * 86400000).toISOString().slice(0, 10);
  var stop = cutoff ? function(v) { return sgWhen_(v) < cutoff; } : null;
  var rows = [], seen = {};
  var add = function(v, kind) {
    if (!v.invoice_number || seen[v.invoice_number]) return; seen[v.invoice_number] = 1;
    var isOne = kind === 'one-time' || /one[_ -]?time/i.test(String(v.type || ''));
    rows.push(['invoice', v.invoice_number, String(v.created_at || '').slice(0, 10), v.client_name || v.commercial_client || '', isOne ? 'one-time' : (v.type || 'subscription'), String(v.status || '').toLowerCase(), v.total, v.paid, v.remaining, v.billing_interval || '', String(v.period_start || '').slice(0, 10), v.pay_method || '', '', String(v.period_end || '').slice(0, 10), String(v.next_try_charging || '').slice(0, 10)]);
  };
  // the docs list two types: recurring and one_time
  sgAllUntil_('/api/v2/invoices?type=recurring', 'invoices', stop).forEach(function(v) { add(v, 'recurring'); });
  try { sgAllUntil_('/api/v2/invoices?type=one_time', 'invoices', stop).forEach(function(v) { add(v, 'one-time'); }); }
  catch (e) { try { sgAllUntil_('/api/v2/invoices', 'invoices', stop).forEach(function(v) { add(v, ''); }); } catch (e2) {} }
  sgAllUntil_('/api/v2/payments', 'payments', stop).forEach(function(p) {
    rows.push(['payment', '', String(p.date || '').slice(0, 10), p.client_name || p.commercial_client || '', p.type || '', String(p.status || '').toLowerCase(), p.amount, p.amount, p.tip_amount || '', '', '', p.type || '', String(p.description || '').slice(0, 80), '', '']);
  });
  if (dry) return { rows: rows.length, full: full, fetched: rows.length };
  // a partial pull replaces only the window it covers; everything older stays as it was
  var keep = full ? [] : existing.filter(function(r) { return String(r[H.date] || '') < cutoff; });
  var fresh = (full ? rows : rows.filter(function(r) { return String(r[2] || '') >= cutoff; })).map(function(r) { return r.map(function(v) { return safeCell_(v == null ? '' : v); }); });
  var all = keep.concat(fresh);
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, W).clearContent();
  if (all.length) sh.getRange(2, 1, all.length, W).setValues(all);
  return { rows: all.length, full: full, fetched: rows.length };
}
/* The jobs sheet: one row per visit Sweep&Go recorded, completed or
   skipped, for the last 45 days. Real minutes on site, real skip reasons. */
var JOBS_HEADERS = ['date','client','zip','status','skip_reason','start','end','minutes','dogs','plan','price','tech','commercial'];
var JOBS_DAYS = 45;
function jobsSheet_() {
  var ss = sheet_().getParent(), sh = ss.getSheetByName('jobs');
  if (!sh) { sh = ss.insertSheet('jobs'); sh.appendRow(JOBS_HEADERS); try { sh.getRange(1, 1, sh.getMaxRows(), JOBS_HEADERS.length).setNumberFormat('@'); } catch (e) {} }
  return sh;
}
/* What Sweep&Go's two reports actually look like, with every value masked
   (each letter an "a", each digit a "9") so no name, address or amount
   leaves the script. Two fixes in one week came from guessing a field's
   format (a 31-day limit, a duration in hours:minutes:seconds); this lets
   the format be looked at instead. Owner only. */
function sgMask_(o) {
  var out = {}; Object.keys(o || {}).forEach(function(k) { var v = o[k]; out[k] = v == null ? 'null' : typeof v === 'object' ? (Array.isArray(v) ? 'list of ' + v.length : 'object') : (typeof v) + ':' + String(v).slice(0, 24).replace(/[A-Za-z]/g, 'a').replace(/\d/g, '9'); });
  return out;
}
function sgShape_() {
  SG_DEADLINE = Date.now() + 60 * 1000;
  var out = { ok: true }, day = new Date(Date.now() - 86400000).toISOString().slice(0, 10), wk = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  try { var j = sgFetch_('/api/v2/report/completed_jobs_report?date_from=' + wk + '&date_to=' + day); out.jobsTop = Object.keys(j).filter(function(k) { return k !== 'job_list'; }).reduce(function(m, k) { m[k] = typeof j[k] === 'object' ? 'object' : String(j[k]).slice(0, 30); return m; }, {}); out.jobs = (j.job_list || []).length; out.job = sgMask_((j.job_list || []).filter(function(x) { return /complet/i.test(String(x.status_name)); })[0] || (j.job_list || [])[0]); out.statuses = (j.job_list || []).reduce(function(m, x) { var k = String(x.status_name || ''); m[k] = (m[k] || 0) + 1; return m; }, {}); } catch (e) { out.jobsError = String(e.message).slice(0, 160); }
  try { var cl = sgFetch_('/api/v1/clients/active?page=1'), list = cl.data || cl.clients || (Array.isArray(cl) ? cl : []);
    out.clientTop = Object.keys(cl).filter(function(k) { return k !== 'data' && k !== 'clients'; }).reduce(function(m, k) { m[k] = typeof cl[k] === 'object' ? 'object' : String(cl[k]).slice(0, 30); return m; }, {});
    if (list[0]) { out.client = sgMask_(list[0]); Object.keys(list[0]).forEach(function(k) { var v = list[0][k]; if (v && typeof v === 'object' && !Array.isArray(v)) out['client.' + k] = sgMask_(v); else if (Array.isArray(v) && v[0] && typeof v[0] === 'object') out['client.' + k + '[0]'] = sgMask_(v[0]); }); }
    // anything about a card or the terms, counted across the page (names only, never values)
    out.clientCardFields = {}; list.forEach(function(c) { Object.keys(c).forEach(function(k) { if (/card|payment|stripe|terms|tos|agree|consent|billing/i.test(k)) { var v = c[k], f = out.clientCardFields[k] || (out.clientCardFields[k] = {}); var kind = v == null || v === '' ? 'empty' : v === true || v === 1 || v === '1' ? 'yes' : v === false || v === 0 || v === '0' ? 'no' : typeof v; f[kind] = (f[kind] || 0) + 1; } }); });
  } catch (eC) { out.clientError = String(eC.message).slice(0, 160); }
  try { var r = null; for (var i = 1; i <= 7 && !r; i++) { var rd = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10), rr = sgFetch_('/api/v2/report/route_planning_report?date=' + rd); if ((rr.route_reports || []).length) { r = rr; out.routeDate = rd; } }
    if (r) { out.routeTop = Object.keys(r).filter(function(k) { return k !== 'route_reports'; }).reduce(function(m, k) { m[k] = typeof r[k] === 'object' ? 'object' : String(r[k]).slice(0, 30); return m; }, {}); out.route = sgMask_(r.route_reports[0]); } } catch (e2) { out.routeError = String(e2.message).slice(0, 160); }
  return out;
}
/* Minutes at a stop. The clock times first: Sweep&Go's "duration" turned out
   to be hours:minutes:seconds on the real account, and reading it as
   minutes:seconds made every stop about 0.1 of a minute (Jesse's card showed
   "Min/stop 0.1"). Start to end cannot be misread. */
function sgMinutes_(j) {
  if (j.start_time && j.end_time) { var ms = new Date(String(j.end_time).replace(' ', 'T')) - new Date(String(j.start_time).replace(' ', 'T')); if (ms > 0 && ms < 6 * 3600000) return ms / 60000; }
  var d = String(j.duration || '').match(/^(\d+):(\d+)(?::(\d+))?/);
  if (d) return d[3] != null ? parseInt(d[1], 10) * 60 + parseInt(d[2], 10) + parseInt(d[3], 10) / 60 : parseInt(d[1], 10) + parseInt(d[2], 10) / 60;
  return 0;
}
/* The same for a row already in the jobs sheet: its start and end (HH:MM)
   are trusted over the minutes column, which older rows hold misread. */
function clockMin_(v) { if (v instanceof Date) return v.getHours() * 60 + v.getMinutes(); var m = String(v || '').match(/^(\d{1,2}):(\d{2})/); return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : -1; }
function rowMinutes_(r, H) {
  var a = clockMin_(r[H.start]), b = clockMin_(r[H.end]), kept = parseFloat(r[H.minutes]) || 0;
  if (a < 0 || b < 0 || b < a || b - a >= 360) return kept;
  return Math.abs(kept - (b - a)) <= 1.5 ? kept : b - a;   // a fresh row's own figure has the seconds in it
}
/* Sweep&Go began refusing this report for more than 31 days at a time in
   December 2026 ("The date range cannot exceed 31 days, including both
   dates"), which failed the visits half of every sync. Ask in windows of
   31 days and join them. */
var SG_JOBS_MAX_DAYS = 31;
function sgJobsRange_(from, to) {
  var out = [], a = from, guard = 0;
  while (a <= to && guard++ < 12) {
    var b = dayShift_(a, SG_JOBS_MAX_DAYS - 1); if (b > to) b = to;
    out = out.concat(sgFetch_('/api/v2/report/completed_jobs_report?date_from=' + a + '&date_to=' + b).job_list || []);
    a = dayShift_(b, 1);
  }
  return out;
}
function jobRows_(list) {
  return list.map(function(j) {
    var dogs = (String(j.service_plan_name || '').match(/^(\d+)d/) || [])[1] || '';
    return [String(j.date || '').slice(0, 10), j.commercial_name || ((j.first_name || '') + ' ' + (j.last_name || '')).trim(), String(j.zip || ''), String(j.status_name || '').toLowerCase(), j.skip_reason_title || '',
            String(j.start_time || '').slice(11, 16), String(j.end_time || '').slice(11, 16), Math.round(sgMinutes_(j) * 10) / 10, dogs, j.service_plan_slug || j.service_plan_name || '', j.price || '', j.assigned_to_name || '', j.commercial_name ? 1 : 0];
  });
}
/* Jesse: "we need to already keep more then 45 days of stats. We should be
   keeping as much data as possible." The jobs sheet used to be wiped and
   refilled with the last 45 days on every sync. Now only the days just
   asked for are replaced; everything older stays for good. If Sweep&Go
   answers with nothing for days we already hold, what we hold is kept. */
function jobsUpsert_(rows, from, to) {
  var sh = jobsSheet_(), W = JOBS_HEADERS.length, have = sh.getLastRow() > 1 ? sh.getRange(2, 1, sh.getLastRow() - 1, W).getValues() : [];
  var day = function(r) { var v = r[0]; return (v instanceof Date ? v.toISOString() : String(v || '')).slice(0, 10); };
  if (!rows.length) return have.length;
  var out = have.filter(function(r) { var d = day(r); return d && (d < from || d > to); }).map(function(r) { r[0] = day(r); return r; })
    .concat(rows.map(function(r) { return r.map(function(v) { return safeCell_(v == null ? '' : v); }); }));
  out.sort(function(x, y) { return String(x[0]) < String(y[0]) ? -1 : String(x[0]) > String(y[0]) ? 1 : 0; });
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, W).clearContent();
  if (out.length) sh.getRange(2, 1, out.length, W).setValues(out);
  return out.length;
}
function sgPullJobs_(dry) {
  var to = new Date().toISOString().slice(0, 10), from = new Date(Date.now() - JOBS_DAYS * 86400000).toISOString().slice(0, 10);
  // newest window first and each one saved as it arrives, so a slow or
  // refused second window still leaves this month's visits up to date
  var b = to, total = 0, err = null, guard = 0;
  while (b >= from && guard++ < 6) {
    var a = dayShift_(b, -(SG_JOBS_MAX_DAYS - 1)); if (a < from) a = from;
    var list; try { list = sgFetch_('/api/v2/report/completed_jobs_report?date_from=' + a + '&date_to=' + b).job_list || []; } catch (e) { err = e; break; }
    var rows = jobRows_(list); total += rows.length;
    if (!dry) jobsUpsert_(rows, a, b);
    b = dayShift_(a, -1);
  }
  if (err) throw new Error((total ? total + ' visits kept, then ' : '') + err.message);
  // and the years before, in runs of their own until Sweep&Go has nothing older
  if (!dry) { try { if (!PropertiesService.getScriptProperties().getProperty('JOBS_BACK_DONE')) sgScheduleJobsBackfill_(); } catch (e2) {} }
  return total;
}
/* Everything Sweep&Go still holds from before the sheet's oldest day, two
   31-day windows a run, a few minutes apart. It stops by itself once twelve windows in a row come
   back empty (a year with no visits: before the business was on
   Sweep&Go) and never runs again after that. */
var JOBS_BACK_STOP = '2015-01-01', JOBS_BACK_EMPTY_STOP = 12, JOBS_BACK_PER_RUN = 2;
function sgScheduleJobsBackfill_(minutes) {
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'sgJobsBackfill') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sgJobsBackfill').timeBased().after((minutes || 3) * 60 * 1000).create();
}
function sgJobsBackfill() {
  try { ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'sgJobsBackfill') ScriptApp.deleteTrigger(t); }); } catch (e0) {}
  var props = PropertiesService.getScriptProperties(); if (props.getProperty('JOBS_BACK_DONE')) return { ok:true, done:true };
  var lock = LockService.getScriptLock(); if (!lock.tryLock(30000)) return { ok:false, error:'busy' };
  SG_DEADLINE = Date.now() + 150 * 1000;   // short runs: the lock is free again for a sync within a few minutes
  try {
    var sh = jobsSheet_(), oldest = '', limited = '';
    if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 1).getValues().forEach(function(r) { var v = r[0], d = (v instanceof Date ? v.toISOString() : String(v || '')).slice(0, 10); if (/^\d{4}-\d\d-\d\d$/.test(d) && (!oldest || d < oldest)) oldest = d; });
    var reached = String(props.getProperty('JOBS_BACK_TO') || ''), edge = oldest || new Date().toISOString().slice(0, 10);
    if (/^\d{4}-\d\d-\d\d$/.test(reached) && reached < edge) edge = reached;
    var start = edge, empties = parseInt(props.getProperty('JOBS_BACK_EMPTY'), 10) || 0, rows = [], n = 0;
    while (n < JOBS_BACK_PER_RUN && empties < JOBS_BACK_EMPTY_STOP && edge > JOBS_BACK_STOP) {
      var to = dayShift_(edge, -1), from = dayShift_(to, -(SG_JOBS_MAX_DAYS - 1)), list = [];
      // a window Sweep&Go refuses outright (too old) counts as an empty one, so a hard limit on how far back it goes ends the
      // pull instead of looping; "slow down" or out of time is neither empty nor the end: stop here and come back later
      try { list = sgFetch_('/api/v2/report/completed_jobs_report?date_from=' + from + '&date_to=' + to).job_list || []; }
      catch (e) { if (/ 429 |out of time/.test(String(e && e.message))) { limited = String(e.message); break; } list = []; }
      if (list.length) { rows = rows.concat(jobRows_(list)); empties = 0; } else empties++;
      edge = from; n++;
    }
    if (rows.length) jobsUpsert_(rows, edge, dayShift_(start, -1));
    var done = empties >= JOBS_BACK_EMPTY_STOP || edge <= JOBS_BACK_STOP;
    props.setProperty('JOBS_BACK_TO', edge); props.setProperty('JOBS_BACK_EMPTY', String(empties));
    if (done) props.setProperty('JOBS_BACK_DONE', new Date().toISOString().slice(0, 10));
    else { try { sgScheduleJobsBackfill_(limited ? 20 : 3); } catch (e2) {} }
    Logger.log('Visits backfill: ' + rows.length + ' visits, back to ' + edge + (done ? ', done' : limited ? ', Sweep&Go said slow down (' + limited + '), again in 20 minutes' : ', more in a few minutes'));
    return { ok:true, rows: rows.length, to: edge, done: done, limited: limited || undefined };
  } finally { try { lock.releaseLock(); } catch (e3) {} }
}
function median_(a) { if (!a.length) return 0; var s = a.slice().sort(function(x, y) { return x - y; }); var m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
/* The last 30 days of work, folded small: visits, minutes, skips and why,
   minutes a stop by dog count (median, so one long stop does not pull it),
   and each day with its real miles from the route report. */
function sgJobs_() {
  var sh = jobsSheet_(); if (sh.getLastRow() < 2) return { ok:true, empty:true };
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, JOBS_HEADERS.length).getValues(), H = {}; JOBS_HEADERS.forEach(function(h, i) { H[h] = i; });
  var cut = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  var out = { ok:true, days: 30, visits: 0, minutes: 0, timed: 0, skipped: 0, skipReasons: {}, byDogs: {}, byDate: {}, techs: {}, skippedBy: {}, rate: { byPlan: {}, byDogs: {}, byWeekday: {} }, byClient: {} };
  var mins = {}, WD = ['sun','mon','tue','wed','thu','fri','sat'], cm = {}, recent = {};
  var bump = function(map, k, price, m) { var b = map[k] || (map[k] = { n: 0, price: 0, min: 0 }); b.n++; b.price += price; b.min += m; };
  // each tech's own work over the whole 45 days: one short row a visit, no customer names
  var cut45 = new Date(Date.now() - JOBS_DAYS * 86400000).toISOString().slice(0, 10);
  var byTech = {}, techOf = function(r) { var t = String(r[H.tech] || '').trim(); return t ? (byTech[t] || (byTech[t] = { v: [], s: [], r: {}, m: {} })) : null; };
  // the day as it was worked: the first stop's start to the last stop's end, per tech per day
  var span = {};
  var monthOf = function(tk, mk) { return tk.m[mk] || (tk.m[mk] = { n: 0, sk: 0, min: 0, t: 0, rev: 0, d: {}, mins: [], mi: 0, out: 0, dr: 0 }); };
  rows.forEach(function(r) {
    var dv = r[H.date], dt = (dv instanceof Date ? dv.toISOString() : String(dv || '')).slice(0, 10); if (!dt) return;
    var tk = techOf(r), tst = String(r[H.status] || ''), fresh = dt >= cut45;
    if (tk) {
      var mo = monthOf(tk, dt.slice(0, 7));
      if (/skip/.test(tst)) { mo.sk++; if (fresh) tk.s.push([dt, String(r[H.skip_reason] || 'no reason given').slice(0, 40)]); }
      else if (/complet|done/.test(tst)) {
        var tm = rowMinutes_(r, H), tok = tm > 0 && tm < 180, tp = parseFloat(r[H.price]) || 0;
        mo.n++; mo.rev += tp; mo.d[dt] = 1; if (tok) { mo.min += tm; mo.t++; mo.mins.push(tm); }
        var c1 = clockMin_(r[H.start]), c2 = clockMin_(r[H.end]);
        if (c1 >= 0 && c2 >= c1) { var sk2 = String(r[H.tech]).trim() + '|' + dt, sp = span[sk2] || (span[sk2] = [c1, c2]); if (c1 < sp[0]) sp[0] = c1; if (c2 > sp[1]) sp[1] = c2; }
        if (fresh) tk.v.push([dt, tok ? Math.round(tm * 10) / 10 : 0, String(r[H.dogs] || ''), Math.round(tp * 100) / 100]);
      }
    }
    if (!fresh) return;   // everything below is about the last 45 days
    // the last five visits at each house, over the whole 45 days the sheet holds
    var nm = String(r[H.client] || ''); if (nm) { var rc = recent[nm] || (recent[nm] = []); rc.push({ d: dt, min: Math.round(rowMinutes_(r, H)), who: String(r[H.tech] || '').split(' ')[0], skip: /skip/.test(String(r[H.status] || '')) ? String(r[H.skip_reason] || 'skipped') : '' }); }
    if (dt < cut) return;
    var st = String(r[H.status] || ''), m = rowMinutes_(r, H), dogs = String(r[H.dogs] || '') || '?';
    var day = out.byDate[dt] || (out.byDate[dt] = { visits: 0, skipped: 0, minutes: 0, price: 0 });
    if (/skip/.test(st)) { out.skipped++; day.skipped++; var why = String(r[H.skip_reason] || 'no reason given'); out.skipReasons[why] = (out.skipReasons[why] || 0) + 1; var who = String(r[H.client] || ''); if (who) out.skippedBy[who] = (out.skippedBy[who] || 0) + 1; return; }
    if (!/complet|done/.test(st)) return;
    var price = parseFloat(r[H.price]) || 0;
    out.visits++; day.visits++; day.price += price;
    if (r[H.tech]) out.techs[r[H.tech]] = (out.techs[r[H.tech]] || 0) + 1;
    if (m > 0 && m < 180) {
      out.minutes += m; out.timed++; day.minutes += m; (mins[dogs] = mins[dogs] || []).push(m);
      var who2 = String(r[H.client] || ''); if (who2) { var cc = cm[who2] || (cm[who2] = { mins: [], price: 0, n: 0 }); cc.mins.push(m); cc.price += price; cc.n++; }
      if (price > 0) {
        var plan = String(r[H.plan] || '').toLowerCase().replace(/[^a-z]/g, '') || 'other';
        plan = /twotimes|2xw|twice/.test(plan) ? 'twice a week' : /biweek|everyother|bw/.test(plan) ? 'every other week' : /month|1xm/.test(plan) ? 'monthly' : /week|1xw/.test(plan) ? 'weekly' : plan;
        bump(out.rate.byPlan, plan, price, m); bump(out.rate.byDogs, dogs, price, m);
        var wd = WD[new Date(dt + 'T12:00:00').getDay()]; bump(out.rate.byWeekday, wd, price, m);
      }
    }
  });
  Object.keys(mins).forEach(function(k) { out.byDogs[k] = { n: mins[k].length, median: Math.round(median_(mins[k]) * 10) / 10 }; });
  Object.keys(cm).forEach(function(k) { var c = cm[k]; out.byClient[k] = { n: c.n, med: Math.round(median_(c.mins) * 10) / 10, price: Math.round(c.price / c.n * 100) / 100 }; });
  ['byPlan', 'byDogs', 'byWeekday'].forEach(function(g) { Object.keys(out.rate[g]).forEach(function(k) { var b = out.rate[g][k]; b.price = Math.round(b.price); b.min = Math.round(b.min); b.perHour = b.min ? Math.round(b.price / (b.min / 60)) : 0; }); });
  out.minutes = Math.round(out.minutes);
  Object.keys(out.byDate).forEach(function(k) { out.byDate[k].minutes = Math.round(out.byDate[k].minutes); out.byDate[k].price = Math.round(out.byDate[k].price); });
  // and their days on the road from the routes sheet: miles, minutes out, driving, cleaning, stops, dollars
  try {
    var rs = sheet_().getParent().getSheetByName('routes');
    if (rs && rs.getLastRow() > 1) rs.getRange(2, 1, rs.getLastRow() - 1, ROUTES_HEADERS.length).getValues().forEach(function(r) {
      var d = (r[0] instanceof Date ? r[0].toISOString() : String(r[0] || '')).slice(0, 10), w = String(r[1] || '').trim(); if (!w || !/^\d{4}-\d\d-\d\d$/.test(d)) return;
      var tw = byTech[w] || (byTech[w] = { v: [], s: [], r: {}, m: {} }), mw = monthOf(tw, d.slice(0, 7));
      mw.mi += parseFloat(r[2]) || 0; mw.out += parseFloat(r[3]) || 0; mw.dr += parseFloat(r[4]) || 0;
      if (d < cut45) return;
      tw.r[d] = [parseFloat(r[2]) || 0, parseFloat(r[3]) || 0, parseFloat(r[4]) || 0, parseFloat(r[5]) || 0, parseFloat(r[6]) || 0, parseFloat(r[7]) || 0];
    });
  } catch (eR) {}
  Object.keys(span).forEach(function(k) { var i = k.lastIndexOf('|'), w = k.slice(0, i), d = k.slice(i + 1), len = span[k][1] - span[k][0], tw = byTech[w]; if (!tw || len <= 0 || len > 16 * 60) return;
    var mo = tw.m[d.slice(0, 7)]; if (mo) mo.act = (mo.act || 0) + len;
    if (d >= cut45) (tw.a || (tw.a = {}))[d] = len; });
  // months, small: stops, skips, minutes, timed stops, dollars, days worked, median minutes, miles, minutes out, minutes driving
  Object.keys(byTech).forEach(function(w) { var M = byTech[w].m; Object.keys(M).forEach(function(k) { var x = M[k]; M[k] = { n: x.n, sk: x.sk, min: Math.round(x.min), t: x.t, rev: Math.round(x.rev), d: Object.keys(x.d).length, med: Math.round(median_(x.mins) * 10) / 10, mi: Math.round(x.mi), out: Math.round(x.out), dr: Math.round(x.dr), act: Math.round(x.act || 0) }; }); });
  out.byTech = byTech;
  out.recent = {}; Object.keys(recent).forEach(function(k) { out.recent[k] = recent[k].sort(function(a, b) { return a.d < b.d ? 1 : -1; }).slice(0, 5); });
  return out;
}
/* What the tracker's billing card shows: by month, billed (voids out),
   collected, unpaid; plus the unpaid list by customer. Small on purpose. */
function sgBilling_() {
  var sh = billingSheet_(); if (sh.getLastRow() < 2) return { ok:true, months: {}, unpaid: [], empty: true };
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, BILLING_HEADERS.length).getValues();
  var H = {}; BILLING_HEADERS.forEach(function(h, i) { H[h] = i; });
  var months = {}, unpaidBy = {}, lastPay = {}, last = {}, paid = {}, ptype = {}, pwhen = {};   // ptype: how each customer's newest invoice is paid: credit_card (a card is on file) or check (none is)
  // the first day money came in from each customer, one-time jobs included: Jesse's bonus counts a new customer only once they have paid
  var paidOn = function(who, when) { var k = sgNorm_(who); if (!k || !/^\d{4}-\d{2}-\d{2}/.test(when)) return; when = when.slice(0, 10); if (!paid[k] || when < paid[k]) paid[k] = when; };
  // the last day money moved for each customer: a recurring invoice or a payment that went through
  var touch = function(who, when) { var k = sgNorm_(who); if (!k || !/^\d{4}-\d{2}-\d{2}/.test(when)) return; when = when.slice(0, 10); if (!last[k] || when > last[k]) last[k] = when; };
  rows.forEach(function(r) {
    var mo = String(r[H.date] || '').slice(0, 7); if (!/^\d{4}-\d{2}$/.test(mo)) return;
    var m = months[mo] || (months[mo] = { billed: 0, onetime: 0, collected: 0, unpaid: 0, failed: 0, invoices: 0, tips: 0, customers: {} });
    var status = String(r[H.status] || ''), total = parseFloat(r[H.total]) || 0;
    if (r[H.kind] === 'invoice') {
      if (status === 'voided' || status === 'void') return;
      if (r[H.type] !== 'one-time') touch(r[H.client], String(r[H.date] || ''));
      m.billed += total; m.invoices++;
      var pk = sgNorm_(r[H.client]), pd = String(r[H.date] || '');
      if (pk && r[H.pay_type] && (!pwhen[pk] || pd >= pwhen[pk])) { pwhen[pk] = pd; ptype[pk] = String(r[H.pay_type]); }
      if (status === 'paid' && total > 0) paidOn(r[H.client], String(r[H.date] || ''));
      if (r[H.type] === 'one-time') m.onetime += total; else if (r[H.client]) m.customers[sgNorm_(r[H.client])] = 1;
      if (status !== 'paid') {
        var rem = r[H.remaining] !== '' && r[H.remaining] != null ? parseFloat(r[H.remaining]) : total;
        if (!(rem > 0)) rem = total;
        m.unpaid += rem;
        var u = unpaidBy[r[H.client]] || (unpaidBy[r[H.client]] = { name: r[H.client], owed: 0, n: 0, oldest: '', statuses: {}, items: [] });
        if (u.items.length < 24) u.items.push({ d: String(r[H.date] || '').slice(0, 10), a: Math.round(rem * 100) / 100, s: status });
        u.owed += rem; u.n++; u.statuses[status] = (u.statuses[status] || 0) + 1; if (!u.oldest || String(r[H.date]) < u.oldest) u.oldest = String(r[H.date]);
      }
    } else {
      var when = String(r[H.date] || ''), who = String(r[H.client] || '');
      if (status === 'succeeded' || status === 'paid') { m.collected += total; m.tips += parseFloat(r[H.remaining]) || 0; touch(who, when); if (total > 0) paidOn(who, when); }
      else if (status === 'failed') m.failed++;
      // the latest card result per customer: a failure with nothing good after it is a card to chase
      if (who && (status === 'succeeded' || status === 'failed') && (!lastPay[who] || when >= lastPay[who].when)) lastPay[who] = { when: when, status: status, amount: total };
    }
  });
  var cut60 = new Date(Date.now() - 60 * 86400000).toISOString().slice(0, 10);
  var declining = Object.keys(lastPay).filter(function(k) { return lastPay[k].status === 'failed' && lastPay[k].when >= cut60; }).map(function(k) { return { name: k, when: lastPay[k].when, amount: Math.round(lastPay[k].amount) }; }).sort(function(a, b) { return b.when < a.when ? -1 : 1; }).slice(0, 40);
  Object.keys(months).forEach(function(k) { months[k].customers = Object.keys(months[k].customers).length; ['billed','onetime','collected','unpaid','tips'].forEach(function(f) { months[k][f] = Math.round(months[k][f]); }); });
  var unpaid = Object.keys(unpaidBy).map(function(k) { var u = unpaidBy[k]; u.owed = Math.round(u.owed); return u; }).sort(function(a, b) { return b.owed - a.owed; }).slice(0, 40);
  return { ok:true, months: months, unpaid: unpaid, declining: declining, last: last, paid: paid, ptype: ptype, rows: rows.length };
}
/* The webhook. Sweep&Go posts here on the events ticked on the token. We
   never act on the body: we log the event and ask for a sync. */
function sgHook_(word, e) {
  var want = sgHookWord_();
  if (!want || word !== want) return { ok:false, error:'no' };
  var raw = (e && e.postData && e.postData.contents) || '', ev = '';
  try { var b = JSON.parse(raw); ev = String(b.event || b.type || b.event_type || b.name || ''); } catch (err) {}
  try {
    var ss = sheet_().getParent(), sh = ss.getSheetByName('hooks');
    if (!sh) { sh = ss.insertSheet('hooks'); sh.appendRow(['received', 'event', 'payload']); }
    sh.appendRow([new Date().toISOString(), safeCell_(ev.slice(0, 80)), safeCell_(raw.slice(0, 4000))]);
    if (sh.getLastRow() > 500) sh.deleteRows(2, sh.getLastRow() - 500);
  } catch (e2) {}
  // somebody signed up straight in Sweep&Go: the phones hear within minutes
  if (/onboarding|subscription[_: ]?created/i.test(ev)) {
    try { var b2 = JSON.parse(raw), who = String(b2.client_name || b2.name || ((b2.first_name || '') + ' ' + (b2.last_name || '')) || '').trim() || 'Someone', topic0 = pushTopic_();
      if (topic0) UrlFetchApp.fetch('https://ntfy.sh/' + encodeURIComponent(topic0), { method: 'post', contentType: 'text/plain; charset=utf-8', payload: who + ' just signed up in Sweep&Go (' + ev + '). The tracker picks them up within minutes.', headers: { 'Title': 'New sign-up in Sweep&Go', 'Tags': 'tada', 'Click': 'https://www.clpropetservices.com/hq-8k3v51/' }, muteHttpExceptions: true });
    } catch (e4) {}
  }
  /* A change worth syncing for. This used to run a whole sync at most every
     ten minutes, and Sweep&Go pings on every finished visit: on a working
     day that was dozens of full syncs, each one twenty-odd requests, until
     Sweep&Go's allowance for the day ran out and the tracker was shut out
     for hours (24, 26 and 28 Dec 2026). Now: a client or subscription
     change syncs at most once an hour; everything else (visits done,
     invoices, payments) at most once every four hours. The 4am sync and
     the Sync now button are as they were. */
  if (!/^(notification|staff|payroll|dog|organization)/.test(ev)) {
    try {
      var cache = CacheService.getScriptCache(), urgent = /client|subscription|onboard/i.test(ev);
      if (!cache.get(urgent ? 'sg_sync_hour' : 'sg_sync_slow') && !cache.get('sg_wait_until')) { cache.put('sg_sync_hour', '1', 3600); cache.put('sg_sync_slow', '1', 14400); sgSync(); }
    } catch (e3) {}
  }
  return { ok:true, event: ev };
}
/* The latest value of a CONFIG row, or ''. */
function cfg_(name) {
  try {
    var sh = sheet_(), rows = sh.getDataRange().getValues(), iT = HEADERS.indexOf('type'), iN = HEADERS.indexOf('name'), iV = HEADERS.indexOf('notes');
    for (var i = rows.length - 1; i >= 1; i--) if (String(rows[i][iT]) === 'CONFIG' && String(rows[i][iN]) === name) return String(rows[i][iV] == null ? '' : rows[i][iV]);
  } catch (e) {}
  return '';
}
/* ---- sign-up straight into Sweep&Go ----
   Jesse: "just get the client's main information inserted, I'll add the
   price and assign the person." Everything but the price goes across as
   typed. Sweep&Go's sign-up has no price field: it attaches its own
   default subscription for that frequency and dog count, so the quoted
   price goes into the client's notes there and is stamped here as
   [QP:price]. The card reminds the office to set it until the nightly
   sync sees Sweep&Go's price match, then the reminder clears itself.
   Nothing is created twice: Sweep&Go refuses an email it already has,
   and we stamp [SGC:date]. */
var SG_FREQ = { 'weekly': 'once_a_week', 'every other week': 'bi_weekly', 'twice a week': 'two_times_a_week', 'monthly': 'once_a_month', 'one-time': 'one_time' };
function sgSplitAddress_(addr, zip) {
  // "316 Old Forester Dr., Lake St. Louis, MO 63367" -> street, city, state
  var a = String(addr || '').replace(/,\s*USA$/i, '').split(',').map(function(x) { return x.trim(); }).filter(Boolean);
  var street = a[0] || '', city = a[1] || '', state = 'MO';
  var tail = a.slice(2).join(' ') + ' ' + (a[1] || '');
  var sm = tail.match(/\b(MO|IL|Missouri|Illinois)\b/i);
  if (sm) state = /^il/i.test(sm[1]) ? 'IL' : 'MO'; else if (/^62/.test(String(zip || ''))) state = 'IL';
  if (a.length >= 2 && /\b(MO|IL|Missouri|Illinois)\b/i.test(a[1]) && !a[2]) city = a[1].replace(/\b(MO|IL|Missouri|Illinois)\b.*$/i, '').trim();
  return { street: street, city: city, state: state };
}
function sgQuotedBase_(price) {
  var p = String(price || ''), m = p.match(/\$?(\d+(?:\.\d+)?)/), total = m ? parseFloat(m[1]) : 0;
  var d = p.match(/includes \$(\d+(?:\.\d+)?) deodorize/i), deo = d ? parseFloat(d[1]) : 0;
  return { total: total, base: total - deo, deo: deo, monthly: /\/mo|month/i.test(p) };
}
function sgCreate_(id, force) {
  if (!id) return { ok:false, reason:'no id' };
  var sh = sheet_(), l = latestRow_(sh, id);
  if (!l) return { ok:false, reason:'not found' };
  var notes = String(l.crmnotes || '');
  if (/\[SGC:/.test(notes)) return { ok:false, reason:'done', when: (notes.match(/\[SGC:([^\]]*)\]/) || [])[1] };
  var email = String(l.email || '').trim().toLowerCase(), zip = String(l.zip || '').match(/\b(6[23]\d{3})\b/) ? String(l.zip).match(/\b(6[23]\d{3})\b/)[1] : (String(l.address || '').match(/\b(6[23]\d{3})\b/) || [])[1] || '';
  var name = String(l.name || '').trim().split(/\s+/), first = name[0] || '', last = name.slice(1).join(' ') || '-';
  var plan = String(l.service || '').toLowerCase(), freq = SG_FREQ[plan], dogs = parseInt(l.dogs, 10) || 0;
  if (!email) return { ok:false, reason:'no email' };
  if (!zip) return { ok:false, reason:'no zip' };
  if (!freq) return { ok:false, reason:'no plan', plan: plan };
  if (!dogs || dogs > 5) return { ok:false, reason:'dogs', dogs: l.dogs };
  // 1. does Sweep&Go cover the ZIP, and is the email new to it
  var zc = sgFetch_('/api/v2/client_on_boarding/check_zip_code_exists', 'post', { value: zip });
  if (String(zc.exists) !== 'exists') return { ok:false, reason:'zip', zip: zip };
  var ex = sgFetch_('/api/v2/client_on_boarding/check_client_email_exists?email=' + encodeURIComponent(email));
  if (ex && ex.exists === true) return { ok:false, reason:'exists', email: email };
  // 2. what Sweep&Go would charge, against what the website quoted
  var q = sgQuotedBase_(l.price), sgPrice = 0, deoId = null, interval = 'monthly';
  var pr = sgFetch_('/api/v2/client_on_boarding/price_registration_form?last_time_yard_was_thoroughly_cleaned=one_month&clean_up_frequency=' + freq + '&number_of_dogs=' + dogs + '&zip_code=' + zip);
  if (pr && pr.price) { sgPrice = parseFloat(pr.price.value) || 0; interval = String(pr.price.billing_interval || 'monthly'); }
  (pr && pr.cross_sells || []).forEach(function(c) { if (!deoId && /deodor|sanit/i.test(String(c.name || ''))) deoId = c.id; });
  var sgMonthly = interval === 'monthly' ? sgPrice : interval === 'weekly' ? sgPrice * 4.33 : sgPrice * (freq === 'two_times_a_week' ? 8.67 : freq === 'bi_weekly' ? 2.17 : freq === 'once_a_month' ? 1 : 4.33);
  var wantsDeo = /every|other/i.test(String(l.deodorize || '')) && !/season reopens/i.test(String(l.deodorize || ''));
  var priceOk = freq === 'one_time' ? true : (q.base > 0 && sgMonthly > 0 && Math.abs(sgMonthly - q.base) <= 1);
  // 3. create
  var adr = sgSplitAddress_(l.address, zip), how = (notes.match(/\[HH:([^\]]*)\]/) || [])[1] || '', src = (notes.match(/\[SRC:([^\]]*)\]/) || [])[1] || '';
  var body = {
    zip_code: zip, number_of_dogs: dogs, last_time_yard_was_thoroughly_cleaned: 'one_month', clean_up_frequency: freq,
    first_name: first, last_name: last, email: email, city: adr.city, home_address: adr.street, state: adr.state,
    cell_phone_number: String(l.phone || '').replace(/\D/g, '').slice(-10),
    initial_cleanup_required: 1, cleanup_notification_type: 'on_the_way,completed', cleanup_notification_channel: 'sms',
    how_heard_about_us: how || src ? 'other' : undefined, how_heard_answer: how || src || undefined,
    additional_comment: ('From the website quote.' + (q.base ? ' QUOTED PRICE: $' + q.base + '/mo for the cleanup' + (q.deo ? ' plus $' + q.deo + '/mo deodorize' : '') + ' - set the subscription price to this.' : '') + (l.notes ? ' ' + String(l.notes).slice(0, 280) : '')).slice(0, 400),
    marketing_allowed: 1, marketing_allowed_source: 'open_api', terms_open_api: 1,
    tracking_field: [ (notes.match(/\[CAMP:([^\]]*)\]/) || [])[1] ? 'utm_campaign=' + (notes.match(/\[CAMP:([^\]]*)\]/) || [])[1] : '', src ? 'utm_source=' + src : '' ].filter(Boolean).join('&') || undefined
  };
  if (wantsDeo && deoId) { body.cross_sells = [deoId]; body.cross_sells_names = 'Deodorizing'; }
  Object.keys(body).forEach(function(k) { if (body[k] === undefined || body[k] === '') delete body[k]; });
  var r = UrlFetchApp.fetch(SG_BASE + '/api/v1/residential/onboarding', { method: 'put', contentType: 'application/json', payload: JSON.stringify(body), headers: { 'Authorization': 'Bearer ' + sgToken_(), 'Accept': 'application/json' }, muteHttpExceptions: true });
  var code = r.getResponseCode(), txt = r.getContentText() || '';
  if (code === 409) return { ok:false, reason:'exists', email: email };
  if (code === 429) return { ok:false, reason:'wait' };
  if (code >= 400) return { ok:false, reason:'error', error: ('Sweep&Go ' + code + ': ' + txt).slice(0, 200), sent: body };
  // 4. stamp it, and the customer is on the books
  var today = new Date().toISOString().slice(0, 10), data = sh.getDataRange().getValues(), idCol = HEADERS.indexOf('id');
  for (var i = 1; i < data.length; i++) {
    if (String(data[i][idCol]) !== String(id)) continue;
    var old = String(data[i][HEADERS.indexOf('crmnotes')] || '');
    sh.getRange(i + 1, HEADERS.indexOf('crmnotes') + 1).setValue(safeCell_(sgSetMarkers_(old, { SGC: today, CD: (old.match(/\[CD:([^\]]*)\]/) || [])[1] || today, QP: (!priceOk && q.base) ? String(q.base) : '' })));
    sh.getRange(i + 1, HEADERS.indexOf('status') + 1).setValue('closed');
    sh.getRange(i + 1, HEADERS.indexOf('updated') + 1).setValue(new Date().toISOString());
  }
  return { ok:true, created: true, sgPrice: Math.round(sgMonthly * 100) / 100, quoted: q.base, priceOk: priceOk, deo: !!(wantsDeo && deoId), sent: body };
}
/* ---- follow-up emails for quotes that went quiet ----
   Jesse: "the one feature here that makes money by itself". A quote with
   no answer gets a short personal email two days on, one more six days
   on, then nothing. It stops the moment they accept, decline, get
   called or texted, or ask to be left alone. Each send is stamped
   [FE:step@date] so it never repeats and the office can see it. Off
   until the office switches it on (CONFIG fu_emails = on). */
var FU_STEPS = [
  { step: 1, afterDays: 2, subject: '{first}, your yard price is saved - any questions?',
    body: 'Hi {first},\n\nIt\u2019s Jesse with CL Professional Pet Services. You looked at a price for {plan} the other day and I wanted to make sure you had what you needed.\n\nYour price of {price} is saved for six months either way, and there is no contract - month to month, cancel any time.\n\nIf you have a question about the yard, the day, or the dogs, just reply here or text me at (636) 375-4342. Happy to help either way.' },
  { step: 2, afterDays: 6, subject: 'Last note from me, {first}',
    body: 'Hi {first},\n\nOne last note so I am not filling your inbox. Your price of {price} for {plan} stays locked for six months, so there is no rush.\n\nIf the timing is off, no problem at all. If you would like us to take the yard off your plate, reply here or text (636) 375-4342 and I will get you on the schedule this week.' }
];
var FU_FOOTER = '\n\n\u2014 Jesse\nCL Professional Pet Services LLC \u00b7 St. Peters, MO \u00b7 (636) 375-4342 \u00b7 clpropetservices.com\nReply STOP and we\u2019ll leave you off future emails.';
function fuFill_(t, r) { return String(t).split('{first}').join(mailWord_(r.first, 'there')).split('{price}').join(plainPrice_(r.price) || 'your quoted price').split('{plan}').join(mailWord_(r.plan, 'your plan')); }
function mailWord_(v, dflt) { var x = String(v == null ? '' : v).replace(/[\r\n]+/g, ' ').replace(/https?:\/\/\S*/gi, '').replace(/[<>@\/\\]/g, '').replace(/\S+\.[a-z]{2,6}\b\S*/gi, '').trim().slice(0, 40); return x || dflt; }
/* Which quotes are due which step, today. Pure, so it can be tested. */
function followupsDue_(rows, now) {
  now = now || new Date();
  var H = {}; HEADERS.forEach(function(h, i) { H[h] = i; });
  var latest = {}, NOT = { VIEW:1, QVIEW:1, OUTAREA:1, WAITLIST:1, AUTH:1, SPEND:1, CONFIG:1 }, auths = {};
  for (var i = 1; i < rows.length; i++) {
    var t = String(rows[i][H.type] || '');
    if (t === 'AUTH') { auths[String(rows[i][H.zip] || '')] = 1; continue; }
    if (NOT[t]) continue;
    var id = String(rows[i][H.id]), key = String(rows[i][H.created] || '');
    if (!latest[id] || key >= latest[id].key) latest[id] = { key: key, r: rows[i], anyType: {} };
  }
  var due = [];
  Object.keys(latest).forEach(function(id) {
    var r = latest[id].r, st = String(r[H.status] || 'new'), notes = String(r[H.crmnotes] || ''), type = String(r[H.type] || '');
    if (st !== 'new' || auths[id]) return;                                   // called, closed, lost, cancelled: not ours to chase
    if (type === 'ACTIVATE' || type === 'DECLINED' || type === 'COMMERCIAL') return;
    if (/\[QA:[ad]\]/.test(notes)) return;                                   // answered
    if (/\[(ATT|TX|NOEM|TM):/.test(notes)) return;                           // somebody reached out, or they asked to be left alone, or a test
    var email = String(r[H.email] || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    var price = String(r[H.price] || '').split(',')[0].split(' (')[0].trim();
    if (price.indexOf('$') < 0 || String(r[H.manual] || '').toUpperCase() === 'YES') return;   // no price to remind them of
    var created = new Date(r[H.created]); if (isNaN(created.getTime())) return;
    var ageDays = (now.getTime() - created.getTime()) / 86400000;
    if (ageDays > 21) return;                                                 // too old to chase by email
    var sent = {}; (notes.match(/\[FE:(\d)@(\d{4}-\d{2}-\d{2})\]/g) || []).forEach(function(m) { var mm = m.match(/\[FE:(\d)@([^\]]+)\]/); sent[mm[1]] = mm[2]; });
    var next = null;
    FU_STEPS.forEach(function(sstep) { if (!next && !sent[sstep.step] && ageDays >= sstep.afterDays && (sstep.step === 1 || sent[sstep.step - 1])) next = sstep; });
    if (!next) return;
    if (next.step === 2 && sent[1] && (now.getTime() - new Date(sent[1] + 'T12:00:00').getTime()) / 86400000 < 3) return;   // not two emails in three days
    var name = String(r[H.name] || '').trim().split(/\s+/)[0] || 'there';
    var plan = String(r[H.service] || '').toLowerCase() || 'your plan';
    due.push({ id: id, step: next.step, email: email, first: name, price: price, plan: plan, notes: notes });
  });
  return due;
}
function quoteFollowups() {
  if (cfg_('fu_emails') !== 'on') { Logger.log('Follow-up emails are off (CONFIG fu_emails).'); return { ok:true, off:true, sent:0 }; }
  if (!officeMailReady_()) { Logger.log('Follow-up emails: switch is on but the ' + NO_OFFICE_MAIL + ', so nothing goes.'); return { ok:true, off:true, reason: NO_OFFICE_MAIL, sent:0 }; }
  var sh = sheet_(), rows = sh.getDataRange().getValues(), due = followupsDue_(rows, new Date()), sent = 0, today = new Date().toISOString().slice(0, 10);
  var idCol = HEADERS.indexOf('id'), nCol = HEADERS.indexOf('crmnotes');
  due.slice(0, 40).forEach(function(d) {
    var step = FU_STEPS[d.step - 1];
    try {
      sendCustomerMail_({ to: d.email, subject: fuFill_(step.subject, d), body: fuFill_(step.body, d) + FU_FOOTER });
      sent++;
      for (var i = 1; i < rows.length; i++) if (String(rows[i][idCol]) === d.id) sh.getRange(i + 1, nCol + 1).setValue(safeCell_('[FE:' + d.step + '@' + today + '] ' + String(rows[i][nCol] || '')));
    } catch (e) {}
  });
  return { ok:true, due: due.length, sent: sent };
}
/* ---- the welcome sequence ----
   Day 1 after a customer starts: what to expect and how to reach us.
   Day 30: how is it going, and the review link if there is one. Off
   until the office switches it on (CONFIG welcome_emails). The day-30
   email counts as the review ask, so the card does not ask again. */
var WE_STEPS = [
  { step: 1, from: 1, to: 6, subject: 'Welcome aboard, {first} - what happens next',
    body: 'Hi {first},\n\nThanks for choosing CL Professional Pet Services - we are glad to have you.\n\nHere is how it works: we come on your service day, clean the whole yard, haul the waste away and make sure the gate is shut behind us. You will get a text when we are on the way and another when we are done. If the gate is locked or a dog is out, we text you and come back.\n\nAnything at all - a different day, a gate code, a dog who needs a minute to warm up to us - reply here or text (636) 375-4342.\n\nIMPORTANT, BEFORE YOUR FIRST VISIT: two things must be done in your Sweep&Go client account. 1) Put a credit or debit card on file. 2) Accept our Terms of Service. If both are not done before we arrive that morning, we will have to move your visit to the next available day on your route. Look for the account invitation email from Sweep&Go (check your spam folder), or text us and we will send it again. You can read the Terms at https://clpropetservices.com/#terms. Already done both? Thank you, you are all set.\n\nSee you on {day}!' },
  { step: 2, from: 30, to: 46, subject: 'How are we doing, {first}?',
    body: 'Hi {first},\n\nYou have been with us about a month now, so a quick check-in: is everything the way you want it? If anything is off, reply here and I will fix it myself.\n\nAnd if we have earned it, a Google review would mean the world to a small local business like ours. It takes a minute: {review}\n\nThank you for having us in your yard.' }
];
var WE_FOOTER = '\n\n\u2014 Jesse\nCL Professional Pet Services LLC \u00b7 St. Peters, MO \u00b7 (636) 375-4342 \u00b7 clpropetservices.com\nReply STOP and we\u2019ll leave you off future emails.';
function welcomeDue_(rows, now, reviewLink) {
  now = now || new Date();
  var H = {}; HEADERS.forEach(function(h, i) { H[h] = i; });
  var latest = {}, NOT = { VIEW:1, QVIEW:1, OUTAREA:1, WAITLIST:1, AUTH:1, SPEND:1, CONFIG:1 };
  for (var i = 1; i < rows.length; i++) { var t = String(rows[i][H.type] || ''); if (NOT[t]) continue; var id = String(rows[i][H.id]), key = String(rows[i][H.created] || ''); if (!latest[id] || key >= latest[id].key) latest[id] = { key: key, r: rows[i] }; }
  var due = [], days = { mon:'Monday', tue:'Tuesday', wed:'Wednesday', thu:'Thursday', fri:'Friday', sat:'Saturday', sun:'Sunday' };
  Object.keys(latest).forEach(function(id) {
    var r = latest[id].r, st = String(r[H.status] || 'new'), notes = String(r[H.crmnotes] || '');
    if (st !== 'closed') return;
    if (/\[(NOEM|TM|PZ):/.test(notes)) return;
    var email = String(r[H.email] || '').trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    var cd = (notes.match(/\[CD:(\d{4}-\d{2}-\d{2})\]/) || [])[1]; if (!cd) return;
    var age = (now.getTime() - new Date(cd + 'T12:00:00').getTime()) / 86400000;
    var sent = {}; (notes.match(/\[WE:(\d)@[^\]]+\]/g) || []).forEach(function(m) { sent[m.match(/\[WE:(\d)/)[1]] = 1; });
    var next = null;
    WE_STEPS.forEach(function(w) { if (!next && !sent[w.step] && age >= w.from && age < w.to) next = w; });
    if (!next) return;
    if (next.step === 2 && /\[RV:/.test(notes)) return;   // already asked for a review by hand
    var dayKey = ((notes.match(/\[DAY:([^\]]*)\]/) || [])[1] || '').split(',')[0];
    due.push({ id: id, step: next.step, email: email, first: String(r[H.name] || '').trim().split(/\s+/)[0] || 'there', day: days[dayKey] || 'your service day', review: reviewLink || 'search for CL Professional Pet Services on Google' });
  });
  return due;
}
function welcomeEmails() {
  if (cfg_('welcome_emails') !== 'on') return { ok:true, off:true, sent:0 };
  if (!officeMailReady_()) { Logger.log('Welcome emails: switch is on but the ' + NO_OFFICE_MAIL + ', so nothing goes.'); return { ok:true, off:true, reason: NO_OFFICE_MAIL, sent:0 }; }
  var link = cfg_('review_link'); if (!/^https:\/\//.test(link)) link = '';
  var sh = sheet_(), rows = sh.getDataRange().getValues(), due = welcomeDue_(rows, new Date(), link), sent = 0, today = new Date().toISOString().slice(0, 10);
  var idCol = HEADERS.indexOf('id'), nCol = HEADERS.indexOf('crmnotes');
  due.slice(0, 30).forEach(function(d) {
    var w = WE_STEPS[d.step - 1], fill = function(t) { return String(t).split('{first}').join(d.first).split('{day}').join(d.day).split('{review}').join(d.review); };
    try {
      sendCustomerMail_({ to: d.email, subject: fill(w.subject), body: fill(w.body) + WE_FOOTER });
      sent++;
      for (var i = 1; i < rows.length; i++) if (String(rows[i][idCol]) === d.id) sh.getRange(i + 1, nCol + 1).setValue(safeCell_('[WE:' + d.step + '@' + today + '] ' + (d.step === 2 ? '[RV:' + today + '] ' : '') + String(rows[i][nCol] || '')));
    } catch (e) {}
  });
  return { ok:true, due: due.length, sent: sent };
}
/* ---- price notices ----
   The office picks who, the new price and the date; this sends each one
   a plain notice from Corey and stamps [PM:new@date] so the card shows
   it and the sync clears it once Sweep&Go carries the new price. */
function priceMove_(body) {
  var items = Array.isArray(body.items) ? body.items.slice(0, 60) : [], reason = clip_(body.reason, 300).trim(), when = String(body.date || '');
  if (!items.length || !/^\d{4}-\d{2}-\d{2}$/.test(when)) return { ok:false, error:'nothing to send' };
  if (!officeMailReady_()) return { ok:false, error: NO_OFFICE_MAIL };
  var sh = sheet_(), rows = sh.getDataRange().getValues(), idCol = HEADERS.indexOf('id'), nCol = HEADERS.indexOf('crmnotes');
  var pretty = new Date(when + 'T12:00:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  var sent = [], failed = [];
  items.forEach(function(it) {
    var l = latestRow_(sh, String(it.id || '')); if (!l) { failed.push({ id: it.id, error: 'not found' }); return; }
    var email = String(l.email || '').trim(), first = String(l.name || '').trim().split(/\s+/)[0] || 'there', oldP = parseFloat(it.oldPrice) || 0, newP = parseFloat(it.newPrice) || 0;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { failed.push({ id: it.id, error: 'no email' }); return; }
    if (!(newP > 0)) { failed.push({ id: it.id, error: 'no price' }); return; }
    var ppm = prepayOf_(l.crmnotes); if (ppm && ppm.to >= when) { failed.push({ id: it.id, error: 'prepaid, price locked through ' + ppm.to }); return; }
    var text = 'Hi ' + first + ',\n\nA quick note about your service, with plenty of notice.' + (oldP ? ' Your price has been $' + oldP + ' a month' : '') + (oldP ? ', and on ' + pretty + ' it moves to $' + newP + ' a month' : ' On ' + pretty + ' your price moves to $' + newP + ' a month') + '.' +
      (reason ? ' ' + reason : '') + '\n\nNothing else changes: same day, same crew, same clean yard, still month to month with no contract. If you have any questions, or if money is tight right now, reply here and we will work it out - I would much rather talk than lose you.\n\nThank you for having us.';
    try {
      sendCustomerMail_({ to: email, subject: 'Your CL Professional Pet Services price from ' + pretty, body: text + WE_FOOTER });
      sent.push(it.id);
      for (var i = 1; i < rows.length; i++) if (String(rows[i][idCol]) === String(it.id)) sh.getRange(i + 1, nCol + 1).setValue(safeCell_(sgSetMarkers_(String(rows[i][nCol] || ''), { PM: newP + '@' + when })));
    } catch (e) { failed.push({ id: it.id, error: String(e && e.message || e).slice(0, 80) }); }
  });
  return { ok:true, sent: sent, failed: failed, date: when };
}
/* ---- the accountant's file: every invoice and payment, and the months ---- */
function billingCsv_() {
  var sh = billingSheet_(); if (sh.getLastRow() < 2) return { ok:true, csv: BILLING_HEADERS.join(',') + '\n', months: '' };
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, BILLING_HEADERS.length).getValues();
  var q = function(v) { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  var csv = BILLING_HEADERS.join(',') + '\n' + rows.map(function(r) { return r.map(q).join(','); }).join('\n') + '\n';
  var f = sgBilling_(), ms = Object.keys(f.months || {}).sort();
  var months = 'month,billed,one_time,collected,unpaid,tips,failed_payments,customers_invoiced\n' + ms.map(function(k) { var m = f.months[k]; return [k, m.billed, m.onetime, m.collected, m.unpaid, m.tips, m.failed, m.customers].join(','); }).join('\n') + '\n';
  var miles = ''; try { miles = mileageCsv_(); } catch (e) {}
  return { ok:true, csv: csv, months: months, miles: miles, rows: rows.length };
}
/* ---- payment reminders ----
   Corey's collections question. A statement from the office: every open
   invoice from the billing sheet (date, what it was for, amount, whether
   the card failed or it is just overdue), the total, and a Pay now link
   (CONFIG pay_link: the Sweep&Go client portal, set once in the tracker).
   One tap from the Owed list, previewed first; or on Mondays for everyone
   14+ days behind while the switch (CONFIG pay_reminders) is on. Never
   twice inside 14 days. Stamped [PR:amount@date]. */
function payLink_() { var v = String(cfg_('pay_link') || '').trim(); return /^https:\/\/[^\s"'<>]+$/.test(v) ? v : ''; }
/* ---- the late fee ----
   Jesse: "a 10% late fee per month they have waited to pay". For each full
   30 days an invoice has been open, 10% of what is open on it, not
   compounded. Customers who started before the terms changed (LATE_FEE_FROM)
   agreed to $10 a month instead, and keep it until they are told otherwise.
   The fee is worked out and named here; Sweep&Go only collects it once the
   office adds it there as a one-time charge. */
var LATE_FEE_PCT = 10, LATE_FEE_FLAT = 10, LATE_FEE_FROM = '2026-11-17';
/* Jesse: "let's do 8 month late fee". The fee stops growing after eight
   months past due: at most 80% of the invoice, or $80 on the old flat rule. */
var LATE_FEE_MAX_MONTHS = 8;
function lateFeeRule_(cd) { return cd && cd >= LATE_FEE_FROM ? 'pct' : 'flat'; }
function lateFee_(amount, date, cd) {
  var months = Math.floor(ageDays_(date) / 30); if (!(months >= 1) || !(amount > 0)) return { months: 0, fee: 0, rule: lateFeeRule_(cd) };
  var rule = lateFeeRule_(cd);
  var billed = Math.min(months, LATE_FEE_MAX_MONTHS);
  return { months: months, billed: billed, capped: months > LATE_FEE_MAX_MONTHS, fee: Math.round((rule === 'pct' ? amount * LATE_FEE_PCT / 100 * billed : LATE_FEE_FLAT * billed) * 100) / 100, rule: rule };
}
function lateFeeWhy_(f) { return (f.rule === 'pct' ? LATE_FEE_PCT + '% of the invoice' : '$' + LATE_FEE_FLAT) + ' for each month past due' + (f.months > LATE_FEE_MAX_MONTHS ? ', ' + LATE_FEE_MAX_MONTHS + ' months at most' : f.months > 1 ? ', ' + f.months + ' months' : ''); }
function openInvoices_(lead) {
  var sh = billingSheet_(); if (sh.getLastRow() < 2) return [];
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, BILLING_HEADERS.length).getValues(), H = {}; BILLING_HEADERS.forEach(function(h, i) { H[h] = i; });
  var names = {}; names[sgNorm_(lead.name)] = 1; var aka = (String(lead.crmnotes || '').match(/\[AKA:([^\]]*)\]/) || [])[1]; if (aka) names[sgNorm_(aka)] = 1;
  var out = [];
  rows.forEach(function(r) {
    if (r[H.kind] !== 'invoice' || !names[sgNorm_(r[H.client])]) return;
    var st = String(r[H.status] || '').toLowerCase(); if (st === 'paid' || st === 'voided' || st === 'void') return;
    var total = parseFloat(r[H.total]) || 0, rem = r[H.remaining] !== '' && r[H.remaining] != null ? parseFloat(r[H.remaining]) : total;
    if (!(rem > 0)) rem = total; if (!(rem > 0)) return;
    out.push({ date: String(r[H.date] || '').slice(0, 10), number: String(r[H.number] || ''), amount: Math.round(rem * 100) / 100, total: Math.round(total * 100) / 100, paid: Math.round((parseFloat(r[H.paid]) || 0) * 100) / 100,
               status: st, oneTime: r[H.type] === 'one-time', period: String(r[H.period_start] || '').slice(0, 10), periodEnd: String(r[H.period_end] || '').slice(0, 10), pay: String(r[H.pay_type] || ''), nextTry: String(r[H.next_try] || '').slice(0, 10), desc: String(r[H.description] || '') });
  });
  var cd = (String(lead.crmnotes || '').match(/\[CD:(\d{4}-\d{2}-\d{2})\]/) || [])[1] || '';
  // no fee on an invoice inside a prepaid stretch, or on a draft Sweep&Go never sent them
  var ppx = prepayOf_(lead.crmnotes);
  out.forEach(function(i) { var f = lateFee_(i.amount, i.date, cd); if ((ppx && i.date >= ppx.from && i.date <= ppx.to) || i.status === 'draft') f = { fee: 0, months: 0, rule: f.rule }; i.lateFee = f.fee; i.lateMonths = f.months; i.lateRule = f.rule; });
  return out.sort(function(a, b) { return a.date < b.date ? -1 : 1; });
}
/* The last payment that went through, from the billing sheet. */
function lastPayment_(lead) {
  var sh = billingSheet_(); if (sh.getLastRow() < 2) return null;
  var rows = sh.getRange(2, 1, sh.getLastRow() - 1, BILLING_HEADERS.length).getValues(), H = {}; BILLING_HEADERS.forEach(function(h, i) { H[h] = i; });
  var names = {}; names[sgNorm_(lead.name)] = 1; var aka = (String(lead.crmnotes || '').match(/\[AKA:([^\]]*)\]/) || [])[1]; if (aka) names[sgNorm_(aka)] = 1;
  var best = null;
  rows.forEach(function(r) {
    if (r[H.kind] !== 'payment' || !names[sgNorm_(r[H.client])]) return;
    var st = String(r[H.status] || '').toLowerCase(); if (st !== 'succeeded' && st !== 'paid') return;
    var when = String(r[H.date] || '').slice(0, 10); if (!best || when > best.date) best = { date: when, amount: Math.round((parseFloat(r[H.total]) || 0) * 100) / 100, how: String(r[H.pay_type] || '') };
  });
  return best;
}
/* The visits an invoice covers, from Sweep&Go's completed-jobs report for
   the service period (the jobs sheet only keeps 45 days). One call per
   invoice, cached an hour. */
function dayShift_(iso, n) { return new Date(new Date(iso + 'T12:00:00').getTime() + n * 86400000).toISOString().slice(0, 10); }
function invoiceVisits_(names, item) {
  var from = item.period, to = item.periodEnd, today = new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) { from = item.oneTime ? dayShift_(item.date, -7) : dayShift_(item.date, -31); to = item.oneTime ? dayShift_(item.date, 7) : item.date; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(to) || to < from) to = dayShift_(from, 31);
  if (to > today) to = today; if (dayShift_(from, 62) < to) to = dayShift_(from, 62);
  if (from > to) return [];
  var cache = null, k = 'cjr_' + from + '_' + to, list = null;
  try { cache = CacheService.getScriptCache(); var hit = cache.get(k); if (hit) list = JSON.parse(hit); } catch (e) {}
  if (!list) { try { list = sgJobsRange_(from, to); } catch (e) { list = []; } try { if (cache) cache.put(k, JSON.stringify(list).slice(0, 90000), 3600); } catch (e2) {} }
  return list.filter(function(j) { return names[sgNorm_(j.commercial_name || ((j.first_name || '') + ' ' + (j.last_name || '')).trim())]; })
    .map(function(j) { return { date: String(j.date || '').slice(0, 10), start: String(j.start_time || '').slice(11, 16), tech: String(j.assigned_to_name || '').split(/\s+/)[0] || '', minutes: Math.round(sgMinutes_(j)), status: String(j.status_name || '').toLowerCase(), skip: String(j.skip_reason_title || '') }; })
    .sort(function(a, b) { return a.date < b.date ? -1 : 1; });
}
/* The photo the tech took, per visit date, from the dispatch board (the
   completed-jobs report carries none). Cached six hours per day. */
function visitPhotos_(names, dates) {
  var out = {}, cache = null; try { cache = CacheService.getScriptCache(); } catch (e) {}
  dates.slice(0, 10).forEach(function(dt) {
    var k = 'sgdb_' + dt, data = null;
    try { var hit = cache && cache.get(k); if (hit) data = JSON.parse(hit); } catch (e) {}
    if (!data) { try { data = (sgFetch_('/api/v1/dispatch_board/jobs_for_date?date=' + dt).data || []).map(function(j) { return { n: j.full_name || j.commercial_name || '', u: j.image_for_client || j.job_image || '' }; }); } catch (e) { data = []; } try { if (cache) cache.put(k, JSON.stringify(data).slice(0, 90000), 21600); } catch (e2) {} }
    data.forEach(function(j) { if (j.u && names[sgNorm_(j.n)] && !out[dt]) out[dt] = String(j.u); });
  });
  return out;
}
function fetchPhotos_(byDate) {
  var atts = [], total = 0;
  Object.keys(byDate).sort().forEach(function(dt) {
    if (atts.length >= 8 || total > 3500000) return;
    try {
      var r = UrlFetchApp.fetch(byDate[dt], { muteHttpExceptions: true }); if (r.getResponseCode() !== 200) return;
      var blob = r.getBlob(), bytes = blob.getBytes(); if (!bytes || !bytes.length || bytes.length > 1500000) return;
      total += bytes.length; var type = String(blob.getContentType() || 'image/jpeg');
      atts.push({ name: 'visit-' + dt + '.' + (/png/.test(type) ? 'png' : 'jpg'), type: type, bytes: bytes });
    } catch (e) {}
  });
  return atts;
}
function visitLine_(v, photo) {
  var bits = [];
  if (v.status === 'skipped' || v.status === 'missed') return longDate_(v.date).replace(/, \d{4}$/, '') + ' ' + (v.status === 'missed' ? 'missed' : 'skipped') + (v.skip ? ', ' + v.skip.toLowerCase() : '');
  if (v.tech) bits.push(v.tech); if (v.minutes) bits.push(v.minutes + ' min'); if (photo) bits.push('photo attached');
  return longDate_(v.date).replace(/, \d{4}$/, '') + (v.start ? ' ' + v.start : '') + (bits.length ? ' (' + bits.join(', ') + ')' : '');
}
var MONTHS_LONG = ['January','February','March','April','May','June','July','August','September','October','November','December'];
function longDate_(iso) { var d = new Date(iso + 'T12:00:00'); return isNaN(d.getTime()) ? iso : MONTHS_LONG[d.getMonth()].slice(0, 3) + ' ' + d.getDate() + ', ' + d.getFullYear(); }
/* One invoice, everything about it, short lines so it reads on a phone:
     Invoice 768-5-1 · issued Oct 1, 2026
       Service Oct 1 – Oct 31, 2026 (monthly)
       $85.00 billed · $0.00 paid · $85.00 open
       Card on file did not go through · next try Nov 20, 2026
       Visits: Oct 3 09:12 (Jesse, 9 min, photo attached) · Oct 17 skipped, gate locked */
function invoiceBlock_(i, visits, photos) {
  var what = i.oneTime ? (i.desc || 'one-time service') : 'monthly service';
  var hasEnd = /^\d{4}-\d{2}-\d{2}$/.test(i.periodEnd);
  var period = /^\d{4}-\d{2}-\d{2}$/.test(i.period) ? (hasEnd ? 'Service ' + longDate_(i.period).replace(/, \d{4}$/, '') + ' \u2013 ' + longDate_(i.periodEnd) + ' (' + what + ')' : what.charAt(0).toUpperCase() + what.slice(1) + ' from ' + longDate_(i.period)) : (i.oneTime ? what.charAt(0).toUpperCase() + what.slice(1) : 'Monthly service');
  var how = i.status === 'failed' ? 'Card on file did not go through' : i.status === 'overdue' ? (i.pay === 'check' ? 'Overdue \u00b7 pay by check or card' : i.pay === 'credit_card' ? 'Overdue \u00b7 the card on file has not gone through' : 'Overdue') : 'Open, not yet paid';
  if (/^\d{4}-\d{2}-\d{2}$/.test(i.nextTry) && i.nextTry >= new Date().toISOString().slice(0, 10)) how += ' \u00b7 next card try ' + longDate_(i.nextTry);
  var lines = ['  Invoice ' + (i.number || '\u2014') + ' \u00b7 issued ' + longDate_(i.date), '    ' + period, '    $' + i.total.toFixed(2) + ' billed \u00b7 $' + i.paid.toFixed(2) + ' paid \u00b7 $' + i.amount.toFixed(2) + ' open', '    ' + how];
  if (i.lateFee > 0) lines.push('    Late fee: $' + i.lateFee.toFixed(2) + ' (' + lateFeeWhy_({ rule: i.lateRule, months: i.lateMonths }) + ')');
  if (visits && visits.length) lines.push('    Visits: ' + visits.map(function(v) { return visitLine_(v, !!(photos && photos[v.date])); }).join(' \u00b7 '));
  return lines.join('\n');
}
/* The collections ladder. Step 1 at a week overdue: the plain statement.
   Step 2 at three weeks: the same, firmer. Step 3 at five weeks: service
   pauses a week from today unless the account is brought up to date. */
function ladderStep_(oldest) { var a = ageDays_(oldest); return a >= 35 ? 3 : a >= 21 ? 2 : 1; }
function ladderOpening_(step, total, pauseOn) {
  if (step === 3) return 'This is our third note about the balance on your account, $' + total.toFixed(2) + '. We would much rather keep coming, but unless the account is brought up to date, service will pause on ' + longDate_(pauseOn) + '. Paying, or simply replying to set up a plan, keeps you on the route.';
  if (step === 2) return 'This is our second note about the balance on your account, $' + total.toFixed(2) + '. Please take care of it this week, or reply and tell us what would help.';
  return '';
}
function statementText_(first, items, link, extra) {
  extra = extra || {};
  var total = items.reduce(function(a, i) { return a + i.amount; }, 0), n = items.length;
  var fees = Math.round(items.reduce(function(a, i) { return a + (i.lateFee || 0); }, 0) * 100) / 100, due = total + fees;
  var anyFailed = items.some(function(i) { return i.status === 'failed'; }), nPhotos = Object.keys(extra.photos || {}).length;
  var opening = ladderOpening_(extra.step || 1, due, extra.pauseOn || '');
  return 'Hi ' + first + ',\n\n' + (opening ? opening + '\n\n' : '') + 'Here is where your account stands as of ' + longDate_(new Date().toISOString().slice(0, 10)) + '. ' + (n === 1 ? 'One invoice is open' : n + ' invoices are open') + ', $' + total.toFixed(2) + ' in all. Everything we have on each one is below.\n\n' +
    items.map(function(i) { return invoiceBlock_(i, extra.visits && extra.visits[i.number], extra.photos); }).join('\n\n') + (fees > 0 ? '\n\n  Invoices open: $' + total.toFixed(2) + '\n  Late fees: $' + fees.toFixed(2) + '\n  Total due: $' + due.toFixed(2) + '\n  (Late fees are set out in our Terms of Service: clpropetservices.com, section 3.)' : '\n\n  Total open: $' + total.toFixed(2)) +
    (extra.lastPay ? '\n  Last payment received: ' + longDate_(extra.lastPay.date) + ', $' + extra.lastPay.amount.toFixed(2) + (extra.lastPay.how === 'check' ? ' by check' : extra.lastPay.how === 'credit_card' ? ' by card' : '') : '') +
    (nPhotos ? '\n  ' + (nPhotos === 1 ? 'One photo from the visits is attached' : nPhotos + ' photos from the visits are attached') + ', named by date.' : '') + '\n\n' +
    (link ? 'Pay now: ' + link + '\n\n' : '') +
    (extra.acct ? 'Your account page, with every visit, photo and invoice: ' + extra.acct + '\n\n' : '') +
    'Each invoice email from Sweep&Go has a Pay button too, and a card updated in the client portal clears these on its own.' +
    (anyFailed ? ' When a card does not go through it is almost always an expired card or a new one that was never added.' : '') +
    '\n\nIf you have already taken care of it, thank you, and please ignore this. Otherwise reply here or call (636) 375-4342 and we will sort it out together. Service carries on as normal either way.\n\nThanks for having us.';
}
function payReminderText_(first, amount, since) {
  var days = since ? Math.round((Date.now() - new Date(since + 'T12:00:00').getTime()) / 86400000) : 0;
  return 'Hi ' + first + ',\n\nA quick note from the office: there is $' + Math.round(amount) + ' open on your account' + (days > 0 ? ', from ' + days + ' days ago' : '') + '. Most of the time this is just a card that expired or a payment that did not go through, nothing more.\n\nIf you have already taken care of it, thank you, and please ignore this. If not, you can update your card in the client portal, or reply here and we will sort it out together.\n\nThanks for having us.';
}
/* The email itself: the statement when the billing sheet has the invoices,
   the short note when it has not (a name the sheet spells differently). */
/* opts.visits: look the visits up in Sweep&Go (one call per invoice);
   opts.photos: find the techs' photos too; opts.attach: download and attach
   them (the send; the preview only counts them). */
function payReminderMail_(lead, amount, since, opts) {
  opts = opts || {};
  var first = String(lead.name || '').trim().split(/\s+/)[0] || 'there', items = [];
  try { items = openInvoices_(lead); } catch (e) {}
  if (!items.length) return { subject: 'A quick note about your account', body: payReminderText_(first, amount, since) + WE_FOOTER, items: [], total: Math.round(amount), link: false, visits: 0, photos: 0, attachments: [] };
  var names = {}; names[sgNorm_(lead.name)] = 1; var aka = (String(lead.crmnotes || '').match(/\[AKA:([^\]]*)\]/) || [])[1]; if (aka) names[sgNorm_(aka)] = 1;
  var extra = { visits: {}, photos: {}, lastPay: null }, nVisits = 0;
  try { extra.lastPay = lastPayment_(lead); } catch (e) {}
  if (opts.visits !== false) items.slice(0, 6).forEach(function(i) { try { var v = invoiceVisits_(names, i); extra.visits[i.number] = v; nVisits += v.length; } catch (e) {} });
  if (opts.photos) { var dates = []; Object.keys(extra.visits).forEach(function(k) { extra.visits[k].forEach(function(v) { if (v.status === 'completed' && dates.indexOf(v.date) < 0) dates.push(v.date); }); }); try { extra.photos = visitPhotos_(names, dates.sort().reverse()); } catch (e) {} }
  var sentOnes = items.filter(function(i) { return i.status !== 'draft'; });
  extra.step = sentOnes.length ? ladderStep_(sentOnes[0].date) : 1; extra.pauseOn = new Date(Date.now() + 7 * DAY_MS).toISOString().slice(0, 10);
  try { extra.acct = acctLink_(lead.id); } catch (e) {}
  var atts = opts.attach ? fetchPhotos_(extra.photos) : [];
  if (opts.attach) { var kept = {}; atts.forEach(function(a) { kept[a.name.slice(6, 16)] = 1; }); Object.keys(extra.photos).forEach(function(dt) { if (!kept[dt]) delete extra.photos[dt]; }); }   // say "attached" only for what really is
  return { subject: 'Your account with CL Professional Pet Services', body: statementText_(first, items, payLink_(), extra) + WE_FOOTER, items: items, total: Math.round(items.reduce(function(a, i) { return a + i.amount; }, 0) * 100) / 100, link: !!payLink_(), visits: nVisits, photos: Object.keys(extra.photos).length, attachments: atts, lateFees: Math.round(items.reduce(function(a, i) { return a + (i.lateFee || 0); }, 0) * 100) / 100, step: extra.step, pauseOn: extra.step === 3 ? extra.pauseOn : '' };
}
function sendPayReminder_(sh, rows, lead, amount, since, opts) {
  var email = String(lead.email || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('no email');
  var m = payReminderMail_(lead, amount, since, opts || { visits: true, photos: true, attach: true }); if (m.items.length) amount = m.total;
  if (m.step === 3) m.subject = 'Your service pauses ' + longDate_(m.pauseOn) + ' unless the account is brought up to date'; else if (m.step === 2) m.subject = 'Second notice: your account with CL Professional Pet Services';
  sendCustomerMail_({ to: email, subject: m.subject, body: m.body, attachments: m.attachments });
  var stepNow = m.step || 1;
  var today = new Date().toISOString().slice(0, 10), idCol = HEADERS.indexOf('id'), nCol = HEADERS.indexOf('crmnotes');
  for (var i = 1; i < rows.length; i++) if (String(rows[i][idCol]) === String(lead.id)) sh.getRange(i + 1, nCol + 1).setValue(safeCell_(sgSetMarkers_(String(rows[i][nCol] || ''), { PR: Math.round(amount) + '@' + today, PL: stepNow + '@' + today })));
  return today;
}
function payRemind_(body) {
  if (!officeMailReady_()) return { ok:false, error: NO_OFFICE_MAIL };
  var sh = sheet_(), l = latestRow_(sh, String(body.id || '')); if (!l) return { ok:false, error:'not found' };
  var ppn = prepaidNow_(l.crmnotes); if (ppn) return { ok:false, error:'prepaid through ' + ppn.to + ': check the monthly billing is stopped in Sweep&Go' };
  var amount = parseFloat(body.amount) || 0; if (!(amount > 0)) return { ok:false, error:'no amount' };
  if (body.preview) {   // the tracker shows this before anything goes
    var email = String(l.email || '').trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok:false, error:'no email' };
    var m = payReminderMail_(l, amount, String(body.since || ''), { visits: true, photos: true, attach: false }); delete m.attachments; m.ok = true; m.preview = true; m.to = email;
    if (m.step === 3) m.subject = 'Your service pauses ' + longDate_(m.pauseOn) + ' unless the account is brought up to date'; else if (m.step === 2) m.subject = 'Second notice: your account with CL Professional Pet Services';
    return m;
  }
  try { var d = sendPayReminder_(sh, sh.getDataRange().getValues(), l, amount, String(body.since || '')); return { ok:true, date: d }; }
  catch (e) { return { ok:false, error: String(e && e.message || e).slice(0, 120) }; }
}
function paymentReminders() {
  if (cfg_('pay_reminders') !== 'on') return { ok:true, off:true, sent:0 };
  if (!officeMailReady_()) return { ok:true, off:true, reason: NO_OFFICE_MAIL, sent:0 };
  var f = sgBilling_(), sh = sheet_(), rows = sh.getDataRange().getValues(), H = {}; HEADERS.forEach(function(h, i) { H[h] = i; });
  var cut7 = new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10), sent = 0, skipped = 0;
  var byName = {}; for (var i = rows.length - 1; i >= 1; i--) { var nm = sgNorm_(rows[i][H.name]); if (nm && !byName[nm]) { var o = {}; HEADERS.forEach(function(h, j) { o[h] = rows[i][j]; }); byName[nm] = o; var aka = (String(rows[i][H.crmnotes] || '').match(/\[AKA:([^\]]*)\]/) || [])[1]; if (aka && !byName[sgNorm_(aka)]) byName[sgNorm_(aka)] = o; } }
  (f.unpaid || []).forEach(function(u) {
    if (sent >= 20 || !u.oldest || u.oldest > cut7) return;
    var l = byName[sgNorm_(u.name)]; if (!l || String(l.status || '') !== 'closed') return;
    var notes = String(l.crmnotes || ''), last = (notes.match(/\[PR:\d+@(\d{4}-\d{2}-\d{2})\]/) || [])[1] || '';
    var lastStep = parseInt((notes.match(/\[PL:(\d)@/) || [])[1] || '0', 10), step = ladderStep_(u.oldest);
    if (/\[(NOEM|TM):/.test(notes) || (last && last > cut7) || step <= lastStep || prepaidNow_(notes)) { skipped++; return; }
    try { sendPayReminder_(sh, rows, l, u.owed, u.oldest, { visits: true, photos: false, attach: false }); sent++; } catch (e) { skipped++; }
  });
  return { ok:true, sent: sent, skipped: skipped };
}
/* ---- the month in review, emailed to the office on the 1st ---- */
function monthlyReportText_(mk) {
  var money = function(v) { return '$' + Math.round(v || 0).toLocaleString(); };
  var f = sgBilling_(), m = (f.months || {})[mk] || {}, prevK = mk.slice(0, 4) + '-' + ('0' + (((parseInt(mk.slice(5), 10) + 10) % 12) + 1)).slice(-2);
  if (mk.slice(5) === '01') prevK = (parseInt(mk.slice(0, 4), 10) - 1) + '-12';
  var p = (f.months || {})[prevK] || {};
  var sh = sheet_(), rows = sh.getDataRange().getValues(), H = {}; HEADERS.forEach(function(h, i) { H[h] = i; });
  var latest = {}, NOT = { VIEW:1, QVIEW:1, OUTAREA:1, WAITLIST:1, AUTH:1, SPEND:1, CONFIG:1 };
  for (var i = 1; i < rows.length; i++) { var t = String(rows[i][H.type] || ''); if (NOT[t]) continue; var id = String(rows[i][H.id]), key = String(rows[i][H.created] || ''); if (!latest[id] || key >= latest[id].key) latest[id] = { key: key, r: rows[i] }; }
  var active = 0, toCheck = 0, started = 0, left = 0, why = {}, leadsIn = 0, won = 0, payingM = {}; try { payingM = sgLastInvoices_(); } catch (e0) {}
  Object.keys(latest).forEach(function(id) {
    var r = latest[id].r, st = String(r[H.status] || 'new'), notes = String(r[H.crmnotes] || '');
    if (st === 'deleted' || /\[TM:1\]/.test(notes)) return;
    var cd = (notes.match(/\[CD:(\d{4}-\d{2})/) || [])[1] || '', cx = (notes.match(/\[CX:(\d{4}-\d{2})/) || [])[1] || '';
    if (st === 'closed') { if (sgOutOfCount_(notes, r[H.name], payingM)) toCheck++; else active++; if (cd === mk) started++; }
    if (st === 'cancelled' && cx === mk) { left++; var w = (notes.match(/\[CXR:([^\]]*)\]/) || [])[1] || 'no reason'; why[w] = (why[w] || 0) + 1; }
    if (String(r[H.created] || '').slice(0, 7) === mk) { leadsIn++; if (st === 'closed') won++; }
  });
  var visits = 0, skipped = 0;
  try { var js = sheet_().getParent().getSheetByName('jobs'); if (js && js.getLastRow() > 1) { var JH = {}; JOBS_HEADERS.forEach(function(h, i) { JH[h] = i; }); js.getRange(2, 1, js.getLastRow() - 1, JOBS_HEADERS.length).getValues().forEach(function(r) { if (String(r[JH.date] || '').slice(0, 7) !== mk) return; if (/skip/.test(String(r[JH.status]))) skipped++; else if (/complet|done/.test(String(r[JH.status]))) visits++; }); } } catch (e) {}
  var pct = function(a, b) { return b ? (a >= b ? '+' : '') + Math.round((a - b) / b * 100) + '% on the month before' : ''; };
  var L = [];
  L.push('CL Professional Pet Services, ' + mk + ' in review');
  L.push('');
  L.push('Money: ' + money(m.billed) + ' billed (' + (pct(m.billed, p.billed) || 'first month on record') + '), ' + money(m.collected) + ' collected, ' + money(m.unpaid) + ' invoiced and still unpaid' + (m.onetime ? ', ' + money(m.onetime) + ' of the billing was one-time work' : '') + (m.failed ? ', ' + m.failed + ' card payments failed' : '') + '.');
  L.push('Customers: ' + active + ' active' + (toCheck ? ' (plus ' + toCheck + ' Sweep&Go still calls active with no schedule or subscription: worth deactivating)' : '') + ', +' + started + ' started, -' + left + ' left' + (left ? ' (' + Object.keys(why).map(function(k) { return why[k] + ' ' + k; }).join(', ') + ')' : '') + '.');
  L.push('Work: ' + visits + ' visits done, ' + skipped + ' skipped.');
  L.push('Leads: ' + leadsIn + ' came in, ' + won + ' of them are customers now.');
  var owed = (f.unpaid || []).slice(0, 8).map(function(u) { return u.name + ' ' + money(u.owed) + (u.oldest ? ' since ' + u.oldest : ''); });
  if (owed.length) L.push('Owed, biggest first: ' + owed.join('; ') + '.');
  try { var mv = mrrMoves_(Object.keys(latest).map(function(id) { return latest[id].r; }), H, mk); L.push('On the books: ' + money(mv.start) + ' a month at the start, +' + money(mv.added) + ' from ' + mv.n + ' new, -' + money(mv.lost) + ' from ' + mv.left + ' who left' + (Math.abs(mv.changes) >= 1 ? ', ' + (mv.changes > 0 ? '+' : '-') + money(Math.abs(mv.changes)) + ' from price and plan changes' : '') + ', ' + money(mv.end) + ' now.'); } catch (e9) {}
  try { var mm = mileage_()[mk]; if (mm) L.push('Miles: ' + mm.miles.toLocaleString() + ' driven over ' + mm.days + ' days, from Sweep&Go\u2019s route report.'); } catch (e10) {}
  L.push('');
  L.push('Three files attached: the month by month summary, every invoice and payment, and the miles by month, for the accountant.');
  L.push('The tracker has the detail: Numbers, then Money.');
  return L.join('\n');
}
/* What moved the monthly number: the books at the start of the month, what
   the new ones added, what the leavers took, and the rest is price and plan
   changes. From the cards' prices and their start and leaving dates. */
function mrrMoves_(rows, H, mk) {
  var payingMv = {}; try { payingMv = sgLastInvoices_(); } catch (e0) {}
  var first = mk + '-01', next = (mk.slice(5) === '12' ? (parseInt(mk.slice(0, 4), 10) + 1) + '-01' : mk.slice(0, 4) + '-' + ('0' + (parseInt(mk.slice(5), 10) + 1)).slice(-2)) + '-01';
  var amt = function(r) { var p = String(r[H.price] || ''); if (!/\/mo|month/.test(p)) return 0; var m = p.match(/\$?(\d+(?:\.\d+)?)/); return m ? parseFloat(m[1]) : 0; };
  var o = { start: 0, added: 0, n: 0, lost: 0, left: 0, end: 0, changes: 0 };
  rows.forEach(function(r) {
    var st = String(r[H.status] || ''), notes = String(r[H.crmnotes] || ''); if (/\[TM:1\]/.test(notes) || (st !== 'closed' && st !== 'cancelled') || (st === 'closed' && sgOutOfCount_(notes, r[H.name], payingMv))) return;
    var cd = (notes.match(/\[CD:(\d{4}-\d{2}-\d{2})\]/) || [])[1] || String(r[H.created] || '').slice(0, 10), cx = (notes.match(/\[CX:(\d{4}-\d{2}-\d{2})\]/) || [])[1] || '', a = amt(r);
    var activeAtStart = cd < first && (!cx || cx >= first), activeNow = st === 'closed';
    if (activeAtStart) o.start += a;
    if (cd >= first && cd < next) { o.added += a; o.n++; }
    if (st === 'cancelled' && cx >= first && cx < next) { o.lost += a; o.left++; }
    if (activeNow) o.end += a;
  });
  o.changes = o.end - (o.start + o.added - o.lost);
  ['start','added','lost','end','changes'].forEach(function(k) { o[k] = Math.round(o[k]); });
  return o;
}
function monthlyReport() {
  var d = new Date(); d.setDate(0);   // the last day of the month just ended
  var mk = d.toISOString().slice(0, 7), text = monthlyReportText_(mk), files = billingCsv_();
  var to = NOTIFY_CC + (NOTIFY_TO && NOTIFY_TO !== NOTIFY_CC ? ',' + NOTIFY_TO : '');
  var how = sendOfficeMail_({ to: to, subject: 'CLPPS ' + mk + ' in review', body: text, attachments: [
    { name: 'clpps-billing-by-month.csv', type: 'text/csv', content: files.months || '' },
    { name: 'clpps-invoices-and-payments.csv', type: 'text/csv', content: files.csv || '' },
    { name: 'clpps-miles-by-month.csv', type: 'text/csv', content: files.miles || '' } ] });
  Logger.log('Month in review for ' + mk + ' sent (' + how + ') to ' + to);
  return { ok:true, month: mk, how: how };
}
/* The year in review, 1 January: how long customers stay by the month they
   started, measured lifetime, the best and worst months, churn by quarter. */
function yearlyReportText_(year) {
  var money = function(v) { return '$' + Math.round(v || 0).toLocaleString(); };
  var f = sgBilling_(), E = emailRows_(), L = [];
  var months = Object.keys(f.months || {}).filter(function(k) { return k.indexOf(year + '-') === 0; }).sort();
  var billed = 0, collected = 0, best = null, worst = null;
  months.forEach(function(k) { var m = f.months[k]; billed += m.billed; collected += m.collected; if (!best || m.billed > f.months[best].billed) best = k; if (!worst || m.billed < f.months[worst].billed) worst = k; });
  var cohorts = {}, lifetimes = [], churn = {}, started = 0, left = 0, leadsIn = 0, won = 0;
  E.people.forEach(function(p) {
    var st = String(p.status || 'new'), n = String(p.crmnotes || '');
    if (/\[TM:1\]/.test(n)) return;
    var cd = (n.match(/\[CD:(\d{4}-\d{2}-\d{2})\]/) || [])[1] || '', cx = (n.match(/\[CX:(\d{4}-\d{2}-\d{2})\]/) || [])[1] || '';
    if (cd && cd.indexOf(year) === 0 && (st === 'closed' || st === 'cancelled')) { started++; var c = cohorts[cd.slice(0, 7)] || (cohorts[cd.slice(0, 7)] = { n: 0, still: 0 }); c.n++; if (st === 'closed') c.still++; }
    if (st === 'cancelled' && cx && cx.indexOf(year) === 0) { left++; var q = 'Q' + (Math.floor(parseInt(cx.slice(5, 7), 10) / 3.01) + 1), why = (n.match(/\[CXR:([^\]]*)\]/) || [])[1] || 'no reason'; churn[q] = churn[q] || {}; churn[q][why] = (churn[q][why] || 0) + 1; if (cd) lifetimes.push(Math.round((new Date(cx) - new Date(cd)) / DAY_MS / 30.4)); }
    if (String(p.created || '').indexOf(year) === 0 && /^(ENQUIRY|ACTIVATE|DECLINED)$/.test(String(p.type || ''))) { leadsIn++; if (st === 'closed' || st === 'cancelled') won++; }
  });
  var payingY = {}; try { payingY = sgLastInvoices_(); } catch (e0) {}
  var active = E.people.filter(function(p) { return String(p.status) === 'closed' && !/\[TM:1\]/.test(String(p.crmnotes || '')) && !sgOutOfCount_(p.crmnotes, p.name, payingY); }).length;
  L.push('CL Professional Pet Services, ' + year + ' in review');
  L.push('');
  L.push('Money: ' + money(billed) + ' billed, ' + money(collected) + ' collected' + (best ? '. Best month ' + best + ' (' + money(f.months[best].billed) + '), quietest ' + worst + ' (' + money(f.months[worst].billed) + ')' : '') + '.');
  L.push('Customers: ' + active + ' active at year end. ' + started + ' started during the year, ' + left + ' left.' + (lifetimes.length >= 5 ? ' Those who left had stayed a median ' + median_(lifetimes) + ' months.' : ''));
  var ck = Object.keys(cohorts).sort();
  if (ck.length) L.push('Still with us, by the month they started: ' + ck.map(function(k) { return k.slice(5) + ': ' + cohorts[k].still + ' of ' + cohorts[k].n; }).join(', ') + '.');
  var qk = Object.keys(churn).sort();
  if (qk.length) L.push('Why people left, by quarter: ' + qk.map(function(q) { return q + ' ' + Object.keys(churn[q]).map(function(w) { return churn[q][w] + ' ' + w; }).join(', '); }).join('; ') + '.');
  L.push('Leads: ' + leadsIn + ' came in through the website and the phone, ' + won + ' became customers' + (leadsIn ? ' (' + Math.round(won / leadsIn * 100) + '%)' : '') + '.');
  try { var mm = mileage_(), miles = 0, days = 0; Object.keys(mm).forEach(function(k) { if (k.indexOf(year + '-') === 0) { miles += mm[k].miles; days += mm[k].days; } }); if (miles) L.push('Miles: ' + miles.toLocaleString() + ' driven over ' + days + ' days. At 70 cents a mile (the 2025 standard rate; check the current one) that is about $' + Math.round(miles * 0.7).toLocaleString() + ' of deductible mileage.'); } catch (e11) {}
  L.push('');
  L.push('The files attached cover every invoice and payment on record, the month by month totals, and the miles by month.');
  return L.join('\n');
}
function yearlyReport() {
  var year = String(new Date().getFullYear() - 1), text = yearlyReportText_(year), files = billingCsv_();
  var to = NOTIFY_CC + (NOTIFY_TO && NOTIFY_TO !== NOTIFY_CC ? ',' + NOTIFY_TO : '');
  var how = sendOfficeMail_({ to: to, subject: 'CLPPS ' + year + ' in review', body: text, attachments: [
    { name: 'clpps-billing-by-month.csv', type: 'text/csv', content: files.months || '' },
    { name: 'clpps-invoices-and-payments.csv', type: 'text/csv', content: files.csv || '' },
    { name: 'clpps-miles-by-month.csv', type: 'text/csv', content: files.miles || '' } ] });
  return { ok:true, year: year, how: how };
}
function setupYearly() {
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'yearlyReport') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('yearlyReportIfJanuary').timeBased().onMonthDay(1).atHour(8).create();   // checked monthly; sends only in January
}
function yearlyReportIfJanuary() { if (new Date().getMonth() === 0) return yearlyReport(); return { ok:true, skipped: true }; }
function setupMonthly() {
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'monthlyReport') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('monthlyReport').timeBased().onMonthDay(1).atHour(7).create();
}
/* ---- the 5pm nudge: leads from today still not called ---- */
function eveningNudge() {
  var tz = Session.getScriptTimeZone(), today = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd');
  var sh = sheet_(), rows = sh.getDataRange().getValues(), H = {}; HEADERS.forEach(function(h, i) { H[h] = i; });
  var latest = {}, LEAD = { ENQUIRY:1, ACTIVATE:1, SAVED:1, DECLINED:1 };
  for (var i = 1; i < rows.length; i++) { var t = String(rows[i][H.type] || ''); if (!LEAD[t]) continue; var id = String(rows[i][H.id]), key = String(rows[i][H.created] || ''); if (!latest[id] || key >= latest[id].key) latest[id] = { key: key, r: rows[i] }; }
  var names = [];
  Object.keys(latest).forEach(function(id) {
    var r = latest[id].r, notes = String(r[H.crmnotes] || '');
    if (String(r[H.status] || 'new') !== 'new' || /\[(TM:1|TX:|T1:)/.test(notes)) return;
    if (Utilities.formatDate(new Date(String(r[H.created])), tz, 'yyyy-MM-dd') !== today) return;
    names.push(String(r[H.name] || '').trim() || 'someone');
  });
  // paused customers back on the route tomorrow
  var tomorrow = Utilities.formatDate(new Date(Date.now() + 86400000), tz, 'yyyy-MM-dd'), back = [];
  for (var k = 1; k < rows.length; k++) { var nt = String(rows[k][H.crmnotes] || ''), pz = nt.match(/\[PZ:[^~\]]*~(\d{4}-\d{2}-\d{2})\]/); if (pz && pz[1] === tomorrow && String(rows[k][H.status] || '') === 'closed') back.push(String(rows[k][H.name] || '').trim()); }
  back = back.filter(function(n, i, a) { return n && a.indexOf(n) === i; });
  if (back.length) { var topicB = pushTopic_(); if (topicB) { try { UrlFetchApp.fetch('https://ntfy.sh/' + encodeURIComponent(topicB), { method: 'post', contentType: 'text/plain; charset=utf-8', payload: back.join(', ') + ' ' + (back.length === 1 ? 'is' : 'are') + ' back on the route tomorrow after a pause. Worth a look at the day plan tonight.', headers: { 'Title': 'Back tomorrow', 'Tags': 'arrows_counterclockwise' }, muteHttpExceptions: true }); } catch (e5) {} } }
  if (!names.length) return { ok:true, waiting: 0, back: back };
  var body = names.length + ' lead' + (names.length === 1 ? '' : 's') + ' from today still not called: ' + names.slice(0, 6).join(', ') + (names.length > 6 ? ' and ' + (names.length - 6) + ' more' : '') + '. A call tonight beats one tomorrow.';
  var topic = pushTopic_();
  if (topic) { try { UrlFetchApp.fetch('https://ntfy.sh/' + encodeURIComponent(topic), { method: 'post', contentType: 'text/plain; charset=utf-8', payload: body, headers: { 'Title': 'Before you clock off', 'Priority': 'default', 'Tags': 'telephone_receiver', 'Click': 'https://www.clpropetservices.com/hq-8k3v51/' }, muteHttpExceptions: true }); } catch (e) {} }
  return { ok:true, waiting: names.length, body: body, back: back };
}
/* A lead still not called an hour on: one more push, once, then the 5pm round-up. */
function hourlyNudge() {
  var tz = Session.getScriptTimeZone(), hour = parseInt(Utilities.formatDate(new Date(), tz, 'H'), 10);
  if (hour < 8 || hour > 19) return { ok:true, quiet: true };
  var sh = sheet_(), rows = sh.getDataRange().getValues(), H = {}; HEADERS.forEach(function(h, i) { H[h] = i; });
  var latest = {}, LEAD = { ENQUIRY:1, ACTIVATE:1, SAVED:1, DECLINED:1 };
  for (var i = 1; i < rows.length; i++) { var t = String(rows[i][H.type] || ''); if (!LEAD[t]) continue; var id = String(rows[i][H.id]), key = String(rows[i][H.created] || ''); if (!latest[id] || key >= latest[id].key) latest[id] = { key: key, row: i }; }
  var now = Date.now(), due = [];
  Object.keys(latest).forEach(function(id) {
    var r = rows[latest[id].row], notes = String(r[H.crmnotes] || ''), age = (now - new Date(String(r[H.created])).getTime()) / 60000;
    if (String(r[H.status] || 'new') !== 'new' || /\[(TM:1|TX:|T1:|NG:)/.test(notes) || age < 55 || age > 240) return;
    due.push({ row: latest[id].row, name: String(r[H.name] || '').trim() || 'someone', mins: Math.round(age) });
  });
  if (!due.length) return { ok:true, waiting: 0 };
  due.forEach(function(d) { sh.getRange(d.row + 1, H.crmnotes + 1).setValue(safeCell_(sgSetMarkers_(String(rows[d.row][H.crmnotes] || ''), { NG: '1' }))); });
  var body = due.map(function(d) { return d.name + ' (' + d.mins + ' min)'; }).join(', ') + ' still waiting for a call. The first hour wins most of them.';
  var topic = pushTopic_();
  if (topic) { try { UrlFetchApp.fetch('https://ntfy.sh/' + encodeURIComponent(topic), { method: 'post', contentType: 'text/plain; charset=utf-8', payload: body, headers: { 'Title': 'Lead waiting an hour', 'Priority': 'high', 'Tags': 'hourglass', 'Click': 'https://www.clpropetservices.com/hq-8k3v51/' }, muteHttpExceptions: true }); } catch (e) {} }
  return { ok:true, waiting: due.length, body: body };
}
function setupNudge() {
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'eveningNudge' || t.getHandlerFunction() === 'hourlyNudge') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('eveningNudge').timeBased().everyDays(1).atHour(17).create();
  ScriptApp.newTrigger('hourlyNudge').timeBased().everyHours(1).create();
}
/* Shared plumbing for the daily rounds: the newest row per person, a
   stamp writer, and the three checks every customer email passes. */
function emailRows_() {
  var sh = sheet_(), rows = sh.getDataRange().getValues(), H = {}; HEADERS.forEach(function(h, i) { H[h] = i; });
  var latest = {}, NOT = { VIEW:1, QVIEW:1, OUTAREA:1, WAITLIST:1, AUTH:1, SPEND:1, CONFIG:1 };
  for (var i = 1; i < rows.length; i++) { var t = String(rows[i][H.type] || ''); if (NOT[t]) continue; var id = String(rows[i][H.id]), key = String(rows[i][H.created] || ''); if (!latest[id] || key >= latest[id].key) latest[id] = { key: key, row: i }; }
  var people = Object.keys(latest).map(function(id) { var o = {}; HEADERS.forEach(function(h, j) { o[h] = rows[latest[id].row][j]; }); o._row = latest[id].row; return o; });
  var paying = {}; try { paying = sgLastInvoices_(); } catch (e0) {}
  return { sh: sh, rows: rows, H: H, people: people, paying: paying,
    stamp: function(p, marker) { var cur = String(rows[p._row][H.crmnotes] || ''), next = marker.EM ? '[EM:' + marker.EM + '] ' + cur : sgSetMarkers_(cur, marker); rows[p._row][H.crmnotes] = next; sh.getRange(p._row + 1, H.crmnotes + 1).setValue(safeCell_(next)); },
    mailable: function(p) { var n = String(p.crmnotes || ''); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(p.email || '').trim()) && !/\[(NOEM|TM):/.test(n); },
    first: function(p) { return String(p.name || '').trim().split(/\s+/)[0] || 'there'; } };
}
function round_(name, cfgKey, fn) {
  if (cfgKey && cfg_(cfgKey) !== 'on') return { ok:true, off:true, sent:0 };
  if (!officeMailReady_()) { Logger.log(name + ': switch is on but the ' + NO_OFFICE_MAIL + ', so nothing goes.'); return { ok:true, off:true, reason: NO_OFFICE_MAIL, sent:0 }; }
  var E = emailRows_(), today = new Date().toISOString().slice(0, 10), sent = 0, failed = 0;
  var send = function(p, subject, body, marker) {
    if (sent >= 30) return;
    try { sendCustomerMail_({ to: String(p.email).trim(), subject: subject, body: body + WE_FOOTER }); E.stamp(p, marker); sent++; }
    catch (e) { failed++; }
  };
  fn(E, today, send);
  return { ok:true, sent: sent, failed: failed };
}
var DAY_MS = 86400000;
function ageDays_(d) { return d ? (Date.now() - new Date(String(d).slice(0, 10) + 'T12:00:00').getTime()) / DAY_MS : -1; }
/* A card that failed: the same night, once a week at most. */
function cardFailedEmails() {
  return round_('Card-failed notices', 'card_emails', function(E, today, send) {
    var f = sgBilling_(), cut7 = new Date(Date.now() - 7 * DAY_MS).toISOString().slice(0, 10), cut3 = new Date(Date.now() - 3 * DAY_MS).toISOString().slice(0, 10);
    var byName = {}; E.people.forEach(function(p) { byName[sgNorm_(p.name)] = p; var aka = (String(p.crmnotes || '').match(/\[AKA:([^\]]*)\]/) || [])[1]; if (aka) byName[sgNorm_(aka)] = p; });
    (f.declining || []).forEach(function(d) {
      if (d.when < cut3) return;   // older failures are the payment reminder's job
      var p = byName[sgNorm_(d.name)]; if (!p || String(p.status) !== 'closed' || !E.mailable(p)) return;
      var last = (String(p.crmnotes || '').match(/\[CF:\d+@(\d{4}-\d{2}-\d{2})\]/) || [])[1] || ''; if (last && last >= cut7) return;
      send(p, 'Your card did not go through', 'Hi ' + E.first(p) + ',\n\nA quick heads-up from the office: the card on file did not go through for $' + Math.round(d.amount) + ' on ' + d.when + '. Nine times out of ten it is an expired card or a new one that was never added.\n\nIf you can update it in the client portal, or reply here with a good time to call, we will have it sorted in a minute. Service carries on as normal either way.\n\nThanks for having us.', { CF: Math.round(d.amount) + '@' + today });
    });
  });
}
/* Thirty days after someone leaves, one come-back note, unless they moved or lost the dog. */
function winbackEmails() {
  return round_('Win-back emails', 'winback_emails', function(E, today, send) {
    E.people.forEach(function(p) {
      if (String(p.status) !== 'cancelled' || !E.mailable(p)) return;
      var n = String(p.crmnotes || ''), cx = (n.match(/\[CX:(\d{4}-\d{2}-\d{2})\]/) || [])[1], why = (n.match(/\[CXR:([^\]]*)\]/) || [])[1] || '';
      var age = ageDays_(cx); if (!cx || age < 30 || age > 75) return;
      if (/moved|nodog/.test(why) || /\[(WK|WC):/.test(n) || /\[EM:winback/.test(n)) return;
      send(p, E.first(p) + ', we\u2019d love to have you back', 'Hi ' + E.first(p) + ',\n\nIt\u2019s Jesse with CL Professional Pet Services. We miss your yard! If you\u2019d like us to pick it back up, the initial clean fee is waived, and you get ' + COMEBACK_PCT + '% off today\u2019s price for your first ' + COMEBACK_MONTHS + ' months back.\n\nJust reply here or text (636) 375-4342 and we\u2019ll put you back on the route.', { WK: today });
    });
  });
}
/* The ones who got a price and never went ahead, or said no: one note a
   month or more later, once. Jesse: "send those out and see if we get anyone". */
function leadRevival() {
  return round_('Lead revival', 'revival_emails', function(E, today, send) {
    E.people.forEach(function(p) {
      var st = String(p.status || 'new'), n = String(p.crmnotes || '');
      if (!/^(new|called|lost)$/.test(st) || !/^(ENQUIRY|ACTIVATE|DECLINED|SAVED)$/.test(String(p.type || '')) || !E.mailable(p)) return;
      var age = ageDays_(p.created); if (age < 30 || age > 400) return;
      if (/\[LR:/.test(n) || /\[SGID:/.test(n)) return;
      var price = String(p.price || '').trim(), plan = String(p.service || '').trim() || 'your plan', when = new Date(String(p.created)).toLocaleDateString('en-US', { month: 'long' });
      var body = 'Hi ' + E.first(p) + ',\n\nIt\u2019s Jesse with CL Professional Pet Services. You asked us for a price back in ' + when + ' and I wanted to check in, in case the yard is still on the to-do list.\n\n' +
        (price && /\d/.test(price) ? 'Your price of ' + price + ' for ' + plan + ' still stands, ' : 'The price we gave you still stands, ') + 'and there is no contract \u2014 month to month, cancel any time.\n\nIf you\u2019d like us to take it off your plate, just reply to this email or text me at (636) 375-4342 and I\u2019ll get you on the schedule this week.';
      send(p, E.first(p) + ', is the yard still on the list?', body, { LR: today });
    });
  });
}
/* When someone a customer referred starts, thank the referrer and remind the office of the reward: 10% off for 3 months for both, up to 5 neighbors. */
function refCode_(id, name) {
  var first = String(name || '').trim().split(/\s+/)[0].toLowerCase().replace(/[^a-z]/g, '').slice(0, 6) || 'clpps';
  var h = 0, str = String(id || ''); for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0;
  return first + '-' + ('000' + (h % 46656).toString(36)).slice(-3);
}
function referralThanks() {
  return round_('Referral thank-yous', 'referral_emails', function(E, today, send) {
    var byCode = {}, byName = {};
    E.people.forEach(function(p) { var st = String(p.status || ''); if (st === 'closed' || st === 'cancelled') { byCode[refCode_(p.id, p.name)] = p; byName[sgNorm_(p.name)] = p; } });
    E.people.forEach(function(p) {
      var n = String(p.crmnotes || ''); if (String(p.status) !== 'closed' || /\[RT:/.test(n)) return;
      var cd = (n.match(/\[CD:(\d{4}-\d{2}-\d{2})\]/) || [])[1]; var age = ageDays_(cd); if (!cd || age < 0 || age > 21) return;
      var rb = (n.match(/\[RB:([^\]]*)\]/) || [])[1], rf = (n.match(/\[RF:([^\]]*)\]/) || [])[1];
      var ref = (rb && byName[sgNorm_(rb)]) || (rf && byCode[rf]); if (!ref || ref.id === p.id) return;
      var newFirst = E.first(p);
      if (E.mailable(ref)) send(ref, 'Thank you, ' + E.first(ref) + ' \u2014 your 10% off is on the way', 'Hi ' + E.first(ref) + ',\n\n' + newFirst + ' just started with us and mentioned you sent them our way. Thank you \u2014 that is the best compliment a small business can get.\n\nAs promised, you both get 10% off for 3 months; it comes off your next invoices, with nothing to do on your end. It stacks, too: another 10% for each neighbor who starts, up to 5.\n\nThanks again for having us, and for the kind word.', { RT: today });
      else E.stamp(p, { RT: today });
      // the office: the reward to apply in Sweep&Go
      var topic = pushTopic_();
      if (topic) { try { UrlFetchApp.fetch('https://ntfy.sh/' + encodeURIComponent(topic), { method: 'post', contentType: 'text/plain; charset=utf-8', payload: String(ref.name || '').trim() + ' referred ' + String(p.name || '').trim() + ', who just started. Put 10% off for 3 months on both accounts in Sweep&Go, and waive ' + newFirst + '\u2019s initial clean.', headers: { 'Title': 'Referral reward owed', 'Tags': 'handshake' }, muteHttpExceptions: true }); } catch (e) {} }
      if (E.mailable(ref)) { /* stamped by send */ } else { /* stamped above */ }
      if (E.mailable(ref)) E.stamp(p, { RT: today });
    });
  });
}
/* A year with us: on the anniversary of their start, a thank-you from the office. */
function anniversaryEmails() {
  return round_('Anniversary emails', 'anniversary_emails', function(E, today, send) {
    var md = today.slice(5), yr = parseInt(today.slice(0, 4), 10);
    E.people.forEach(function(p) {
      var n = String(p.crmnotes || ''); if (String(p.status) !== 'closed' || !E.mailable(p) || /\[CM:1\]/.test(n) || sgOutOfCount_(n, p.name, E.paying)) return;
      var cd = (n.match(/\[CD:(\d{4}-\d{2}-\d{2})\]/) || [])[1]; if (!cd || cd.slice(5) !== md) return;
      var years = yr - parseInt(cd.slice(0, 4), 10); if (years < 1 || n.indexOf('[AN:' + yr) >= 0) return;
      send(p, (years === 1 ? 'A year with us, ' : years + ' years with us, ') + E.first(p) + ' \u2014 thank you', 'Hi ' + E.first(p) + ',\n\n' + (years === 1 ? 'It has been a year today since we first came out to your yard.' : 'It has been ' + years + ' years today since we first came out to your yard.') + ' Thank you for having us every week; a small business runs on customers like you.\n\nAs a small thank-you, your next visit includes a free deodorizing and sanitizing treatment, on the house. Nothing to do on your end.\n\nIf there is anything we could be doing better, reply here and tell me straight. \u2014 Jesse', { AN: yr + '@' + today });
    });
  });
}
/* The campaign calendar: four seasonal emails, each with a date and a
   switch (CONFIG campaigns), sent on the day to its audience, once a year. */
var CAMPAIGNS = {
  spring:  { date: '03-15', name: 'Spring cleanup', who: 'quotes', subject: '{first}, spring is here \u2014 your yard price still stands',
             body: 'Hi {first},\n\nIt\u2019s Jesse with CL Professional Pet Services. The snow is gone and so is the excuse: everything the dog left all winter is out there now.\n\nYour price of {price} for {plan} still stands, and there is no contract \u2014 month to month, cancel any time.\n\nReply here or text (636) 375-4342 and we\u2019ll get the yard back to normal this week.' },
  deo:     { date: '05-01', name: 'Deodorize season', who: 'customers-no-deo', subject: '{first}, the warm months are coming: deodorize and sanitize',
             body: 'Hi {first},\n\nQuick one from Jesse. Once it warms up, a clean yard can still smell like a dog yard. Our deodorizing and sanitizing treatment fixes that: $15 a visit, added to your regular service, and you can stop it any time in the fall.\n\nReply \u201cyes\u201d and we\u2019ll add it from your next visit.' },
  fall:    { date: '10-01', name: 'Fall leaves', who: 'quotes', subject: '{first}, your yard price is still good \u2014 and the leaves are coming',
             body: 'Hi {first},\n\nIt\u2019s Jesse with CL Professional Pet Services. You asked us for a price a while back and I wanted to check in before the yard disappears under the leaves.\n\nYour price of {price} for {plan} still stands, and there is no contract \u2014 month to month, cancel any time.\n\nIf you\u2019d like us to take the yard off your plate this season, just reply or text me at (636) 375-4342.' },
  holiday: { date: '12-01', name: 'Holiday deep clean', who: 'quotes-and-former', subject: '{first}, a clean yard before the guests arrive',
             body: 'Hi {first},\n\nIt\u2019s Jesse with CL Professional Pet Services. If family is coming for the holidays, we can do a one-time deep clean of the yard the week before \u2014 $100 covers the first half hour, and we haul everything away.\n\nReply here or text (636) 375-4342 with the week you want, and consider it done.' }
};
function campaignsDue() {
  var cfg = {}; try { cfg = JSON.parse(cfg_('campaigns') || '{}') || {}; } catch (e) {}
  var today = new Date(), md = ('0' + (today.getMonth() + 1)).slice(-2) + '-' + ('0' + today.getDate()).slice(-2), year = String(today.getFullYear());
  var due = Object.keys(CAMPAIGNS).filter(function(k) { var c = cfg[k] || {}; return c.on && (c.date || CAMPAIGNS[k].date) === md; });
  if (!due.length) return { ok:true, due: [] };
  var out = {};
  due.forEach(function(k) {
    var C = CAMPAIGNS[k], tag = k + year;
    out[k] = round_('Campaign ' + C.name, null, function(E, todayStr, send) {
      E.people.forEach(function(p) {
        var st = String(p.status || 'new'), n = String(p.crmnotes || '');
        if (!E.mailable(p) || n.indexOf('[EM:' + tag + '@') >= 0) return;
        var ok = C.who === 'quotes' ? /^(new|called|lost)$/.test(st) && ageDays_(p.created) >= 7 && ageDays_(p.created) <= 400 && !/\[SGID:/.test(n)
               : C.who === 'customers-no-deo' ? st === 'closed' && !/every visit|\$15/.test(String(p.deodorize || '')) && !/\[CM:1\]/.test(n) && !sgOutOfCount_(n, p.name, E.paying)
               : /^(new|called|lost|cancelled)$/.test(st) && ageDays_(p.created) >= 7 && ageDays_(p.created) <= 730 && !/\[SGID:/.test(n) || (st === 'cancelled' && ageDays_((n.match(/\[CX:(\d{4}-\d{2}-\d{2})\]/) || [])[1]) <= 365);
        if (!ok) return;
        var r = { first: E.first(p), price: String(p.price || '').trim() || 'your quoted price', plan: String(p.service || '').trim() || 'your plan' };
        send(p, fillBlast_(C.subject, r), fillBlast_(C.body, r), { EM: tag + '@' + todayStr });
      });
    });
  });
  return { ok:true, due: due, results: out };
}
/* ======================================================================
   WIN BACK AND GROW. One action, 'outreach', builds the one-off notes the
   tracker's Win back and Upsell cards offer: shown first (and editable),
   sent from the office mailbox on the second tap, stamped [OU:kind-sub@date]
   so the tracker can tell who came back after which note. Jesse: "a button
   to get people who passed and people who stopped service back with us".
   ====================================================================== */
var ACCOUNT_URL = 'https://clpropetservices.com/account/?t=';
var SITE_URL = 'https://clpropetservices.com/';
var DAY_NAMES_ = { mon:'Monday', tue:'Tuesday', wed:'Wednesday', thu:'Thursday', fri:'Friday', sat:'Saturday', sun:'Sunday' };
function daysText_(keys) { var a = keys.map(function(k) { return DAY_NAMES_[k] || k; }); return a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }
/* Their own day if they had one, else the days we are already in their ZIP. */
function streetDays_(p) {
  if (p._day) return daysText_(p._day);   // the tracker worked out the best day on today's route
  var own = ((String(p.crmnotes || '').match(/\[DAY:([^\]]*)\]/) || [])[1] || '').split(',').filter(Boolean);
  if (own.length) return daysText_(own);
  try { var z = publicDays_().zips[String(p.zip || '').slice(0, 5)]; if (z && z.length) return daysText_(z); } catch (e) {}
  return '';
}
var LEAVE_ALONE = { nodog: 1, nonpay: 1, byus: 1 };   // nobody writes to these
var OUTREACH_REASONS = { price:1, moved:1, nodog:1, service:1, competitor:1, nonpay:1, byus:1, season:1, diy:1, other:1, comparing:1, elsewhere:1, timing:1 };
function leaveReason_(p) {
  var n = String(p.crmnotes || '');
  if (String(p.status) === 'cancelled') return (n.match(/\[CXR:([^\]]*)\]/) || [])[1] || '';
  return (n.match(/\[DR:([^\]]*)\]/) || [])[1] || '';
}
/* The note itself, by kind and reason. Returns { subject, body } or { stop }
   when we should not write at all (a call instead, or leave them be). */
/* The welcome-back deal for a former customer. Jesse: "I don't want to give
   them same price if it was like $50, so maybe a % off for the first 6
   months of being back". Today's price comes from the tracker (it holds the
   price list) as p._now; without it the note names the discount alone. */
var COMEBACK_PCT = 10, COMEBACK_MONTHS = 6;
/* Upfront about the money: the price now (the tracker works it out from the
   price list and sends it as p._now), what it was when it has moved, the
   discounted price, and what it goes to afterwards. */
function priceSentence_(p, back) {
  var now = Math.round(parseFloat(p._now) || 0), off = COMEBACK_PCT + '% off your first ' + COMEBACK_MONTHS + ' months';
  if (!(now > 0)) return 'You get ' + off + (back ? ' back' : '') + '; reply and I will send your exact price.';
  var disc = Math.round(now * (100 - COMEBACK_PCT) / 100), then = ', so $' + disc + ' a month, then $' + now + ' a month after that.';
  var plan = String(p._plan || ''), was = plan ? 0 : Math.round(monthlyPrice_(p));
  if (plan) return plan + ' for your yard is $' + now + ' a month. You get ' + off + then;
  if (was && now > was) return 'To be upfront, our prices have changed since ' + (back ? 'you were with us' : 'your quote') + ': your yard is now $' + now + ' a month (it was $' + was + '). You get ' + off + then;
  if (was && now < was) return 'Good news: your price is now $' + now + ' a month, down from $' + was + '. You get ' + off + ' on top' + then;
  return 'Your price is $' + now + ' a month. You get ' + off + then;
}
function outreachText_(kind, sub, p) {
  var first = String(p.name || '').trim().split(/\s+/)[0] || 'there', days = streetDays_(p);
  var priceLine = priceSentence_(p, true) + ' The initial clean fee is waived.';
  var onStreet = p._day ? ' Your service day would be ' + days + ', when we are already in your area.' : days ? ' We are already on your street on ' + days + 's, so it is no trouble to fit you back in.' : '';
  var corey = 'It’s Jesse with CL Professional Pet Services.';
  var back = '\n\nJust reply here or text (636) 375-4342 and we’ll put you back on the route.';
  if (kind === 'winback') {
    var left = String(p.status) === 'cancelled';
    if (LEAVE_ALONE[sub]) return { stop: 'leave alone' };
    if (sub === 'service' && left) return { stop: 'call' };   // an unhappy customer gets a phone call, not an email
    if (left) {
      if (sub === 'price') return { subject: first + ', a welcome-back price for your yard', body: 'Hi ' + first + ',\n\n' + corey + ' When you stopped, cost was the reason, so I want to be straight about the numbers. ' + priceLine + onStreet + back };
      if (sub === 'season') return spring_(p, first, priceLine, days);
      if (sub === 'competitor') return { subject: first + ', we’d be glad to have you back', body: 'Hi ' + first + ',\n\n' + corey + ' If the company you switched to is not showing up the way you’d like, we’d be glad to have you back. ' + priceLine + ' Every visit comes with a photo so you know it was done.' + onStreet + back };
      if (sub === 'moved') return { subject: first + ', did you stay in the area?', body: 'Hi ' + first + ',\n\n' + corey + ' I know you moved. If the new place is anywhere in St. Charles County or west St. Louis County, we would love to pick up there, with the initial clean fee waived and ' + COMEBACK_PCT + '% off your first ' + COMEBACK_MONTHS + ' months. Reply with the new address and I’ll send the exact price and the day.\n\nAnd if you moved further away, thank you for the time we had your yard.' };
      if (sub === 'diy') return { subject: first + ', want your Saturdays back?', body: 'Hi ' + first + ',\n\n' + corey + ' If doing the yard yourself has turned into one more chore, we can take it back off your plate. ' + priceLine + onStreet + back };
      return { subject: first + ', we’d love to have you back', body: 'Hi ' + first + ',\n\n' + corey + ' We miss your yard and would love to pick it back up. ' + priceLine + onStreet + back };
    }
    // a quote that never went ahead, or was marked not interested: the same
    // offer as a returning customer. Jesse: "it needs to be the same for our
    // people who are put in the not interested option".
    var offer = priceSentence_(p, false) + ' The $40 initial clean fee is waived. No contract, month to month.';
    var close = '\n\nReply here or text (636) 375-4342 and I’ll get you on the schedule.';
    var onQ = p._day ? ' Your service day would be ' + days + ', when we are already in your area.' : days ? ' We are already on your street on ' + days + 's.' : '';
    if (sub === 'price') return { subject: first + ', I can make the yard price work', body: 'Hi ' + first + ',\n\n' + corey + ' When you looked at us, the price was the sticking point, so here is what I can do. ' + offer + onQ + close };
    if (sub === 'comparing' || sub === 'elsewhere' || sub === 'competitor') return { subject: first + ', how is the yard going?', body: 'Hi ' + first + ',\n\n' + corey + ' You were looking at a few companies when we spoke. If the one you picked is not working out, I’d like another chance. ' + offer + ' Every visit comes with a photo.' + onQ + close };
    if (sub === 'timing') return { subject: first + ', is now a better time?', body: 'Hi ' + first + ',\n\n' + corey + ' The timing was not right when you got your price, so I wanted to check back in. ' + offer + onQ + close };
    if (sub === 'diy') return { subject: first + ', want your Saturdays back?', body: 'Hi ' + first + ',\n\n' + corey + ' You were planning to keep doing the yard yourself. If that has turned into one more chore, let us take it. ' + offer + onQ + close };
    return { subject: first + ', an offer for your yard', body: 'Hi ' + first + ',\n\n' + corey + ' You asked us for a price a while back, and I’d still like to earn your yard. ' + offer + onQ + close };
  }
  if (kind === 'spring') return spring_(p, first, priceLine, days);
  if (kind === 'upsell') {
    if (sub === 'twice') return { subject: first + ', twice a week for your crew?', body: 'Hi ' + first + ',\n\n' + corey + ' With ' + (String(p.dogs || '').replace(/\D/g, '') || 'several') + ' dogs, a week is a long time between visits. A second visit each week keeps the yard clean all the time instead of most of the time.\n\nReply “yes” and I’ll send the exact price for twice a week. Nothing changes until you say so.' };
    if (sub === 'deo') return { subject: first + ', keep the yard smelling fresh this season', body: 'Hi ' + first + ',\n\n' + corey + ' In the warm months a clean yard can still smell like a dog yard. Our deodorizing and sanitizing treatment fixes that: $15 a visit, added to your regular service, and you can stop it any time.\n\nReply “yes” and we’ll add it from your next visit.' };
    if (sub === 'day') return { subject: first + ', would a different day work better?', body: 'Hi ' + first + ',\n\n' + corey + ' We have had to skip your yard a couple of times lately. If another day of the week works better for you, reply with the day and we’ll move you, no charge.\n\nWe want every visit to count.' };
  }
  return { stop: 'unknown' };
}
function spring_(p, first, priceLine, days) {
  return { subject: first + ', we’re back on your street for spring', body: 'Hi ' + first + ',\n\nIt’s Jesse with CL Professional Pet Services. Spring is here, and everything the dog left all winter is out there now.' + (p._day ? ' Your service day would be ' + days + '.' : days ? ' We are back on your street on ' + days + 's.' : '') + ' Your yard can go straight back on the route. ' + priceLine + '\n\nReply here or text (636) 375-4342 and we’ll pick it back up this week.' };
}
function outreach_(body) {
  var kind = String(body.kind || ''), sub = String(body.sub || '');
  if (!/^(winback|upsell|spring|prepay)$/.test(kind)) return { ok:false, error:'unknown kind' };
  if (kind === 'prepay') sub = 'offer';
  if (sub && !OUTREACH_REASONS[sub] && !/^(twice|deo|day|offer)$/.test(sub)) return { ok:false, error:'unknown reason' };
  var sh = sheet_(), p = latestRow_(sh, String(body.id || '')); if (!p) return { ok:false, error:'not found' };
  if (kind === 'winback' && !sub) sub = leaveReason_(p) || 'other';
  var nowP = parseFloat(body.now); if (nowP > 0 && nowP < 2000) p._now = nowP;
  if (/^(Weekly service|Every-other-week service)$/.test(String(body.plan || ''))) p._plan = String(body.plan);
  var dayK = String(body.day || '').split(',').filter(function(k) { return DAY_NAMES_[k]; }).slice(0, 2); if (dayK.length) p._day = dayK;
  var email = String(p.email || '').trim(), n = String(p.crmnotes || '');
  var o = kind === 'prepay' ? (prepaidNow_(p.crmnotes) ? { stop: 'already prepaid' } : prepayText_(p)) : outreachText_(kind, sub, p);
  if (o.stop) return { ok:false, error: o.stop };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok:false, error:'no email' };
  if (/\[(NOEM|TM):/.test(n)) return { ok:false, error:'they asked for no emails' };
  if (body.preview) return { ok:true, preview:true, to: email, subject: o.subject, body: o.body + WE_FOOTER, sub: sub };
  if (!officeMailReady_()) return { ok:false, error: NO_OFFICE_MAIL };
  // the office may have edited the wording in the tracker; the footer always goes on
  var subject = typeof body.subject === 'string' && body.subject.trim() ? body.subject.trim().slice(0, 200) : o.subject;
  var text = typeof body.text === 'string' && body.text.trim() ? body.text.replace(/\n*— Jesse\nCL Professional Pet Services LLC[\s\S]*$/, '').trim().slice(0, 6000) : o.body;
  try { sendCustomerMail_({ to: email, subject: subject, body: text + WE_FOOTER }); } catch (e) { return { ok:false, error: String(e && e.message || e).slice(0, 120) }; }
  var today = new Date().toISOString().slice(0, 10), rows = sh.getDataRange().getValues(), idCol = HEADERS.indexOf('id'), nCol = HEADERS.indexOf('crmnotes'), marker = kind + '-' + sub + '@' + today;
  for (var i = 1; i < rows.length; i++) if (String(rows[i][idCol]) === String(p.id)) sh.getRange(i + 1, nCol + 1).setValue(safeCell_(sgSetMarkers_(String(rows[i][nCol] || ''), { OU: marker })));
  return { ok:true, date: today, marker: marker };
}
/* Every March, one note to the people who left for the winter or are on a
   pause with no return date: we are back on your street. Switch: spring_emails. */
function springFor_(p) {
  var st = String(p.status || ''), n = String(p.crmnotes || '');
  if (/\[(CM:1|TM:1)\]/.test(n)) return false;
  if (st === 'cancelled') { var cx = (n.match(/\[CX:(\d{4}-\d{2}-\d{2})\]/) || [])[1]; return /\[CXR:season\]/.test(n) && !!cx && ageDays_(cx) <= 400; }
  if (st === 'closed') { var pz = (n.match(/\[PZ:([^\]]*)\]/) || [])[1]; if (!pz) return false; var to = pz.split('~')[1] || ''; return !to; }
  return false;
}
function springRestart() {
  return round_('Spring restart', 'spring_emails', function(E, today, send) {
    if (today.slice(5, 7) !== '03') return;
    var tag = 'spring' + today.slice(0, 4);
    E.people.forEach(function(p) {
      if (!E.mailable(p) || !springFor_(p) || String(p.crmnotes || '').indexOf('[EM:' + tag + '@') >= 0) return;
      var o = outreachText_('spring', '', p); send(p, o.subject, o.body, { EM: tag + '@' + today });
    });
  });
}
/* ---- the customer page: a private link per customer ----
   clpropetservices.com/account/?t=<id>.<signature>. The signature is an
   HMAC of the record id with a secret only the script holds (made on first
   use, Script Property ACCOUNT_SECRET), so a link cannot be guessed from
   another one. Changing that property retires every link at once. */
function acctSecret_() {
  var pr = PropertiesService.getScriptProperties(), s = pr.getProperty('ACCOUNT_SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); pr.setProperty('ACCOUNT_SECRET', s); }
  return s;
}
function hex_(bytes) { return bytes.map(function(b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join(''); }
function acctToken_(id) { return String(id) + '.' + hex_(Utilities.computeHmacSha256Signature(String(id), acctSecret_())).slice(0, 24); }
function acctLink_(id) { return ACCOUNT_URL + encodeURIComponent(acctToken_(id)); }
function refLink_(p) { return SITE_URL + '?ref=' + refCode_(p.id, p.name); }
function namesOf_(p) { var o = {}; o[sgNorm_(p.name)] = 1; var aka = (String(p.crmnotes || '').match(/\[AKA:([^\]]*)\]/) || [])[1]; if (aka) o[sgNorm_(aka)] = 1; return o; }
function account_(t) {
  t = String(t || ''); var dot = t.lastIndexOf('.'); if (dot < 1 || t.length > 120) return { ok:false, error:'not found' };
  var id = t.slice(0, dot); if (acctToken_(id) !== t) return { ok:false, error:'not found' };
  var cache = null, ck = 'acct_' + t.slice(-24); try { cache = CacheService.getScriptCache(); var hit = cache.get(ck); if (hit) return JSON.parse(hit); } catch (e) {}
  var p = latestRow_(sheet_(), id); if (!p) return { ok:false, error:'not found' };
  var st = String(p.status || ''); if (st !== 'closed' && st !== 'cancelled') return { ok:false, error:'not found' };
  var n = String(p.crmnotes || ''), names = namesOf_(p), today = new Date().toISOString().slice(0, 10);
  var pz = (n.match(/\[PZ:([^\]]*)\]/) || [])[1] || '', paused = !!pz && (!pz.split('~')[0] || pz.split('~')[0] <= today) && (!pz.split('~')[1] || pz.split('~')[1] >= today);
  var out = { ok:true, first: String(p.name || '').trim().split(/\s+/)[0] || '', status: st === 'cancelled' ? 'closed' : paused ? 'paused' : 'active', back: paused ? (pz.split('~')[1] || '') : '',
    plan: String(p.service || ''), dogs: String(p.dogs || ''), price: String(p.price || '').split(',')[0], days: streetDays_(p), since: (n.match(/\[CD:(\d{4}-\d{2}-\d{2})\]/) || [])[1] || '',
    visits: [], photos: {}, open: [], openTotal: 0, paid: [], payLink: payLink_(), refLink: refLink_(p), refUsed: 0, phone: '(636) 375-4342', email: 'info@clpropetservices.com' };
  try {
    var js = jobsSheet_();
    if (js.getLastRow() > 1) {
      var jr = js.getRange(2, 1, js.getLastRow() - 1, JOBS_HEADERS.length).getValues(), JH = {}; JOBS_HEADERS.forEach(function(h, i) { JH[h] = i; });
      out.visits = jr.filter(function(r) { return names[sgNorm_(r[JH.client])]; }).map(function(r) { return { date: String(r[JH.date] || '').slice(0, 10), status: String(r[JH.status] || ''), skip: String(r[JH.skip_reason] || ''), start: String(r[JH.start] || ''), minutes: Math.round(rowMinutes_(r, JH)), tech: String(r[JH.tech] || '').split(/\s+/)[0] }; })
        .sort(function(a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 12);
    }
  } catch (e) {}
  try { out.photos = visitPhotos_(names, out.visits.filter(function(v) { return v.status === 'completed'; }).map(function(v) { return v.date; }).slice(0, 4)); } catch (e) {}
  try { out.open = openInvoices_(p).map(function(i) { return { number: i.number, date: i.date, amount: i.amount, total: i.total, status: i.status, period: i.period, periodEnd: i.periodEnd, lateFee: i.lateFee || 0, lateWhy: i.lateFee ? lateFeeWhy_({ rule: i.lateRule, months: i.lateMonths }) : '' }; }); out.openTotal = Math.round(out.open.reduce(function(a, i) { return a + i.amount; }, 0) * 100) / 100; out.lateFees = Math.round(out.open.reduce(function(a, i) { return a + i.lateFee; }, 0) * 100) / 100; } catch (e) {}
  try {
    var bs = billingSheet_();
    if (bs.getLastRow() > 1) {
      var br = bs.getRange(2, 1, bs.getLastRow() - 1, BILLING_HEADERS.length).getValues(), BH = {}; BILLING_HEADERS.forEach(function(h, i) { BH[h] = i; });
      out.paid = br.filter(function(r) { var s = String(r[BH.status] || '').toLowerCase(); return r[BH.kind] === 'payment' && (s === 'succeeded' || s === 'paid') && names[sgNorm_(r[BH.client])]; })
        .map(function(r) { return { date: String(r[BH.date] || '').slice(0, 10), amount: Math.round((parseFloat(r[BH.total]) || 0) * 100) / 100, how: String(r[BH.pay_type] || '') }; })
        .sort(function(a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 6);
    }
  } catch (e) {}
  try { var code = refCode_(p.id, p.name), all = sheet_().getDataRange().getValues(), nc = HEADERS.indexOf('crmnotes'); for (var i = 1; i < all.length; i++) if (String(all[i][nc] || '').indexOf('[RF:' + code + ']') >= 0) out.refUsed++; } catch (e) {}
  try { var ppa = prepaidNow_(n); if (ppa) out.prepaid = { to: ppa.to, months: ppa.months }; else if (st === 'closed' && monthlyPrice_(p) > 0) out.prepay = prepayOptions_(monthlyPrice_(p)); } catch (e) {}
  try { if (cache) cache.put(ck, JSON.stringify(out), 600); } catch (e) {}
  return out;
}
/* ---- referral links into customers' hands ----
   Every active customer already has a link; this sends it to them, once in
   six months, 30 a tap (tap again for the next 30). Stamped [RI:date]. */
function refInviteList_(E) {
  var cut = new Date(Date.now() - 180 * DAY_MS).toISOString().slice(0, 10);
  return E.people.filter(function(p) {
    var n = String(p.crmnotes || ''), ri = (n.match(/\[RI:(\d{4}-\d{2}-\d{2})\]/) || [])[1] || '';
    return String(p.status) === 'closed' && E.mailable(p) && !/\[CM:1\]/.test(n) && !sgOutOfCount_(n, p.name, E.paying) && (!ri || ri < cut);
  });
}
function refInviteText_(p) {
  var first = String(p.name || '').trim().split(/\s+/)[0] || 'there';
  return { subject: first + ', your own referral link', body: 'Hi ' + first + ',\n\nIt’s Jesse with CL Professional Pet Services. Thank you for having us. Most of our new customers come from neighbors, so here is a link that is yours alone:\n\n' + refLink_(p) + '\n\nWhen a friend or neighbor starts service through it, you both get 10% off for 3 months, and their $40 initial clean fee is waived. It stacks: 10% for each neighbor, up to 5 (50% off your bill).\n\nYour account page, with every visit, photo and invoice, is here any time:\n' + acctLink_(p.id) };
}
function refInvite_(body) {
  var E = emailRows_(), list = refInviteList_(E);
  if (body.preview) { var s = list[0] ? refInviteText_(list[0]) : null; return { ok:true, preview:true, count: list.length, subject: s ? s.subject : '', body: s ? s.body + WE_FOOTER : '', first: list[0] ? String(list[0].name || '') : '' }; }
  if (!officeMailReady_()) return { ok:false, error: NO_OFFICE_MAIL };
  var today = new Date().toISOString().slice(0, 10), sent = 0, failed = 0;
  list.slice(0, 30).forEach(function(p) { var t = refInviteText_(p); try { sendCustomerMail_({ to: String(p.email).trim(), subject: t.subject, body: t.body + WE_FOOTER }); E.stamp(p, { RI: today }); sent++; } catch (e) { failed++; } });
  return { ok:true, sent: sent, failed: failed, left: Math.max(0, list.length - sent - failed) };
}
/* ======================================================================
   PREPAY. Jesse: "expand on the prepay idea... make it and improve it".
   Pay 3, 6 or 12 months ahead for a discount, price locked for the
   period, no statements or late fees while it runs, a renewal note a
   month before it ends. The money itself is taken in Sweep&Go (a one-time
   invoice for the amount, the monthly billing stopped until the end
   date); the office then taps Mark prepaid on the card, which writes
   [PP:months@start~end@amount]. Everything here reads that marker.
   ====================================================================== */
var PREPAY_OPTIONS = [ { months: 3, off: 3 }, { months: 6, off: 5 }, { months: 12, off: 10 } ];
function monthlyPrice_(p) { var m = String(p.price || '').match(/\$\s*(\d+(?:\.\d+)?)\s*\/\s*mo/i); return m ? parseFloat(m[1]) : 0; }
function prepayOptions_(monthly) {
  return PREPAY_OPTIONS.map(function(o) { var full = monthly * o.months, total = Math.round(full * (100 - o.off)) / 100; return { months: o.months, off: o.off, total: total, save: Math.round((full - total) * 100) / 100, perMonth: Math.round(total / o.months * 100) / 100 }; });
}
function prepayOf_(notes) {
  var m = String(notes || '').match(/\[PP:(\d+)@(\d{4}-\d{2}-\d{2})~(\d{4}-\d{2}-\d{2})@([\d.]+)\]/); if (!m) return null;
  return { months: parseInt(m[1], 10), from: m[2], to: m[3], amount: parseFloat(m[4]) };
}
function prepaidNow_(notes, day) { var pp = prepayOf_(notes), d = day || new Date().toISOString().slice(0, 10); return pp && pp.from <= d && pp.to >= d ? pp : null; }
function prepayText_(p, renew) {
  var first = String(p.name || '').trim().split(/\s+/)[0] || 'there', monthly = monthlyPrice_(p); if (!monthly) return { stop: 'no monthly price' };
  var opts = prepayOptions_(monthly), m = new Date().getMonth() + 1, winter = m >= 10 || m <= 2, pp = prepayOf_(p.crmnotes);
  var lines = opts.map(function(o) { return '  ' + o.months + ' months: $' + o.total.toFixed(2) + ' (save $' + o.save.toFixed(2) + ', ' + o.off + '% off)'; }).join('\n');
  if (renew && pp) return { subject: first + ', your prepaid yard service ends ' + longDate_(pp.to), body: 'Hi ' + first + ',\n\nIt’s Jesse with CL Professional Pet Services. Thank you for paying ahead. Your prepaid service runs through ' + longDate_(pp.to) + '.\n\nIf you’d like to keep the same discount and keep your price locked, here is what the next stretch costs at $' + monthly + ' a month:\n\n' + lines + '\n\nReply with 3, 6 or 12 and we’ll send the invoice. If you’d rather go back to paying monthly, there is nothing to do: the monthly billing picks up after ' + longDate_(pp.to) + '.' };
  return { subject: winter ? first + ', lock in your yard through the winter' : first + ', pay ahead and save on your yard', body: 'Hi ' + first + ',\n\nIt’s Jesse with CL Professional Pet Services. Some of our customers asked if they could pay ahead, so here is the option. At your price of $' + monthly + ' a month:\n\n' + lines + '\n\nYour price is locked for the whole stretch, there are no monthly charges or card worries while it runs, and' + (winter ? ' the yard stays on the route right through the cold months.' : ' you can still pause for vacations like always.') + '\n\nReply with 3, 6 or 12 and we’ll send one invoice. Or keep paying monthly, nothing changes unless you want it to.' };
}
/* good payers: a customer 90+ days, nothing open, no notice in six months, not prepaid, not offered in four months */
function prepayInviteList_(E) {
  var owing = {}; try { (sgBilling_().unpaid || []).forEach(function(u) { owing[sgNorm_(u.name)] = 1; }); } catch (e) {}
  var cut180 = new Date(Date.now() - 180 * DAY_MS).toISOString().slice(0, 10);
  return E.people.filter(function(p) {
    var n = String(p.crmnotes || ''), cd = (n.match(/\[CD:(\d{4}-\d{2}-\d{2})\]/) || [])[1], pl = (n.match(/\[PL:\d@(\d{4}-\d{2}-\d{2})\]/) || [])[1] || '', ou = (n.match(/\[OU:prepay-[^@]*@(\d{4}-\d{2}-\d{2})\]/) || [])[1] || '';
    var names = namesOf_(p), owes = Object.keys(names).some(function(k) { return owing[k]; });
    return String(p.status) === 'closed' && E.mailable(p) && !/\[CM:1\]/.test(n) && !sgOutOfCount_(n, p.name, E.paying) && cd && ageDays_(cd) >= 90 && !owes && !(pl && pl >= cut180) && !prepaidNow_(n) && !(ou && ageDays_(ou) < 120) && monthlyPrice_(p) > 0;
  });
}
function prepayInvite_(body) {
  var E = emailRows_(), list = prepayInviteList_(E);
  if (body.preview) { var s = list[0] ? prepayText_(list[0]) : null; return { ok:true, preview:true, count: list.length, subject: s ? s.subject : '', body: s ? s.body + WE_FOOTER : '', first: list[0] ? String(list[0].name || '') : '' }; }
  if (!officeMailReady_()) return { ok:false, error: NO_OFFICE_MAIL };
  var today = new Date().toISOString().slice(0, 10), sent = 0, failed = 0;
  list.slice(0, 30).forEach(function(p) { var t = prepayText_(p); if (t.stop) return; try { sendCustomerMail_({ to: String(p.email).trim(), subject: t.subject, body: t.body + WE_FOOTER }); E.stamp(p, { OU: 'prepay-offer@' + today }); sent++; } catch (e) { failed++; } });
  return { ok:true, sent: sent, failed: failed, left: Math.max(0, list.length - sent - failed) };
}
/* a month before a prepaid stretch ends, one renewal note (switch: prepay_renewals) */
function prepayRenewals() {
  return round_('Prepay renewals', 'prepay_renewals', function(E, today, send) {
    E.people.forEach(function(p) {
      var n = String(p.crmnotes || ''), pp = prepayOf_(n); if (!pp || String(p.status) !== 'closed' || !E.mailable(p)) return;
      var left = -ageDays_(pp.to); if (left < 0 || left > 30 || n.indexOf('[EM:prepayrenew' + pp.to + '@') >= 0) return;
      var t = prepayText_(p, true); if (t.stop) return;
      send(p, t.subject, t.body, { EM: 'prepayrenew' + pp.to + '@' + today });
    });
  });
}

/* ======================================================================
   THE MONDAY OWNER EMAIL. One page for Corey: money, customers, what the
   office sent, who came back, late fees owed, prepaid money, and a short
   list of what to do this week. Rides on the Monday 7am push (no new
   trigger); on while CONFIG owner_report is on, to CONFIG owner_email
   (or the office mailbox when that is blank).
   ====================================================================== */
function ownerReportText_() {
  var n = weeklyNumbers_(), E = emailRows_(), money = function(v) { return '$' + Math.round(v).toLocaleString(); };
  var today = new Date().toISOString().slice(0, 10), cut7 = new Date(Date.now() - 7 * DAY_MS).toISOString().slice(0, 10);
  var f = {}; try { f = sgBilling_(); } catch (e) {}
  var byName = {}; E.people.forEach(function(p) { Object.keys(namesOf_(p)).forEach(function(k) { byName[k] = p; }); });
  // late fees owed, and who is due notice 3
  var fees = 0, notice3 = [];
  (f.unpaid || []).forEach(function(u) {
    var p = byName[sgNorm_(u.name)], cd = p ? (String(p.crmnotes || '').match(/\[CD:(\d{4}-\d{2}-\d{2})\]/) || [])[1] || '' : '';
    (u.items || [{ d: u.oldest, a: u.owed }]).forEach(function(i) { fees += lateFee_(i.a, i.d, cd).fee; });
    if (p && u.oldest && ageDays_(u.oldest) >= 35 && !/\[PL:3@/.test(String(p.crmnotes || ''))) notice3.push(String(p.name || '').trim() + ' (' + money(u.owed) + ')');
  });
  // notes the office sent last week, and who came back
  var sent = { winback: 0, upsell: 0, prepay: 0, spring: 0, statements: 0 }, back = [], backMoney = 0, prepaid = { n: 0, ahead: 0, renew: [] }, unhappy = [];
  E.people.forEach(function(p) {
    var nt = String(p.crmnotes || ''), ou = (nt.match(/\[OU:([a-z]+)-[^@]*@(\d{4}-\d{2}-\d{2})\]/) || []);
    if (ou[2] && ou[2] >= cut7 && sent[ou[1]] != null) sent[ou[1]]++;
    var pr = (nt.match(/\[PR:\d+@(\d{4}-\d{2}-\d{2})\]/) || [])[1]; if (pr && pr >= cut7) sent.statements++;
    var cd = (nt.match(/\[CD:(\d{4}-\d{2}-\d{2})\]/) || [])[1] || '';
    if (String(p.status) === 'closed' && cd >= cut7 && ou[2] && ou[2] <= cd && ageDays_(ou[2]) - ageDays_(cd) <= 183) { back.push(String(p.name || '').trim()); backMoney += monthlyPrice_(p); }
    var pp = prepaidNow_(nt); if (pp && String(p.status) === 'closed') { prepaid.n++; prepaid.ahead += pp.amount; var left = -ageDays_(pp.to); if (left <= 30) prepaid.renew.push(String(p.name || '').trim() + ' (' + longDate_(pp.to) + ')'); }
    if (String(p.status) === 'cancelled' && /\[CXR:service\]/.test(nt) && !/\[OU:/.test(nt)) { var cx = (nt.match(/\[CX:(\d{4}-\d{2}-\d{2})\]/) || [])[1]; if (cx && ageDays_(cx) <= 120) unhappy.push(String(p.name || '').trim()); }
  });
  var mk = today.slice(0, 7), m = (f.months || {})[mk] || null, why = Object.keys(n.leftWhy).map(function(k) { return n.leftWhy[k] + ' ' + k; }).join(', ');
  var L = [];
  L.push('CLPPS, the week to ' + longDate_(today));
  L.push('');
  L.push('MONEY');
  L.push('  Last week: ' + money(n.billed) + ' billed, ' + money(n.collected) + ' collected.');
  if (m) L.push('  ' + MONTHS_LONG[parseInt(mk.slice(5), 10) - 1] + ' so far: ' + money(m.billed) + ' billed, ' + money(m.collected) + ' collected.');
  L.push('  Owed: ' + money(n.owed) + (n.owed30 ? ', ' + money(n.owed30) + ' of it over 30 days' : '') + (fees ? '. Late fees on it: ' + money(fees) + ' (add them in Sweep&Go to collect)' : '') + '.');
  if (prepaid.n) L.push('  Prepaid: ' + prepaid.n + ' customer' + (prepaid.n === 1 ? '' : 's') + ', ' + money(prepaid.ahead) + ' collected ahead.');
  L.push('');
  L.push('CUSTOMERS');
  L.push('  ' + n.active + ' active' + (n.newCust ? ', ' + n.newCust + ' new' : '') + (n.left ? ', ' + n.left + ' left (' + why + ')' : '') + '.' + (n.toCheck ? ' ' + n.toCheck + ' to check in Sweep&Go.' : ''));
  if (back.length) L.push('  Came back after one of our notes: ' + back.join(', ') + ' (' + money(backMoney) + '/mo).');
  L.push('  Leads: ' + n.leadsIn + ' in' + (n.waiting ? ', ' + n.waiting + ' still waiting for a call' : '') + '.');
  if (n.reviews) L.push('  Google reviews: ' + n.reviews + '.');
  L.push('');
  L.push('WORK');
  L.push('  ' + n.visits + ' visits done' + (n.skipped ? ', ' + n.skipped + ' skipped' : '') + '.');
  var notes = Object.keys(sent).filter(function(k) { return sent[k]; }).map(function(k) { return sent[k] + ' ' + (k === 'statements' ? 'statement' + (sent[k] === 1 ? '' : 's') : k + ' note' + (sent[k] === 1 ? '' : 's')); });
  L.push('  Emails the office sent: ' + (notes.length ? notes.join(', ') : 'none') + '.');
  L.push('');
  var todo = [];
  if (notice3.length) todo.push('Five weeks or more behind, notice 3 not sent yet: ' + notice3.slice(0, 6).join(', ') + '.');
  if (unhappy.length) todo.push('Left unhappy, not called yet: ' + unhappy.slice(0, 6).join(', ') + '.');
  if (prepaid.renew.length) todo.push('Prepaid stretch ending within a month: ' + prepaid.renew.slice(0, 6).join(', ') + '.');
  if (n.waiting) todo.push(n.waiting + ' lead' + (n.waiting === 1 ? '' : 's') + ' waiting for a call.');
  if (n.toCheck) todo.push(n.toCheck + ' customer' + (n.toCheck === 1 ? '' : 's') + ' to check or disable in Sweep&Go.');
  var sup = supplyLines_();
  sup.filter(function(x) { return x.low; }).forEach(function(x) { todo.push('Buy ' + x.s.name.toLowerCase() + ': down to ' + supplyQty_(x.n, x.s) + '.'); });
  L.push('SUPPLIES');
  L.push('  ' + sup.map(function(x) { return x.s.name + ': ' + (x.n == null ? 'not counted' : supplyQty_(x.n, x.s) + (x.low ? ' (LOW)' : '')); }).join(' | '));
  L.push('');
  L.push('THIS WEEK');
  L.push(todo.length ? todo.map(function(t) { return '  - ' + t; }).join('\n') : '  Nothing waiting. A good week.');
  L.push('');
  L.push('The tracker: ' + PUSH_TRACKER_URL);
  return L.join('\n');
}
function ownerReport() {
  if (cfg_('owner_report') !== 'on') return { ok:true, off:true };
  var to = String(cfg_('owner_email') || '').trim(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) { var c = msCfg_(); to = c ? c.from : ''; }
  if (!to) return { ok:false, error:'no address' };
  var text = ownerReportText_();
  var how = sendOfficeMail_({ to: to, subject: 'CLPPS last week, ' + longDate_(new Date().toISOString().slice(0, 10)), body: text });
  return { ok:true, to: to, via: how };
}

/* ======================================================================
   TRIPWIRES, THE DEVICE LIST AND THE WHITELIST. Jesse: "if someone does
   get through our tracker … they can trigger a tripwire that will lock
   them out and then notify us … anybody who hits those tripwires gets
   instantly blacklisted." Apps Script never sees a caller's IP address,
   so the blacklist is of what it does see: the login, and the device (a
   random id each phone makes once and sends with every request).

   Tripwires:
     guess    wrong passwords: 8 from one device in 10 minutes bans that
              device; 20 from anywhere in 10 minutes puts sign-in into
              lockdown for 30 minutes (only devices already known get in).
     bait     an action name the tracker never uses (export, admin, …).
     role     a login reaching for the owner's things, 4 times in 10 min.
     bulk     one login pulling the whole list over and over in an hour.
   A trip switches the login off (never the owner's, or a stranger could
   lock Corey out), bans the device, tells the phones and writes a line
   in the activity sheet. The whitelist, when the owner turns it on, lets
   in only devices the owner has approved, right password or not.

   Locked yourself out? Run securityReset() from this editor: it turns
   the whitelist off, lifts every ban and ends a lockdown.
   ====================================================================== */
var SEC_BAIT = { admin:1, 'export':1, exportall:1, backup:1, dump:1, download:1, config:1, settings:1, debug:1, keys:1, passwords:1, tokens:1, getusers:1, sql:1, shell:1 };
var SEC_OWNER_ONLY = { users:1, activity:1, billingcsv:1, pricemove:1, sgshape:1, sgsubs:1, security:1 };
function secState_() { var s = {}; try { s = JSON.parse(PropertiesService.getScriptProperties().getProperty('SEC') || '{}') || {}; } catch (e) {} if (!s.dev) s.dev = {}; return s; }
function secSave_(s) {
  // the list cannot grow without end: the oldest never-approved, never-banned devices go first
  var ids = Object.keys(s.dev); if (ids.length > 120) ids.filter(function(k) { return !s.dev[k].ok && !s.dev[k].ban; }).sort(function(a, b) { return String(s.dev[a].last) < String(s.dev[b].last) ? -1 : 1; }).slice(0, ids.length - 120).forEach(function(k) { delete s.dev[k]; });
  PropertiesService.getScriptProperties().setProperty('SEC', JSON.stringify(s));
}
function secDev_(d) { d = String(d || '').toLowerCase(); return /^[a-f0-9]{16,64}$/.test(d) ? d : ''; }
function secBump_(k, ttl) { try { var c = CacheService.getScriptCache(), n = (parseInt(c.get('sec:' + k), 10) || 0) + 1; c.put('sec:' + k, String(n), ttl || 600); return n; } catch (e) { return 1; } }
function secFlag_(k, ttl) { try { var c = CacheService.getScriptCache(); if (c.get('sec:' + k)) return true; c.put('sec:' + k, '1', ttl || 600); } catch (e) {} return false; }
function secOn_(k) { try { return !!CacheService.getScriptCache().get('sec:' + k); } catch (e) { return false; } }
/* The phones and the activity sheet. The same alarm is not repeated for ten minutes. */
function secAlert_(kind, subject, text) {
  if (secFlag_('a:' + kind + ':' + subject, 600)) return;
  try { audit_({ name: 'Security', role: 'alarm' }, 'tripwire', kind, text); } catch (e) {}
  var topic = pushTopic_(); if (!topic) return;
  try { UrlFetchApp.fetch('https://ntfy.sh/' + encodeURIComponent(topic), { method: 'post', contentType: 'text/plain; charset=utf-8', payload: text,
    headers: { 'Title': 'Tracker security: ' + kind, 'Priority': 'urgent', 'Tags': 'rotating_light', 'Click': PUSH_TRACKER_URL }, muteHttpExceptions: true }); } catch (e2) {}
}
function secNote_(s, dev, me, ua) {
  var now = new Date().toISOString(), d = s.dev[dev] || (s.dev[dev] = { first: now, n: 0 });
  d.last = now; d.n = (d.n || 0) + 1; if (me) d.who = me.name; if (ua) d.ua = String(ua).replace(/[^A-Za-z0-9 .,()\/·-]/g, '').slice(0, 40);
  return d;
}
/* A tripwire went: the device is banned, the login (never the owner's) is switched off. */
function secTrip_(s, kind, dev, me, text) {
  var done = [];
  if (dev) { var d = secNote_(s, dev, me); d.ban = new Date().toISOString(); d.why = kind; d.ok = false; done.push('device banned'); secSave_(s); }
  if (me && me.id && me.id !== 'owner') { try { var u = usersAll_(); if (u[me.id] && u[me.id].on) { u[me.id].on = false; usersSave_(u); done.push(me.name + '\u2019s login switched off'); } } catch (e) {} }
  secAlert_(kind, dev || (me && me.id) || 'x', text + (done.length ? ' Done: ' + done.join(', ') + '.' : '') + ' Open the tracker > Team > Security.');
}
/* Every signed request passes here first. Returns nothing to let it through, or the refusal. */
function secGate_(body) {
  var a = String(body.action || ''), key = String(body.key || ''), dev = secDev_(body.dev);
  if (a === 'unsub') return null;
  if (a === 'lead' && !(key && who_(key))) return null;      // the public quote form
  var s = secState_(), me = key ? who_(key) : null, known = dev && s.dev[dev];
  if (SEC_BAIT[a]) { secTrip_(s, 'bait', dev, me, 'Someone asked the tracker for "' + a + '", which the real tracker never does' + (me ? ', signed in as ' + me.name : ', with no valid password') + '.'); return { ok:false, error:'bad pin' }; }
  if (known && known.ban) {
    if (me) secAlert_('banned device', dev, 'A banned device tried again with ' + me.name + '\u2019s correct password. Change that password.');
    return { ok:false, error:'locked' };
  }
  if (!me) {
    if (!key) return null;                                    // no password at all: the action itself refuses it
    var n = secBump_('f:' + (dev || 'none'), 600), g = secBump_('f:all', 600);
    if (dev && n >= 8) secTrip_(s, 'guess', dev, null, '8 wrong passwords from one device in ten minutes.');
    if (g >= 20 && !secFlag_('lockdown', 1800)) secAlert_('lockdown', 'all', '20 wrong passwords in ten minutes. For 30 minutes only devices that have signed in before can get in.');
    return { ok:false, error:'bad pin' };
  }
  if (secOn_('lockdown') && !(known && known.n > 0)) return { ok:false, error:'locked', lockdown:true };
  if (s.wl && !(known && known.ok)) {
    if (!dev) return { ok:false, error:'device' };
    var p = s.dev[dev];
    if (!p || !secFlag_('pend:' + dev, 600)) { p = secNote_(s, dev, me, body.devn); p.n = Math.max(0, (p.n || 1) - 1); p.ask = new Date().toISOString(); secSave_(s); }
    secAlert_('new device', dev, 'A device that is not on the whitelist signed in with ' + me.name + '\u2019s password (' + (p.ua || 'unknown phone') + '). It is waiting: approve or ban it under Team > Security.');
    return { ok:false, error:'device', pending:true };
  }
  if (me.role !== 'owner') {
    var cfgWrite = a === 'lead' && body.lead && /^(CONFIG|SPEND)$/.test(String(body.lead.type || ''));
    if ((SEC_OWNER_ONLY[a] || cfgWrite) && secBump_('r:' + me.id, 600) >= 4) { secTrip_(s, 'role', dev, me, me.name + '\u2019s login (' + me.role + ') reached for owner-only things four times in ten minutes.'); return { ok:false, error:'locked' }; }
  }
  if (a === 'list' && !body.since) {
    var ln = secBump_('l:' + me.id + ':' + dev, 3600);
    if (ln === 60) secAlert_('bulk', me.id + dev, me.name + '\u2019s login has pulled the whole customer list 60 times in an hour.');
    if (ln >= 150 && me.role !== 'owner') { secTrip_(s, 'bulk', dev, me, me.name + '\u2019s login pulled the whole customer list 150 times in an hour.'); return { ok:false, error:'locked' }; }
  }
  if (a === 'billingcsv' && secBump_('c:' + me.id, 3600) === 10) secAlert_('bulk', 'csv' + me.id, 'The full billing file has been downloaded 10 times in an hour, as ' + me.name + '.');
  // remember the device: at most one write an hour for each
  if (dev && !secFlag_('seen:' + dev, 3600)) { secNote_(s, dev, me, body.devn); secSave_(s); }
  return null;
}
/* The owner's Security list: devices, bans, the whitelist switch. */
function security_(body, me) {
  var s = secState_(), op = String(body.op || 'list'), dev = secDev_(body.dev), id = secDev_(body.id);
  var view = function() { return { ok:true, whitelist: !!s.wl, me: dev, lockdown: secOn_('lockdown'), devices: Object.keys(s.dev).map(function(k) { var d = s.dev[k]; return { id: k, name: d.name || '', who: d.who || '', ua: d.ua || '', first: d.first || '', last: d.last || '', ok: !!d.ok, ban: d.ban || '', why: d.why || '', ask: d.ask || '' }; }).sort(function(a, b) { return a.last < b.last ? 1 : -1; }) }; };
  if (op === 'list') return view();
  if (op === 'whitelist') {
    if (body.on) { if (!dev) return { ok:false, error:'this phone has no device id yet: refresh the tracker first' }; secNote_(s, dev, me, body.devn).ok = true; s.wl = true; } else s.wl = false;
    secSave_(s); audit_(me, 'security', '', 'whitelist ' + (s.wl ? 'on' : 'off')); return view();
  }
  var d = s.dev[id]; if (!d) return { ok:false, error:'no such device' };
  if (op === 'approve') { d.ok = true; d.ban = ''; d.why = ''; }
  else if (op === 'unapprove') { if (s.wl && id === dev) return { ok:false, error:'that is the phone in your hand' }; d.ok = false; }
  else if (op === 'ban') { if (id === dev) return { ok:false, error:'that is the phone in your hand' }; d.ban = new Date().toISOString(); d.why = 'owner'; d.ok = false; }
  else if (op === 'unban') { d.ban = ''; d.why = ''; }
  else if (op === 'forget') { if (id === dev) return { ok:false, error:'that is the phone in your hand' }; delete s.dev[id]; }
  else if (op === 'name') { d.name = String(body.name || '').replace(/[<>"'&]/g, '').trim().slice(0, 30); }
  else return { ok:false, error:'unknown' };
  secSave_(s); audit_(me, 'security', id.slice(0, 8), op + (op === 'name' ? ' ' + d.name : '')); return view();
}
/* Run from the editor if the whitelist or a ban has locked the owner out. */
function securityReset() {
  var s = secState_(); s.wl = false; Object.keys(s.dev).forEach(function(k) { s.dev[k].ban = ''; s.dev[k].why = ''; }); secSave_(s);
  try { CacheService.getScriptCache().remove('sec:lockdown'); } catch (e) {}
  Logger.log('Whitelist off, every ban lifted, lockdown ended. ' + Object.keys(s.dev).length + ' devices on file.');
}

/* ======================================================================
   TEAM LOGINS. Jesse: "I like the idea of 9, maybe expand on that one".
   Each person gets their own password and a role. The original password
   (TRACKER_KEY) stays the owner's. Passwords are never stored: only an
   HMAC of each one with its own salt, in Script Property USERS. A tech's
   list is cut down here, in the script, to the route and the yard: no
   emails, prices, quotes or office notes reach their phone at all.
   ====================================================================== */
var ROLES = {
  office: { inventory:1, list:1, lead:1, update:1, billing:1, jobs:1, quota:1, blast:1, payremind:1, outreach:1, acctlink:1, refinvite:1, prepayinvite:1, sgsync:1, sgcreate:1, checkin:1 },
  tech:   { inventory:1, list:1, jobs:1, checkin:1 }
};
var ROLE_LABEL = { owner: 'Owner', office: 'Office', tech: 'Tech' };
function usersAll_() { try { return JSON.parse(PropertiesService.getScriptProperties().getProperty('USERS') || '{}') || {}; } catch (e) { return {}; } }
function usersSave_(u) { PropertiesService.getScriptProperties().setProperty('USERS', JSON.stringify(u)); }
function pwHash_(pw, salt) { return hex_(Utilities.computeHmacSha256Signature(String(pw), String(salt))); }
function who_(key) {
  key = String(key || ''); if (!key) return null;
  if (key === pin_()) return { id: 'owner', name: 'Owner', role: 'owner' };
  if (key.length < 10) return null;
  var u = usersAll_(), hit = null;
  Object.keys(u).forEach(function(id) { var x = u[id]; if (!hit && x && x.on && x.hash === pwHash_(key, x.salt)) hit = { id: id, name: x.name, role: x.role }; });
  return hit;
}
function can_(key, action) {
  var me = who_(key); if (!me) return null;
  if (me.role === 'owner') return me;
  return ROLES[me.role] && ROLES[me.role][action] ? me : null;
}
function newPassword_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/[^a-z0-9]/gi, '').replace(/[01lo]/gi, '').slice(0, 14); }
function users_(body, me) {
  var u = usersAll_(), op = String(body.op || 'list'), now = new Date().toISOString();
  var view = function() { return Object.keys(u).map(function(id) { var x = u[id]; return { id: id, name: x.name, role: x.role, on: !!x.on, created: x.created || '', last: x.last || '' }; }).sort(function(a, b) { return a.name < b.name ? -1 : 1; }); };
  if (op === 'list') return { ok:true, users: view() };
  if (op === 'add') {
    var name = String(body.name || '').trim().replace(/[\[\]~@,]/g, '').slice(0, 24), role = String(body.role || '');
    if (!name || !ROLES[role]) return { ok:false, error:'a name and a role (office or tech)' };
    if (Object.keys(u).some(function(id) { return u[id].on && u[id].name.toLowerCase() === name.toLowerCase(); })) return { ok:false, error:'that name is already in use' };
    var id = 'u' + Utilities.getUuid().replace(/-/g, '').slice(0, 10), pw = newPassword_(), salt = Utilities.getUuid();
    u[id] = { name: name, role: role, salt: salt, hash: pwHash_(pw, salt), on: true, created: now }; usersSave_(u);
    audit_(me, 'user-add', id, name + ' (' + role + ')');
    return { ok:true, id: id, password: pw, users: view() };
  }
  var x = u[String(body.id || '')]; if (!x) return { ok:false, error:'no such person' };
  if (op === 'off' || op === 'on') { x.on = op === 'on'; usersSave_(u); audit_(me, 'user-' + op, body.id, x.name); return { ok:true, users: view() }; }
  if (op === 'reset') { var pw2 = newPassword_(); x.salt = Utilities.getUuid(); x.hash = pwHash_(pw2, x.salt); x.on = true; usersSave_(u); audit_(me, 'user-reset', body.id, x.name); return { ok:true, id: body.id, password: pw2, users: view() }; }
  if (op === 'role') { if (!ROLES[String(body.role || '')]) return { ok:false, error:'bad role' }; x.role = String(body.role); usersSave_(u); audit_(me, 'user-role', body.id, x.name + ' -> ' + x.role); return { ok:true, users: view() }; }
  return { ok:false, error:'unknown' };
}
/* who did what: one row per change, in its own sheet */
var AUDIT_HEADERS = ['when', 'who', 'role', 'action', 'id', 'detail'];
function auditSheet_() {
  var ss = sheet_().getParent(), sh = ss.getSheetByName('activity');
  if (!sh) { sh = ss.insertSheet('activity'); sh.appendRow(AUDIT_HEADERS); }
  return sh;
}
function audit_(me, action, id, detail) {
  try { auditSheet_().appendRow([new Date().toISOString(), safeCell_(me ? me.name : '?'), safeCell_(me ? me.role : '?'), safeCell_(String(action || '')), safeCell_(String(id || '')), safeCell_(String(detail || '').slice(0, 300))]); } catch (e) {}
  if (me && me.id && me.id !== 'owner') { try { var u = usersAll_(); if (u[me.id]) { u[me.id].last = new Date().toISOString(); usersSave_(u); } } catch (e2) {} }
}
function activity_(body) {
  var sh = auditSheet_(), n = sh.getLastRow(); if (n < 2) return { ok:true, rows: [] };
  // 150 was one busy afternoon; a week of history is the least that answers "who changed that?"
  var take = Math.min(Math.max(50, Math.min(parseInt(body && body.limit, 10) || 1500, 3000)), n - 1), rows = sh.getRange(n - take + 1, 1, take, AUDIT_HEADERS.length).getValues().reverse();
  return { ok:true, rows: rows.map(function(r) { return { when: String(r[0]), who: String(r[1]), role: String(r[2]), action: String(r[3]), id: String(r[4]), detail: String(r[5]) }; }) };
}
/* ---- SUPPLIES ON THE TRUCK ----------------------------------------------
   Corey: "keeping our inventory tracked digitally". One CONFIG row,
   'inventory', holding {bags:{n,at,by}, gloves:{...}, spray:{...}}. Anyone
   signed in can change a count, the tech on the truck included. When a
   count comes DOWN to its buying level (Jesse: bags 1 box, gloves 2 boxes,
   spray 1 bottle) the phones are told once; a recount at the same low
   number does not buzz again. Keep SUPPLIES the same as in the tracker. */
var SUPPLIES = [
  { k: 'bags',   name: 'Trash bags', unit: 'box',    units: 'boxes',   low: 1 },
  { k: 'gloves', name: 'Gloves',     unit: 'box',    units: 'boxes',   low: 2 },
  { k: 'spray',  name: 'Spray',      unit: 'bottle', units: 'bottles', low: 1 },
  { k: 'litter', name: 'Cat litter', unit: 'bag',    units: 'bags',    low: 4 },
  { k: 'liners', name: 'Box liners', unit: 'box',    units: 'boxes',   low: 1 }
];
function supplyState_() { try { var o = JSON.parse(cfg_('inventory') || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
function supplyQty_(n, s) { return (n % 1 ? (Math.floor(n) ? Math.floor(n) + ' and a half' : 'half a') : String(n)) + ' ' + (n === 1 || n === 0.5 ? s.unit : s.units); }
function supplyLines_() {
  var st = supplyState_();
  return SUPPLIES.map(function(s) { var x = st[s.k]; return { s: s, n: x ? x.n : null, low: !!x && x.n <= s.low, at: x ? String(x.at || '').slice(0, 10) : '' }; });
}
function inventory_(body, me) {
  var s = SUPPLIES.filter(function(x) { return x.k === String(body.item || ''); })[0];
  var st = supplyState_();
  if (!s) return { ok:true, inventory: st };                      // just reading
  var n = Math.round(parseFloat(body.n) * 2) / 2;
  if (!(n >= 0 && n <= 99)) return { ok:false, error:'a number from 0 to 99' };
  var was = st[s.k] ? st[s.k].n : null, now = new Date().toISOString();
  st[s.k] = { n: n, at: now, by: String(me.name || '').slice(0, 30) };
  var row = { id: 'cfg' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), created: now, type: 'CONFIG', name: 'inventory', notes: JSON.stringify(st), status: 'config', crmnotes: '', updated: now };
  sheet_().appendRow(HEADERS.map(function(h) { return row[h] == null ? '' : safeCell_(row[h]); }));
  audit_(me, 'supplies', '', s.name + ': ' + (was == null ? 'first count' : supplyQty_(was, s)) + ' -> ' + supplyQty_(n, s));
  if (n <= s.low && (was == null || was > s.low)) {
    var topic = pushTopic_();
    if (topic) { try { UrlFetchApp.fetch('https://ntfy.sh/' + encodeURIComponent(topic), { method: 'post', contentType: 'text/plain; charset=utf-8', payload: s.name + ' are down to ' + supplyQty_(n, s) + '. Time to buy more.' + (me.name ? ' Counted by ' + me.name + '.' : ''), headers: { 'Title': 'Supplies low: ' + s.name.toLowerCase(), 'Tags': 'shopping_cart' }, muteHttpExceptions: true }); } catch (e) {} }
  }
  return { ok:true, inventory: st };
}
/* the tech's start-of-day and end-of-day checklist */
function checkin_(body, me) {
  var kind = String(body.kind || ''); if (!/^(start|end)$/.test(kind)) return { ok:false, error:'start or end' };
  var items = Array.isArray(body.items) ? body.items.slice(0, 20).map(function(x) { return String(x).replace(/[\r\n]+/g, ' ').slice(0, 60); }) : [];
  var note = String(body.note || '').replace(/[\r\n]+/g, ' ').slice(0, 200);
  audit_(me, 'check-' + kind, '', (items.length ? items.join('; ') : 'nothing ticked') + (note ? ' | ' + note : ''));
  return { ok:true, at: new Date().toISOString() };
}
/* A tech's copy of the list: customers on the route and the yard details, nothing else. */
var TECH_FIELDS = ['id', 'type', 'name', 'phone', 'address', 'zip', 'dogs', 'service', 'deodorize', 'status', 'created', 'updated'];
var TECH_MARKERS = /^\[(DAY|LL|PZ|ET|CM|SGID|CD|LB):[^\]]*\]\s*/;   // LB: litter boxes to swap at the stop
var TECH_CONFIG = { route_base:1, deo_season:1, inventory:1 };
function techRow_(o) {
  var t = String(o.type || '');
  if (t === 'CONFIG') return TECH_CONFIG[String(o.name || '')] ? o : null;
  if (String(o.status || '') !== 'closed' || !/\[SGID:/.test(String(o.crmnotes || ''))) return null;
  var out = {}; TECH_FIELDS.forEach(function(h) { out[h] = o[h]; });
  // keep the route markers and the free text (gate codes, dog notes); drop money, emails, quotes and office markers
  var s = String(o.crmnotes || ''), keep = [], rest = s;
  var m; while ((m = rest.match(/^\s*\[([A-Z0-9]+):[^\]]*\]\s*/))) { if (TECH_MARKERS.test(m[0].trim() + ' ')) keep.push(m[0].trim()); rest = rest.slice(m[0].length); }
  out.crmnotes = keep.join(' ') + (keep.length ? ' ' : '') + rest.replace(/\[[A-Z0-9]+:[^\]]*\]\s*/g, '').trim();
  return out;
}
function dailyEmails() {
  var out = {};
  [['followups', quoteFollowups], ['welcome', welcomeEmails], ['cards', cardFailedEmails], ['winback', winbackEmails], ['revival', leadRevival], ['referral', referralThanks], ['anniversary', anniversaryEmails], ['campaigns', campaignsDue], ['spring', springRestart], ['prepay', prepayRenewals]].forEach(function(j) {
    try { out[j[0]] = j[1](); } catch (e) { out[j[0]] = { ok:false, error: String(e && e.message || e).slice(0, 160) }; }
  });
  if (new Date().getDay() === 1) { try { out.reminders = paymentReminders(); } catch (e) { out.reminders = { ok:false, error: String(e && e.message || e) }; } }
  return out;
}
function setupFollowups() {
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'quoteFollowups' || t.getHandlerFunction() === 'dailyEmails') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('dailyEmails').timeBased().everyDays(1).atHour(9).create();
  Logger.log('Daily emails scheduled for 9am: follow-ups for quiet quotes and the welcome sequence, each only while its switch in the tracker (under Email) is on. Follow-ups due right now: ' + JSON.stringify(followupsDue_(sheet_().getDataRange().getValues(), new Date()).map(function(d) { return d.first + ' step ' + d.step; })));
}
/* ---- the Monday push: last week in numbers, to both phones ----
   Jesse: "a Monday morning push". Goes through the same free ntfy topic
   as new leads (setupPush). Everything in it is already in the sheets. */
function weeklyNumbers_() {
  var sh = sheet_(), rows = sh.getDataRange().getValues(), H = {}; HEADERS.forEach(function(h, i) { H[h] = i; });
  var now = new Date(), cut = new Date(now.getTime() - 7 * 86400000), cutD = cut.toISOString().slice(0, 10), nowD = now.toISOString().slice(0, 10);
  var latest = {}, NOT = { VIEW:1, QVIEW:1, OUTAREA:1, WAITLIST:1, AUTH:1, SPEND:1, CONFIG:1 };
  for (var i = 1; i < rows.length; i++) {
    var id = String(rows[i][H.id]), t = String(rows[i][H.type] || ''); if (NOT[t]) continue;
    var key = String(rows[i][H.created] || ''); if (!latest[id] || key >= latest[id].key) latest[id] = { key: key, r: rows[i] };
  }
  var n = { active: 0, newCust: 0, left: 0, leftWhy: {}, leadsIn: 0, waiting: 0, reviews: '', toCheck: 0, owed30: 0 };
  var paying = {}; try { paying = sgLastInvoices_(); } catch (e0) {}
  Object.keys(latest).forEach(function(id) {
    var r = latest[id].r, st = String(r[H.status] || 'new'), notes = String(r[H.crmnotes] || '');
    if (st === 'deleted' || /\[TM:1\]/.test(notes)) return;
    var cd = (notes.match(/\[CD:(\d{4}-\d{2}-\d{2})\]/) || [])[1] || '', cx = (notes.match(/\[CX:(\d{4}-\d{2}-\d{2})\]/) || [])[1] || '';
    if (st === 'closed' && sgOutOfCount_(notes, r[H.name], paying)) { n.toCheck++; return; }   // Sweep&Go calls them active, but off schedule or without a subscription, and no money in 45 days
    if (st === 'closed') { n.active++; if (cd >= cutD && cd <= nowD) n.newCust++; }
    if (st === 'cancelled' && cx >= cutD && cx <= nowD) { n.left++; var why = (notes.match(/\[CXR:([^\]]*)\]/) || [])[1] || 'no reason'; n.leftWhy[why] = (n.leftWhy[why] || 0) + 1; }
    if (String(r[H.created] || '') >= cut.toISOString()) n.leadsIn++;
    if (st === 'new' && String(r[H.created] || '') >= new Date(now.getTime() - 30 * 86400000).toISOString()) n.waiting++;
  });
  for (var j = rows.length - 1; j >= 1; j--) { if (String(rows[j][H.type]) === 'CONFIG' && String(rows[j][H.name]) === 'review_count') { n.reviews = String(rows[j][H.notes] || ''); break; } }
  // money and work, from the Sweep&Go sheets if they exist
  n.billed = 0; n.collected = 0; n.owed = 0; n.visits = 0; n.skipped = 0;
  try {
    var bs = sheet_().getParent().getSheetByName('billing');
    if (bs && bs.getLastRow() > 1) {
      var BH = {}; BILLING_HEADERS.forEach(function(h, i) { BH[h] = i; });
      bs.getRange(2, 1, bs.getLastRow() - 1, BILLING_HEADERS.length).getValues().forEach(function(r) {
        var d = String(r[BH.date] || ''), st = String(r[BH.status] || ''), tot = parseFloat(r[BH.total]) || 0;
        if (r[BH.kind] === 'invoice') { if (st === 'voided') return; if (d >= cutD) n.billed += tot; if (st !== 'paid') { var rem = parseFloat(r[BH.remaining]); rem = rem > 0 ? rem : tot; n.owed += rem; if (d < new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10)) n.owed30 += rem; } }
        else if (st === 'succeeded' && d >= cutD) n.collected += tot;
      });
    }
    var js = sheet_().getParent().getSheetByName('jobs');
    if (js && js.getLastRow() > 1) {
      var JH = {}; JOBS_HEADERS.forEach(function(h, i) { JH[h] = i; });
      js.getRange(2, 1, js.getLastRow() - 1, JOBS_HEADERS.length).getValues().forEach(function(r) {
        var d = String(r[JH.date] || ''); if (d < cutD) return;
        if (/skip/.test(String(r[JH.status]))) n.skipped++; else if (/complet|done/.test(String(r[JH.status]))) n.visits++;
      });
    }
  } catch (e) {}
  return n;
}
function weeklyPushText_(n) {
  var money = function(v) { return '$' + Math.round(v).toLocaleString(); };
  var why = Object.keys(n.leftWhy).map(function(k) { return n.leftWhy[k] + ' ' + k; }).join(', ');
  var L = [];
  if (n.billed || n.collected) L.push(money(n.billed) + ' billed, ' + money(n.collected) + ' collected' + (n.owed ? ', ' + money(n.owed) + ' still owed' + (n.owed30 ? ' (' + money(n.owed30) + ' of it over 30 days)' : '') : ''));
  L.push(n.active + ' active' + (n.newCust ? ', +' + n.newCust + ' new' : '') + (n.left ? ', -' + n.left + ' left (' + why + ')' : '') + (!n.newCust && !n.left ? ', no comings or goings' : '') + (n.toCheck ? '; ' + n.toCheck + ' to check in Sweep&Go' : ''));
  L.push(n.leadsIn + ' lead' + (n.leadsIn === 1 ? '' : 's') + ' in' + (n.waiting ? ', ' + n.waiting + ' still waiting for a call' : ''));
  if (n.visits || n.skipped) L.push(n.visits + ' visits done' + (n.skipped ? ', ' + n.skipped + ' skipped' : ''));
  if (n.reviews) L.push(n.reviews + ' Google reviews');
  return L.join('\n');
}
function weeklyPush() {
  var n = weeklyNumbers_(), body = weeklyPushText_(n), topic = pushTopic_();
  var title = 'CLPPS last week';
  if (topic) {
    try { UrlFetchApp.fetch('https://ntfy.sh/' + encodeURIComponent(topic), { method: 'post', contentType: 'text/plain; charset=utf-8', payload: body, headers: { 'Title': title, 'Priority': 'default', 'Tags': 'bar_chart', 'Click': PUSH_TRACKER_URL }, muteHttpExceptions: true }); } catch (e) {}
  } else { Logger.log('No push topic yet (run setupPush). Would have sent:\n' + body); }
  try { ownerReport(); } catch (e) { Logger.log('Owner email: ' + e.message); }
  return body;
}
function setupWeeklyPush() {
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'weeklyPush') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('weeklyPush').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7).create();
  Logger.log('Monday 7am push scheduled. A sample of what it sends:\n' + weeklyPushText_(weeklyNumbers_()));
}
/* Run once, from the editor: checks the token, syncs, and schedules 4am. */
function setupSweepAndGo() {
  if (!sgToken_()) throw new Error('Add SG_TOKEN under Project Settings > Script Properties first');
  var who = sgFetch_('/api/v2/welcome');
  Logger.log('Token works: ' + JSON.stringify(who).slice(0, 200));
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'sgSync') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sgSync').timeBased().everyDays(1).atHour(4).create();
  try { setupWeeklyPush(); } catch (e) { Logger.log('weekly push not scheduled: ' + e); }
  try { setupFollowups(); } catch (e) { Logger.log('follow-ups not scheduled: ' + e); }
  try { setupNudge(); } catch (e) { Logger.log('evening nudge not scheduled: ' + e); }
  try { setupMonthly(); } catch (e) { Logger.log('month in review not scheduled: ' + e); }
  try { setupYearly(); } catch (e) { Logger.log('year in review not scheduled: ' + e); }
  // the first sync runs on its own a minute from now, so this call stays short
  ScriptApp.getProjectTriggers().forEach(function(t) { if (t.getHandlerFunction() === 'sgSyncOnce') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('sgSyncOnce').timeBased().after(60 * 1000).create();
  Logger.log('First sync scheduled for a minute from now; the invoice history follows it a minute later. Run sgStatus in five minutes to read the result.');
  return { ok:true, who: who, scheduled: true };
}

/* ---- Email blast ------------------------------------------------------
   Jesse: "send out a seasonal promotion to their email". The tracker picks
   who, writes the message once with {first} {price} {plan} in it, and posts
   it here in batches of up to 60. Each person gets their own email from the
   business account, reply-to the office. Every send is stamped on the
   lead's notes as [EM:tag@date] so nobody is mailed twice for the same
   promotion and the tracker can show who was reached. Gmail allows about
   100 recipients a day from a plain Gmail account (1,500 on Workspace);
   the tracker asks for the remaining quota first and sends what fits. */
var BLAST_MAX = 60, BLAST_SUBJECT_MAX = 150, BLAST_BODY_MAX = 6000, BLAST_HTML_MAX = 15000;   // a whole post is capped at MAX_POST_BYTES
/* DESIGNED EMAILS. Jesse: "a pretty-looking email... like the Mailchimp
   emails where they add graphics and even little animations... and it will
   load up in Outlook without a problem with the graphics and everything."
   The tracker builds the HTML and names up to three pictures. Each picture
   is fetched once from the site's own /email/ folder and sent INSIDE the
   message, so Outlook shows it without asking to download pictures.
   Nothing but our own pictures can be attached this way. */
/* ---- THE CLICK CODE AND THE UNSUBSCRIBE LINK --------------------------
   Every link in a designed email ends &e=<code>: ten hex characters made
   from a salt only the script and the signed-in office know, the email's
   name, and the card's id. The tracker makes the same code to say who
   clicked; here it is used to take somebody off the list when they press
   Unsubscribe, with nobody at the office touching anything. Jesse: STOP
   replies were landing in Outlook and being passed on by hand.
   designCode_ must stay identical to designCode() in the tracker. */
function mailSalt_() { return hmacHex_(acctSecret_(), 'email-click-codes').slice(0, 24); }
function hmacHex_(key, msg) {
  return Utilities.computeHmacSha256Signature(String(msg), String(key)).map(function(b) { return ('0' + (b & 0xff).toString(16)).slice(-2); }).join('');
}
function designCode_(salt, design, id) {
  var s = String(salt || '') + '|' + design + '|' + String(id || ''), h1 = 0xdeadbeef ^ s.length, h2 = 0x41c6ce57 ^ s.length;
  for (var i = 0; i < s.length; i++) { var c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909); h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (('00000000' + (h2 >>> 0).toString(16)).slice(-8) + ('00000000' + (h1 >>> 0).toString(16)).slice(-8)).slice(0, 10);
}
/* Anyone can call this: it comes from the link in the email. It can only
   ever switch emails OFF, only for somebody that email was really sent to,
   and it answers the same whether or not the code matched anyone. */
function unsub_(body) {
  var code = String(body.code || '').toLowerCase(), design = String(body.design || '').toLowerCase();
  if (!/^[0-9a-f]{10}$/.test(code) || !/^[a-z0-9-]{1,24}$/.test(design)) return { ok:true };
  if (floodGate_()) return { ok:false, error:'busy' };
  var sh = sheet_(), data = sh.getDataRange().getValues(), idCol = HEADERS.indexOf('id'), nCol = HEADERS.indexOf('crmnotes'), eCol = HEADERS.indexOf('email'), tCol = HEADERS.indexOf('type');
  var salt = mailSalt_(), hitId = '', hitEmail = '', seen = {};
  for (var i = 1; i < data.length && !hitId; i++) {
    var id = String(data[i][idCol] || ''); if (!id || seen[id]) continue; seen[id] = 1;
    if (/^(VIEW|QVIEW|CONFIG|SPEND|AUTH|WAITLIST|OUTAREA)$/.test(String(data[i][tCol]))) continue;
    if (designCode_(salt, design, id) === code) { hitId = id; }
  }
  if (!hitId) return { ok:true };
  // only somebody this email actually went to
  var sent = false;
  for (var j = 1; j < data.length; j++) if (String(data[j][idCol]) === hitId) { if (String(data[j][nCol] || '').indexOf('[EM:' + design + '@') >= 0) sent = true; if (!hitEmail) hitEmail = String(data[j][eCol] || '').trim().toLowerCase(); }
  if (!sent) return { ok:true };
  var stamp = '[NOEM:' + new Date().toISOString().slice(0, 10) + '] ', n = 0;
  for (var k = 1; k < data.length; k++) {
    var same = String(data[k][idCol]) === hitId || (hitEmail && String(data[k][eCol] || '').trim().toLowerCase() === hitEmail);
    if (!same || /^(VIEW|QVIEW|CONFIG|SPEND|AUTH|WAITLIST|OUTAREA)$/.test(String(data[k][tCol]))) continue;
    var old = String(data[k][nCol] || ''); if (/\[NOEM:/.test(old)) continue;
    sh.getRange(k + 1, nCol + 1).setValue(safeCell_(stamp + old)); n++;
  }
  if (n) audit_({ name: 'the customer', role: 'email link' }, 'unsubscribed', hitId, design);
  return { ok:true };
}
/* ---- A GIFT ORDER IS CONFIRMED BY EMAIL -------------------------------
   The gift page takes no card, so the buyer saw a thank-you and then
   nothing until the invoice. One short note from the office mailbox says
   it arrived. Anyone can post a lead, so nothing the sender typed is
   copied into the email except a first name cut down to letters: the
   order is described from the plan and the amounts, read as numbers. One
   per address in six hours, forty a day at most. */
function giftConfirm_(l) {
  if (!/^GIFT ORDER/.test(String(l.notes || '')) || l.silent || /\[TM:1\]/.test(String(l.crmnotes || ''))) return false;
  var email = String(l.email || '').trim();
  if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[A-Za-z]{2,}$/.test(email) || !officeMailReady_()) return false;
  var cache = CacheService.getScriptCache(), key = 'gc_' + hmacHex_('gift', email.toLowerCase()).slice(0, 20), day = 'gcday_' + new Date().toISOString().slice(0, 10);
  if (cache.get(key)) return false;
  var today = parseInt(cache.get(day) || '0', 10); if (today >= 40) return false;
  var buyer = (String(l.notes).match(/Buyer: ([^.]{1,60})\./) || [])[1] || String(l.name || '');
  var first = (String(buyer).trim().split(/\s+/)[0] || '').replace(/[^A-Za-z'\-]/g, '').slice(0, 20) || 'there';
  var price = String(l.price || ''), what, pay;
  if (String(l.service) === 'gift certificate') { var a = parseInt((price.match(/^\$(\d{2,4})\b/) || [])[1], 10); if (!(a >= 75 && a <= 2000)) return false; what = 'a $' + a + ' gift certificate'; pay = '$' + a; }
  else {
    var plan = String(l.service) === 'weekly' ? 'weekly' : String(l.service) === 'every other week' ? 'every-other-week' : ''; if (!plan) return false;
    // "prepaid $247 for 3 months": the stretch is 3, 6 or 12 months, nothing else
    var pm = price.match(/prepaid \$([\d,]{2,7}) for (3|6|12) months/) || [], tot = parseInt(String(pm[1] || '').replace(/,/g, ''), 10), mo = parseInt(pm[2], 10) || 12;
    what = (mo === 12 ? 'a year' : mo + ' months') + ' of ' + plan + ' service'; pay = tot >= 150 && tot <= 20000 ? '$' + tot.toLocaleString('en-US') : '';
  }
  sendCustomerMail_({ to: email, subject: 'We got your order, ' + first,
    body: 'Hi ' + first + ',\n\nThank you! We have your order for ' + what + (pay ? ' (' + pay + ')' : '') + '.\n\nWhat happens next:\n1. We email your invoice within one business day. You pay it online by card.\n2. Once it is paid, ' + (String(l.service) === 'gift certificate' ? 'we email the certificate to you, ready to print or forward.' : 'we confirm the start date and put the yard on our route.') + '\n\n' + (pay ? '' : 'This one is priced by hand, so we will call you with the price before any invoice goes out.\n\n') + 'If you did not place this order, or anything looks wrong, just reply to this email or call or text (636) 375-4342.\n\n— CL Professional Pet Services\nSt. Peters, MO · clpropetservices.com' });
  cache.put(key, '1', 21600); cache.put(day, String(today + 1), 90000);
  return true;
}
/* Corey: no first visit without a card on file and the Terms accepted in
   Sweep&Go. Jesse: "I just want to make sure that no one can say, 'Oh, I
   didn't know that.'" A yes on the quote page (ACTIVATE) or on an emailed
   quote (AUTH) gets this from info@, so the office has a dated copy in Sent.
   Anyone can post a lead, so the same guards as the gift note: fixed text,
   a first name cut to letters, one per address in six hours, forty a day.
   An AUTH goes to the email on the quote it names, not the one posted. */
var START_CONFIRM_PER_DAY = 40;
function startConfirm_(l, prev, sh) {
  var t = String(l.type || '');
  if ((t !== 'ACTIVATE' && t !== 'AUTH') || l.silent || /\[TM:1\]/.test(String(l.crmnotes || ''))) return false;
  if (/^GIFT ORDER/.test(String(l.notes || ''))) return false;   // a gift is prepaid; its own note covers it
  if (prev && String(prev.type) === t) return false;   // the same yes posted again (a reload, an edit)
  var email = String(l.email || '').trim(), name = String(l.name || '');
  if (t === 'AUTH') {
    var q = latestRow_(sh || sheet_(), String(l.zip || '')); if (!q) return false;
    if (/\[TM:1\]/.test(String(q.crmnotes || '')) || /^(closed|cancelled)$/.test(String(q.status || ''))) return false;
    email = String(q.email || '').trim(); name = String(q.name || name);
  }
  if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[A-Za-z]{2,}$/.test(email) || !officeMailReady_()) return false;
  var cache = CacheService.getScriptCache(), key = 'sc_' + hmacHex_('start', email.toLowerCase()).slice(0, 20), day = 'scday_' + new Date().toISOString().slice(0, 10);
  if (cache.get(key)) return false;
  var today = parseInt(cache.get(day) || '0', 10); if (today >= START_CONFIRM_PER_DAY) return false;
  var first = (String(name).trim().split(/\s+/)[0] || '').replace(/[^A-Za-z'\-]/g, '').slice(0, 20) || 'there';
  sendCustomerMail_({ to: email, subject: first + ', two steps before your first visit',
    body: startConfirmText_(first) });
  cache.put(key, '1', 21600); cache.put(day, String(today + 1), 90000);
  return true;
}
/* The note a customer used to get from the website's form service when they
   said no to a quote, or asked from outside our routes. Sent from the
   office mailbox, once per address in six hours, under the same daily cap
   as the start confirmations (a stranger's click must not turn this into a
   mail cannon). The words are fixed: nothing they typed goes into it. */
var PUBLIC_ACKS = {
  DECLINED: { subject: 'Your quote is saved for 6 months',
    body: 'Thanks for letting us know \u2014 no hard feelings at all. We\u2019ve saved your quote and we\u2019ll honor it for a full 6 months, so if anything changes just call or text (636) 375-4342 and mention it. If it was the price, it is worth a conversation: we can often do something on a larger yard or a different schedule.' },
  WAITLIST: { subject: 'We got your request',
    body: 'Thanks for reaching out! You are outside our current routes, but we open new areas based on exactly this \u2014 people asking. Somebody from our team will contact you personally to talk about your yard and what it would take to get a route running near you. Want to talk sooner? Call or text (636) 375-4342.' }
};
function publicAck_(l, prev) {
  var t = String(l.type || ''), a = PUBLIC_ACKS[t];
  if (!a || l.silent || /\[TM:1\]/.test(String(l.crmnotes || ''))) return false;
  if (prev && String(prev.type) === t) return false;
  var email = String(l.email || '').trim();
  if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[A-Za-z]{2,}$/.test(email) || !officeMailReady_()) return false;
  var cache = CacheService.getScriptCache(), key = 'pa_' + hmacHex_('ack', t + email.toLowerCase()).slice(0, 20), day = 'scday_' + new Date().toISOString().slice(0, 10);
  if (cache.get(key)) return false;
  var today = parseInt(cache.get(day) || '0', 10); if (today >= START_CONFIRM_PER_DAY) return false;
  var first = (String(l.name || '').trim().split(/\s+/)[0] || '').replace(/[^A-Za-z'\-]/g, '').slice(0, 20) || 'there';
  sendCustomerMail_({ to: email, subject: a.subject, body: 'Hi ' + first + ',\n\n' + a.body + '\n\n\u2014 CL Professional Pet Services\nSt. Peters, MO \u00b7 (636) 375-4342 \u00b7 clpropetservices.com' });
  cache.put(key, '1', 21600); cache.put(day, String(today + 1), 90000);
  return true;
}
function startConfirmText_(first) {
  return 'Hi ' + first + ',\n\nThank you for choosing CL Professional Pet Services! Your request to start service is in, and we will reach out within one business day to confirm your start date.\n\n' +
    'BEFORE YOUR FIRST VISIT, TWO STEPS ARE REQUIRED:\n' +
    '1. Watch for an email from Sweep&Go, our scheduling and billing system. It invites you to your client account.\n' +
    '2. In that account, put a credit or debit card on file and accept our Terms of Service.\n\n' +
    'Both need to be done before we arrive on the morning of your first visit. If they are not, we will have to reschedule that visit to the next available day on your route. There is no charge for a visit moved for this reason.\n\n' +
    'We never take card numbers by phone, text or email. Can\u2019t find the Sweep&Go email once your start date is set? Check your spam folder, or call or text us at (636) 375-4342 and we will send it again.\n\n' +
    'Our full Terms of Service: https://clpropetservices.com/#terms\n\n' +
    '\u2014 CL Professional Pet Services\nSt. Peters, MO \u00b7 (636) 375-4342 \u00b7 clpropetservices.com';
}
function htmlEsc_(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function fillBlastHtml_(html, r) {
  // {code}: the recipient's click code from the tracker, ten hex characters or nothing
  var code = /^[0-9a-f]{10}$/.test(String(r.code || '')) ? String(r.code) : '';
  // {ref}: the customer's own referral code (jesse-a1b), worked out by the tracker the same way refCode_ does
  var ref = /^[a-z]{1,6}-[a-z0-9]{3}$/.test(String(r.ref || '')) ? String(r.ref) : '';
  return fillBlast_(html, { first: htmlEsc_(String(r.first || '').trim() || 'there'), price: htmlEsc_(r.price), plan: htmlEsc_(r.plan) }).split('{code}').join(code).split('{ref}').join(ref);
}
function blastImages_(list) {
  var out = [];
  (Array.isArray(list) ? list : []).slice(0, 3).forEach(function(im) {
    var cid = String(im && im.cid || '').replace(/[^a-z0-9]/gi, '').slice(0, 20), url = String(im && im.url || '');
    var m = url.match(/^https:\/\/clpropetservices\.com\/email\/([a-z0-9][a-z0-9._-]{0,60})\.(gif|png|jpg)$/i);
    if (!cid || !m) throw new Error('picture not allowed: ' + url.slice(0, 80));
    var r = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    if (r.getResponseCode() !== 200) throw new Error('picture not found (' + r.getResponseCode() + '): ' + m[1] + '.' + m[2]);
    var bytes = r.getContent(); if (bytes.length > 1500000) throw new Error('picture too large: ' + m[1]);
    var ext = m[2].toLowerCase();
    out.push({ name: m[1] + '.' + ext, type: ext === 'jpg' ? 'image/jpeg' : 'image/' + ext, b64: Utilities.base64Encode(bytes), cid: cid });
  });
  return out;
}
function fillBlast_(text, r) {
  var first = mailWord_(r.first, 'there');
  var price = plainPrice_(r.price).trim() || 'your quoted price';
  var plan = mailWord_(r.plan, 'your plan');
  return String(text || '').split('{first}').join(first).split('{price}').join(price).split('{plan}').join(plan);
}
function blast_(body) {
  var subject = clip_(body.subject, BLAST_SUBJECT_MAX).trim(), text = clip_(body.body, BLAST_BODY_MAX);
  var html = body.html ? String(body.html) : '';
  if (html.length > BLAST_HTML_MAX) return { ok:false, error:'email too large' };
  var tag = String(body.tag || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) || 'promo';
  var to = Array.isArray(body.to) ? body.to.slice(0, BLAST_MAX) : [];
  if (!subject || !(html || text.trim()) || !(to.length || body.test)) return { ok:false, error:'nothing to send' };
  if (!officeMailReady_()) return { ok:false, error: NO_OFFICE_MAIL };
  var pics = [];
  if (html) { try { pics = blastImages_(body.images); } catch (e) { return { ok:false, error: String(e && e.message || e).slice(0, 120) }; } }
  var mail = function(email, r) {
    var o = { to: email, subject: fillBlast_(subject, r) };
    if (html) { o.html = fillBlastHtml_(html, r); if (pics.length) o.attachments = pics; } else o.body = fillBlast_(text, r);
    sendCustomerMail_(o);
  };
  // a test goes to the office mailbox only, and stamps nobody
  if (body.test) {
    var c = msCfg_();
    try { mail(c.from, { first: String(body.testFirst || 'Jesse').slice(0, 30), ref: String(body.testRef || '') }); } catch (e) { return { ok:false, error: String(e && e.message || e).slice(0, 160) }; }
    return { ok:true, test:true, to: c.from };
  }
  var sent = [], failed = [], stamp = '[EM:' + tag + '@' + new Date().toISOString().slice(0, 10) + '] ';
  var sh = sheet_(), data = sh.getDataRange().getValues(), idCol = HEADERS.indexOf('id'), nCol = HEADERS.indexOf('crmnotes');
  for (var k = 0; k < to.length; k++) {
    var r = to[k] || {}, email = String(r.email || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { failed.push({ id:r.id, error:'bad email' }); continue; }
    try {
      mail(email, r);
      sent.push(r.id);
      // stamp every row that carries the id, same as an update
      for (var i = 1; i < data.length; i++) {
        if (String(data[i][idCol]) !== String(r.id)) continue;
        var old = String(data[i][nCol] || '');
        if (old.indexOf('[EM:' + tag + '@') < 0) sh.getRange(i + 1, nCol + 1).setValue(safeCell_(stamp + old));
      }
    } catch (e) { failed.push({ id:r.id, error:String(e && e.message || e).slice(0, 80) }); }
  }
  return { ok:true, sent:sent, failed:failed, remaining: MS_DAILY_LIMIT, tag:tag };
}

/**
 * WEEKLY DIGEST (optional): emails a Monday summary of views, leads and
 * closes to the business inbox. To turn on: paste this whole updated file
 * over the old code, save, then in the left sidebar click Triggers (clock
 * icon) -> Add Trigger -> function weeklyDigest -> time-driven -> week
 * timer -> Monday 7-8am -> Save.
 */
/* ---- Backups ----------------------------------------------------------
   The sheet is the whole customer list and history. backupSheet() copies it
   to a dated file in a Drive folder called "CLPPS Backups" and keeps the
   newest eight. Run setupBackupTrigger() ONCE (pick it in the toolbar above,
   press Run, allow Drive when asked) and it happens every Sunday night on
   its own, starting with a copy right now. */
function backupSheet() {
  var ss = sheet_().getParent();
  var file = DriveApp.getFileById(ss.getId());
  var folders = DriveApp.getFoldersByName('CLPPS Backups');
  var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder('CLPPS Backups');
  var stamp = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd');
  file.makeCopy('CLPPS Leads backup ' + stamp, folder);
  var all = [], it = folder.getFiles();
  while (it.hasNext()) { var f = it.next(); if (/^CLPPS Leads backup /.test(f.getName())) all.push(f); }
  all.sort(function(a, b){ return b.getDateCreated() - a.getDateCreated(); });
  for (var i = 8; i < all.length; i++) all[i].setTrashed(true);
  return all.length;
}
function setupBackupTrigger() {
  ScriptApp.getProjectTriggers().forEach(function(t){
    if (t.getHandlerFunction() === 'backupSheet' || t.getHandlerFunction() === 'weeklyHousekeeping') ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('weeklyHousekeeping').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(23).create();
  backupSheet();
}
/* Sunday night: a backup, then the tidy. */
function weeklyHousekeeping() { var n = backupSheet(); var t = tidySheet(); Logger.log('Backups kept: ' + n + '. Tidy: ' + JSON.stringify(t)); return t; }
/* The sheet grows: every page view is a row, and over the months a customer
   can end up with several rows carrying the same id. The tracker and the
   sync both read "the newest row per id", so the older copies are dead
   weight that slows every load on the phone. This keeps, for each id, the
   row they would pick (the last one with the latest created), drops page
   views older than the tracker ever asks for, keeps the newest CONFIG row
   per setting, and leaves everything else alone. The row order stays. */
var TIDY_VIEW_DAYS = 400;
function tidySheet() {
  var lock = LockService.getScriptLock(); if (!lock.tryLock(30000)) return { ok:false, error:'busy' };
  try {
    var sh = sheet_(), data = sh.getDataRange().getValues(), H = {}; HEADERS.forEach(function(h, i) { H[h] = i; });
    if (data.length < 2) return { ok:true, kept: 0, removed: 0 };
    var BULK = { VIEW:1, QVIEW:1, OUTAREA:1 }, KEEP_ALL = { AUTH:1, SPEND:1, WAITLIST:1 };
    var viewCut = new Date(Date.now() - TIDY_VIEW_DAYS * 86400000).toISOString();
    var best = {}, cfgBest = {};
    for (var i = 1; i < data.length; i++) {
      var t = String(data[i][H.type] || ''), id = String(data[i][H.id] || ''), key = String(data[i][H.created] || '');
      if (t === 'CONFIG') { var nm = String(data[i][H.name] || ''); if (!cfgBest[nm] || key >= cfgBest[nm].key) cfgBest[nm] = { row: i, key: key }; continue; }
      if (BULK[t] || KEEP_ALL[t]) continue;
      if (!best[id] || key >= best[id].key) best[id] = { row: i, key: key };
    }
    var keepRow = {}; Object.keys(best).forEach(function(k) { keepRow[best[k].row] = 1; }); Object.keys(cfgBest).forEach(function(k) { keepRow[cfgBest[k].row] = 1; });
    var out = [data[0]], removed = 0;
    for (var r = 1; r < data.length; r++) {
      var ty = String(data[r][H.type] || '');
      var keep = KEEP_ALL[ty] ? true : BULK[ty] ? String(data[r][H.created] || '') >= viewCut : !!keepRow[r];
      if (keep) out.push(data[r]); else removed++;
    }
    if (removed) {
      sh.getRange(1, 1, data.length, HEADERS.length).clearContent();
      sh.getRange(1, 1, out.length, HEADERS.length).setValues(out);
    }
    return { ok:true, kept: out.length - 1, removed: removed };
  } finally { lock.releaseLock(); }
}

function weeklyDigest() {
  var sh = sheet_();
  var rows = sh.getDataRange().getValues();
  var cut = new Date(Date.now() - 7 * 86400000);
  var views = 0, qviews = 0, closed = 0, names = [];
  var outAsked = 0, outLooked = 0;   // people we cannot serve yet
  // One person is one lead. The quote wizard writes their row again when they
  // answer - ENQUIRY, then ACTIVATE or DECLINED, all under the same id - and
  // editing a lead in the tracker appends another. Counting rows would report
  // the same customer two or three times, so count distinct ids instead.
  var leadIds = {}, closedIds = {}, yesIds = {}, noIds = {};
  var NOT_A_LEAD = { VIEW:1, QVIEW:1, OUTAREA:1, WAITLIST:1, AUTH:1, SPEND:1, CONFIG:1 };
  for (var i = 1; i < rows.length; i++) {
    var created = new Date(rows[i][HEADERS.indexOf('created')]);
    var type = String(rows[i][HEADERS.indexOf('type')] || '');
    var status = rows[i][HEADERS.indexOf('status')];
    var id = String(rows[i][HEADERS.indexOf('id')] || '');
    var notes = String(rows[i][HEADERS.indexOf('crmnotes')] || '');
    if (status === 'deleted' || /\[TM:1\]/.test(notes)) continue;   // removed, or a team phone's test
    if (created >= cut) {
      if (type === 'VIEW') views++;
      else if (type === 'QVIEW') qviews++;
      else if (type === 'OUTAREA') outLooked++;
      else if (type === 'WAITLIST') outAsked++;
      else if (NOT_A_LEAD[type]) { /* not leads */ }
      else if (id && !leadIds[id]) {
        leadIds[id] = 1;
        names.push(rows[i][HEADERS.indexOf('name')]);
      }
      // by id, not by row: the same customer's row gets written again when
      // they answer, and again if somebody edits them in the tracker.
      if (type === 'ACTIVATE' && id) yesIds[id] = 1;
      if (type === 'DECLINED' && id) noIds[id] = 1;
    }
    // A lead is almost never created and closed inside the same week - they
    // take days to call back and sign up - so gating this on the CREATED date
    // made "Marked closed" read zero nearly every Monday. The closed date is
    // stamped in the notes as [CD:yyyy-mm-dd] when the status is set; use it,
    // and only fall back to created for old rows that never got one.
    if (!NOT_A_LEAD[type] && status === 'closed' && id) {
      var cdm = notes.match(/\[CD:([0-9]{4}-[0-9]{2}-[0-9]{2})\]/);
      var when = cdm ? new Date(cdm[1] + 'T12:00:00') : created;
      if (when >= cut) closedIds[id] = 1;
    }
  }
  var leads = 0, answered = 0, declined = 0;
  for (var k in leadIds) leads++;
  for (var k2 in closedIds) closed++;
  for (var k3 in yesIds) answered++;
  for (var k4 in noIds) declined++;
  sendOfficeMail_({   // from the office mailbox, not the Google account the script runs under
    to: 'info@clpropetservices.com',
    subject: 'CLPPS weekly: ' + leads + ' lead' + (leads === 1 ? '' : 's') + ', ' + views + ' site visits',
    body: 'Your website, last 7 days:\n\n' +
      'Site visits: ' + views + '\n' +
      'Saw a price: ' + qviews + '\n' +
      'New leads: ' + leads + (names.length ? ' (' + names.join(', ') + ')' : '') + '\n' +
      'Of those, accepted their quote: ' + answered + '\n' +
      'Of those, said no: ' + declined + '\n' +
      'Marked closed: ' + closed + '\n' +
      (outAsked || outLooked
        ? 'Outside our routes: ' + outAsked + ' asked us to come to them' +
          (outLooked ? ', ' + outLooked + ' more just checked a ZIP' : '') + '\n'
        : '') + '\n' +
      'Lead tracker: https://www.clpropetservices.com/hq-8k3v51/'
  });
}
