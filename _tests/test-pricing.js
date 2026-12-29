/* The prices themselves.

   This is the one that matters most: every other mistake on this site
   annoys somebody, a wrong number here charges a customer something
   nobody agreed to, or quietly undercuts the business on every job in a
   postcode. So the whole table is written out in full below rather than
   recomputed from the same formula the code uses - a test that repeats
   the code's arithmetic only proves the arithmetic is consistent with
   itself, not that it is right.

   These numbers were confirmed against the printed price sheet. If a
   change to pricing.js makes one of them fail, that is the test doing
   its job: either the change is wrong, or the sheet and this table need
   updating deliberately, in the same commit, with Corey's say-so. */
const { loadSiteScript, reporter } = require('./lib');
const fs = require('fs');
const path = require('path');
const { ok, done } = reporter();

// pricing.js declares globals rather than exporting, so run it and grab them
const sandbox = { window: {} };
sandbox.global = sandbox;
new Function('window', fs.readFileSync(path.join(__dirname, '..', 'pricing.js'), 'utf8') +
  ';this.out = { P: CLPPS_PRICING, quote: clppsQuote, tier: clppsZipTier,' +
  ' onetime: clppsOnetime, inArea: clppsInArea };').call(sandbox, sandbox.window);
const { P, quote, tier, onetime, inArea } = sandbox.out;

/* A Missouri ZIP for each tier. Missouri deliberately: Illinois no longer
   gets a table price at all, so an Illinois ZIP as a stand-in would make
   every cell in its tier read blank. */
/* Two price levels only since 29 Dec 2026: Value and Core are gone. */
const REP = { Standard: '63376', Premium: '63017' };
const isIL = z => (P.manualPrefixes || []).indexOf(String(z).slice(0, 3)) >= 0;

Object.keys(REP).forEach(t => {
  ok('the ' + t + ' stand-in ZIP is Missouri and on that tier',
     P.zips[REP[t]] === t && !isIL(REP[t]), REP[t] + ' = ' + P.zips[REP[t]]);
});

/* ---- every recurring price, $/month, 1 to 4 dogs ---- */
const TABLE = {
  // every other week: base x tier x 0.82, no floor (the 2-8 Sep 2026 rule, back on 9 Nov 2026)
  Standard: { weekly: [85, 91, 97, 103],   biweekly: [70, 75, 80, 84],   twiceweekly: [153, 164, 175, 185] },
  Premium:  { weekly: [94, 100, 107, 113], biweekly: [77, 82, 87, 93],   twiceweekly: [169, 180, 193, 203] },
};
const PLAN = { weekly: 'weekly', biweekly: 'every other week', twiceweekly: 'twice a week' };
let cells = 0, bad = 0;
Object.keys(TABLE).forEach(t => {
  Object.keys(TABLE[t]).forEach(freq => {
    TABLE[t][freq].forEach((want, i) => {
      cells++;
      const got = quote({ zip: REP[t], dogs: i + 1, freq: freq }).service;
      if (got !== want) { bad++; console.log('  ' + t + ' ' + PLAN[freq] + ' ' + (i+1) +
        ' dog: expected $' + want + ', engine says $' + got); }
    });
  });
});
ok('all ' + cells + ' recurring prices are what the price sheet says', bad === 0 && cells === 24);

/* ---- the rules those numbers are built from ---- */
ok('the Standard weekly base is untouched',
   [1,2,3,4].map(d => P.base[d]).join() === '85,91,97,103', JSON.stringify(P.base));
ok('two price levels only: Standard x1.00 and Premium x1.10 (Jesse, 29 Dec 2026)',
   Object.keys(P.tiers).sort().join() === 'Premium,Standard' && P.tiers.Standard === 1.00 && P.tiers.Premium === 1.10, JSON.stringify(P.tiers));
ok('no ZIP is left on Value or Core, and every ZIP that was is Standard', Object.keys(P.zips).every(z => P.zips[z] === 'Standard' || P.zips[z] === 'Premium') && ['63031','63033','63010','62002','63357','63019','63343'].every(z => P.zips[z] === 'Standard'));
ok('the old Value and Core areas quote the Standard price: weekly $85, every other week $70 for one dog', quote({zip:'63031',dogs:1,freq:'weekly'}).service === 85 && quote({zip:'63010',dogs:1,freq:'weekly'}).service === 85 && quote({zip:'63031',dogs:1,freq:'biweekly'}).service === 70);
ok('every other week is base x tier x 0.82, rounded, every tier, every dog count (the 2-8 Sep rule, back 9 Nov)',
   Object.keys(REP).every(t => [1,2,3,4].every(d =>
     quote({zip:REP[t],dogs:d,freq:'biweekly'}).service ===
     Math.round(P.base[d] * P.tiers[t] * P.eowFactor + 1e-9))));
ok('the Standard every-other-week prices are the Sep 2-8 ones: $70, $75, $80, $84',
   [1,2,3,4].map(d => quote({zip:REP.Standard,dogs:d,freq:'biweekly'}).service).join() === '70,75,80,84',
   [1,2,3,4].map(d => quote({zip:REP.Standard,dogs:d,freq:'biweekly'}).service).join());
ok('every other week is under weekly again, every tier, every dog count',
   Object.keys(REP).every(t => [1,2,3,4].every(d =>
     quote({zip:REP[t],dogs:d,freq:'biweekly'}).service < quote({zip:REP[t],dogs:d,freq:'weekly'}).service)));
ok('weekly and twice a week never go below the floor of $' + P.minRecurring + '; every other week is exempt (Standard, 1 dog: $70)',
   Object.keys(REP).every(t => ['weekly','twiceweekly'].every(f =>
     [1,2,3,4].every(d => quote({zip:REP[t],dogs:d,freq:f}).service >= P.minRecurring))) &&
   quote({zip:REP.Standard,dogs:1,freq:'biweekly'}).service === 70);
ok('the change is in the price log, dated', P.changes.some(c => c.date === '2026-11-09' && /0\.82/.test(c.what)));

/* ---- one-time cleanups: flat, by time, no tier ---- */
const MINS = [30, 45, 60, 75, 90, 105, 120, 150, 180];
const ONE  = MINS.map(m => P.onetime + Math.ceil((m - 30) / 15) * 20);   // the start moved to $100 on 28 Dec 2026; the $20 steps did not
ok('the one-time ladder: the starting price for 30 minutes, then $20 for each extra 15',
   MINS.map(m => onetime(m).price).join() === ONE.join(),
   MINS.map(m => onetime(m).price).join());
ok('a one-time job ignores the ZIP tier entirely',
   Object.keys(REP).every(t => quote({ zip: REP[t], freq: 'onetime' }).service === P.onetime));
{ // one-time cleanups start at $100 from Monday 28 Dec 2026; commercial station service
  const src = fs.readFileSync(path.join(__dirname, '..', 'pricing.js'), 'utf8');
  const at = d => new Function('CLPPS_TODAY', src + ';return { P: CLPPS_PRICING, one: clppsOnetime, q: clppsQuote, st: clppsStations };')(d);
  const sun = at('2026-12-27'), mon = at('2026-12-28'), later = at('2027-06-01');
  ok('through Sunday 27 Dec a one-time cleanup still starts at $75', sun.P.onetime === 75 && sun.one(30).price === 75 && sun.one(45).price === 95);
  ok('from Monday 28 Dec it starts at $100, with the same $20 for each extra 15 minutes, and stays there', mon.P.onetime === 100 && mon.one(30).price === 100 && mon.one(45).price === 120 && mon.one(60).price === 140 && later.P.onetime === 100 && /^\$100 one-time cleanup \(up to 30 minutes on site\)/.test(mon.q({ zip: '63376', freq: 'onetime' }).agree));
  ok('recurring prices do not move with it', mon.q({ zip: '63376', dogs: 1, freq: 'weekly' }).total === 85 && sun.q({ zip: '63376', dogs: 1, freq: 'weekly' }).total === 85);
  const st = mon.st;
  ok('station service: $20 a station every other week, $12 weekly, per visit', st({ stations: 5, freq: 'biweekly' }).perVisit === 100 && st({ stations: 5, freq: 'weekly' }).perVisit === 60 && st({ stations: 10, freq: 'weekly' }).perVisit === 120);
  ok('a small property pays the $60 visit minimum', st({ stations: 2, freq: 'biweekly' }).perVisit === 60 && st({ stations: 2, freq: 'biweekly' }).minimum === true && st({ stations: 3, freq: 'weekly' }).perVisit === 60 && st({ stations: 3, freq: 'biweekly' }).minimum === false);
  ok('the month is the visit times 4.33 or 2.17, and bags are their own line at $8 a roll', st({ stations: 10, freq: 'biweekly' }).service === 434 && st({ stations: 6, freq: 'weekly', rolls: 2 }).service === 312 && st({ stations: 6, freq: 'weekly', rolls: 2 }).bags === 16 && st({ stations: 6, freq: 'weekly', rolls: 2 }).monthly === 328 && st({ stations: 0 }) === null);
}
ok('part blocks round up - 35 minutes bills as 45', onetime(35).price === onetime(45).price);

/* ---- add-ons ---- */
ok('deodorize is still $' + P.deodorize + ' a treatment', P.deodorize === 15);
ok('the initial clean is $' + P.initialClean + ' and charged again: the waiver promotion is off',
   P.initialClean === 40 && P.waiveInitialClean === false);

/* ---- what gets no automatic price, and why ---- */
ok('5 or more dogs is priced by hand',
   quote({ zip: '63376', dogs: 5, freq: 'weekly' }).manual === true);
ok('the retired monthly plan never guesses a number',
   quote({ zip: '63376', dogs: 1, freq: 'monthly' }).manual === true);
/* Illinois was hand-priced from Sep to Oct 2026; it prices off the table
   now, and the hand-quote path is kept for the day it is wanted again. */
ok('no ZIP prefix is hand-priced at the moment', (P.manualPrefixes || []).length === 0, JSON.stringify(P.manualPrefixes));
[['62234', 'Standard', 85], ['62025', 'Premium', 94], ['62002', 'Standard', 85], ['62220', 'Standard', 85], ['62298', 'Standard', 85], ['62281', 'Premium', 94]].forEach(([z, tier, price]) => {
  const r = quote({ zip: z, dogs: 1, freq: 'weekly' });
  ok(z + ' (Illinois) is ' + tier + ' and prices at $' + price, r.manual === false && r.tier === tier && r.service === price, JSON.stringify([r.tier, r.service]));
  ok(z + ' is inside the service area', inArea(z) === true);
});
ok('the hand-quote path still works when a prefix is listed', (() => {
  const saved = P.manualPrefixes; P.manualPrefixes = ['622'];
  const r = quote({ zip: '62234', dogs: 1, freq: 'weekly' }); P.manualPrefixes = saved;
  return r.manual === true && r.reason === 'illinois';
})());
/* every county we get leads from is placed, not falling through to Value by accident */
const MUST = ['63012','63052','63019','63070','63050','63020','63025','63088','63123','63042','63074','63135','63139','63109','63104',
              '63348','63365','63332','63341','63362','63389','63343','63390','63357',
              '62281','62097','62067','62024','62018','62243','62258','62260','62221','62208','62226','62232','62239','62206','62298','62295','62236'];
ok('every ZIP in the new counties is placed on purpose', MUST.every(z => P.zips[z]), MUST.filter(z => !P.zips[z]).join(' '));
ok('the far-out St. Charles towns are Premium for the drive', ['63348','63385','63304'].every(z => P.zips[z] === 'Premium'));
ok('Lincoln County and rural Warren are all Standard now', ['63379','63362','63389','63369','63343','63347','63349','63377','63357'].every(z => P.zips[z] === 'Standard'));

/* ---- ZIP decisions that were made deliberately and must not drift ----
   Each of these breaks the pattern around it for a recorded reason. The
   comment in pricing.js says why; this makes sure nobody "tidies" one
   away without meaning to. */
[['63005', 'Premium', 'a Franklin County ZIP, but it is Chesterfield/Wildwood at $198k'],
 ['63304', 'Premium', 'furthest-out territory - Premium pays for the drive, not the postcode'],
 ['63385', 'Premium', 'same reason'],
 ['63379', 'Standard', 'Troy - Lincoln County went onto the income data in Oct 2026 ($86,844)'],
 ['63141', 'Premium', 'Creve Coeur, $133k'],
 ['63146', 'Standard', 'Creve Coeur west, $84k - NOT the same place as 63141'],
 ['63127', 'Premium', 'Sunset Hills - just under the income line, priced up on purpose'],
 ['63069', 'Standard', 'Franklin County: was Value until the two-level change'],
 ['63084', 'Standard', 'Franklin County'],
 ['63090', 'Standard', 'Franklin County'],
].forEach(([z, t, why]) => ok(z + ' is still ' + t + ' (' + why + ')', tier(z) === t, tier(z)));

ok('an unlisted ZIP is Premium until it is placed (Jesse, 29 Dec 2026)',
   tier('63999') === 'Premium' && quote({zip:'63999',dogs:1,freq:'weekly'}).service === 94, tier('63999'));
ok('a ZIP outside our route prefixes is out of area', inArea('33101') === false);

/* The Terms must say what the quote charges. The waiver ended 2026-11-19 and
   the Terms went on saying "currently waived" for a week. */
{
  const home = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const tos = (home.match(/<strong>2\. Quotes &amp; pricing\.<\/strong>[^]*?<\/p>/) || [''])[0];
  ok('the Terms match the price list: while the waiver is off they say the $40 initial clean is charged, and waived only where the quote says so', P.waiveInitialClean === false && /charged a one-time \$40 initial clean on the first invoice\./.test(tos) && /waived only where your quote says so/.test(tos) && !/currently waived/.test(tos), tos.slice(0, 500));
}
/* The office's printable price sheet (brand/pricing.html) is rebuilt from the
   price list by tools/pricing-sheet.py. It once sat for weeks showing the old
   every-other-week prices and a ZIP in the wrong tier. */
{
  const sheet = fs.readFileSync(path.join(__dirname, '..', 'brand', 'pricing.html'), 'utf8');
  const rep = {}; Object.keys(P.zips).forEach(z => { if (!rep[P.zips[z]]) rep[P.zips[z]] = z; });
  const bad = [];
  for (const tier of Object.keys(P.tiers)){
    const tbl = (sheet.match(new RegExp('<h3 style="font-size:15px;margin:16px 0 5px;">' + tier + ' <span class="mult">[^]*?</table>')) || [''])[0];
    for (const [label, freq] of [['Twice a week', 'twiceweekly'], ['Weekly', 'weekly'], ['Every other week', 'biweekly']]){
      const row = (tbl.match(new RegExp('<th scope="row">' + label + '</th>(.*?)</tr>')) || ['', ''])[1], got = (row.match(/\$(\d+)/g) || []).join(' ');
      const want = [1, 2, 3, 4].map(d => '$' + quote({ zip: rep[tier], dogs: d, freq, deo: 'none' }).total).join(' ');
      if (got !== want) bad.push(tier + ' ' + label + ': sheet ' + got + ', price list ' + want);
    }
    const blk = (sheet.match(new RegExp('<h3>' + tier + ' <span class="mult">[^]*?(?=<div class="tierhead|<div class="note|$)')) || [''])[0];
    const inSheet = (blk.match(/<span class="zip">(\d{5})<\/span>/g) || []).map(s => s.replace(/\D/g, '')).sort().join(), inList = Object.keys(P.zips).filter(z => P.zips[z] === tier).sort().join();
    if (inSheet !== inList) bad.push(tier + ' ZIP list differs');
  }
  ok('the office price sheet shows the same prices and the same ZIP tiers as the price list (run tools/pricing-sheet.py after a change)', bad.length === 0, bad.join(' | '));
  ok('Crystal City is Standard', tier('63019') === 'Standard' && quote({ zip: '63019', dogs: 3, freq: 'weekly', deo: 'none' }).total === 97);
}
/* Every ZIP we price can be placed on the tracker's route map. Dittmer had a
   price and no map point, so its card showed no best day at all. */
{
  const hq = fs.readFileSync(path.join(__dirname, '..', 'hq-8k3v51', 'index.html'), 'utf8');
  const i = hq.indexOf('var ZIP_PTS = {'), j = hq.indexOf('\n};', i), pts = new Function('return ' + hq.slice(i + 14, j + 2))();
  const missing = Object.keys(P.zips).filter(z => !pts[z]);
  const off = Object.keys(pts).filter(z => !(pts[z][0] > 37.8 && pts[z][0] < 39.5 && pts[z][1] < -89.3 && pts[z][1] > -91.6));
  ok('every priced ZIP has a point on the route map, and every point is in the St. Louis area', missing.length === 0 && off.length === 0, 'missing ' + missing.join() + ' | off the map ' + off.join());
}
done();
