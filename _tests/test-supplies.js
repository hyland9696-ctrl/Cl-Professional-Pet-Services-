/* Supplies on the truck: bags, gloves and spray, counted with + and -, red
   when one reaches its buying level; and the lifetime close rate with its
   running monthly total. The script's side is in test-sweepandgo-sync.js. */
const { ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const { ok, done } = reporter();
(async () => {
  const b = await launch();
  const p = await b.newPage({ viewport: { width: 390, height: 900 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: new Date('2026-12-07T18:00:00Z') });
  const L = (id, created, status, extra) => Object.assign({ id, type: 'ENQUIRY', name: 'Lead ' + id, phone: '63637502' + String(id.replace(/\D/g, '')).padStart(2, '0'), zip: '63376', dogs: '1', service: 'weekly', price: '$85/mo', status, crmnotes: '[QA:w] ', created }, extra || {});
  const rows = [
    L('a1', '2026-09-05T15:00:00Z', 'closed'), L('a2', '2026-09-20T15:00:00Z', 'lost'), L('a3', '2026-09-25T15:00:00Z', 'new'), L('a4', '2026-09-28T15:00:00Z', 'cancelled'),   // Sep: 4 leads, 2 closed
    L('a5', '2026-10-10T15:00:00Z', 'lost'), L('a6', '2026-10-12T15:00:00Z', 'lost'),                                                                                        // Oct: 2 leads, 0
    L('a7', '2026-11-20T15:00:00Z', 'closed'), L('a8', '2026-12-02T15:00:00Z', 'new'),                                                                                       // Nov 1/1, Dec 1/0
    L('a9', '2026-06-01T15:00:00Z', 'closed'),                                                                                 // before tracking began: left out
    L('a10', '2026-10-01T15:00:00Z', 'closed', { type: 'SAVED', crmnotes: '[SRC:Sweep&Go import] ' }),                          // brought over from Sweep&Go: left out
    { id: 'cfg1', type: 'CONFIG', name: 'inventory', notes: JSON.stringify({ bags: { n: 1.5, at: '2026-12-06T18:00:00Z', by: 'Jesse' }, gloves: { n: 3.5, at: '2026-11-20T18:00:00Z', by: 'Jesse' } }), status: 'config', created: '2026-12-06T18:00:00Z' },
  ];
  const posts = []; let answer = (body) => ({ ok: true, inventory: null });
  stubNetwork(p, {});
  await p.route('**/script.google.com/**', r => { let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {} if (body.action) posts.push(body);
    return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body.action === 'inventory' ? answer(body) : { ok: true, leads: rows }) }); });
  await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1300);
  const bar = (await p.textContent('#supplyBar')).replace(/\s+/g, ' ');
  ok('on the main screen the supplies are one slim line: what is on hand, and Count to open it', /Bags 1½ · Gloves 3½ · Spray \? · Litter \? · Liners \?\s*Count/.test(bar) && !(await p.$('#supplyCard')) && (await p.$eval('#supplyBar', e => e.getBoundingClientRect().height)) < 60, bar);
  await p.click('#supplyBar'); await p.waitForTimeout(150);
  const card = async () => (await p.textContent('#supplyCard')).replace(/\s+/g, ' ');

  /* ---- supplies ---- */
  ok('the card shows each supply, what is on hand in boxes and half boxes, its buying level, and when it was last counted and by whom', /Trash bags: 1½ boxes/.test(await card()) && /buy at 1 box · counted yesterday by Jesse/.test(await card()) && /Gloves: 3½ boxes/.test(await card()) && /buy at 2 boxes/.test(await card()) && /Spray: not counted/.test(await card()) && /buy at 1 bottle/.test(await card()), await card());
  ok('a count more than a week old says it is worth a recount; nothing is low yet, so no red', /Gloves[^S]*counted 17 days ago by Jesse — worth a recount/.test(await card()) && !/LOW|time to buy/.test(await card()));
  await p.click('.supply-row[data-k="bags"] button[aria-label^="One less"]'); await p.waitForTimeout(150);
  ok('one tap on minus takes half a box off; at 1 box the bags are LOW and the card says time to buy', /Trash bags: 1 box · LOW/.test(await card()) && /time to buy trash bags/.test(await card()) && /border:\s*2px solid/.test(await p.getAttribute('#supplyCard', 'style')) && /Buy trash bags/.test(await p.textContent('#supplyBar')) && /2px solid/.test(await p.getAttribute('#supplyBar', 'style')), await card());
  await p.click('.supply-row[data-k="spray"] button[aria-label^="One more"]'); await p.click('.supply-row[data-k="spray"] button[aria-label^="One more"]'); await p.click('.supply-row[data-k="spray"] button[aria-label^="One more"]');
  await p.clock.runFor(1500); await p.waitForTimeout(300);
  const inv = posts.filter(x => x.action === 'inventory');
  ok('spray counts in whole bottles; three quick taps send one save with the last number, signed, and nothing else', /Spray: 3 bottles/.test(await card()) && inv.filter(x => x.item === 'spray').length === 1 && inv.find(x => x.item === 'spray').n === 3 && inv.find(x => x.item === 'bags').n === 1 && inv.every(x => x.key && Object.keys(x).sort().join() === 'action,dev,devn,item,key,n'), JSON.stringify(inv));
  for (let i = 0; i < 5; i++) await p.click('.supply-row[data-k="bags"] button[aria-label^="One less"]');
  ok('a count never goes below zero', /Trash bags: 0 boxes · LOW/.test(await card()));
  answer = () => ({ ok: false, error: 'bad pin' });
  await p.click('.supply-row[data-k="gloves"] button[aria-label^="One less"]'); await p.clock.runFor(1500); await p.waitForTimeout(300);
  ok('if the script has not been updated yet it says the count is saved on this phone only', /Saved on this phone only/.test(await p.textContent('#toast')));
  ok('the card fits the phone', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  await p.evaluate(() => { applyRole({ name: 'Mike', role: 'tech' }); }); await p.waitForTimeout(300);
  ok('the tech on the truck gets the same card on their own screen, with the buttons', await p.evaluate(() => /Supplies on the truck/.test(document.getElementById('techview').textContent) && document.querySelectorAll('#techview .supply-row button').length === 10 && document.getElementById('supplies').innerHTML === ''));
  await p.evaluate(() => { applyRole({ name: 'Owner', role: 'owner' }); }); await p.waitForTimeout(200);

  /* ---- lifetime close rate ---- */
  const R = await p.evaluate(() => { const m = closeRateMonths().map(r => r.m + ' ' + r.won + '/' + r.n + ' run ' + r.runWon + '/' + r.runN); setInsightsWin('life'); const life = document.getElementById('closerate').textContent.replace(/\s+/g, ' '), tbl = document.getElementById('closemonths').textContent.replace(/\s+/g, ' '), all = document.getElementById('insights').textContent.replace(/\s+/g, ' ');
    setInsightsWin(30); const d30 = document.getElementById('closerate').textContent.replace(/\s+/g, ' '); setInsightsWin(90); return { m, life, tbl, d30, d90: document.getElementById('closerate').textContent.replace(/\s+/g, ' '), heads: (all.match(/\((since Sep 2026|\d+ days)[^)]*\)/g) || []).length, wide: document.documentElement.scrollWidth <= window.innerWidth }; });
  ok('each lead counts in the month it came in, and the running total adds up month on month; leads from before tracking began and customers brought over from Sweep&Go are left out', R.m.join(' | ') === '2026-09 2/4 run 2/4 | 2026-10 0/2 run 2/6 | 2026-11 1/1 run 3/7 | 2026-12 0/1 run 3/8', R.m.join(' | '));
  ok('Lifetime shows the whole stretch since September 2026: 3 of 8, 38%', /38%\s*3 of 8 leads became customers, lifetime \(since Sep 2026\)/.test(R.life), R.life);
  ok('the table lists the months newest first with that month\'s rate and the running one', /Month\s*Leads\s*Closed\s*That month\s*Running total\s*Dec 26\s*1\s*0\s*0%\s*38% \(3 of 8\)\s*Nov 26\s*1\s*1\s*100%\s*43% \(3 of 7\)\s*Oct 26\s*2\s*0\s*0%\s*33% \(2 of 6\)\s*Sep 26\s*4\s*2\s*50%\s*50% \(2 of 4\)/.test(R.tbl), R.tbl);
  ok('30 and 90 days still work, each over its own leads', /50%\s*1 of 2 leads became customers, last 30 days/.test(R.d30) && /29%\s*2 of 7 leads became customers, last 90 days/.test(R.d90), R.d30 + ' | ' + R.d90);
  ok('the table scrolls inside its own box; no page errors', R.wide && errs.length === 0, errs.join('; '));
  await b.close(); done();
})();
