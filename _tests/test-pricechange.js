/* A Sweep&Go subscription replaced at another price (28 Dec 2026). Moving a
   customer closed their subscription and opened one at Sweep&Go's standard
   price: $82 became $55 for eleven people, found by hand four days later.
   The sync now writes it on the card and the tracker puts a drop on To do. */
const { ROOT, ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const fs = require('fs'), path = require('path');
const { ok, done } = reporter();
const gs = fs.readFileSync(path.join(ROOT, 'hq-8k3v51', 'apps-script.gs'), 'utf8');
const f = new Function(gs + '\nreturn sgPriceChange_;')(), T = '2026-12-28';
const keri = [{ a:false, s:'2026-10-20', e:'2026-12-24', m:82 }, { a:false, s:'2026-10-20', e:'2026-10-20', m:55 }, { a:true, s:'2026-12-24', e:'', m:55 }];
ok('a subscription replaced at a lower price is written as was>now@date, ignoring the same-day placeholder', f(keri, T) === '82>55@2026-12-24');
ok('a higher price is written too', f([{ a:false, s:'2025-05-01', e:'2026-12-24', m:82.34 }, { a:true, s:'2026-12-24', e:'', m:91 }], T) === '82>91@2026-12-24');
ok('the same price, no earlier subscription, and a customer coming back months later are not flagged', f([{ a:false, s:'2026-10-01', e:'2026-12-24', m:65 }, { a:true, s:'2026-12-24', e:'', m:65 }], T) === '' && f([{ a:true, s:'2026-12-20', e:'', m:85 }], T) === '' && f([{ a:false, s:'2026-01-01', e:'2026-03-01', m:85 }, { a:true, s:'2026-12-24', e:'', m:55 }], T) === '' && f(null, T) === '');
ok('and it stops being said 60 days after the change', f(keri, '2027-03-15') === '');
ok('the sync writes it on the card with the other Sweep&Go markers', /PC: sgPriceChange_\(sub && sub\.hist\)/.test(gs) && /\(b\.hist = b\.hist \|\| \[\]\)\.push\(/.test(gs));
ok('a live subscription makes a customer active whatever the client record says, and an old inactive record cannot cancel a card the live record already spoke for', /\|\| !!\(sub && sub\.active\);/.test(gs) && /if \(active\) liveCard\[id\] = 1; else if \(liveCard\[id\]\) \{[^}]*return; \}/.test(gs));
ok('a finished visit no longer sets off a full sync every ten minutes: once an hour for client changes, every four hours otherwise, and never while Sweep&Go says to wait', !/sg_sync_soon/.test(gs) && /cache\.put\('sg_sync_hour', '1', 3600\); cache\.put\('sg_sync_slow', '1', 14400\)/.test(gs) && /!cache\.get\('sg_wait_until'\)/.test(gs));
ok('a long wait asked for by Sweep&Go is remembered, so later calls do not spend themselves asking again', /put\('sg_wait_until', String\(Date\.now\(\) \+ after \* 1000\)/.test(gs) && /if \(hold0 > Date\.now\(\)\) throw/.test(gs));
ok('the owner can ask for a wider look at recent subscriptions, and for every live one', /parseInt\(body && body\.days, 10\) \|\| 4/.test(gs) && /live: live/.test(gs));

(async () => {
  const b = await launch();
  const p = await b.newPage({ viewport:{ width:430, height:932 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const L = o => Object.assign({ type:'ACTIVATE', status:'closed', service:'weekly', dogs:'2', zip:'63376', created:'2026-10-20T12:00:00Z' }, o);
  const rows = [
    L({ id:'D1', name:'Dropped Dee', price:'$55/mo', crmnotes:'[CD:2026-10-20] [PC:82>55@2026-12-24] ' }),
    L({ id:'U1', name:'Upped Uma', price:'$91/mo', crmnotes:'[CD:2025-05-01] [PC:82>91@2026-12-24] ' }),
    L({ id:'A1', name:'Accepted Al', price:'$65/mo', crmnotes:'[CD:2026-11-30] [PC:67>65@2026-12-24] [PCX:67>65@2026-12-24] ' }),
    L({ id:'S1', name:'Steady Sam', price:'$85/mo', crmnotes:'[CD:2026-01-01] ' }),
  ];
  const ups = []; stubNetwork(p, {});
  await p.route('**/script.google.com/**', r => { let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    if (body.action === 'update'){ ups.push(body); return r.fulfill({ contentType:'application/json', body:'{"ok":true}' }); }
    return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, leads: rows, me:{ role:'owner', name:'Owner' } }) }); });
  await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1300);
  const td = await p.evaluate(() => { const o = {}; ['D1', 'U1', 'A1', 'S1'].forEach(id => { const l = leadById(id); o[id] = { todo: isTodo(l), step: (nextStep(l, fuParse(l.crmnotes)) || {}).t || '' }; }); return o; });
  ok('a customer Sweep&Go started billing less is on the To-do list, with from what to what', td.D1.todo === true && /Sweep&Go price dropped \$82 → \$55: fix it there/.test(td.D1.step), JSON.stringify(td.D1));
  ok('a price that went up, one already accepted, and an unchanged customer are not', !td.U1.todo && !td.A1.todo && !td.S1.todo, JSON.stringify(td));
  ok('the drops are listed biggest first', await p.evaluate(() => { const d = priceDropList(); return d.length === 1 && d[0].l.id === 'D1' && d[0].c.diff === 27; }));
  const dee = (await p.textContent('#card-D1 .pc-row')).replace(/\s+/g, ' '), uma = (await p.textContent('#card-U1 .pc-row')).replace(/\s+/g, ' ');
  ok('the card says it in full: replaced on the date, from $82 to $55, and what to do', /Sweep&Go is billing less: their subscription was replaced on Dec 24 and went from \$82 to \$55 a month \(−\$27\)/.test(dee) && /Put their price back in Sweep&Go and this clears on the next sync/.test(dee), dee);
  ok('a higher price is shown as a check, in amber, and the accepted one shows nothing', /Sweep&Go is billing more/.test(uma) && /went from \$82 to \$91/.test(uma) && !(await p.$('#card-A1 .pc-row')) && !(await p.$('#card-S1 .pc-row')));
  await p.click('#card-D1 .pc-ok'); await p.waitForTimeout(300);
  ok('"The new price is right" saves that on the card and clears the flag', ups.length === 1 && ups[0].id === 'D1' && /\[PC:82>55@2026-12-24\]/.test(ups[0].notes) && /\[PCX:82>55@2026-12-24\]/.test(ups[0].notes) && !(await p.$('#card-D1 .pc-row')) && await p.evaluate(() => priceDropList().length === 0));
  ok('a later change at a different price flags again', await p.evaluate(() => { const l = leadById('D1'), m = fuParse(l.crmnotes); m.pc = '55>40@2027-01-10'; l.crmnotes = fuCompose(m); return !!priceChange(l) && priceChange(l).drop; }));
  ok('nothing threw', errs.length === 0, errs.join(' | '));
  await b.close(); done();
})();
