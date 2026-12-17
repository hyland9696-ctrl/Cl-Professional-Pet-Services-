/* Jesse's new-customer bonus: a monthly tally of new customers (recurring and
   one-time), quarter totals at Corey's rate, paid quarters frozen, late
   counters carried into the next quarter, an export and a picture. */
const { ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const { ok, done } = reporter();
const fs = require('fs');
(async () => {
  const b = await launch();
  const p = await b.newPage({ viewport:{ width:430, height:932 }, acceptDownloads: true });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);
  const L = o => Object.assign({ type:'ACTIVATE', status:'closed', service:'weekly', dogs:'1', zip:'63376', price:'$85/mo', created:'2026-01-01T12:00:00Z' }, o);
  const rows = [
    L({ id:'B1', name:'Anna Able', crmnotes:'[CD:2026-01-10] [SGID:1] ' }),
    L({ id:'B2', name:'Ben Bright', service:'one-time', price:'$95', status:'cancelled', crmnotes:'[SD:2026-02-03] [SGID:2] ' }),
    L({ id:'B3', name:'Cara Cole', status:'cancelled', crmnotes:'[CD:2026-02-01] [CX:2026-02-15] [SGID:3] ' }),
    L({ id:'B4', name:'Dan Drew', crmnotes:'[CD:2026-03-05] ' }),
    L({ id:'B5', name:'Eve East', crmnotes:'[CD:2026-03-02] [SGID:5] ' }),
    L({ id:'B5old', name:'Eve East', status:'cancelled', crmnotes:'[CD:2025-05-01] [CX:2025-09-01] [SGID:5] ' }),
    L({ id:'B6', name:'Fay Fern', crmnotes:'[CD:' + day(5) + '] [SGID:6] ' }),
    L({ id:'B7', name:'Gil Gray', crmnotes:'[CD:2026-01-20] [SGID:7] ' }),
    L({ id:'B8', name:'Hal Hart', status:'called', service:'one-time', crmnotes:'[SD:2026-02-10] ' }),
  ];
  const paid = { 'anna able':'2026-01-15', 'ben bright':'2026-02-03', 'eve east':'2026-03-10', 'fay fern': day(4), 'dan drew':'2026-03-06' };
  let role = 'owner'; const posts = [];
  stubNetwork(p, {});
  await p.route('**/script.google.com/**', r => { let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    if (body.action === 'update' || body.action === 'lead'){ posts.push(body); return r.fulfill({ contentType:'application/json', body:'{"ok":true}' }); }
    if (body.action === 'billing') return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, months:{ '2026-01':{} }, unpaid:[], declining:[], last:{}, paid }) });
    if (body.action === 'jobs') return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true }) });
    return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, leads: rows, me:{ role, name: role === 'owner' ? 'Owner' : 'Jesse' } }) }); });
  await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1200);
  await p.evaluate(() => { localStorage.removeItem('clpps_billing'); loadBilling(true); }); await p.waitForTimeout(500);
  await p.click('#empTile'); await p.waitForTimeout(500);
  await p.evaluate(() => bonusYearSet(2026)); await p.waitForTimeout(200);
  ok('Jesse\'s card has the new-customers & bonus section', await p.isVisible('#bonusBox') && /New customers & bonus/.test(await p.textContent('#bonusBox')));
  const st = await p.evaluate(() => { const o = {}; bonusRows().forEach(r => { o[r.l.id] = r.ok ? 'ok' : (r.why || r.wait); }); return o; });
  ok('a recurring customer past 30 days who has paid counts; so does a one-time job on its visit date', st.B1 === 'ok' && st.B2 === 'ok', JSON.stringify(st));
  ok('one who left inside 30 days does not', /left after 14 days/.test(st.B3), st.B3);
  ok('one not in Sweep&Go waits', /not in Sweep&Go/.test(st.B4), st.B4);
  ok('a former customer coming back is a win-back, not new', /win-back/.test(st.B5) && !('B5old' in st), JSON.stringify(st));
  ok('a new recurring customer waits for 30 days', /counts on .* \(30 days\)/.test(st.B6), st.B6);
  ok('no payment yet: waits', /no payment/.test(st.B7), st.B7);
  ok('a lead that never became a customer is not there', !('B8' in st));
  const jan = await p.$eval('#bn-months tr[data-m="2026-01"]', e => e.innerText.replace(/\s+/g, ' '));
  ok('the month row shows recurring, one-time, count and waiting', /Jan 2 0 1 1/.test(jan), jan);
  await p.fill('#bn-rate', '25'); await p.click('#bonusBox button:has-text("Save")'); await p.waitForTimeout(300);
  const cfg = posts.filter(x => x.lead && x.lead.type === 'CONFIG');
  ok('the owner sets the bonus per customer, saved as a setting', cfg.length === 1 && cfg[0].lead.name === 'bonus_rate' && cfg[0].lead.notes === '25');
  const q1 = await p.$eval('.bn-q[data-q="2026-Q1"]', e => e.innerText.replace(/\s+/g, ' '));
  ok('the quarter: count × rate = what is owed', /Q1 · 2 customers × \$25 = \$50/.test(q1), q1);
  await p.click('.bn-q[data-q="2026-Q1"] >> text=Mark Q1 paid'); await p.waitForTimeout(150);
  ok('marking paid asks for a second tap first', posts.filter(x => x.lead && /bonus_paid/.test(x.lead.name)).length === 0 && /Tap again: paid \$50/.test(await p.textContent('#bn-pay-2026-Q1')));
  await p.click('#bn-pay-2026-Q1'); await p.waitForTimeout(300);
  const pp = posts.filter(x => x.lead && x.lead.name === 'bonus_paid_2026-Q1')[0], rec = pp && JSON.parse(pp.lead.notes);
  ok('a paid quarter saves its list, rate and amount', rec && rec.amt === 50 && rec.rate === 25 && rec.ids.sort().join() === 'B1,B2', pp && pp.lead.notes);
  ok('and shows as paid', /Paid \$50 on/.test(await p.$eval('.bn-q[data-q="2026-Q1"]', e => e.innerText)));
  // Gil pays after Q1 was paid: he is added to Q2, Q1 stays as paid
  await p.evaluate(() => { billing.paid['gil gray'] = '2026-04-02'; renderBonus(); });
  const q1b = await p.$eval('.bn-q[data-q="2026-Q1"]', e => e.innerText.replace(/\s+/g, ' ')), q2 = await p.$eval('.bn-q[data-q="2026-Q2"]', e => e.innerText.replace(/\s+/g, ' '));
  ok('someone from a paid quarter who counts late goes on the next quarter; the paid one does not change', /Paid \$50/.test(q1b) && /Q2 · 1 customer \(0 \+ 1 late\) × \$25 = \$25/.test(q2) && /Gil Gray/.test(q2), q2);
  const [dl] = await Promise.all([p.waitForEvent('download'), p.click('.bn-q[data-q="2026-Q1"] >> text=Export Q1')]);
  const csv = fs.readFileSync(await dl.path(), 'utf8');
  ok('the export: one line per customer and the total', dl.suggestedFilename() === 'jesse-bonus-2026-Q1.csv' && /Anna Able,weekly,2026-01-10,yes/.test(csv) && /Ben Bright,one-time,2026-02-03,yes/.test(csv) && /Total,,2 new customers,,,,paid \d{4}-\d\d-\d\d,50/.test(csv), csv);
  await p.click('.bn-q[data-q="2026-Q1"] >> text=Picture'); await p.waitForTimeout(300);
  const pic = await p.evaluate(() => { const i = document.getElementById('bn-img'); return i ? { src: i.src.slice(0, 22), w: i.naturalWidth } : null; });
  ok('and a picture to text Corey', pic && pic.src === 'data:image/png;base64,' && pic.w === 1080 && await p.isVisible('a[download="jesse-bonus-2026-Q1.png"]'), JSON.stringify(pic));
  await p.evaluate(() => bonusMonth('2026-02'));
  ok('tapping a month lists the names', /Ben Bright/.test(await p.textContent('#bonusBox')) && /Cara Cole/.test(await p.textContent('#bonusBox')));
  // Jesse's own login: sees it all, cannot set the rate, mark paid or move dates
  role = 'office'; await p.reload(); await p.waitForTimeout(1200);
  await p.evaluate(() => { loadBilling(true); }); await p.waitForTimeout(400);
  await p.click('#empTile'); await p.waitForTimeout(400); await p.evaluate(() => { bonusYearSet(2026); bonusMonth('2026-01'); });
  const t2 = await p.textContent('#bonusBox');
  ok('without the owner login: no rate box, no Mark paid, no date fixing', !(await p.$('#bn-rate')) && !/Mark Q\d paid/.test(t2) && !/fix date/.test(t2) && /Export Q1/.test(t2));
  ok('nothing threw', errs.length === 0, errs.join(' | '));
  await b.close(); done();
})();
