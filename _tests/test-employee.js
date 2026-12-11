/* Jesse's own card.

   Jesse: "Build a employee card of just me Jesse and put it as one of the
   main boxes to click on when you first get on the leads page." The numbers
   are Sweep&Go's visits and route reports, folded per tech by the script. */
const { ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const { ok, done } = reporter();
const k = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10);

// Jesse: 3 stops a day for the last 3 days (10, 12 and 20 minutes; 1, 2 and 3 dogs; $20 each), one skip; the week before, 2 stops. Somebody else has 50.
const v = [], r = {}, a = {};
for (let d = 1; d <= 3; d++){ v.push([k(d), 10, '1', 20], [k(d), 12, '2', 20], [k(d), 20, '3', 20]); r[k(d)] = [30, 120, 45, 75, 3, 60]; a[k(d)] = 180; }
v.push([k(9), 15, '1', 20], [k(9), 0, '1', 20]); r[k(9)] = [20, 90, 30, 60, 2, 40];
const JOBS = { ok: true, days: 30, visits: 11, minutes: 141, timed: 10, skipped: 1, skipReasons: {}, byDogs: {}, byDate: {}, techs: {}, skippedBy: {}, rate: { byPlan: {}, byDogs: {}, byWeekday: {} }, byClient: {}, recent: {},
  byTech: { 'Jesse Duncan': { v, s: [[k(2), 'Gate locked']], r, a, m: { '2026-11': { n: 410, sk: 6, min: 4100, t: 400, rev: 9020, d: 21, med: 9.5, mi: 1210, out: 9000, dr: 3000, act: 9020 }, '2025-03': { n: 120, sk: 2, min: 1500, t: 118, rev: 2400, d: 12, med: 11, mi: 0, out: 0, dr: 0 }, '2024-01': { n: 0, sk: 0, min: 0, t: 0, rev: 0, d: 0, med: 0, mi: 0, out: 0, dr: 0 } } }, 'Other Tech': { v: Array.from({ length: 50 }, () => [k(1), 9, '1', 30]), s: [], r: {} } } };

async function open(b, jobs){
  const p = await b.newPage({ viewport:{ width:430, height:932 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  stubNetwork(p, { leads: [{ id:'L1', type:'ENQUIRY', name:'New Nora', phone:'6363754301', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'new', crmnotes:'', created: new Date().toISOString() }] });
  await p.route('**/script.google.com/**', (route, req) => {
    let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch (e) {}
    if (body.action === 'jobs') return route.fulfill({ contentType:'application/json', body: JSON.stringify(jobs) });
    return route.fallback();
  });
  await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1500);
  return { p, errs };
}
const txt = async (p, sel) => ((await p.$eval(sel, e => e.innerText)) || '').replace(/\s+/g, ' ');

(async () => {
  const b = await launch();
  const { p, errs } = await open(b, JOBS);

  ok('a fifth box sits with the four at the top: Jesse, his stops in the last 7 days', (await p.$$('#stats .stat')).length === 5 && /^9 Jesse · 7 days$/i.test(await txt(p, '#empTile')), await txt(p, '#empTile'));
  ok('the five boxes fit across a phone without the page sliding sideways', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth && [...document.querySelectorAll('#stats .stat')].every(e => e.scrollWidth <= e.clientWidth + 1)));
  ok('the card is shut until it is tapped', !(await p.isVisible('#empPanel')));
  await p.click('#empTile'); await p.waitForTimeout(300);
  let t = await txt(p, '#empPanel');
  ok('a tap opens it right under the boxes', await p.isVisible('#empPanel') && await p.evaluate(() => document.getElementById('empPanel').getBoundingClientRect().top < 320));
  ok('7 days: 9 stops over 3 days, 3 a day, and only his (not the other tech\'s 50)', /9 ▲350% stops done/.test(t) && /3 days worked/.test(t) && /3 stops a day/.test(t), t);
  ok('the median stop is 12 minutes, and by dogs 10, 12 and 20', /12 [▲▼]\d+% minutes a stop|12 minutes a stop/.test(t) && /1 dog 10 min over 3 stops/.test(t) && /2 dogs 12 min over 3 stops/.test(t) && /3\+ dogs 20 min over 3 stops/.test(t), t);
  ok('hours in the yards (2.1) and the real working day, first stop to last (9 hours over the 3 days); Sweep&Go\'s planned hours are not shown', /2\.1 hours in the yards/.test(t) && /9 hours, first stop to last/.test(t) && !/planned route hours/.test(t), t);
  ok('$180 serviced over 9 real hours is $20 an hour; 90 miles is 10 a stop', /\$180/.test(t) && /\$20 an hour first stop to last/.test(t) && /90 planned route distance\* · 10 a stop/.test(t), t);
  ok('the skip and its reason', /Skips: 1 \(10% of visits\)/.test(t) && /Gate locked 1/.test(t), t);
  ok('each day on its own line', (await p.$$eval('#empPanel .er', els => els.filter(e => /stops/.test(e.textContent) && /3 h first to last/.test(e.textContent)).length)) === 3);
  { const rows = await p.$$eval('#empMonths tr', els => els.map(e => e.innerText.replace(/\s+/g, ' ').trim()));
    ok('month by month, newest first, as far back as the history goes; a month with nothing in it is left out', rows.length === 3 && /^Nov 2026 410 21 9\.5 \$9,020 \$60 1,210 6$/.test(rows[1]) && /^Mar 2025 120 12 11 \$2,400 \$96 – 2$/.test(rows[2]) && /2 months on file/.test(t), rows.join(' | '));
    ok('the month table slides inside its own box, the page does not', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); }
  ok('no customer name is anywhere on it', !/Nora/.test(t));
  await p.click('#empPanel .chip:has-text("14 days")'); await p.waitForTimeout(200);
  t = await txt(p, '#empPanel');
  ok('14 days takes in the earlier day: 11 stops over 4 days; the untimed stop counts as a stop but not toward minutes', /11 stops done/.test(t) && /4 days worked/.test(t) && /1 dog 10 min over 4 stops/.test(t), t);
  await p.evaluate(() => render()); await p.waitForTimeout(200);
  ok('a redraw of the page leaves the card open', await p.isVisible('#empPanel') && /11 stops done/.test(await txt(p, '#empPanel')));
  await p.click('#empPanel button:has-text("Close")'); await p.waitForTimeout(200);
  ok('Close shuts it', !(await p.isVisible('#empPanel')));
  ok('nothing threw', errs.length === 0, errs.join(' | '));
  await p.screenshot({ path: process.env.SHOT || '/dev/null' }).catch(() => {});
  await p.close();

  // a script that has not been updated yet sends no per-tech figures
  const old = Object.assign({}, JOBS); delete old.byTech;
  const { p: q } = await open(b, old);
  ok('before the new script is pasted the box shows a dash, not a wrong number', /^– Jesse/i.test(await txt(q, '#empTile')));
  await q.click('#empTile'); await q.waitForTimeout(300);
  ok('and the card says what it is waiting for', /newest Code\.gs is pasted/.test(await txt(q, '#empPanel')));
  await q.close();

  const { p: z } = await open(b, Object.assign({}, JOBS, { byTech: { 'Other Tech': JOBS.byTech['Other Tech'] } }));
  await z.click('#empTile'); await z.waitForTimeout(300);
  ok('if Sweep&Go has him under another name the card says which names it does have', /no visits under the name Jesse/.test(await txt(z, '#empPanel')) && /Other Tech/.test(await txt(z, '#empPanel')));
  await z.close();

  await b.close();
  done();
})();
