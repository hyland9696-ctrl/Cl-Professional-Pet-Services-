/* Customer review: who is hard to collect from, who costs a long drive, who
   pays well under today's price; Let go / Raise price saved on the card. */
const { ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const { ok, done } = reporter();
(async () => {
  const b = await launch();
  const p = await b.newPage({ viewport:{ width:430, height:932 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const L = o => Object.assign({ type:'ACTIVATE', status:'closed', service:'weekly', dogs:'1', crmnotes:'[CD:2026-01-01] [DAY:tue] [QA:a] ', created:'2026-01-01T12:00:00Z' }, o);
  const rows = [
    L({ id:'C1', name:'Owing Olive', zip:'63376', price:'$85/mo' }),
    L({ id:'C2', name:'Cheap Carl', zip:'63376', price:'$40/mo' }),
    L({ id:'C3', name:'Fine Fran', zip:'63376', price:'$85/mo' }),
    L({ id:'C4', name:'Gone Gus', zip:'63376', price:'$85/mo', status:'cancelled' }),
  ];
  const posts = [];
  stubNetwork(p, {});
  await p.route('**/script.google.com/**', r => { let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    if (body.action === 'update'){ posts.push(body); return r.fulfill({ contentType:'application/json', body:'{"ok":true}' }); }
    if (body.action === 'billing') return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, months:{}, unpaid:[ { name:'Owing Olive', owed: 255, oldest:'2026-08-01', statuses:{ failed: 3 } }, { name:'Gone Gus', owed: 90, oldest:'2026-05-01' } ], declining:[ { name:'Owing Olive', when:'2026-12-05', amount: 85 } ] }) });
    return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, leads: rows, me:{ role:'owner', name:'Owner' } }) }); });
  await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1200);
  ok('the owner has a Customer review button', await p.isVisible('#crBtn'));
  await p.click('#crBtn'); await p.waitForTimeout(800);
  const t = (await p.$eval('#crPanel', e => e.innerText)).replace(/\s+/g, ' ');
  ok('hard to collect from: the active customer who owes and whose card is failing, with the amount, since when and the failed charges', /Hard to collect from \(1\)/.test(t) && /Owing Olive .* \$255 owed since Aug 1 · card declining since Dec 5 · 3 failed charges/.test(t), t.slice(0, 400));
  ok('paying well under today\'s price: the $40 customer, with today\'s price and the gap', /Paying well under today’s price \(1\)/.test(t) && /Cheap Carl .* pays \$40\/mo · today’s price \$85\/mo · \$45\/mo under/.test(t), t);
  ok('a customer who is fine, and a former customer, are on neither list; what former customers owe is noted apart', !/Fine Fran/.test(t) && !/Gone Gus [A-Z]/.test(t) && /1 former customers still owe \$90/.test(t));
  await p.check('#cr-C1 .cr-drop'); await p.waitForTimeout(300);
  ok('ticking Let go saves it on the card, dated', posts.length === 1 && /\[CR:drop~\d{4}-\d\d-\d\d\]/.test(posts[0].notes) && /Marked so far: 1 to let go \(Owing Olive\)/.test(await p.textContent('#cr-tally')));
  await p.check('#cr-C1 .cr-raise'); await p.waitForTimeout(300);
  ok('ticking Raise price instead replaces it: one choice per customer', /\[CR:raise~/.test(posts[1].notes) && !/drop/.test(posts[1].notes) && !(await p.isChecked('#cr-C1 .cr-drop')) && /0 to let go · 1 to raise \(Owing Olive\)/.test(await p.textContent('#cr-tally')));
  await p.uncheck('#cr-C1 .cr-raise'); await p.waitForTimeout(300);
  ok('and unticking clears it', !/\[CR:/.test(posts[2].notes) && /0 to let go · 0 to raise/.test(await p.textContent('#cr-tally')));
  ok('nothing threw', errs.length === 0, errs.join(' | '));
  await b.close(); done();
})();
