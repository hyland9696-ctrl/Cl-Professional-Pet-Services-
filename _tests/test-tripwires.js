/* Tripwires, the device blacklist and the whitelist.
   Jesse: "if someone does get through our tracker … they can trigger a
   tripwire that will lock them out and then notify us"; "anybody who hits
   those tripwires gets instantly blacklisted"; "add a device whitelist". */
const { ROOT, ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { ok, done } = reporter();
const gs = fs.readFileSync(path.join(ROOT, 'hq-8k3v51', 'apps-script.gs'), 'utf8');

/* ---- the script, with stand-ins that remember ---- */
function world(){
  const props = { TRACKER_KEY: 'owner-password-123', NTFY_TOPIC: 'topic' }, cache = {}, pushes = [];
  const g = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k] == null ? null : props[k], setProperty: (k, v) => { props[k] = String(v); } }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] == null ? null : cache[k], put: (k, v) => { cache[k] = String(v); }, remove: k => { delete cache[k]; } }) },
    UrlFetchApp: { fetch: (u, o) => { pushes.push({ title: o.headers.Title, text: o.payload }); return { getResponseCode: () => 200 }; } },
    Utilities: { computeHmacSha256Signature: (v, k) => Array.from(crypto.createHmac('sha256', k).update(v).digest()).map(b => b > 127 ? b - 256 : b), getUuid: () => crypto.randomUUID(), sleep: () => {} },
    Logger: { log: () => {} },
  };
  const names = Object.keys(g);
  const api = new Function(...names, gs + '\nreturn { secGate_, security_, securityReset, usersAll_, usersSave_, pwHash_, who_ };')(...names.map(n => g[n]));
  const addUser = (id, name, role, pw) => { const u = api.usersAll_(); u[id] = { name, role, salt: 's' + id, hash: api.pwHash_(pw, 's' + id), on: true }; api.usersSave_(u); };
  return { api, props, cache, pushes, addUser };
}
const D = n => String(n).repeat(32).slice(0, 32).replace(/[^a-f0-9]/g, 'a');
const OWNER = 'owner-password-123';

{ // wrong passwords
  const w = world(), dev = D('1');
  let last; for (let i = 0; i < 7; i++) last = w.api.secGate_({ action: 'list', key: 'guess-number-' + i, dev });
  ok('seven wrong passwords: refused, nothing more', last.error === 'bad pin' && w.pushes.length === 0);
  w.api.secGate_({ action: 'list', key: 'guess-number-8', dev });
  ok('the eighth from one device bans it and buzzes the phones', w.pushes.length === 1 && /guess/.test(w.pushes[0].title) && /8 wrong passwords/.test(w.pushes[0].text) && /device banned/.test(w.pushes[0].text), JSON.stringify(w.pushes));
  const r = w.api.secGate_({ action: 'list', key: OWNER, dev });
  ok('a banned device is refused even with the right password, and that is reported', r && r.error === 'locked' && w.pushes.length === 2 && /correct password/.test(w.pushes[1].text));
  ok('another phone with the right password is fine', w.api.secGate_({ action: 'list', key: OWNER, dev: D('2') }) === null);
  ok('a request with no password at all is not counted (the action refuses it itself)', w.api.secGate_({ action: 'list', dev: D('3') }) === null);
}
{ // lockdown
  const w = world();
  w.api.secGate_({ action: 'list', key: OWNER, dev: D('a') });           // Corey's phone has signed in before
  for (let i = 0; i < 20; i++) w.api.secGate_({ action: 'list', key: 'spray-' + i });   // a script with no device id
  ok('20 wrong passwords from anywhere: lockdown, and the phones are told', w.pushes.some(p => /lockdown/.test(p.title)));
  const stranger = w.api.secGate_({ action: 'list', key: OWNER, dev: D('b') });
  ok('in lockdown the right password on an unknown device is refused', stranger && stranger.error === 'locked' && stranger.lockdown === true);
  ok('a phone that has signed in before still works', w.api.secGate_({ action: 'list', key: OWNER, dev: D('a'), since: '2026-12-01T00:00:00Z' }) === null);
}
{ // bait
  const w = world(); w.addUser('u1', 'Tina', 'tech', 'tinas-password-1');
  const r = w.api.secGate_({ action: 'exportall', key: 'tinas-password-1', dev: D('c') });
  ok('a bait door: refused, the login switched off, the device banned, the phones told', r.error === 'bad pin' && w.api.usersAll_().u1.on === false && JSON.parse(w.props.SEC).dev[D('c')].ban && /bait/.test(w.pushes[0].title) && /Tina/.test(w.pushes[0].text), JSON.stringify(w.pushes));
  ok('her password no longer works', w.api.who_('tinas-password-1') === null);
  const w2 = world(); w2.api.secGate_({ action: 'backup', key: OWNER, dev: D('d') });
  ok('the owner\'s login is never switched off by a tripwire (the device is still banned)', w2.api.who_(OWNER).role === 'owner' && JSON.parse(w2.props.SEC).dev[D('d')].ban);
}
{ // role
  const w = world(); w.addUser('u2', 'Olly', 'office', 'ollys-password-1');
  let r; for (let i = 0; i < 3; i++) r = w.api.secGate_({ action: 'billingcsv', key: 'ollys-password-1', dev: D('e') });
  ok('an office login reaching for an owner-only thing three times passes to the normal refusal', r === null && w.api.usersAll_().u2.on === true);
  r = w.api.secGate_({ action: 'users', key: 'ollys-password-1', dev: D('e') });
  ok('the fourth time trips: login off, device banned', r && r.error === 'locked' && w.api.usersAll_().u2.on === false && /role/.test(w.pushes[0].title));
  const w3 = world(); w3.addUser('u3', 'Tess', 'tech', 'tesss-password-1');
  for (let i = 0; i < 10; i++) w3.api.secGate_({ action: 'billing', key: 'tesss-password-1', dev: D('f') });
  ok('an ordinary refusal (a tech asking for billing) never trips anything', w3.api.usersAll_().u3.on === true && w3.pushes.length === 0);
}
{ // bulk
  const w = world(); w.addUser('u4', 'Bo', 'office', 'bos-password-123');
  let r; for (let i = 0; i < 149; i++) r = w.api.secGate_({ action: 'list', key: 'bos-password-123', dev: D('9') });
  ok('60 full pulls in an hour is reported; refreshes that ask only for changes are not counted', r === null && w.pushes.filter(p => /bulk/.test(p.title)).length === 1);
  r = w.api.secGate_({ action: 'list', key: 'bos-password-123', dev: D('9') });
  ok('150 locks the login out', r && r.error === 'locked' && w.api.usersAll_().u4.on === false);
}
{ // the whitelist
  const w = world(); w.addUser('u5', 'Jesse', 'office', 'jesses-password-1');
  const me = w.api.who_(OWNER), corey = D('1a'), jesse = D('2b'), thief = D('3c');
  w.api.secGate_({ action: 'list', key: OWNER, dev: corey, devn: 'iPhone Safari' });
  w.api.secGate_({ action: 'list', key: 'jesses-password-1', dev: jesse, devn: 'Android Chrome' });
  let v = w.api.security_({ op: 'list', dev: corey }, me);
  ok('every phone that signs in is on the owner\'s list, with who and what', v.devices.length === 2 && v.devices.some(d => d.id === jesse && d.who === 'Jesse' && d.ua === 'Android Chrome') && v.whitelist === false);
  ok('no device id, no whitelist', w.api.security_({ op: 'whitelist', on: true }, me).ok === false);
  w.api.security_({ op: 'approve', id: jesse, dev: corey }, me);
  v = w.api.security_({ op: 'whitelist', on: true, dev: corey }, me);
  ok('turning it on approves the phone that turned it on', v.whitelist === true && v.devices.find(d => d.id === corey).ok && v.devices.find(d => d.id === jesse).ok);
  ok('approved phones carry on', w.api.secGate_({ action: 'list', key: OWNER, dev: corey }) === null && w.api.secGate_({ action: 'update', key: 'jesses-password-1', dev: jesse }) === null);
  const t = w.api.secGate_({ action: 'list', key: OWNER, dev: thief, devn: 'Windows Chrome' });
  ok('the right password on any other device: waiting, and the phones are told', t && t.error === 'device' && t.pending === true && w.pushes.some(p => /new device/.test(p.title) && /Windows Chrome/.test(p.text)));
  ok('and with no device id at all (a script): refused', w.api.secGate_({ action: 'billing', key: OWNER }).error === 'device');
  ok('a signed lead write from an unapproved device is refused too; the public quote form is not', w.api.secGate_({ action: 'lead', key: OWNER, dev: thief, lead: { type: 'CONFIG' } }).error === 'device' && w.api.secGate_({ action: 'lead', lead: { type: 'ENQUIRY' } }) === null && w.api.secGate_({ action: 'unsub' }) === null);
  v = w.api.security_({ op: 'list', dev: corey }, me);
  ok('it shows as waiting on the list', v.devices.find(d => d.id === thief) && !v.devices.find(d => d.id === thief).ok);
  w.api.security_({ op: 'ban', id: thief, dev: corey }, me);
  ok('banned by the owner: locked', w.api.secGate_({ action: 'list', key: OWNER, dev: thief }).error === 'locked');
  ok('the owner cannot ban or un-approve the phone in their hand', w.api.security_({ op: 'ban', id: corey, dev: corey }, me).ok === false && w.api.security_({ op: 'unapprove', id: corey, dev: corey }, me).ok === false);
  w.api.securityReset();
  ok('securityReset from the editor: whitelist off, bans lifted', w.api.secGate_({ action: 'list', key: OWNER, dev: thief }) === null && JSON.parse(w.props.SEC).wl === false);
}
ok('doPost runs the gate before anything else, and the old GET list goes through it too', /var refused = secGate_\(body\); if \(refused\) return json_\(refused\);/.test(gs) && /secGate_\(\{ action: 'list', key: p\.key, dev: p\.dev/.test(gs));
ok('the device list is owner-only', /body\.action === 'security'\) \{\s*var meX = can_\(body\.key, 'security'\); if \(!meX \|\| meX\.role !== 'owner'\)/.test(gs));

/* ---- the tracker ---- */
(async () => {
  const b = await launch();
  const p = await b.newPage({ viewport:{ width:430, height:932 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const bodies = []; let mode = 'ok';
  const sec = { ok:true, whitelist:false, me:'', lockdown:false, devices:[] };
  stubNetwork(p, {});
  await p.route('**/script.google.com/**', r => { let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    bodies.push(body);
    if (mode === 'device') return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:false, error:'device', pending:true }) });
    if (mode === 'locked') return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:false, error:'locked' }) });
    if (body.action === 'security'){
      sec.me = body.dev;
      if (!sec.devices.length) sec.devices = [ { id: body.dev, name:'', who:'Owner', ua:'iPhone Safari', first:'2026-12-17T10:00:00Z', last:'2026-12-17T12:00:00Z', ok:false, ban:'', why:'' }, { id:'b'.repeat(32), name:'', who:'Jesse', ua:'Android Chrome', first:'2026-12-17T10:00:00Z', last:'2026-12-17T11:00:00Z', ok:false, ban:'', why:'' }, { id:'c'.repeat(32), name:'', who:'', ua:'Windows Chrome', first:'2026-12-17T03:00:00Z', last:'2026-12-17T03:00:00Z', ok:false, ban:'2026-12-17T03:00:00Z', why:'guess' } ];
      const d = sec.devices.find(x => x.id === body.id);
      if (body.op === 'approve') d.ok = true; if (body.op === 'name') d.name = body.name;
      if (body.op === 'whitelist'){ sec.whitelist = !!body.on; if (body.on) sec.devices[0].ok = true; }
      return r.fulfill({ contentType:'application/json', body: JSON.stringify(sec) });
    }
    if (body.action === 'users') return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, users: [] }) });
    if (body.action === 'activity') return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, rows: [ { when:'2026-12-17T03:00:00Z', who:'Security', role:'alarm', action:'tripwire', id:'guess', detail:'8 wrong passwords from one device in ten minutes. Done: device banned.' } ] }) });
    return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, leads: [ { id:'L1', type:'ACTIVATE', status:'closed', name:'Private Pat', service:'weekly', price:'$85/mo', zip:'63376', crmnotes:'[CD:2026-01-01] ', created:'2026-01-01T12:00:00Z' } ], me:{ role:'owner', name:'Owner' } }) }); });
  await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1200);
  const dev = await p.evaluate(() => localStorage.getItem('clpps_dev'));
  const signed = bodies.filter(x => x.key);
  ok('the phone makes its own device id once and sends it with every signed request', /^[a-f0-9]{32}$/.test(dev) && signed.length > 0 && signed.every(x => x.dev === dev && x.devn), JSON.stringify(signed.map(x => [x.action, x.dev])));
  await p.reload(); await p.waitForTimeout(900);
  ok('the id is the same after a reload', (await p.evaluate(() => localStorage.getItem('clpps_dev'))) === dev);
  await p.evaluate(() => toggleTeam(true)); await p.waitForTimeout(600);
  const t = (await p.textContent('#sec-box')).replace(/\s+/g, ' ');
  ok('the owner\'s Team panel has a Security list: this phone, Jesse\'s, and a banned one with why', /Security/.test(t) && /this phone/.test(t) && /signed in as Jesse/.test(t) && /banned \(guess\)/.test(t), t.slice(0, 600));
  ok('and the alarm is in the activity list with what happened', /tripwire/.test(await p.textContent('#team-body')) && /8 wrong passwords/.test(await p.textContent('#team-body')));
  await p.click('.sec-dev[data-id="' + 'b'.repeat(32) + '"] button:text-is("Approve")'); await p.waitForTimeout(300);
  const appr = bodies.filter(x => x.action === 'security').map(x => x.op + ':' + String(x.id || '').slice(0, 4)), aText = await p.textContent('.sec-dev[data-id="' + 'b'.repeat(32) + '"]');
  ok('approving a device asks the script', appr.indexOf('approve:bbbb') >= 0 && /\u2713 approved/.test(aText), JSON.stringify(appr) + ' ' + aText);
  p.once('dialog', d => d.accept());
  await p.check('#sec-wl'); await p.waitForTimeout(400);
  ok('the whitelist switch asks first, then turns on', bodies.some(x => x.action === 'security' && x.op === 'whitelist' && x.on === true) && await p.isChecked('#sec-wl'));
  // the script refuses this device: the customer list leaves the phone and the gate says why
  mode = 'device'; await p.evaluate(() => loadLeads(true)); await p.waitForTimeout(800);
  ok('a phone not on the whitelist: the gate, the reason, and nothing about customers left on it', await p.isVisible('#gate') && /not on the approved list/.test(await p.textContent('#gate-err')) && !(await p.evaluate(() => localStorage.getItem('clpps_key') || localStorage.getItem('clpps_leads'))) && !/Private Pat/.test(await p.textContent('#list')));
  await p.fill('#gate-pw', 'whatever-password'); await p.click('#gate-btn'); await p.waitForTimeout(600);
  ok('signing in again says the same, and never falls back to a GET with the password in the address', /not on the approved list/.test(await p.textContent('#gate-err')));
  mode = 'locked'; await p.fill('#gate-pw', 'whatever-password'); await p.click('#gate-btn'); await p.waitForTimeout(600);
  ok('a banned device is told it is locked', /locked out/.test(await p.textContent('#gate-err')));
  ok('the device id survives all of that, so a banned phone stays banned', (await p.evaluate(() => localStorage.getItem('clpps_dev'))) === dev);
  ok('nothing threw', errs.length === 0, errs.join(' | '));
  await b.close(); done();
})();
