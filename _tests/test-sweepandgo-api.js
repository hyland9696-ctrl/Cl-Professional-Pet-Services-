/* The Sweep&Go connection. Jesse: "Set up everything you can, make it work
   for me." The nightly sync in the script pulls clients, subscriptions,
   dispatch pins, invoices and payments; the tracker shows the sync line,
   uses the pins, and reads billed / collected / owed from the backend. */
const { ROOT, ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const fs = require('fs');
const path = require('path');
const { ok, done } = reporter();

/* ---- the backend's pure parts, run outside Apps Script ---- */
{
  const gs = fs.readFileSync(path.join(ROOT, 'hq-8k3v51', 'apps-script.gs'), 'utf8');
  ok('code.txt is byte-identical to apps-script.gs', gs === fs.readFileSync(path.join(ROOT, 'hq-8k3v51', 'code.txt'), 'utf8'));
  ok('the token and the webhook word come from script properties, never the file', /getProperty\('SG_TOKEN'\)/.test(gs) && /getProperty\('SG_HOOK'\)/.test(gs) && !/Bearer kJ/.test(gs));
  ok('the webhook is answered before the size and JSON checks, by the secret word in the address', /if \(qp\.hook\) return json_\(sgHook_\(qp\.hook, e\)\);/.test(gs) && gs.indexOf('if (qp.hook)') < gs.indexOf("body.action === 'list'"));
  ok('billing and sync need the key', /action === 'billing'[^]*?bad pin/.test(gs) && /action === 'sgsync'[^]*?bad pin/.test(gs));
  const X = new Function(gs + '\nreturn { sgPlan_, sgMonthly_, sgDayKeys_, sgSetMarkers_, sgReason_, sgSource_, sgDigits_, BILLING_HEADERS };')();
  ok('frequency words become plan words', X.sgPlan_('once_a_week') === 'weekly' && X.sgPlan_('two_times_a_week') === 'twice a week' && X.sgPlan_('bi_weekly') === 'every other week' && X.sgPlan_('1d-bW') === 'every other week' && X.sgPlan_('once_a_month') === 'monthly' && X.sgPlan_('2d-2xW') === 'twice a week' && X.sgPlan_('3d-1xW') === 'weekly', [X.sgPlan_('1d-bW'), X.sgPlan_('2d-2xW')].join());
  ok('a monthly subscription is its price; per-cleanup billing is multiplied up', X.sgMonthly_({ price: 85, billing_interval: 'monthly' }, 'weekly') === 85 && Math.round(X.sgMonthly_({ price: 20, billing_interval: 'per_cleanup' }, 'weekly')) === 87 && Math.round(X.sgMonthly_({ price: 20, billing_interval: 'weekly' }, 'weekly')) === 87);
  ok('service days read one or two days', X.sgDayKeys_('Monday') === 'mon' && X.sgDayKeys_('Tuesday, Friday') === 'tue,fri' && X.sgDayKeys_('') === '');
  ok('the markers Sweep&Go owns are replaced, the office ones kept', X.sgSetMarkers_('[FU:2026-12-01] [DAY:mon] [CD:2026-01-01] gate 4321', { DAY: 'thu', CD: '2026-02-02', CX: '' }) === '[CD:2026-02-02] [DAY:thu] [FU:2026-12-01] gate 4321', X.sgSetMarkers_('[FU:2026-12-01] [DAY:mon] [CD:2026-01-01] gate 4321', { DAY: 'thu', CD: '2026-02-02', CX: '' }));
  ok('termination reasons map to the tracker\'s tags', X.sgReason_('Too expensive') === 'price' && X.sgReason_('Moving out of state') === 'moved' && X.sgReason_('Dog passed away') === 'nodog' && X.sgReason_('') === '' && X.sgReason_('because') === 'other');
  ok('the source reads the ad tag first, then how they heard', X.sgSource_({ tracking_field: 'utm_source=facebook&utm_medium=paid' }) === 'Meta Ads' && X.sgSource_({ how_heard_answer: 'A friend referred me' }) === 'Referral' && X.sgSource_({}) === '');
  ok('pages are asked for 50 at a time, the most Sweep&Go allows', /SG_PAGE = 50;/.test(gs) && /'&length=' \+ SG_PAGE/.test(gs) && !/length=100/.test(gs));
  ok('phones are the last ten digits', X.sgDigits_('+1 (636) 375-4342') === '6363754342' && X.sgDigits_('4342') === '');
  // the billing fold, against a fake sheet
  const H = X.BILLING_HEADERS;
  const row = (o) => H.map(h => o[h] == null ? '' : o[h]);
  const rows = [
    row({ kind:'invoice', number:'1', date:'2026-07-02', client:'Dana Deo', type:'subscription', status:'paid', total:'85.00', paid:'85.00', remaining:'0.00' }),
    row({ kind:'invoice', number:'2', date:'2026-07-05', client:'Eddie Eow', type:'subscription', status:'overdue', total:'95.00', paid:'0.00', remaining:'95.00' }),
    row({ kind:'invoice', number:'3', date:'2026-07-09', client:'Voided Vic', type:'subscription', status:'voided', total:'500.00', paid:'0.00', remaining:'500.00' }),
    row({ kind:'invoice', number:'4', date:'2026-07-12', client:'Once Olga', type:'one-time', status:'paid', total:'75.00', paid:'75.00', remaining:'0.00' }),
    row({ kind:'invoice', number:'5', date:'2026-08-02', client:'Eddie Eow', type:'subscription', status:'draft', total:'95.00', paid:'0.00', remaining:'' }),
    row({ kind:'payment', date:'2026-07-02', client:'Dana Deo', type:'credit_card', status:'succeeded', total:'85', paid:'85' }),
    row({ kind:'payment', date:'2026-07-06', client:'Eddie Eow', type:'credit_card', status:'failed', total:'95', paid:'95' }),
    row({ kind:'payment', date:'2026-07-12', client:'Once Olga', type:'check', status:'succeeded', total:'75', paid:'75' }),
  ];
  const fake = { getLastRow: () => rows.length + 1, getRange: () => ({ getValues: () => rows }) };
  const billing = new Function(gs + '\nbillingSheet_ = function(){ return FAKE; };\nreturn sgBilling_;').call(null)
  const sgBilling = new Function('FAKE', gs + '\nbillingSheet_ = function(){ return FAKE; };\nreturn sgBilling_();')(fake);
  ok('July: billed without the void, one-time apart, collected from succeeded payments, unpaid from what remains', sgBilling.months['2026-07'] && sgBilling.months['2026-07'].billed === 255 && sgBilling.months['2026-07'].onetime === 75 && sgBilling.months['2026-07'].collected === 160 && sgBilling.months['2026-07'].unpaid === 95 && sgBilling.months['2026-07'].failed === 1 && sgBilling.months['2026-07'].customers === 2, JSON.stringify(sgBilling.months));
  ok('a draft with no remaining figure counts in full', sgBilling.months['2026-08'].unpaid === 95);
  ok('the last day money moved, per customer: a recurring invoice or a payment that went through; a one-time invoice alone does not count, a voided one never does', sgBilling.last['dana deo'] === '2026-07-02' && sgBilling.last['eddie eow'] === '2026-08-02' && sgBilling.last['once olga'] === '2026-07-12' && !sgBilling.last['voided vic'], JSON.stringify(sgBilling.last));
  ok('tips ride along with succeeded payments', sgBilling.months['2026-07'].tips === 0);
  // declining cards: a failure with nothing good after it, inside 60 days (today is real time here, so use recent dates)
  const recent = new Date(Date.now() - 5 * 864e5).toISOString().slice(0, 10), older = new Date(Date.now() - 9 * 864e5).toISOString().slice(0, 10);
  const rows2 = rows.concat([
    row({ kind:'payment', date: older, client:'Card Carl', type:'credit_card', status:'succeeded', total:'85', paid:'85', remaining:'5.00' }),
    row({ kind:'payment', date: recent, client:'Card Carl', type:'credit_card', status:'failed', total:'85', paid:'85' }),
    row({ kind:'payment', date: older, client:'Fixed Fay', type:'credit_card', status:'failed', total:'85', paid:'85' }),
    row({ kind:'payment', date: recent, client:'Fixed Fay', type:'credit_card', status:'succeeded', total:'85', paid:'85', remaining:'3.00' }),
  ]);
  const fake2 = { getLastRow: () => rows2.length + 1, getRange: () => ({ getValues: () => rows2 }) };
  const b2 = new Function('FAKE', gs + '\nbillingSheet_ = function(){ return FAKE; };\nreturn sgBilling_();')(fake2);
  ok('a card that failed last, with nothing since, is listed; one that recovered is not', b2.declining.length === 1 && b2.declining[0].name === 'Card Carl' && b2.declining[0].amount === 85, JSON.stringify(b2.declining));
  ok('tips are summed by month from succeeded payments', b2.months[recent.slice(0, 7)].tips + (b2.months[older.slice(0, 7)].tips || 0) === 8 || (recent.slice(0, 7) === older.slice(0, 7) && b2.months[recent.slice(0, 7)].tips === 8), JSON.stringify(b2.months));
  // the jobs fold
  const JH = new Function(gs + '\nreturn JOBS_HEADERS;')();
  const jrow = (o) => JH.map(h => o[h] == null ? '' : o[h]);
  const d = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const jrows = [
    jrow({ date: d(1), client:'Dana Deo', zip:'63376', status:'completed', minutes:'12.5', dogs:'2', plan:'once_a_week', price:'35', tech:'Jesse Duncan' }),
    jrow({ date: d(1), client:'Eddie Eow', zip:'63366', status:'completed', minutes:'8', dogs:'1', plan:'bi_weekly', price:'44', tech:'Jesse Duncan' }),
    jrow({ date: d(1), client:'Skip Sam', zip:'63376', status:'skipped', skip_reason:'Gate locked', minutes:'0', dogs:'1' }),
    jrow({ date: d(2), client:'Ann A', zip:'63376', status:'completed', minutes:'9', dogs:'1', price:'20' }),
    jrow({ date: d(2), client:'Bob B', zip:'63376', status:'completed', minutes:'7', dogs:'1', price:'20' }),
    jrow({ date: d(2), client:'Cat C', zip:'63376', status:'completed', minutes:'10', dogs:'1', price:'20' }),
    jrow({ date: d(2), client:'Dee D', zip:'63376', status:'completed', minutes:'6', dogs:'1', price:'20' }),
    jrow({ date: d(2), client:'Long Lou', zip:'63376', status:'completed', minutes:'400', dogs:'1', price:'20' }),   // a timer left running: ignored for minutes, counted as a visit
    jrow({ date: d(40), client:'Old Otto', zip:'63376', status:'completed', minutes:'9', dogs:'1', price:'20' }),   // outside 30 days
  ];
  const fakeJ = { getLastRow: () => jrows.length + 1, getRange: () => ({ getValues: () => jrows }) };
  const J = new Function('FAKE', gs + '\njobsSheet_ = function(){ return FAKE; };\nreturn sgJobs_();')(fakeJ);
  ok('the jobs fold: visits in the window, timed ones, skips with reasons', J.visits === 7 && J.timed === 6 && J.skipped === 1 && J.skipReasons['Gate locked'] === 1 && !J.byDate[d(40)], JSON.stringify(J));
  ok('median minutes by dog count, so one runaway timer does not pull it', J.byDogs['1'].n === 5 && J.byDogs['1'].median === 8 && J.byDogs['2'].median === 12.5, JSON.stringify(J.byDogs));
  ok('minutes parse from a duration or from the clock times', new Function(gs + '\nreturn sgMinutes_;')()({ duration: '9:26' }) > 9.4 && Math.round(new Function(gs + '\nreturn sgMinutes_;')()({ start_time: '2026-07-13 04:30:00', end_time: '2026-07-13 04:42:00' })) === 12);
  ok('the sync writes pauses and stop estimates, and no longer reads Sweep&Go\'s marketing switch as an opt-out', /PZ: \(sub && sub\.paused && sub\.pause\)/.test(gs) && !/set\.NOEM/.test(gs) && /set2\.ET = String\(pin\.est\)/.test(gs) && /leads\/list/.test(gs) && /completed_jobs_report/.test(gs));
  ok('who owes what, biggest first, with the statuses and the oldest date', sgBilling.unpaid.length === 1 && sgBilling.unpaid[0].name === 'Eddie Eow' && sgBilling.unpaid[0].owed === 190 && sgBilling.unpaid[0].statuses.overdue === 1 && sgBilling.unpaid[0].statuses.draft === 1 && sgBilling.unpaid[0].oldest === '2026-07-05', JSON.stringify(sgBilling.unpaid));
}

(async () => {
  const b = await launch();
  const ctx = await b.newContext({ viewport:{ width:430, height:1500 } });
  const p = await ctx.newPage();
  await p.clock.install({ time: new Date('2026-11-12T15:00:00Z') });   // a Thursday
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const outreaches = [], refinvites = [], teamCalls = [];
  const posts = [], sgcreates = [], pricemoves = [], reminders = [], spoken = [], listDeltas = []; let deltaRows = [];
  await p.addInitScript(() => { window.__spoken = []; Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { cancel(){}, speak(u){ window.__spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 50); } } }); Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: function(t){ this.text = t; } }); });
  p.on('dialog', d => d.accept());
  const rows = [
    // pinned by the sync: an exact spot, not the ZIP centre
    { id:'D1', type:'SAVED', name:'Dana Deo', phone:'6363750001', email:'dana@gmail.com', zip:'63376', address:'1 Oak St, St. Peters, MO 63376', dogs:'2', service:'weekly', deodorize:'every visit ($15/treatment)', price:'$151/mo (includes $60 deodorize)', status:'closed', crmnotes:'[CD:2026-06-01] [DAY:thu] [LL:38.79123,-90.60111] [SGID:rcl_ABC] [QA:a] ', created:'2026-06-01T12:00:00Z' },
    // paused in Sweep&Go until next month: off the route, still a customer; and a stop with Sweep&Go's own 14-minute estimate
    { id:'P1', type:'SAVED', name:'Paused Pat', phone:'6363750003', email:'pat@gmail.com', zip:'63376', address:'3 Ash St, St. Peters, MO 63376', dogs:'1', service:'weekly', deodorize:'no', price:'$85/mo', status:'closed', crmnotes:'[CD:2026-05-01] [DAY:thu] [PZ:2026-11-01~2026-12-15] [QA:a] ', created:'2026-05-01T12:00:00Z' },
    { id:'E1', type:'SAVED', name:'Eddie Eow', phone:'6363750002', email:'eddie@gmail.com', zip:'63366', address:'2 Pine St, O\'Fallon, MO 63366', dogs:'1', service:'every other week', deodorize:'no', price:'$95/mo', status:'closed', crmnotes:'[CD:2026-07-01] [DAY:thu] [ET:14] [QA:a] ', created:'2026-07-01T12:00:00Z' },
    { id:'N1', type:'SAVED', name:'Near Ned', phone:'6363750008', email:'ned@gmail.com', zip:'63376', address:'5 Oak St, St. Peters, MO 63376', dogs:'1', service:'weekly', deodorize:'no', price:'$75/mo', status:'closed', crmnotes:'[CD:2026-08-01] [DAY:thu] [LL:38.79200,-90.60150] [WE:1@2026-08-02] [WE:2@2026-09-01] [RV:2026-09-01] [AKA:Edward Near] [QA:a] ', created:'2026-08-01T12:00:00Z' },
    // paying since January 2025, $70 against an $85 table: due a price review
    { id:'OS1', type:'SAVED', name:'Old Oscar', phone:'6363750032', email:'oscar@gmail.com', zip:'63376', dogs:'1', service:'weekly', deodorize:'no', price:'$70/mo', status:'closed', crmnotes:'[CD:2025-01-06] [DAY:mon] [SGID:rcl_OSC] [QA:a] ', created:'2025-01-06T12:00:00Z' },
    // two visitors from a ZIP we do not serve
    { id:'oa1', type:'OUTAREA', name:'ZIP 63301', zip:'63301', yard:'sid-a', service:'Direct', created:'2026-11-01T12:00:00Z' },
    { id:'oa2', type:'OUTAREA', name:'ZIP 63301', zip:'63301', yard:'sid-b', service:'Direct', created:'2026-11-05T12:00:00Z' },
    // Sweep&Go's off_schedule is a text-notification setting, not a status: Polly is a plain customer whatever the money says
    { id:'O2', type:'SAVED', name:'Paying Polly', phone:'6363750033', email:'polly@gmail.com', zip:'63376', dogs:'1', service:'weekly', deodorize:'no', price:'$85/mo', status:'closed', crmnotes:'[CD:2026-04-01] [DAY:thu] [SGID:rcl_POLLY] [OS:1] [QA:a] ', created:'2026-04-01T12:00:00Z' },
    // Sweep&Go's own flag says no subscription, and no money: to disable at once, no waiting for the 60-day rule
    { id:'O1', type:'SAVED', name:'Off Olly', phone:'6363750031', email:'olly@gmail.com', zip:'63376', dogs:'1', service:'weekly', deodorize:'no', price:'$85/mo', status:'closed', crmnotes:'[CD:2026-09-01] [DAY:thu] [SGID:rcl_OLLY] [SS:none] [QA:a] ', created:'2026-09-01T12:00:00Z' },
    // Sweep&Go still calls him active, but nothing has been billed since he started in March and he is not in the jobs report
    { id:'Z1', type:'SAVED', name:'Zombie Zed', phone:'6363750099', email:'zed@gmail.com', zip:'63376', dogs:'1', service:'weekly', deodorize:'no', price:'$85/mo', status:'closed', crmnotes:'[CD:2026-03-01] [DAY:thu] [SGID:rcl_ZED] [CM:1] [QA:a] ', created:'2026-03-01T12:00:00Z' },
    // accepted on the website, not in Sweep&Go yet: the card offers the sign-up
    { id:'A1', type:'ACTIVATE', name:'Ann Accept', phone:'6363750020', email:'ann@gmail.com', zip:'63376', address:'12 Elm St, St. Peters, MO 63376', dogs:'1', service:'weekly', deodorize:'no', price:'$85/mo', status:'called', crmnotes:'[HH:A friend or neighbor] [QA:a] ', created:'2026-11-11T12:00:00Z' },
    { id:'az1', type:'AUTH', name:'Ann Accept', zip:'A1', price:'$85/mo', service:'weekly', dogs:'1', email:'ann@gmail.com', created:'2026-11-11T13:00:00Z' },
    // a quiet quote the script emailed two days in
    { id:'F1', type:'ENQUIRY', name:'Quiet Quincy', phone:'6363750030', email:'quincy@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'new', crmnotes:'[FE:1@2026-11-10] [QA:w] ', created:'2026-11-08T12:00:00Z' },
    { id:'Q1', type:'DECLINED', name:'Quote Quinn', phone:'6363750010', email:'quinn@gmail.com', zip:'63376', address:'9 Oak St, St. Peters, MO 63376', dogs:'1', service:'weekly', price:'$85/mo', status:'new', crmnotes:'[LL:38.79300,-90.60200] [QA:d] too much', created:'2026-10-01T12:00:00Z' },
    { id:'k1', type:'CONFIG', name:'sg_last_sync', notes: JSON.stringify({ at:'2026-11-12T09:00:00Z', clients: 94, added: 2, updated: 11, pinned: 90, invoices: 1200, errors: [] }), status:'config', crmnotes:'', created:'2026-11-12T09:00:00Z' },
    { id:'k2', type:'CONFIG', name:'sg_routes', notes: JSON.stringify({ '2026-11-12': [{ who:'Jesse Duncan', min: 250, drive: 70, clean: 180, mi: 61.5, jobs: 20, price: 540 }], '2026-11-11': [{ who:'Jesse Duncan', min: 230, drive: 60, clean: 170, mi: 50, jobs: 18, price: 500 }], '2026-11-10': [{ who:'Jesse Duncan', min: 240, drive: 60, clean: 180, mi: 50, jobs: 20, price: 560 }] }), status:'config', crmnotes:'', created:'2026-11-12T09:00:00Z' },
    { id:'v1', type:'VIEW', name:'home', zip:'', yard:'s1', service:'Direct', notes:'how=none', created:'2026-11-12T14:50:00Z' },
  ];
  const billing = { ok:true, rows: 9, months: {
    '2026-10': { billed: 8144, onetime: 75, collected: 6332, unpaid: 1712, failed: 27, invoices: 95, customers: 90 },
    '2026-11': { billed: 8078, onetime: 0, collected: 6796, unpaid: 2154, failed: 16, invoices: 92, customers: 86 } },
    unpaid: [ { name:'Eddie Eow', owed: 190, n: 2, oldest:'2026-10-05', statuses: { overdue: 1, draft: 1 } }, { name:'Nobody Known', owed: 65, n: 1, oldest:'2026-11-01', statuses: { failed: 1 } } ],
    declining: [ { name:'Eddie Eow', when:'2026-11-08', amount: 95 } ],
    last: { 'dana deo': '2026-11-02', 'eddie eow': '2026-11-08', 'paused pat': '2026-10-28', 'edward near': '2026-11-01', 'old oscar': '2026-11-03', 'paying polly': '2026-11-02' } };   // Ned pays under Sweep&Go's spelling of his name   // Ned has not paid in a while either, but he is being visited
  stubNetwork(p, {});
  await p.route('**/api.open-meteo.com/**', r => r.fulfill({ contentType:'application/json', body: JSON.stringify({ daily: { time: ['2026-11-12','2026-11-13','2026-11-14','2026-11-15','2026-11-16','2026-11-17','2026-11-18'], precipitation_probability_max: [60, 10, 0, 0, 20, 70, 5], temperature_2m_min: [41, 38, 36, 40, 44, 47, 45], temperature_2m_max: [55, 52, 50, 58, 61, 59, 57] } }) }));
  await p.route('**/script.google.com/**', r => {
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    if (body.action) posts.push(body);
    if (body.action === 'billing') return r.fulfill({ contentType:'application/json', body: JSON.stringify(billing) });
    if (body.action === 'jobs') return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, days: 30, visits: 310, minutes: 2790, timed: 300, skipped: 4, skipReasons: { 'Gate locked': 3, 'Client request': 1 }, skippedBy: { 'Eddie Eow': 2, 'Someone Else': 1 }, rate: { byPlan: { weekly: { n: 250, price: 5000, min: 2250, perHour: 133 }, 'every other week': { n: 50, price: 2200, min: 540, perHour: 244 } }, byDogs: { '1': { n: 120, price: 2400, min: 840, perHour: 171 }, '2': { n: 140, price: 3500, min: 1540, perHour: 136 } }, byWeekday: { thu: { n: 60, price: 1500, min: 600, perHour: 150 } } }, byClient: { 'Dana Deo': { n: 4, med: 20, price: 35 }, 'Eddie Eow': { n: 2, med: 8, price: 44 }, 'Near Ned': { n: 4, med: 7, price: 20 } }, recent: { 'Dana Deo': [ { d:'2026-11-11', min: 12, who:'Jesse', skip:'' }, { d:'2026-11-04', min: 0, who:'', skip:'Gate locked' } ], 'Eddie Eow': [ { d:'2026-11-10', min: 0, who:'', skip:'Gate locked' }, { d:'2026-11-03', min: 0, who:'', skip:'Gate locked' } ] }, byDogs: { '1': { n: 120, median: 7 }, '2': { n: 140, median: 11 }, '3': { n: 40, median: 15 } }, byDate: { '2026-11-11': { visits: 18, skipped: 1, minutes: 170, price: 500 }, '2026-11-10': { visits: 20, skipped: 0, minutes: 190, price: 560 } }, techs: { 'Jesse Duncan': 310 } }) });
    if (body.action === 'sgcreate'){ sgcreates.push(body); return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, created:true, priceOk:false, sgPrice: 95, quoted: 85 }) }); }
    if (body.action === 'quota') return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, office:true, from:'info@clpropetservices.com', remaining: 10000 }) });
    if (body.action === 'list' && body.since){ listDeltas.push(body.since); return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, delta:true, since: body.since, leads: deltaRows }) }); }
    if (body.action === 'payremind'){ reminders.push(body); return r.fulfill({ contentType:'application/json', body: JSON.stringify(body.preview ? { ok:true, preview:true, to:'eddie@gmail.com', subject:'Your account with CL Professional Pet Services', body:'Hi Eddie,\n\n  Invoice 2 · issued Jul 5, 2026\n    Service Jul 1 – Jul 31, 2026 (monthly service)\n    $95.00 billed · $0.00 paid · $95.00 open\n    Overdue\n    Visits: Jul 3 (Jesse, 9 min, photo attached)\n\n  Invoice 5 · issued Aug 2, 2026\n    $95.00 billed · $0.00 paid · $95.00 open\n    Open, not yet paid\n\n  Total open: $190.00\n\nPay now: https://pay.example', items:[{}, {}], total:190, link:true, visits:1, photos:1 } : { ok:true, date:'2026-11-12' }) }); }
    if (body.action === 'outreach'){ outreaches.push(body); return r.fulfill({ contentType:'application/json', body: JSON.stringify(body.preview ? { ok:true, preview:true, to:'pam@gmail.com', subject:'Pam, your old price is still here', body:'Hi Pam,\n\nYour old price of $85/mo is locked for a full year.\n\n\u2014 Jesse\nCL Professional Pet Services LLC \u00b7 St. Peters', sub: body.sub } : { ok:true, date:'2026-11-12', marker: body.kind + '-' + body.sub + '@2026-11-12' }) }); }
    if (body.action === 'acctlink') return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, url:'https://clpropetservices.com/account/?t=E1.abc123', ref:'https://clpropetservices.com/?ref=eddie-x1y' }) });
    if (body.action === 'refinvite'){ refinvites.push(body); return r.fulfill({ contentType:'application/json', body: JSON.stringify(body.preview ? { ok:true, preview:true, count: 41, first:'Dana Deo', subject:'Dana, your own referral link', body:'Hi Dana,\n\nhttps://clpropetservices.com/?ref=dana-abc' } : { ok:true, sent: 30, failed: 0, left: 11 }) }); }
    if (body.action === 'users'){ teamCalls.push(body); return r.fulfill({ contentType:'application/json', body: JSON.stringify(body.op === 'add' ? { ok:true, id:'u1', password:'k7m3x9q2w4z8r5', users:[{ id:'u1', name: body.name, role: body.role, on:true, created:'2026-11-12', last:'' }] } : { ok:true, users:[{ id:'u0', name:'Olivia', role:'office', on:true, created:'2026-11-01', last:'2026-11-11T14:00:00Z' }] }) }); }
    if (body.action === 'activity') return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, rows:[{ when:'2026-11-12T13:02:00Z', who:'Mike', role:'tech', action:'check-start', id:'', detail:'Truck fueled and checked; Phone charged' }, { when:'2026-11-12T12:40:00Z', who:'Olivia', role:'office', action:'update', id:'E1', detail:'notes' }] }) });
    if (body.action === 'checkin'){ teamCalls.push(body); return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, at:'2026-11-12T15:00:00Z' }) }); }
    if (body.action === 'pricemove'){ pricemoves.push(body); return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, sent: body.items.map(i => i.id), failed: [], date: body.date }) }); }
    if (body.action === 'billingcsv') return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, rows: 2, csv: 'kind,number,date,client\ninvoice,1,2026-11-02,Dana Deo\npayment,,2026-11-02,Dana Deo\n', months: 'month,billed,one_time,collected,unpaid,tips,failed_payments,customers_invoiced\n2026-11,8078,0,6796,2154,40,16,86\n', miles: 'month,miles,days_driven\n2026-11,612,9\n' }) });
    if (body.action === 'sgsync') return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, clients: 94, added: 0, updated: 3, errors: [] }) });
    return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, leads: rows }) });
  });
  await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1200);

  /* ---- the sync line ---- */
  const health = (await p.textContent('#health')).replace(/\s+/g, ' ');
  ok('the health line says when Sweep&Go last synced and what it did', /Sweep&Go: synced 6h ago · 94 clients · 2 new · 11 updated/.test(health), health);
  await p.click('#health button:has-text("Sync now")'); await p.waitForTimeout(600);
  ok('Sync now asks the script, signed', posts.some(x => x.action === 'sgsync' && x.key));
  ok('and says what came back', /Synced: 94 clients, 0 new, 3 updated/.test(await p.textContent('#toast')), await p.textContent('#toast'));

  /* ---- the pins and the route ---- */
  ok('a customer with a Sweep&Go pin is placed exactly, not at the ZIP centre', await p.evaluate(() => { const r = routePt(leads.filter(l => l.id === 'D1')[0]); return !r.approx && Math.abs(r.pt[0] - 38.79123) < 1e-6; }));
  ok('one without still sits at the ZIP centre', await p.evaluate(() => routePt(leads.filter(l => l.id === 'E1')[0]).approx === true));
  // the panel remembered open from last time fetches its own data on load, as a tap would
  await p.evaluate(() => { try { localStorage.setItem('clpps_numbers', 'open'); } catch (e) {} });
  await p.reload(); await p.waitForTimeout(1500);
  ok('a phone that left Numbers open gets the billing and the jobs on load, without a tap', (await p.evaluate(() => numbersOpen())) && posts.some(x => x.action === 'billing') && posts.some(x => x.action === 'jobs') && (await p.evaluate(() => !!(billing && billing.months && jobsData && jobsData.byDate))));
  await p.evaluate(() => { try { localStorage.setItem('clpps_numbers', 'shut'); localStorage.removeItem('clpps_billing'); localStorage.removeItem('clpps_jobs'); } catch (e) {} });
  await p.reload(); await p.waitForTimeout(1200);
  await p.evaluate(() => { try { localStorage.setItem('clpps_numbers', 'open'); } catch (e) {} });
  await p.click('#numbersBtn'); await p.waitForTimeout(1200);
  await p.evaluate(() => foldAll(true)); await p.waitForTimeout(200);
  const sched = (await p.textContent('#schedule')).replace(/\s+/g, ' ');
  ok('the routes block counts the pinned home', /2 homes pinned to the street, 3 placed at the ZIP centre/.test(sched), sched.slice(sched.indexOf('home'), sched.indexOf('home') + 80));
  ok('a paused customer is off the day list but listed as paused, with the return date', /Thu\s*4 stops/.test(sched) && /Paused in Sweep&Go\s*1.*Paused Pat.*back 2026-12-15/.test(sched), sched.slice(sched.indexOf('Paused'), sched.indexOf('Paused') + 120));
  ok('and their card says so', /Paused in Sweep&Go until 2026-12-15 — off the route, still a customer/.test((await p.textContent('#card-P1')).replace(/\s+/g, ' ')));
  ok('the Day plan uses Sweep&Go\'s own minutes for a stop that has them', /2\. ~Eddie Eow[^]*?14 min/.test(sched) || /Eddie Eow[^]*?14 min · \$44/.test(sched), sched.slice(sched.indexOf('Eddie Eow'), sched.indexOf('Eddie Eow') + 120));
  /* ---- the Owner view: six pictures ---- */
  await p.evaluate(() => toggleOwner(true)); await p.waitForTimeout(600);
  const cards = await p.$$eval('#owner .oc', cs => cs.map(c => ({ title: c.querySelector('h3').textContent, svg: !!c.querySelector('svg'), legend: c.querySelectorAll('.leg span').length, cap: c.querySelector('.cap').textContent })));
  ok('six charts, each with a title, a caption in words and a picture', cards.length === 6 && cards.every(c => c.svg) && cards.map(c => c.title).join('|') === 'Billed and collected, month by month|Customers over time|Where the monthly number moved|Leads in, by where they came from|Route hours against the limit|Two years of billing, at a glance', JSON.stringify(cards.map(c => c.title)));
  ok('every chart with more than one series carries a legend (this fixture has one lead source, so that chart has one)', [0, 1, 2, 4].every(i => cards[i].legend >= 2) && cards[3].legend === 1 && cards[5].legend === 0, JSON.stringify(cards.map(c => c.legend)));
  ok('the captions say what the pictures show: the unpaid gap, the active count, the month\'s moves, the close rate, the hire date, the best month', /invoiced and never came in: \$3,866/.test(cards[0].cap) && /active now/.test(cards[1].cap) && /on the books: \$[\d,]+ at the start of Oct/.test(cards[2].cap) && /became customers \(\d+%\)/.test(cards[3].cap) && /hours a week now/.test(cards[4].cap) && /The best month was Oct 2026 at \$8,144/.test(cards[5].cap), JSON.stringify(cards.map(c => c.cap)));
  ok('the marks are thin, rounded at the data end and never fatter than 24px', await p.$$eval('#owner svg path[data-tip]', ps => ps.length > 20 && ps.every(e => { const b = e.getBBox(); return b.width <= 24.5; })));
  ok('the address carries the view, so a link opens it straight away', await p.evaluate(() => location.hash) === '#owner');
  await p.evaluate(() => { const el = document.querySelector('#owner .oc svg path[data-tip]'); const r = el.getBoundingClientRect(); el.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 })); }); await p.waitForTimeout(150);
  ok('hovering or tapping a mark shows its number in words', await p.isVisible('#otip') && /\$[\d,]+ (billed|collected)/.test(await p.textContent('#otip')), await p.textContent('#otip'));
  await p.click('#owner-home'); await p.waitForTimeout(200);
  ok('"Make this my home screen" is remembered on the phone, and the button says so', (await p.evaluate(() => localStorage.getItem('clpps_owner_home'))) === '1' && /This is my home screen/.test(await p.textContent('#owner-home')));
  await p.click('#owner-home'); await p.evaluate(() => toggleOwner(false)); await p.waitForTimeout(100);
  ok('closing it clears the address again', (await p.evaluate(() => location.hash)) === '' && !(await p.isVisible('#owner')));
  /* ---- sparklines and trend marks on the top strip ---- */
  const glanceHtml = await p.$eval('#glance', e => e.innerHTML);
  ok('each of the four tiles carries a small line of its recent history', (await p.$$('#glance .spark')).length === 4);
  ok('and the billed and active tiles say which way they moved against last month', /trend down">▼ 1%/.test(glanceHtml) && /active<span class="trend/.test(glanceHtml), glanceHtml.replace(/<svg[^]*?<\/svg>/g, '').slice(0, 400));
  /* ---- the brief, read aloud ---- */
  const sayBtn = await p.evaluate(() => { toggleBrief(); sayBrief(); return document.getElementById('brief-say').textContent; }); await p.waitForTimeout(200);
  ok('"Read it to me" hands the daily brief to the phone\'s voice, with the dollar signs said as words, and the button becomes Stop while it talks', (await p.evaluate(() => window.__spoken.length)) === 1 && /dollars/.test(await p.evaluate(() => window.__spoken[0])) && /Stop/.test(sayBtn), await p.evaluate(() => window.__spoken[0].slice(0, 160)));
  await p.waitForTimeout(200);
  ok('and goes back to "Read it to me" when it finishes', /Read it to me/.test(await p.textContent('#brief-say')));
  await p.evaluate(() => toggleBrief());
  /* ---- the quiet refresh asks only for what changed ---- */
  deltaRows = [ { id:'D1', type:'SAVED', name:'Dana Deo', phone:'6363750001', email:'dana@gmail.com', zip:'63376', address:'1 Oak St, St. Peters, MO 63376', dogs:'2', service:'weekly', deodorize:'every visit ($15/treatment)', price:'$151/mo (includes $60 deodorize)', status:'closed', crmnotes:'[CD:2026-06-01] [DAY:thu] [LL:38.79123,-90.60111] [SGID:rcl_ABC] [QA:a] gate code 4321', created:'2026-06-01T12:00:00Z', updated:'2026-11-12T15:05:00Z' } ];
  await p.evaluate(() => loadLeads(false, null, true)); await p.waitForTimeout(800);
  ok('the minute refresh asks for rows since just before the last answer, and the one changed row replaces its copy while everything else stays', listDeltas.length === 1 && /^2026-11-12T1[45]:/.test(listDeltas[0]) && (await p.evaluate(() => deltaLoads)) === 1 && (await p.evaluate(() => leads.filter(l => l.id === 'D1')[0].crmnotes)).indexOf('gate code 4321') > 0 && (await p.evaluate(() => leads.length)) === (await p.evaluate(() => lastRows.filter(l => /^(SAVED|ACTIVATE|ENQUIRY|DECLINED)$/.test(l.type)).length)), JSON.stringify(listDeltas));
  /* ---- the next thirty days ---- */
  const cash = (await p.textContent('#cash')).replace(/\s+/g, ' ');
  ok('what the subscriptions will bill, what is likely to arrive at the recent collection rate, what is owed and how much of it is old', /\$\d[\d,]*\s*the subscriptions will bill/.test(cash) && /likely to arrive, at the last 3 months’ \d+% collection rate/.test(cash) && /\$255\s*owed right now/.test(cash) && /\$190\s*of it older than 30 days/.test(cash), cash.slice(0, 400));
  /* ---- where to expand next ---- */
  const ex = (await p.textContent('#expand')).replace(/\s+/g, ' ');
  ok('the ZIPs that asked and were told no, by how many asked', /2 visitors checked a ZIP we do not serve/.test(ex) && /63301/.test(ex) && /2 asked · last 2026-11-05/.test(ex) && /1 ZIP asking/.test(await p.$eval('#expand .fsum', e => e.textContent)), ex.slice(0, 300));
  /* ---- Sweep&Go says active, but... ---- */
  const dorm = (await p.textContent('#dormant')).replace(/\s+/g, ' ');
  ok('a customer Sweep&Go calls active with nothing billed in 60 days and no visit is listed to check, with the instruction to disable him in Sweep&Go', /Zombie Zed \$85\/mo · since 2026-03-01\s*never billed/.test(dorm) && /deactivate them in Sweep&Go/.test(dorm), dorm.slice(0, 300));
  ok('Olly is listed at once on Sweep&Go\'s own flag, no subscription, before the 60-day rule', /Off Olly \$85\/mo · since 2026-09-01\s*no subscription in Sweep&Go/.test(dorm), dorm.slice(0, 400));
  ok('Ned, unpaid for a while but visited four times, is not; neither is anyone new or anyone the office entered by hand', !/Near Ned/.test(dorm) && !/Ann Accept/.test(dorm) && (await p.evaluate(() => dormantList().length)) === 2);
  ok('the list is grouped by what to do: flagged with no money to disable, nothing billed to check', /and no money in 45 days · disable these \(1\)/.test(dorm) && /Nothing billed or visited in 60 days · check these \(1\)/.test(dorm) && /To disable in Sweep&Go/.test(dorm), dorm.slice(0, 400));
  ok('Polly, flagged off schedule, is a plain customer whatever the flag says: in the money, in the count, not on the card at all', (await p.evaluate(() => dormantList().map(r => r.l.id).sort().join())) === 'O1,Z1' && (await p.evaluate(() => checkList().length)) === 2 && !/Polly/.test(dorm) && !/Sweep&Go says active, but/.test(await p.textContent('#card-O2')));
  ok('a To check chip shows everyone on the card', /To check \(2\)/.test(await p.textContent('#chips')) && (await p.evaluate(() => { filter = 'tocheck'; render(); const ids = Array.from(document.querySelectorAll('#list [id^=card-]')).map(c => c.id).sort().join(); filter = 'all'; render(); return ids; })) === 'card-O1,card-Z1');
  ok('the rows wrap instead of squeezing the name to a word a line', await p.$$eval('#dormant a', as => as.length > 0 && as.every(a => { const r = a.getBoundingClientRect(); return r.height < 22 && r.width > 40; })), JSON.stringify(await p.$$eval('#dormant a', as => as.map(a => [a.textContent, Math.round(a.getBoundingClientRect().width), Math.round(a.getBoundingClientRect().height)]))));
  ok('money under Sweep&Go\'s spelling of a name still lands on the card', (await p.evaluate(() => lastMoney(leads.filter(l => l.id === 'N1')[0]))) === '2026-11-01' && (await p.evaluate(() => leadByName('Edward Near') && leadByName('Edward Near').id)) === 'N1');
  ok('the two with no money are kept out of the active count and off the route; the glance counts the two to check', /2 to check/.test((await p.textContent('#glance')).replace(/\s+/g, ' ')) && /Thu\s*4 stops/.test(sched) && /2 to check/.test(await p.$eval('#dormant .fsum', e => e.textContent)), (await p.textContent('#glance')).replace(/\s+/g, ' ') + ' | ' + sched.slice(sched.indexOf('Thu'), sched.indexOf('Thu') + 40));
  ok('and each card says why, in its own words', /Sweep&Go says active, but never billed and no visit in the jobs report/.test((await p.textContent('#card-Z1')).replace(/\s+/g, ' ')) && /Sweep&Go says active, but no subscription in Sweep&Go\./.test((await p.textContent('#card-O1')).replace(/\s+/g, ' ')), (await p.textContent('#card-O1')).replace(/\s+/g, ' ').slice(0, 300));
  ok('a commercial account says so on its card', /Commercial account, from Sweep&Go/.test(await p.textContent('#card-Z1')));
  ok('the last visits at the house sit on the card: date, minutes, who, and a skip with its reason', /Last visits: Nov 11 \(12 min, Jesse\) · Nov 4 skipped: Gate locked/.test((await p.textContent('#card-D1')).replace(/\s+/g, ' ')), (await p.textContent('#card-D1')).replace(/\s+/g, ' ').slice(0, 400));
  /* ---- the Work done card ---- */
  const jobs = (await p.textContent('#jobs')).replace(/\s+/g, ' ');
  ok('visits, hours on site, the average stop, skips and the week\'s real miles', /310\s*visits done · 46h 30m on site/.test(jobs) && /9\s*minutes a stop, average · 300 timed/.test(jobs) && /4\s*skipped · Gate locked 3/.test(jobs) && /162\s*road miles this week, Sweep&Go’s count · 3 days/.test(jobs), jobs.slice(0, 400));
  ok('minutes a stop by dog count, measured', /1 dog 7 min \(120\) · 2 dogs 11 min \(140\) · 3 dogs 15 min \(40\)/.test(jobs));
  ok('and the offer to run the Day plan on the measured numbers', /Measured: 7 min, 4 per extra dog, 51 mph/.test(jobs), jobs.slice(jobs.indexOf('Measured'), jobs.indexOf('Measured') + 80));
  await p.click('#jobs button:has-text("Use the measured numbers")'); await p.waitForTimeout(400);
  const assume = await p.evaluate(() => routeAssume());
  ok('one tap sets them', assume.base === 7 && assume.perDog === 4 && assume.mph === 51, JSON.stringify(assume));
  ok('the day-by-day table pairs visits with the real miles', /Tue, Nov 10\s*20\s*3h 10m\s*50\s*1h/.test((await p.textContent('#jobs')).replace(/\s+/g, ' ')), (await p.textContent('#jobs')).replace(/\s+/g, ' ').slice(-300));
  ok('the closed heading carries the month\'s work', /310 visits · 46h 30m · 4 skipped/.test(await p.$eval('#jobs .fsum', e => e.textContent)));
  /* ---- dollars an hour ---- */
  const jobs2 = (await p.textContent('#jobs')).replace(/\s+/g, ' ');
  ok('dollars an hour on site and with driving, on the fold heading', /Dollars an hour\s*\$\d+ on site · \$\d+ with driving/.test(jobs2), jobs2.slice(jobs2.indexOf('Dollars'), jobs2.indexOf('Dollars') + 80));
  ok('by plan, best first; by dogs; by day', /every other week\s*50\s*11 min\s*\$244\s*weekly\s*250\s*9 min\s*\$133/.test(jobs2) && /1 dog\s*120\s*7 min\s*\$171/.test(jobs2) && /Thu\s*60\s*10 min\s*\$150/.test(jobs2), jobs2.slice(jobs2.indexOf('By plan'), jobs2.indexOf('By plan') + 260));
  /* ---- at risk ---- */
  const risk = (await p.textContent('#risk')).replace(/\s+/g, ' ');
  { const rt = await p.evaluate(() => { const L = riskList(), e = L.filter(r => /Eddie/.test(r.l.name))[0]; const plain = riskText({ l: { name: 'Pat Pause' } }); const card = riskText({ l: { name: 'Cara Card' }, declining: { when: '2026-12-16' } }); const nm = new Date(); nm.setDate(1); nm.setMonth(nm.getMonth() + 1); return { e: e ? riskText(e) : '', plain, card, nextMonth: nm.toLocaleDateString('en-US', { month: 'long' }), label: (document.querySelector('#risk .risk-text') || {}).textContent || '' }; });
    const nextMonth = rt.nextMonth;   // by the page's own clock
    ok('the text to someone behind says how far: the amount, since when, the failing card, how to pay, and that service stops next month', /^Hi Eddie, it's Jesse with CL Professional Pet Services\. Our records show your account is \$190 behind, going back to October 5/.test(rt.e) && /The card on file has been declining since November 8\./.test(rt.e) && new RegExp('we will have to stop service in ' + nextMonth + '\\.').test(rt.e) && /\(636\) 375-4342/.test(rt.e) && /past due/.test(rt.label), rt.e);
    ok('a failing card with nothing owed yet says that; someone here only for skips or a pause still gets the plain check-in', /card on file for your yard service has been declining since December 16, so your latest invoice has not gone through/.test(rt.card) && /stop service in/.test(rt.card) && /Just checking in/.test(rt.plain) && !/stop service/.test(rt.plain)); }
  ok('Eddie: owed, card declining, skipped twice - at the top, with the reasons and a check-in text', /At risk/.test(risk) && /Eddie Eow/.test(risk) && /card declining since 2026-11-08 · \$190 owed since 2026-10-05 · 2 visits skipped in 30 days/.test(risk), risk.slice(0, 300));
  ok('one warning sign alone does not put somebody on the list', !/Dana Deo/.test(risk) && !/Near Ned/.test(risk));
  ok('two skips running for the same reason are a warning sign of their own', /skipped twice running: Gate locked/.test(risk), risk.slice(0, 400));
  ok('the text is ready on the button and logs itself: for Eddie, who is behind, it is the past-due one', await p.$eval('#risk a[href^="sms:"]', e => /your account is \$190 behind/.test(decodeURIComponent(e.getAttribute('href'))) && /stop service in/.test(decodeURIComponent(e.getAttribute('href'))) && /textLead/.test(e.getAttribute('onclick'))));
  ok('the closed heading counts them', /1 to check in on/.test(await p.$eval('#risk .fsum', e => e.textContent)));
  /* ---- neighbour prospects ---- */
  const terr = (await p.textContent('#territory')).replace(/\s+/g, ' ');
  ok('two pinned customers within a quarter mile make a cluster, and the quote nearby that said no is named', /Neighbour prospects \(1\)/.test(terr) && /St\. Peters · Oak St 2 customers within a quarter mile: (Dana, Near|Near, Dana)/.test(terr) && /1 quote nearby never signed up: Quote Quinn \(said no\)/.test(terr), terr.slice(terr.indexOf('Neighbour prospects'), terr.indexOf('Neighbour prospects') + 260));
  /* ---- who earns their keep ---- */
  const keep = (await p.textContent('#undertable')).replace(/\s+/g, ' ');
  ok('dollars an hour per customer from measured minutes, price and the drive, worst first', /Who earns their keep\s*median \$\d+\/h · \d+ well under/.test(keep) && /Dana Deo 2 dogs · \$35 a visit · 20 min/.test(keep) && /Eddie Eow 1 dog · \$44 a visit · 8 min/.test(keep), keep.slice(keep.indexOf('Who earns'), keep.indexOf('Who earns') + 300));
  ok('the drive counts: Ned, seven minutes next to the start, beats Eddie\'s $44 with a ten-minute leg to O\'Fallon; Dana, 20 minutes for $35, is under the line', /Under the line\s*Dana Deo/.test(keep) && /Best\s*Near Ned 1 dog · \$20 a visit · 7 min \+ 0 drive\s*\$169\/h\s*Eddie Eow.*?\+ 10 drive\s*\$150\/h/.test(keep), keep.slice(keep.indexOf('Best'), keep.indexOf('Best') + 200));
  /* ---- when do we need a second person ---- */
  const hire = (await p.textContent('#hire')).replace(/\s+/g, ' ');
  ok('hours a week measured from Sweep&Go, net growth from the last three months, and a verdict in a sentence', /\d+(\.\d)?h\s*a week on the route now, measured/.test(hire) && /customers a month, net, last 3 months \(\d+ started, \d+ left\)/.test(hire) && /At this pace the route (stays under 40 hours a week for the next twelve months|reaches 40 hours a week in)/.test(hire), hire.slice(0, 400));
  ok('what the hire costs, in dollars and in customers', /A second person at 20 hours a week costs about \$1,559 a month, which is \d+ customers’ revenue/.test(hire), hire.slice(hire.indexOf('A second person'), hire.indexOf('A second person') + 160));
  await p.$eval('#hire [data-fold="hire-assume"]', e => e.classList.remove('folded'));
  await p.fill('#hr-cap', '12'); await p.click('#hire button:has-text("Save")'); await p.waitForTimeout(400);
  const hire2 = (await p.textContent('#hire')).replace(/\s+/g, ' ');
  ok('lower the cap and the month the route fills moves up, on the card and the closed heading', /reaches 12 hours a week in [A-Z][a-z]+ 20\d\d/.test(hire2) && /route fills [A-Z][a-z]{2} 20\d\d/.test(await p.$eval('#hire .fsum', e => e.textContent)), hire2.slice(hire2.indexOf('At this pace'), hire2.indexOf('At this pace') + 160));
  /* ---- follow-up emails: the switch, the card, the count ---- */
  ok('a quiet quote the script emailed says so on its card', /Follow-up email sent day 2 \(2026-11-10\)/.test((await p.textContent('#card-F1')).replace(/\s+/g, ' ')));
  ok('Insights counts them', /Follow-up emails\s*0 of 1/.test((await p.textContent('#insights')).replace(/\s+/g, ' ')));
  await p.click('#blastBtn'); await p.waitForTimeout(500);
  ok('the switch starts off and explains itself', !(await p.isChecked('#fu-auto-box')) && /Two days after a quote with no answer/.test(await p.textContent('#blastPanel')) && /1 emailed so far, 0 became customers/.test(await p.textContent('#fu-stat')));
  await p.click('#fu-auto-box'); await p.waitForTimeout(400);
  ok('ticking it writes the setting the script reads each morning', posts.some(x => x.action === 'lead' && x.lead && x.lead.type === 'CONFIG' && x.lead.name === 'fu_emails' && x.lead.notes === 'on' && x.key));
  /* ---- the welcome sequence: the switch, the card ---- */
  ok('a customer the script welcomed says so on his card, both emails, the second counted as the review ask', /Welcome emails sent day 1 \(2026-08-02\), day 30, with the review ask \(2026-09-01\)/.test((await p.textContent('#card-N1')).replace(/\s+/g, ' ')), (await p.textContent('#card-N1')).replace(/\s+/g, ' ').slice(0, 400));
  ok('the welcome switch starts off, explains the two emails and counts who got them', !(await p.isChecked('#we-auto-box')) && /The day after someone starts, a what-to-expect email/.test(await p.textContent('#blastPanel')) && /A month in, a how-are-we-doing with the Google review link/.test(await p.textContent('#blastPanel')) && (await p.textContent('#we-stat')).trim() === '1 customer welcomed so far.', await p.textContent('#we-stat'));
  await p.click('#we-auto-box'); await p.waitForTimeout(400);
  ok('ticking it writes the setting the 9am job reads', posts.some(x => x.action === 'lead' && x.lead && x.lead.type === 'CONFIG' && x.lead.name === 'welcome_emails' && x.lead.notes === 'on' && x.key));
  await p.click('#blastPanel button:has-text("Close")'); await p.waitForTimeout(200);
  await p.click('#blastBtn'); await p.waitForTimeout(500);
  ok('the payment-reminder switch starts off and explains itself', !(await p.isChecked('#pr-auto-box')) && /Anyone 14 or more days behind gets one plain note/.test(await p.textContent('#blastPanel')));
  await p.click('#pr-auto-box'); await p.waitForTimeout(400);
  ok('ticking it writes the setting the Monday job reads', posts.some(x => x.action === 'lead' && x.lead && x.lead.type === 'CONFIG' && x.lead.name === 'pay_reminders' && x.lead.notes === 'on' && x.key));
  ok('the week line counts what the automatic emails sent, from the stamps on the cards', /This week: 1 follow-up · 0 welcomes · 0 payment reminders · 0 other/.test((await p.textContent('#email-week')).replace(/\s+/g, ' ')), await p.textContent('#email-week'));
  ok('the eight other rounds each have a switch, off, that explains itself', (await p.$$('#auto-switches input[type=checkbox]')).length === 8 && /Monday owner email\./.test(await p.textContent('#auto-switches')) && /Prepay renewal/.test(await p.textContent('#auto-switches')) && /Spring restart, every March\./.test(await p.textContent('#auto-switches')) && !(await p.isChecked('#sw-revival_emails')) && /Revival: quotes that never went ahead\./.test(await p.textContent('#auto-switches')) && /Card failed, same night\./.test(await p.textContent('#auto-switches')) && /A year with us\./.test(await p.textContent('#auto-switches')));
  ok('what price closes waits for eight quotes with prices before it says anything', !/What price closes/.test(await p.textContent('#insights')));
  await p.click('#sw-revival_emails'); await p.waitForTimeout(400);
  ok('ticking one writes its setting, signed', posts.some(x => x.action === 'lead' && x.lead && x.lead.type === 'CONFIG' && x.lead.name === 'revival_emails' && x.lead.notes === 'on' && x.key));
  ok('the campaign calendar lists the four seasonal emails with their dates and who they go to, none ticked', (await p.$$('#campaign-cal .camp-box')).length === 4 && /Spring cleanup to quotes that never went ahead\s*Mar 15/.test((await p.textContent('#campaign-cal')).replace(/\s+/g, ' ')) && /Deodorize season to customers without deodorize\s*May 1/.test((await p.textContent('#campaign-cal')).replace(/\s+/g, ' ')) && (await p.$$('#campaign-cal .camp-box:checked')).length === 0, (await p.textContent('#campaign-cal')).replace(/\s+/g, ' ').slice(0, 300));
  await p.click('#campaign-cal .camp-box[data-key="fall"]'); await p.waitForTimeout(400);
  const camp = posts.filter(x => x.action === 'lead' && x.lead && x.lead.type === 'CONFIG' && x.lead.name === 'campaigns').pop();
  ok('ticking a campaign saves the calendar as one setting the 9am job reads', camp && JSON.parse(camp.lead.notes).fall.on === true && camp.key, JSON.stringify(camp && camp.lead.notes));
  await p.click('#blastPanel button:has-text("Close")'); await p.waitForTimeout(200);
  /* ---- due a price review ---- */
  const rv2 = (await p.textContent('#undertable')).replace(/\s+/g, ' ');
  ok('Oscar, 22 months at $70 against an $85 table, is due a review; Ned, three months in, is not', /Due a price review\s*1 at the same price 12\+ months/.test(rv2) && /Old Oscar 22 months at \$70\s*table \$85 \+\$15/.test(rv2) && !/Near Ned \d+ months/.test(rv2), rv2.slice(rv2.indexOf('Due a price'), rv2.indexOf('Due a price') + 240));
  await p.evaluate(() => tickReview()); await p.waitForTimeout(300);
  ok('one tap ticks him in the planner, and nobody else', (await p.$$eval('#undertable .pm-box:checked', bs => bs.map(b => b.getAttribute('data-id')).join())) === 'OS1' && /Price move for 1 customer/.test((await p.textContent('#priceplan')).replace(/\s+/g, ' ')));
  await p.evaluate(() => { document.querySelectorAll('.pm-box:checked').forEach(b => { b.checked = false; }); renderPricePlan(); });
  /* ---- the price-move planner ---- */
  const ut = (await p.textContent('#undertable')).replace(/\s+/g, ' ');
  ok('Ned pays $75 against an $85 table, and sits on the left-on-the-table list with a box to tick', /Near Ned 1 dog weekly · 63376 [A-Za-z ]*\$75 → \$85 \+\$10/.test(ut) && (await p.$$('#undertable .pm-box[data-id="N1"]')).length === 1 && /Tick a customer to plan a price move/.test(ut), ut.slice(0, 300));
  await p.click('#undertable .pm-box[data-id="N1"]'); await p.waitForTimeout(300);
  const plan = (await p.textContent('#priceplan')).replace(/\s+/g, ' ');
  ok('the plan says who it goes from', /From info@clpropetservices\.com\. Each card then reminds you/.test(plan), plan.slice(-200));
  ok('ticking him opens the plan: the table price, thirty days out, and the email he would get', /Price move for 1 customer/.test(plan) && (await p.inputValue('#priceplan .pm-new[data-id="N1"]')) === '85' && (await p.inputValue('#pm-date')) === '2026-12-12' && /Hi Near, A quick note about your service, with plenty of notice\. Your price has been \$75 a month, and on December 12, 2026 it moves to \$85 a month\. Nothing else changes/.test(plan) && /— Jesse/.test(plan), plan.slice(0, 500));
  await p.fill('#priceplan .pm-new[data-id="N1"]', '89'); await p.fill('#pm-date', '2027-01-01'); await p.type('#pm-reason', 'Fuel costs are up.'); await p.waitForTimeout(200);
  ok('changing the price, the date and the reason redraws the preview and keeps the cursor in the box', /it moves to \$89 a month\. Fuel costs are up\./.test(await p.textContent('#pm-preview')) && /January 1, 2027/.test(await p.textContent('#pm-preview')) && await p.evaluate(() => document.activeElement && document.activeElement.id === 'pm-reason'), await p.textContent('#pm-preview'));
  await p.click('#pm-send'); await p.waitForTimeout(600);
  ok('Send asks the script, signed, with who, the old and new price, the date and the reason', pricemoves.length === 1 && pricemoves[0].key && pricemoves[0].date === '2027-01-01' && pricemoves[0].reason === 'Fuel costs are up.' && JSON.stringify(pricemoves[0].items) === JSON.stringify([{ id:'N1', oldPrice: 75, newPrice: 89 }]), JSON.stringify(pricemoves));
  const nedAfter = (await p.textContent('#card-N1')).replace(/\s+/g, ' ');
  ok('his card now carries the move and the reminder to change it in Sweep&Go on the day', /Price moves to \$89\/mo on 2027-01-01 — notice sent\. Change it in Sweep&Go on the day/.test(nedAfter) && await p.evaluate(() => fuParse(leads.filter(l => l.id === 'N1')[0].crmnotes).pm === '89@2027-01-01'), nedAfter.slice(0, 400));
  ok('and the list says the notice went, with the box greyed so it is not sent twice', /notice sent, \$89 from 2027-01-01/.test((await p.textContent('#undertable')).replace(/\s+/g, ' ')) && await p.$eval('#undertable .pm-box[data-id="N1"]', e => e.disabled));
  ok('the toast counts it', /1 notice sent/.test(await p.textContent('#toast')), await p.textContent('#toast'));
  /* ---- month in review ---- */
  const [review] = await Promise.all([ctx.waitForEvent('page'), p.click('#billing button:has-text("Month in review")')]);
  await review.waitForLoadState(); await review.waitForTimeout(300);
  const rv = (await review.textContent('body')).replace(/\s+/g, ' ');
  ok('the review page carries the same two pictures: billed and collected, and the customer line', (await review.$$('svg')).length === 2 && /Twelve months in pictures/.test(rv));
  ok('the review opens as its own page with the month, money, customers, work and what moved', /November 2026 in review/.test(rv) && /\$8,078\s*-1% vs Oct\s*billed/.test(rv) && /\$6,796\s*\+7% vs Oct\s*collected/.test(rv) && /active recurring customers/.test(rv) && /Work done, last 30 days\s*310\s*visits/.test(rv) && /What moved/.test(rv) && /Eddie Eow\s*\$190/.test(rv), rv.slice(0, 500));
  ok('and says in words that collections lag billing', /Collections are behind billing this month: \$1,282 invoiced and not yet in\. 16 card payments failed/.test(rv), rv.slice(rv.indexOf('What moved'), rv.indexOf('What moved') + 200));
  await review.close();
  ok('the Day plan shows Sweep&Go\'s own plan for today beside the estimate', /Sweep&Go’s plan for 2026-11-12 \(Jesse Duncan\): 20 jobs, 62 mi, 4h 10m with 1h 10m driving, \$540/.test(sched), sched.slice(sched.indexOf('Sweep&Go’s plan'), sched.indexOf('Sweep&Go’s plan') + 120));

  /* ---- the billing card ---- */
  ok('opening the panel fetched the billing fold, signed', posts.some(x => x.action === 'billing' && x.key));
  const bill = (await p.textContent('#billing')).replace(/\s+/g, ' ');
  ok('this month billed and collected, with last month beside each', /\$8,078\s*billed Nov · \$8,144 last month/.test(bill) && /\$6,796\s*collected Nov · \$6,332 last month/.test(bill), bill.slice(0, 400));
  ok('the year so far, and what is still unpaid', /\$16,222\s*billed 2026 · \$13,128 collected/.test(bill) && /\$3,866\s*invoiced this year, still unpaid/.test(bill), bill.slice(0, 500));
  ok('who owes what, with Draft explained', /Owed\s*2 customers · \$255/.test(bill) && /Eddie Eow 1 overdue, 1 draft · since 2026-10-05.*\$190/.test(bill) && /Draft means Sweep&Go generated it and never sent it/.test(bill), bill.slice(bill.indexOf('Owed'), bill.indexOf('Owed') + 300));
  ok('cards declining are listed with the date and the amount', /Cards declining\s*1.*Eddie Eow failed 2026-11-08\s*\$95/.test(bill), bill.slice(bill.indexOf('Cards declining'), bill.indexOf('Cards declining') + 160));
  ok('somebody not in the tracker is listed without a link', /Nobody Known 1 failed/.test(bill) && (await p.$$('#billing a:has-text("Nobody Known")')).length === 0);
  await p.click('#billing button:has-text("On their card")'); await p.waitForTimeout(400);
  const owed = posts.find(x => x.action === 'update' && x.id === 'E1' && /\[OW:190@2026-10-05\]/.test(x.notes));
  ok('one tap puts the amount and the date on their card', !!owed, JSON.stringify(posts.filter(x => x.id === 'E1').slice(-1)));
  ok('and the card shows it', /\$190 behind on payment since/.test((await p.textContent('#card-E1')).replace(/\s+/g, ' ')));
  ok('Eddie, who has an email, gets a Statement button; the stranger with no card does not', (await p.$$('#billing .pr-btn')).length === 1 && !(await p.$eval('#billing .pr-btn', e => e.disabled)) && /Statement/.test(await p.$eval('#billing .pr-btn', e => e.textContent)));
  await p.click('#billing .pr-btn'); await p.waitForTimeout(500);
  ok('one tap asks the script for a preview, signed, with who, how much and since when; nothing is sent yet', reminders.length === 1 && reminders[0].preview === true && reminders[0].key && reminders[0].id === 'E1' && reminders[0].amount === 190 && reminders[0].since === '2026-10-05', JSON.stringify(reminders));
  const stmt = (await p.textContent('#stmt')).replace(/\s+/g, ' ');
  ok('the statement is shown as it will go: to whom, how many invoices, the total, every line, the Pay now link', await p.isVisible('#stmt') && /Statement for Eddie Eow/.test(stmt) && /To eddie@gmail.com from the office address\. 2 open invoices, \$190 in all, from the billing sheet; 1 visit listed; 1 photo attached when it goes\./.test(stmt) && /Invoice 2 · issued Jul 5, 2026 Service Jul 1 – Jul 31, 2026 \(monthly service\) \$95\.00 billed · \$0\.00 paid · \$95\.00 open Overdue Visits: Jul 3 \(Jesse, 9 min, photo attached\)/.test(stmt) && /Total open: \$190\.00/.test(stmt) && /Pay now: https:\/\/pay\.example/.test(stmt), stmt.slice(0, 400));
  await p.click('#stmt-send'); await p.waitForTimeout(500);
  ok('the second tap sends it and the sheet closes', reminders.length === 2 && !reminders[1].preview && reminders[1].id === 'E1' && !(await p.isVisible('#stmt')), JSON.stringify(reminders[1]));
  ok('the Pay now link has its own box under Owed, saved as a setting', (await p.$$('#billing #pay-link')).length === 1 && /No Pay now link yet/.test(await p.textContent('#billing')));
  await p.fill('#billing #pay-link', 'https://clpps.sweepandgo.com/portal'); await p.click('#billing button:has-text("Save")'); await p.waitForTimeout(400);
  ok('saving it posts a CONFIG row and the warning goes', !!posts.find(x => x.action === 'lead' && x.lead && x.lead.name === 'pay_link' && x.lead.notes === 'https://clpps.sweepandgo.com/portal') && !/No Pay now link yet/.test(await p.textContent('#billing')), JSON.stringify(posts.filter(x => x.action === 'lead').slice(-1)));
  ok('the card and the list both remember it, so nobody is reminded twice by accident', /Payment reminder emailed 2026-11-12 for \$190/.test((await p.textContent('#card-E1')).replace(/\s+/g, ' ')) && /reminded 2026-11-12/.test((await p.textContent('#billing')).replace(/\s+/g, ' ')), (await p.textContent('#billing')).replace(/\s+/g, ' ').slice(0, 400));
  ok('the closed heading carries the month', /\$8,078 billed · \$6,796 in · \$255 owed/.test(await p.$eval('#billing .fsum', e => e.textContent)), await p.$eval('#billing .fsum', e => e.textContent));
  /* ---- for the accountant ---- */
  const dl1p = p.waitForEvent('download');
  await p.click('#billing button:has-text("For the accountant")');
  const dl1 = await dl1p, dl2 = await p.waitForEvent('download'), dl3 = await p.waitForEvent('download');
  const readDl = async (d) => { const fs2 = require('fs'); return fs2.readFileSync(await d.path(), 'utf8'); };
  ok('one tap asks the script, signed, and saves three files: the months, every invoice and payment, and the miles', posts.some(x => x.action === 'billingcsv' && x.key) && dl1.suggestedFilename() === 'clpps-billing-2026-by-month.csv' && dl2.suggestedFilename() === 'clpps-billing-2026-every-invoice-and-payment.csv' && dl3.suggestedFilename() === 'clpps-miles-2026-by-month.csv' && /^month,miles,days_driven\n2026-11,612,9\n$/.test(await readDl(dl3)), dl1.suggestedFilename() + ' ' + dl2.suggestedFilename() + ' ' + dl3.suggestedFilename());
  ok('with the script\'s rows in them, untouched', /^month,billed,one_time,collected,unpaid,tips,failed_payments,customers_invoiced\n2026-11,8078,0,6796,2154,40,16,86\n$/.test(await readDl(dl1)) && /^kind,number,date,client\ninvoice,1,2026-11-02,Dana Deo\npayment,,2026-11-02,Dana Deo\n$/.test(await readDl(dl2)));
  await p.click('#importBtn'); await p.waitForTimeout(300);
  ok('the import panel says the uploads are a one-off now', /Connected to Sweep&Go\. Customers, service days, prices and billing sync every night/.test(await p.textContent('#sg-auto')));
  /* ---- the automatic sign-up switch ---- */
  ok('the switch starts off', !(await p.isChecked('#sg-auto-box')));
  await p.click('#sg-auto-box'); await p.waitForTimeout(400);
  const cfgPost = posts.find(x => x.action === 'lead' && x.lead && x.lead.type === 'CONFIG' && x.lead.name === 'sg_auto_create');
  ok('ticking it writes the setting, signed, so the script can act on acceptances', cfgPost && cfgPost.lead.notes === 'on' && cfgPost.key, JSON.stringify(cfgPost));
  /* ---- sign-up from the card ---- */
  const ann = (await p.textContent('#card-A1')).replace(/\s+/g, ' ');
  ok('an accepted quote not yet in Sweep&Go offers the sign-up, and says how they heard', /AUTHORIZED the quoted price/.test(ann) && /Sign them up in Sweep&Go/.test(ann) && /How they heard of us: A friend or neighbor/.test(ann), ann.slice(0, 300));
  await p.click('#sgc-A1'); await p.waitForTimeout(500);
  ok('the script is asked, signed', sgcreates.length === 1 && sgcreates[0].id === 'A1' && sgcreates[0].key);
  const after = (await p.textContent('#card-A1')).replace(/\s+/g, ' ');
  ok('created: the card closes, stamps the date, and reminds you to set the price and the day in Sweep&Go', await p.evaluate(() => { const l = leads.filter(x => x.id === 'A1')[0]; return l.status === 'closed' && /^\d{4}-\d{2}-\d{2}$/.test(fuParse(l.crmnotes).sgc) && fuParse(l.crmnotes).qp === '85'; }) && /signed up in Sweep&Go 2026-11-12/.test(after) && /In Sweep&Go: set their price to \$85\/mo and assign their day/.test(after), after.slice(0, 300));
  ok('and says so in the toast', /is in Sweep&Go - now set their price to \$85 there/.test(await p.textContent('#toast')));
  /* ---- weather ---- */
  await p.evaluate(() => { schedDay = 'thu'; render(); }); await p.waitForTimeout(300);
  const dp = (await p.textContent('#dayplan')).replace(/\s+/g, ' ');
  ok('each day in the plan shows its rain chance and temperatures', /Thu today\s*☔ 60% 41–55°/.test(dp), dp.slice(0, 200));
  const deo = (await p.textContent('#deo')).replace(/\s+/g, ' ');
  ok('the Deodorize card reads the lows against the 50° line', /Lows this week 36–47°F, stay off\./.test(deo), deo.slice(0, 300));
  /* ---- the review card lives on the main page, and still opens on a tap ---- */
  await p.evaluate(() => foldAll(false)); await p.waitForTimeout(200);   // Open all was pressed earlier in this test
  ok('Ask for a review closes with the rest, with its count on the heading', await p.$eval('#reviews', e => e.classList.contains('folded')) && /to ask/.test(await p.$eval('#reviews .fsum', e => e.textContent)));
  await p.click('#reviews > :first-child > div:first-child'); await p.waitForTimeout(300);
  ok('a tap on its heading opens it, like every other card', !(await p.$eval('#reviews', e => e.classList.contains('folded'))) && /Text the ask|Already asked|No Google review link|nobody/.test((await p.textContent('#reviews')).replace(/\s+/g, ' ')), (await p.textContent('#reviews')).replace(/\s+/g, ' ').slice(0, 200));
  await p.click('#reviews > :first-child > div:first-child'); await p.waitForTimeout(200);
  ok('and again closes it, remembered on the phone', await p.$eval('#reviews', e => e.classList.contains('folded')) && (await p.evaluate(() => localStorage.getItem('clpps_fold_reviews'))) === 'shut');
  /* ---- win back and grow ---- */
  await p.evaluate(() => {
    leads.push({ id:'WP', type:'SAVED', name:'Pricey Pam', phone:'6363750060', email:'pam@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'cancelled', crmnotes:'[CD:2025-03-01] [CX:2026-09-01] [CXR:price] ', created:'2025-03-01T12:00:00Z' });
    leads.push({ id:'WG', type:'SAVED', name:'Grumpy Gus', phone:'6363750061', email:'gus@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'cancelled', crmnotes:'[CD:2025-03-01] [CX:2026-09-02] [CXR:service] ', created:'2025-03-01T12:00:00Z' });
    leads.push({ id:'WD', type:'SAVED', name:'Dogless Dot', phone:'6363750062', email:'dot@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'cancelled', crmnotes:'[CD:2025-03-01] [CX:2026-09-02] [CXR:nodog] ', created:'2025-03-01T12:00:00Z' });
    leads.push({ id:'WS', type:'SAVED', name:'Snowy Sue', phone:'6363750063', email:'sue@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$70/mo', status:'cancelled', crmnotes:'[CD:2025-03-01] [CX:2026-03-10] [CXR:season] ', created:'2025-03-01T12:00:00Z' });
    leads.push({ id:'WL', type:'ENQUIRY', name:'Lapsed Lena', phone:'6363750064', email:'lena@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'lost', crmnotes:'[DR:price] ', created:'2026-08-01T12:00:00Z' });
    leads.push({ id:'WR', type:'SAVED', name:'Returned Rita', phone:'6363750065', email:'rita@gmail.com', zip:'63376', dogs:'3', service:'weekly', deodorize:'no', price:'$80/mo', status:'closed', crmnotes:'[CD:2026-10-20] [OU:winback-price@2026-10-01] ', created:'2025-03-01T12:00:00Z' });
    foldAll(true); render();
  });
  await p.waitForTimeout(300);
  const wb = (await p.textContent('#winback')).replace(/\s+/g, ' ');
  ok('Win back: everyone who left or passed, grouped by why, each group with its offer', /Left over cost · 1 · 10% off 6 months, initial clean waived\s*Pricey Pam \$85\/mo · left 2026-09-01/.test(wb) && /Unhappy with the service · 1 · a call, not an email/.test(wb) && /Passed on price · 2 · 10% off 6 months, initial clean waived\s*Quote Quinn[^·]*· quoted 2026-10-01\s*💬 Text\s*✉️ Note\s*Lapsed Lena/.test(wb), wb.slice(600, 1600));
  ok('the one who left for the winter is in Spring restart; the one who lost the dog is left alone, counted not named', /Ready for spring · 1 · we are back on your street\s*Snowy Sue/.test(wb) && !/Dogless Dot/.test(wb) && /1 left alone on purpose/.test(wb), wb);
  ok('came back: Rita restarted three weeks after her win-back note, with the dollars it brought back', /Came back: 1 · \$80\/mo/.test(wb) && /Returned Rita · win-back left over cost 2026-10-01, back 2026-10-20 · \$80\/mo/.test(wb), wb.slice(0, 400));
  ok('the unhappy one gets a Call button, not a note', /Grumpy Gus[^·]*· left 2026-09-02\s*📞 Call/.test(wb));
  ok('the folded heading says how many and how many came back', /to win back · 1 came back, \$80\/mo/.test(await p.$eval('#winback .fsum', e => e.textContent)));
  const wbSms = await p.getAttribute('#winback div:has(> span > a:text("Pricey Pam")) .wb-text', 'href');
  ok('every row has a Text button with the message written for their reason: Pam comes back with the initial clean fee waived, at today\'s price with 10% off her first 6 months, never her old price', /^sms:16363750060\?&body=/.test(wbSms) && /initial clean fee is waived/.test(decodeURIComponent(wbSms)) && /Your price is \$85\/mo\. You get 10% off your first 6 months, so \$77\/mo, then \$85\/mo after that\./.test(decodeURIComponent(wbSms)) && !/old price/.test(decodeURIComponent(wbSms)), decodeURIComponent(wbSms));
  { const pamCard = (await p.textContent('#winback')).replace(/\s+/g, ' ');
    ok('the win-back text names a service day when today\'s route can place the home, and never names one it cannot', /Your service day would be (Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day( and \w+day)?, when we’re already in your area\. Just reply here/.test(decodeURIComponent(wbSms)) || !/Your service day/.test(decodeURIComponent(wbSms)), decodeURIComponent(wbSms)); }
  const lenaSms = await p.getAttribute('#winback div:has(> span > a:text("Lapsed Lena")) .wb-text', 'href');
  ok('a quote that never started gets the same offer: 10% off her first 6 months and the $40 initial clean fee waived', /\$\d+\/mo\. You get 10% off your first 6 months, so \$\d+\/mo, then \$\d+\/mo after that\./.test(decodeURIComponent(lenaSms)) && /\$40 initial clean fee is waived/.test(decodeURIComponent(lenaSms)), decodeURIComponent(lenaSms));
  await p.evaluate(() => wbTexted('WL')); await p.waitForTimeout(300);
  ok('texting stamps the card, so she shows as noted and waits 60 days', posts.some(x => x.action === 'update' && x.id === 'WL' && /\[WC:2026-11-12\]/.test(x.notes)) && /Lapsed Lena[^·]*· quoted 2026-08-01\s*noted 2026-11-12/.test((await p.textContent('#winback')).replace(/\s+/g, ' ')));
  await p.click('#winback div:has(> span > a:text("Pricey Pam")) .ou-btn'); await p.waitForTimeout(400);
  ok('Note asks the script for the email written for her reason, nothing sent yet', outreaches.length === 1 && outreaches[0].preview === true && outreaches[0].id === 'WP' && outreaches[0].kind === 'winback' && outreaches[0].sub === 'price', JSON.stringify(outreaches));
  ok('the email is shown editable, without the signature, which goes on by itself', await p.isVisible('#ou-body') && (await p.inputValue('#ou-subject')) === 'Pam, your old price is still here' && /locked for a full year\.$/.test(await p.inputValue('#ou-body')));
  await p.fill('#ou-body', 'Hi Pam,\n\nWe would love you back.'); await p.click('#ou-send'); await p.waitForTimeout(400);
  ok('Send it sends the edited words and the card remembers, so she waits 60 days', outreaches.length === 2 && !outreaches[1].preview && outreaches[1].text === 'Hi Pam,\n\nWe would love you back.' && !(await p.isVisible('#stmt')) && /Pricey Pam[^·]*· left 2026-09-01\s*noted 2026-11-12/.test((await p.textContent('#winback')).replace(/\s+/g, ' ')), JSON.stringify(outreaches[1]));
  const up = (await p.textContent('#upsell')).replace(/\s+/g, ' ');
  ok('Upsell: three dogs once a week gets the second-visit offer; deodorize waits for April in November', /Three or more dogs, once a week · 1 · offer a second weekly visit\s*Returned Rita/.test(up) && /The deodorize offers come back in April/.test(up), up);
  /* the save call on the At risk list */
  const riskT = (await p.textContent('#risk')).replace(/\s+/g, ' ');
  ok('each at-risk customer has a save call: a script with their warning signs and four outcomes', /Save call/.test(riskT) && /What we are seeing: card declining since 2026-11-08/.test(riskT) && /Staying\s*Offer made\s*Leaving anyway\s*No answer/.test(riskT), riskT.slice(0, 600));
  await p.evaluate(() => { document.querySelector('#risk details').open = true; });
  await p.click('#risk details button:has-text("Staying")'); await p.waitForTimeout(300);
  ok('logging the call stamps the card and the list shows it', posts.some(x => x.action === 'update' && x.id === 'E1' && /\[SC:kept@2026-11-12\]/.test(x.notes)) && /last: staying 2026-11-12/.test(await p.textContent('#risk')));
  /* the collections ladder and the route flag */
  const owedTxt = (await p.textContent('#billing')).replace(/\s+/g, ' ');
  ok('the Owed list shows the late fee and which notice is due: Eddie started before the new terms, so $10 a month; five weeks behind, notice 3', /Eddie Eow 1 overdue, 1 draft · since 2026-10-05\s*\+ \$10\.00 late fee\s*no notice yet · notice 3 due/.test(owedTxt) && /add them in Sweep&Go as a one-time charge/.test(owedTxt), owedTxt.slice(owedTxt.indexOf('Eddie Eow 1'), owedTxt.indexOf('Eddie Eow 1') + 200));
  await p.evaluate(() => { billing.unpaid.push({ name:'Dana Deo', owed: 302, n: 2, oldest:'2026-08-01', statuses: { overdue: 2 } }); render(); });
  const sched2 = (await p.textContent('#schedule')).replace(/\s+/g, ' ');
  ok('a stop unpaid 60 days or more is flagged on the route', /Dana Deo[^⛔]*⛔ unpaid since 2026-08-01, check before cleaning/.test(sched2), sched2.slice(sched2.indexOf('Dana Deo'), sched2.indexOf('Dana Deo') + 200));
  await p.evaluate(() => { billing.unpaid.pop(); render(); });
  /* the account page link on a card */
  await p.evaluate(() => accountLink('E1')); await p.waitForTimeout(300);
  ok('a customer card fetches their private account link, ready to copy or text', /account\/\?t=E1\.abc123/.test(await p.textContent('#acct-E1')) && (await p.$$('#acct-E1 a[href^="sms:"]')).length === 1);
  /* referral links to everyone */
  await p.evaluate(() => refInvite(false)); await p.waitForTimeout(300);
  ok('Send referral links shows who gets one and the email first', refinvites.length === 1 && refinvites[0].preview === true && /41 customers\. Each gets their own link and their account page/.test(await p.textContent('#stmt')) && /Send 30 now/.test(await p.textContent('#stmt')));
  await p.click('#stmt button:has-text("Send 30 now")'); await p.waitForTimeout(300);
  ok('and sends 30 a tap', refinvites.length === 2 && !refinvites[1].preview && !(await p.isVisible('#stmt')));
  await p.evaluate(() => { leads = leads.filter(l => !/^W[PGDSLR]$/.test(l.id)); foldAll(false); render(); });
  /* ---- "Priced -> said yes" is one group of people over whole days, so it holds still ---- */
  {
    const tile = () => p.evaluate(() => { renderTraffic(); return document.querySelector('#t-nums .stat:nth-child(5)').textContent.replace(/\s+/g, ' '); });
    const base = await tile();
    ok('the tile shows the rate with its counts: the site leads shown a price in the last 30 days, and how many said yes', /^\d+%Priced → said yes\s*\d+ of \d+$/.test(base), base);
    const n = (t) => t.match(/(\d+) of (\d+)/).slice(1).map(Number);
    const [y0, d0] = n(base);
    // a customer the sync added (never shown a site price) and more price views by the same visitors change nothing
    const same = await p.evaluate(() => { leads.push({ id:'SYN9', type:'SAVED', name:'Synced Sam', status:'closed', price:'$85/mo', crmnotes:'[QA:a] [SGID:x9] ', created: new Date().toISOString() }); for (let i = 0; i < 5; i++) qviews.push({ id:'qvx' + i, type:'QVIEW', created: new Date().toISOString() }); renderTraffic(); const t = document.querySelector('#t-nums .stat:nth-child(5)').textContent.replace(/\s+/g, ' '); leads = leads.filter(l => l.id !== 'SYN9'); qviews = qviews.filter(v => !/^qvx/.test(v.id)); return t; });
    ok('a customer added by the Sweep&Go sync and repeat price views do not move it', same === base, same + ' vs ' + base);
    // a priced site lead from 29 days ago counts all day long; from 31 days ago it does not
    const edge = await p.evaluate(() => { const at = (d, h) => { const x = new Date(); x.setDate(x.getDate() - d); x.setHours(h, 0, 0, 0); return x.toISOString(); };
      leads.push({ id:'ED1', type:'ENQUIRY', name:'Edge One', status:'new', price:'$85/mo', crmnotes:'', created: at(30, 1) }); leads.push({ id:'ED2', type:'ENQUIRY', name:'Edge Two', status:'new', price:'$85/mo', crmnotes:'', created: at(31, 23) }); leads.push({ id:'ED3', type:'ACTIVATE', name:'Edge Yes', status:'new', price:'$85/mo', crmnotes:'', created: at(2, 9) }); leads.push({ id:'ED4', type:'ENQUIRY', name:'Edge Manual', status:'new', price:'custom, to be quoted', crmnotes:'', created: at(2, 9) });
      renderTraffic(); const t = document.querySelector('#t-nums .stat:nth-child(5)').textContent.replace(/\s+/g, ' '); leads = leads.filter(l => !/^ED\d$/.test(l.id)); renderTraffic(); return t; });
    const [y1, d1] = n(edge);
    ok('whole days: a lead from early on the 30th day back still counts, one from the 31st does not; a yes adds to both; one never shown a price is left out', d1 === d0 + 2 && y1 === y0 + 1, edge + ' from ' + base);
  }
  ok('a draft invoice adds no late fee on the Owed list', await p.evaluate(() => { const l = leads.filter(x => x.id === 'E1')[0]; return lateFeeOf(l, { owed: 190, oldest: '2026-07-01', items: [{ d: '2026-07-01', a: 95, s: 'draft' }, { d: '2026-10-05', a: 95, s: 'overdue' }] }) === 10 && lateFeeOf(l, { owed: 95, oldest: '2026-07-01', items: [{ d: '2026-07-01', a: 95, s: 'draft' }] }) === 0; }));
  /* ---- nothing pushes the page wider than the phone ---- */
  {
    const wide = async () => p.evaluate(() => { const w = window.innerWidth; const bad = Array.prototype.filter.call(document.querySelectorAll('#numbers *'), e => e.offsetParent && e.getBoundingClientRect().right > w + 1).slice(0, 3).map(e => (e.id || e.className || e.tagName) + ':' + (e.textContent || '').slice(0, 30)); return { over: document.documentElement.scrollWidth - w, bad }; });
    await p.setViewportSize({ width: 360, height: 800 });
    await p.evaluate(() => { foldAll(false); render(); }); await p.waitForTimeout(250);
    const shut = await wide();
    ok('on a narrow phone, with every card closed, no heading runs off the right edge (Billed, collected, owed wraps its buttons and its summary)', shut.over <= 0 && shut.bad.length === 0, JSON.stringify(shut));
    await p.evaluate(() => { foldAll(true); render(); }); await p.waitForTimeout(250);
    const open = await wide();
    ok('and with every card open the page is still no wider than the screen', open.over <= 0, JSON.stringify(open));
    const badge = await p.evaluate(() => { leads.push({ id:'LB1', type:'SAVED', name:'Long Badge Lee', phone:'6363750188', status:'cancelled', price:'$85/mo', crmnotes:'[CX:2026-05-01] ', created:'2025-01-01T12:00:00Z' }); filter = 'cancelled'; render(); const w = window.innerWidth; const bad = Array.prototype.filter.call(document.querySelectorAll('#list *'), e => e.offsetParent && e.getBoundingClientRect().right > w + 0.5).length; const over = document.documentElement.scrollWidth - w; leads = leads.filter(l => l.id !== 'LB1'); filter = 'all'; render(); return { bad, over }; });
    ok('a card with a long badge (Account closed with its date) stays inside the screen too', badge.bad === 0 && badge.over <= 0, JSON.stringify(badge));
    await p.setViewportSize({ width: 430, height: 1500 });
  }
  /* ---- the Active number does not jump about while the page loads ---- */
  const settled = await p.evaluate(() => { render(); return document.querySelector('#stats .stat:nth-child(3) .n').textContent; });
  const during = await p.evaluate(() => { const b = billing, j = jobsData; billing = null; jobsData = null; render(); const mid = document.querySelector('#stats .stat:nth-child(3) .n').textContent; const raw = leads.filter(l => isLead(l) && (l.status || 'new') === 'closed').length - dormantList().length; billing = b; jobsData = j; render(); return { mid, raw, after: document.querySelector('#stats .stat:nth-child(3) .n').textContent }; });
  ok('before the billing and visits arrive the Active tile holds the last settled number, not a provisional one', during.mid === settled && String(during.raw) !== settled && during.after === settled, JSON.stringify({ settled, during }));
  ok('and the page asks for the billing and the visits even with the Numbers panel shut', posts.some(x => x.action === 'billing') && posts.some(x => x.action === 'jobs'));
  /* ---- billed elsewhere: a neighbor pays, or QuickBooks ---- */
  ok('Zed, never billed and never visited, is on the to-check list to begin with', (await p.evaluate(() => !!checkInfo(leads.filter(l => l.id === 'Z1')[0]))));
  await p.evaluate(() => { window.prompt = () => 'Dana Deo'; setBilledElsewhere('Z1', 'by'); }); await p.waitForTimeout(300);
  ok('marked "paid by Dana Deo", Dana\'s money counts as his: he is active and off the list', posts.some(x => x.action === 'update' && x.id === 'Z1' && /\[BE:by~Dana Deo\]/.test(x.notes)) && (await p.evaluate(() => { const z = leads.filter(l => l.id === 'Z1')[0]; return !checkInfo(z) && lastMoney(z) === '2026-11-02'; })) && /paid by Dana Deo/.test(await p.textContent('#card-Z1')));
  await p.evaluate(() => setBilledElsewhere('Z1', 'qbo')); await p.waitForTimeout(300);
  ok('marked "in QuickBooks", only the visits can say he has gone quiet: no visits, so he is still to check, in those words', (await p.evaluate(() => (checkInfo(leads.filter(l => l.id === 'Z1')[0]) || {}).why)) === 'billed in QuickBooks, and no visit in the jobs report');
  await p.evaluate(() => setBilledElsewhere('E1', 'qbo')); await p.waitForTimeout(300);
  ok('a QuickBooks customer with visits is active, and the Owed list does not chase him', (await p.evaluate(() => !checkInfo(leads.filter(l => l.id === 'E1')[0]))) && /Eddie Eow 1 overdue.*\$190\s*(on card)?\s*billed elsewhere/.test((await p.textContent('#billing')).replace(/\s+/g, ' ')) && (await p.$$('#billing .pr-btn')).length === 0, (await p.textContent('#billing')).replace(/\s+/g, ' ').slice(-400));
  await p.evaluate(() => { setBilledElsewhere('E1', ''); setBilledElsewhere('Z1', ''); }); await p.waitForTimeout(300);
  ok('setting it back restores the normal rules', (await p.evaluate(() => !!checkInfo(leads.filter(l => l.id === 'Z1')[0]) && !billedElsewhere(leads.filter(l => l.id === 'E1')[0]))));
  /* ---- the QuickBooks import ---- */
  {
    const zlib = require('zlib');
    // a small real .xlsx: a zip of the shared strings and one sheet, deflated, as Excel writes it
    const strs = ['Customer Contact List', 'Customer', 'Phone Numbers', 'Email', 'Deo, Dana', 'Edward Near', 'Somebody Else', 'Quinn, Quote', 'eddie@gmail.com', 'E. Eow'];
    const cell = (ref, i) => '<c r="' + ref + '" t="s"><v>' + i + '</v></c>';
    const sheet = '<?xml version="1.0"?><worksheet><sheetData><row r="1">' + cell('A1', 0) + '</row><row r="3">' + cell('A3', 1) + cell('B3', 2) + cell('C3', 3) + '</row><row r="4">' + cell('A4', 4) + '</row><row r="5">' + cell('A5', 5) + '</row><row r="6">' + cell('A6', 6) + '</row><row r="7">' + cell('A7', 7) + '</row><row r="8">' + cell('A8', 9) + cell('C8', 8) + '</row></sheetData></worksheet>';
    const sst = '<?xml version="1.0"?><sst>' + strs.map(x => '<si><t>' + x + '</t></si>').join('') + '</sst>';
    const parts = [['xl/sharedStrings.xml', sst], ['xl/worksheets/sheet1.xml', sheet]];
    const chunks = [], central = []; let off = 0;
    parts.forEach(([name, text]) => { const raw = Buffer.from(text), def = zlib.deflateRawSync(raw), nb = Buffer.from(name), crc = zlib.crc32(raw);
      const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(def.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nb.length, 26);
      const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(def.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nb.length, 28); ch.writeUInt32LE(off, 42);
      chunks.push(lh, nb, def); central.push(ch, nb); off += 30 + nb.length + def.length; });
    const cd = Buffer.concat(central), eo = Buffer.alloc(22); eo.writeUInt32LE(0x06054b50, 0); eo.writeUInt16LE(2, 8); eo.writeUInt16LE(2, 10); eo.writeUInt32LE(cd.length, 12); eo.writeUInt32LE(off, 16);
    const xlsx = Buffer.concat(chunks.concat([cd, eo]));
    await p.evaluate(() => { document.getElementById('importPanel').style.display = 'block'; });
    await p.setInputFiles('#qb-file', { name: 'customers.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: xlsx });
    await p.click('#qb-import button:has-text("Preview")'); await p.waitForTimeout(500);
    const qb = (await p.textContent('#qb-out')).replace(/\s+/g, ' ');
    ok('the QuickBooks Excel export is read on the phone: five customers, the title row skipped', /5 customers in the QuickBooks file/.test(qb), qb.slice(0, 300));
    ok('matched to active customers by name ("Deo, Dana"), by Sweep&Go\'s spelling (Edward Near is Near Ned) and by email (E. Eow)', /Will be marked Billing: in QuickBooks \(3\)/.test(qb) && /Dana Deo \(QuickBooks: Deo, Dana\)/.test(qb) && /Near Ned \(QuickBooks: Edward Near\)/.test(qb) && /Eddie Eow \(QuickBooks: E\. Eow\)/.test(qb), qb);
    ok('someone in QuickBooks who is not an active customer here is listed apart, and a stranger is listed as not found', /not an active customer here \(1\): Quote Quinn/.test(qb) && /Not found in the tracker \(1\): Somebody Else/.test(qb), qb);
    await p.uncheck('.qb-pick[value="N1"]');
    await p.click('#qb-go'); await p.waitForTimeout(1200);
    ok('Mark them tags the ticked ones and leaves the unticked one alone', posts.some(x => x.action === 'update' && x.id === 'D1' && /\[BE:qbo\]/.test(x.notes)) && posts.some(x => x.action === 'update' && x.id === 'E1' && /\[BE:qbo\]/.test(x.notes)) && !posts.some(x => x.id === 'N1' && /\[BE:qbo\]/.test(x.notes || '')) && /2 marked as billed in QuickBooks/.test(await p.textContent('#qb-out')));
    await p.click('#qb-out button:has-text("Undo")'); await p.waitForTimeout(900);
    ok('Undo takes the marks straight back off', /Undone: 2 put back/.test(await p.textContent('#qb-out')) && (await p.evaluate(() => !billedElsewhere(leads.filter(l => l.id === 'D1')[0]) && !billedElsewhere(leads.filter(l => l.id === 'E1')[0]))));
    ok('a file that would mark most of the customer base is refused unless YES is typed', await p.evaluate(() => { const real = leads; const extra = []; for (let i = 0; i < 20; i++) extra.push({ id: 'XQ' + i, type: 'SAVED', name: 'Bulk Person' + i, status: 'closed', crmnotes: '', created: '2025-01-01T00:00:00Z' }); leads = leads.concat(extra); window.prompt = () => 'no'; qbShow(extra.map(e => ({ name: e.name, full: '', phone: '', email: '' })), 'file'); const warned = /That is a lot of people/.test(document.getElementById('qb-out').textContent); qbApply(); const none = !leads.some(l => /^XQ/.test(l.id) && /BE:qbo/.test(l.crmnotes)); leads = real; render(); return warned && none; }));
    await p.evaluate(() => { setBilledElsewhere('D1', 'qbo'); }); await p.waitForTimeout(300);
    await p.setInputFiles('#qb-file', { name: 'customers.csv', mimeType: 'text/csv', buffer: Buffer.from('Customer,Email\n"Deo, Dana",\nNear Ned,\n') });
    await p.click('#qb-import button:has-text("Preview")'); await p.waitForTimeout(400);
    const qb2 = (await p.textContent('#qb-out')).replace(/\s+/g, ' ');
    ok('a CSV works too, and a second run only offers who is new', /Will be marked Billing: in QuickBooks \(1\)\s*Untick[^.]*\.\s*Near Ned/.test(qb2) && /Already marked \(1\): Dana Deo/.test(qb2), qb2);
    /* a PDF, as QuickBooks hands a phone: the tracker's customers are looked for in its text */
    {
      const lines = ['Sales transactions', 'Deo, Dana   Invoice 1391   $85.80   Overdue 49 days', 'Edward Near   Payment   VENMO   Closed', 'Quinn Quote   Invoice 1390', 'Stranger Dan   Invoice 1388', 'Pat called about the gate'];
      const content = 'BT /F1 11 Tf 40 760 Td ' + lines.map((x, i) => (i ? '0 -22 Td ' : '') + '(' + x.replace(/[()\\]/g, '\\$&') + ') Tj').join(' ') + ' ET';
      const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>', '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>', '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
      let pdf = '%PDF-1.4\n'; const offs = [];
      objs.forEach((o, i) => { offs.push(pdf.length); pdf += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
      const xref = pdf.length; pdf += 'xref\n0 6\n0000000000 65535 f \n' + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('') + 'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF';
      await p.setInputFiles('#qb-file', { name: 'transactions.pdf', mimeType: 'application/pdf', buffer: Buffer.from(pdf, 'latin1') });
      await p.click('#qb-import button:has-text("Preview")');
      await p.waitForFunction(() => !/Reading/.test(document.getElementById('qb-out').textContent), null, { timeout: 20000 });
      const qp = (await p.textContent('#qb-out')).replace(/\s+/g, ' ');
      ok('a PDF is read on the phone and searched for your customers: Near Ned by Sweep&Go\'s spelling; Dana, "Deo, Dana" in the PDF, is already marked', /Searched the PDF for your customers/.test(qp) && /Will be marked Billing: in QuickBooks \(1\).*Near Ned/.test(qp) && /Already marked \(1\): Dana Deo/.test(qp), qp);
      ok('someone in it who is not active is set apart; a one-word name like Pat is never matched on its own; strangers cannot be listed and it says so', /not an active customer here \(1\): Quote Quinn/.test(qp) && !/Paused Pat/.test(qp) && !/Stranger/.test(qp) && /Anyone in it who is not in the tracker cannot be listed/.test(qp), qp);
    }
    await p.setInputFiles('#qb-file', []); await p.fill('#qb-paste', 'Paying Polly\nNobody At All');
    await p.click('#qb-import button:has-text("Preview")'); await p.waitForTimeout(300);
    ok('pasted names work without a file', /2 customers in the QuickBooks list/.test(await p.textContent('#qb-out')) && /Paying Polly/.test(await p.textContent('#qb-out')) && /Not found in the tracker \(1\): Nobody At All/.test((await p.textContent('#qb-out')).replace(/\s+/g, ' ')));
    await p.evaluate(() => { setBilledElsewhere('D1', ''); setBilledElsewhere('E1', ''); document.getElementById('qb-paste').value = ''; document.getElementById('importPanel').style.display = 'none'; }); await p.waitForTimeout(300);
  }
  /* ---- the owed tiles open a list with a pay link ---- */
  await p.evaluate(() => { foldAll(true); cashOwed = ''; render(); });
  await p.click('#cash .owed-tile >> nth=0'); await p.waitForTimeout(200);
  const cashAll = (await p.textContent('#cash')).replace(/\s+/g, ' ');
  ok('tapping "owed right now" opens everyone with a balance, with the amount, the date and the late fee', /Everyone with a balance/.test(cashAll) && /Eddie Eow since 2026-10-05\s*\$190\s*\+ \$10\.00 fee/.test(cashAll) && /Nobody Known since 2026-11-01\s*\$65\s*not in the tracker/.test(cashAll), cashAll.slice(cashAll.indexOf('Everyone'), cashAll.indexOf('Everyone') + 500));
  const sms = await p.getAttribute('#cash a:has-text("Text pay link")', 'href');
  ok('Text pay link opens a text to them with the balance, the late fee and the pay link', /^sms:16363750002\?&body=/.test(sms) && /balance%20of%20%24190%20\(plus%20%2410%20in%20late%20fees\)/.test(sms) && /pay%20here%3A%20https%3A%2F%2Fclpps\.sweepandgo\.com%2Fportal/.test(sms), sms);
  ok('Email opens the full statement, the same as the Owed list', (await p.$$('#cash .pr-btn2')).length === 1);
  await p.click('#cash .owed-tile >> nth=1'); await p.waitForTimeout(200);
  const cashOld = (await p.textContent('#cash')).replace(/\s+/g, ' ');
  ok('"older than 30 days" narrows it to the old balances', /Open more than 30 days/.test(cashOld) && /Eddie Eow/.test(cashOld) && !/Nobody Known/.test(cashOld));
  await p.click('#cash .owed-tile >> nth=1'); await p.waitForTimeout(150);
  ok('and a second tap closes it', !/Open more than 30 days/.test(await p.textContent('#cash')));
  /* ---- prepay ---- */
  await p.evaluate(() => { foldAll(true); render(); });
  ok('a customer card offers pay-ahead at their own price', /Pay ahead: 3 mo \$439 · 6 mo \$861 · 12 mo \$1631/.test((await p.textContent('#card-D1')).replace(/\s+/g, ' ')), (await p.textContent('#card-D1')).replace(/\s+/g, ' ').slice(0, 900));
  await p.evaluate(() => markPrepaid('D1', 6)); await p.waitForTimeout(300);
  ok('Mark prepaid records months, start, end and amount, after the office confirms the money is in', posts.some(x => x.action === 'update' && x.id === 'D1' && /\[PP:6@2026-11-12~2027-05-11@860\.70\]/.test(x.notes)), JSON.stringify(posts.filter(x => x.id === 'D1').slice(-1)));
  ok('the card says prepaid through, and the Prepaid card counts the money ahead', /Prepaid through 2027-05-11 · \$860\.70 for 6 months/.test((await p.textContent('#card-D1')).replace(/\s+/g, ' ')) && /1 prepaid · \$861 collected ahead/.test((await p.textContent('#prepay')).replace(/\s+/g, ' ')) && /Dana Deo 6 months, \$860\.70, through 2027-05-11/.test((await p.textContent('#prepay')).replace(/\s+/g, ' ')));
  await p.evaluate(() => markPrepaid('E1', 3)); await p.waitForTimeout(300);
  ok('a prepaid customer on the Owed list gets no Statement button and no notice due', /Eddie Eow 1 overdue, 1 draft · since 2026-10-05\s*\+ \$10\.00 late fee\s*\$190\s*on card\s*prepaid/.test((await p.textContent('#billing')).replace(/\s+/g, ' ')) && (await p.$$('#billing .pr-btn')).length === 0, (await p.textContent('#billing')).replace(/\s+/g, ' ').slice((await p.textContent('#billing')).replace(/\s+/g, ' ').indexOf('Eddie Eow 1'), (await p.textContent('#billing')).replace(/\s+/g, ' ').indexOf('Eddie Eow 1') + 250));
  await p.evaluate(() => { clearPrepaid('E1'); clearPrepaid('D1'); }); await p.waitForTimeout(300);
  ok('Clear puts them back', !/Prepaid through/.test(await p.textContent('#card-D1')) && /reminded 2026-11-12/.test(await p.textContent('#billing')) && /notice 3 due/.test(await p.textContent('#billing')));
  /* ---- the team, for the owner ---- */
  await p.evaluate(() => toggleTeam(true)); await p.waitForTimeout(400);
  const team = (await p.textContent('#teamPanel')).replace(/\s+/g, ' ');
  ok('Team lists the people and the activity log, newest first, in words', /Olivia last seen 2026-11-11/.test(team) && /Mike started the day/.test(team) && /Truck fueled and checked; Phone charged/.test(team) && /Olivia changed a card: Eddie Eow/.test(team), team.slice(0, 600));
  await p.fill('#tm-name', 'Mike'); await p.selectOption('#tm-role', 'tech'); await p.click('#teamPanel button:has-text("Add")'); await p.waitForTimeout(300);
  ok('adding someone shows their password once, to hand over', teamCalls.some(c => c.op === 'add' && c.name === 'Mike' && c.role === 'tech') && /Password for Mike: k7m3x9q2w4z8r5/.test((await p.textContent('#teamPanel')).replace(/\s+/g, ' ')));
  await p.evaluate(() => toggleTeam(false));
  /* ---- an office login ---- */
  await p.evaluate(() => { applyRole({ name: 'Olivia', role: 'office' }); toggleBlast(); });
  await p.waitForTimeout(200);
  ok('an office login hides the team, the switches, the accountant\'s file and the price planner', !(await p.isVisible('#teamBtn')) && !(await p.isVisible('#auto-switches')) && !(await p.isVisible('#owner-email')) && (await p.$$eval('button.owner-only', bs => bs.every(b => b.offsetParent === null))) && (await p.evaluate(() => localStorage.getItem('clpps_who'))) === 'Olivia');
  const before = posts.length; await p.evaluate(() => toggleAuto('fu_emails', true)); await p.waitForTimeout(150);
  ok('and the page refuses to send a settings change from it', posts.length === before);
  await p.evaluate(() => toggleBlast());
  /* ---- a tech login ---- */
  await p.evaluate(() => { applyRole({ name: 'Mike', role: 'tech' }); techDay = 'thu'; renderTech(); });
  await p.waitForTimeout(200);
  const tech = (await p.textContent('#techview')).replace(/\s+/g, ' ');
  ok('a tech sees only their screen: the start-of-day list, the day\'s stops in order with address, dogs and notes, and the end-of-day list', await p.isVisible('#techview') && !(await p.isVisible('#stats')) && !(await p.isVisible('#numbersBtn')) && !(await p.isVisible('#list')) && /Hi Mike/.test(tech) && /Start of day/.test(tech) && /Thu: \d+ stops/.test(tech) && /1\. \S+/.test(tech) && /End of day/.test(tech), tech.slice(0, 500));
  ok('each stop links to the map', (await p.$$('#techview a[href^="https://maps.google.com/?q="]')).length >= 1);
  await p.click('#techview .tc-start >> nth=0'); await p.click('#techview button:has-text("Start my day")'); await p.waitForTimeout(300);
  ok('Start my day sends what was ticked and the page remembers it', teamCalls.some(c => c.action === 'checkin' && c.kind === 'start' && c.items[0] === 'Truck fueled and checked') && /Day started at/.test(await p.textContent('#techview')));
  await p.evaluate(() => { applyRole({ name: 'Owner', role: 'owner' }); localStorage.removeItem('clpps_who'); localStorage.removeItem('clpps_check_start'); render(); });
  ok('back on the owner login everything shows again', await p.isVisible('#numbersBtn') && !(await p.isVisible('#techview')));
  ok('no page errors', errs.length === 0, errs.join('; '));
  await ctx.close(); await b.close();
  done();
})();
