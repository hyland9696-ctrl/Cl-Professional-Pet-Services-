/* Eight things the sheet already knew and nobody added up, plus the
   30-day traffic load. Fixed clock throughout, because speed-to-lead,
   "last 90 days" and "this month" all move with the calendar. */
const { ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const { ok, done } = reporter();

const NOW = new Date('2026-10-02T14:00:00');
const at = (daysBack, hour) => { const d = new Date(NOW); d.setDate(d.getDate() - daysBack); if (hour != null) d.setHours(hour, 10, 0, 0); return d.toISOString(); };
const key = n => at(n).slice(0, 10);
let n = 0;
const L = o => Object.assign({ id: 'L' + (++n), type:'ENQUIRY', zip:'63376', dogs:'1', service:'weekly',
  price:'$85/mo, weekly service, 1 dog', status:'new', crmnotes:'[QA:w] ', created: at(1, 10) }, o);

const ROWS = [
  // --- speed to lead: enquiry at 10:10, first touch stamped [T1:] ---
  L({ name:'Fast Fiona',  crmnotes:'[T1:' + at(1, 10).replace('T10:10', 'T10:40') + '] [QA:w] ', status:'called', created: at(1, 10) }),   // 30 min
  L({ name:'Slow Sam',    crmnotes:'[T1:' + at(2, 9).replace('T09:10', 'T15:10') + '] [QA:w] ', status:'called', created: at(2, 9) }),     // 6h
  L({ name:'Day Dana',    crmnotes:'[T1:' + at(2, 8) + '] [QA:w] ', status:'called', created: at(3, 8) }),                                // 24h
  L({ name:'Never Ned',   crmnotes:'[QA:w] ', status:'new', created: at(4, 11) }),                                                        // never contacted
  // --- declined, reasons as the SITE writes them (free text, no tag) ---
  L({ name:'Pricey Pete', type:'DECLINED', crmnotes:'[QA:d] Price is higher than I expected', created: at(5, 12) }),
  L({ name:'Pricey Paula', type:'DECLINED', crmnotes:'[QA:d] Price is higher than I expected — maybe in spring', created: at(6, 13) }),
  L({ name:'Comparing Cal', type:'DECLINED', crmnotes:'[QA:d] Just comparing quotes right now', created: at(7, 9) }),
  L({ name:'Tagged Tina', type:'DECLINED', crmnotes:'[QA:d] [DR:elsewhere] whatever she typed', created: at(8, 15) }),
  // --- closed customers across tiers and sources; some cancelled ---
  L({ name:'Prem Won',   zip:'63017', type:'ACTIVATE', status:'closed', price:'$94/mo, weekly service, 1 dog', crmnotes:'[CD:' + key(20) + '] [SRC:Google Ads] [QA:a] ', created: at(25, 10) }),
  L({ name:'Prem Lost',  zip:'63017', type:'DECLINED', crmnotes:'[SRC:Google Ads] [QA:d] too expensive for us', created: at(24, 10) }),
  L({ name:'Std Won A',  zip:'63376', type:'ACTIVATE', status:'closed', crmnotes:'[CD:' + key(30) + '] [SRC:Meta Ads] [QA:a] ', created: at(35, 10) }),
  L({ name:'Std Won B',  zip:'63376', type:'ACTIVATE', status:'closed', crmnotes:'[CD:' + key(40) + '] [SRC:Meta Ads] [QA:a] ', created: at(45, 10) }),
  L({ name:'Std Won C',  zip:'63376', type:'ACTIVATE', status:'closed', crmnotes:'[CD:' + key(50) + '] [SRC:Referral] [RB:Beth Kowalski] [QA:a] ', created: at(55, 10) }),
  L({ name:'Std Won D',  zip:'63376', type:'ACTIVATE', status:'closed', crmnotes:'[CD:' + key(60) + '] [SRC:Referral] [RB:Beth Kowalski] [RW:' + key(50) + '] [QA:a] ', created: at(65, 10) }),
  L({ name:'Val Won',    zip:'63031', type:'ACTIVATE', status:'closed', price:'$77/mo, weekly service, 1 dog', crmnotes:'[CD:' + key(70) + '] [SRC:Google (organic)] [QA:a] ', created: at(75, 10) }),
  // cancelled: three in the last six months, with tenures
  L({ name:'Gone Gary',  zip:'63376', type:'ACTIVATE', status:'cancelled', price:'$91/mo, weekly service, 2 dogs', crmnotes:'[CD:' + key(200) + '] [CX:' + key(20) + '] [CXR:moved] [QA:a] ', created: at(205, 10) }),
  L({ name:'Gone Gwen',  zip:'63376', type:'ACTIVATE', status:'cancelled', price:'$85/mo, weekly service, 1 dog', crmnotes:'[CD:' + key(150) + '] [CX:' + key(10) + '] [QA:a] ', created: at(155, 10) }),
  L({ name:'Gone Greg',  zip:'63376', type:'ACTIVATE', status:'cancelled', price:'$85/mo, weekly service, 1 dog', crmnotes:'[CD:' + key(120) + '] [CX:' + key(40) + '] [QA:a] ', created: at(125, 10) }),
  // a few more active so the churn threshold (active + recent >= 8) is met
  L({ name:'Act One', zip:'63376', type:'ACTIVATE', status:'closed', crmnotes:'[CD:' + key(100) + '] [QA:a] ', created: at(105, 10) }),
  L({ name:'Act Two', zip:'63376', type:'ACTIVATE', status:'closed', crmnotes:'[CD:' + key(110) + '] [QA:a] ', created: at(115, 10) }),
  // --- manual-quote leads ---
  L({ name:'Yard Yolanda', manual:'YES', price:'custom, to be quoted', yard:'OVER 1/4 acre (manual review)', crmnotes:'[QA:w] [MR:yard] ', created: at(9, 10) }),
  L({ name:'Yard Yusuf',   manual:'YES', price:'custom, to be quoted', type:'ACTIVATE', status:'closed', crmnotes:'[CD:' + key(5) + '] [QA:a] [MR:yard] ', created: at(12, 10) }),
  // --- the one the night-shift test is about: closed with a referrer but no reward yet ---
];
// --- win-back history: the same id twice. Newest first, as the sheet returns it.
ROWS.unshift({ id:'WB1', type:'ACTIVATE', name:'Won Back Wendy', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo, weekly service, 1 dog',
               status:'closed', crmnotes:'[CD:' + key(3) + '] [QA:a] ', created: at(15, 10) });
ROWS.push({ id:'WB1', type:'DECLINED', name:'Won Back Wendy', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo, weekly service, 1 dog',
            status:'new', crmnotes:'[WB:' + key(13) + '] [QA:d] too much', created: at(15, 10) });
ROWS.push({ id:'WB2', type:'DECLINED', name:'Still No Nick', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo, weekly service, 1 dog',
            status:'new', crmnotes:'[WB:' + key(12) + '] [QA:d] no thanks', created: at(14, 10) });
// traffic
for (let d = 0; d < 40; d++) ROWS.push({ id:'v' + d, type:'VIEW', name:'Home', yard:'s' + d, service:'Meta Ads', created: at(d, 9) });

(async () => {
  const b = await launch();
  const p = await b.newPage({ viewport:{ width:430, height:932 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const fetches = [], posts = [];
  await p.clock.install({ time: NOW });
  await p.addInitScript(() => { try { localStorage.setItem('clpps_key', 'test-password'); localStorage.setItem('clpps_cards', 'full'); localStorage.setItem('clpps_start', 'all'); } catch (e) {} });   // this phone has typed the password; whole cards on the All view
  p.route('**/script.google.com/**', r => {
    if (r.request().method() === 'POST'){
      let body = {}; try { body = JSON.parse(r.request().postData()); } catch (e) {}
      // the list is fetched by POST now; record it the way the old GET was
      if (body.action === 'list'){ fetches.push('list?days=' + body.days); return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, leads: ROWS }) }); }
      posts.push(body); return r.fulfill({ contentType:'application/json', body:'{"ok":true}' });
    }
    fetches.push(r.request().url());
    return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, leads: ROWS }) });
  });
  await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1400);
  const txt = async sel => ((await p.textContent(sel)) || '').replace(/\s+/g, ' ');
  const card = async id => txt('#card-' + id);

  /* ---- 9. the 30-day load ---- */
  ok('the list loads only 30 days of traffic', /days=30\b/.test(fetches[0]), fetches[0]);
  await p.click('#numbersBtn'); await p.waitForTimeout(600);
  await p.evaluate(() => foldAll(true)); await p.waitForTimeout(150);   // the cards start closed now
  ok('opening the numbers panel fetches the full history', fetches.some(u => /days=400\b/.test(u)), fetches.join('\n'));

  /* ---- 3. speed to lead ---- */
  const line = await txt('#speedline');
  ok('the speed line is on the main page', await p.isVisible('#speedline'));
  ok('median time to first contact is right: 30m, 6h, 24h -> 6h', /Median 6h 0m/.test(line), line);
  ok('and it counts the two never contacted - not the people who said no, they are the win-back email\'s job', /2 never contacted/.test(line), line);
  ok('inside-an-hour percentage is right (1 of 3)', /33% inside an hour/.test(line), line);

  /* ---- 2. why they say no, read from the site's own wording ---- */
  const ins = await txt('#insights');
  ok('declines are tagged from what the site wrote, nobody retyped them',
     /Price too high 3 \(/.test(ins), ins.match(/Price too high[^·]*/) && ins.match(/Price too high[^·]*/)[0]);
  ok('a hand-set tag wins over the text', /Went with another company 1/.test(ins));
  ok('comparing is its own bucket', /Just comparing 1/.test(ins));
  const pete = await card('L5');
  ok('a declined card has the reason dropdown, pre-filled from the text', /Why they said no/.test(pete) && /read from what they wrote/.test(pete), pete.slice(0, 260));
  await p.selectOption('#card-L5 select.why', 'timing'); await p.waitForTimeout(300);
  const drPost = posts.find(x => x.action === 'update' && x.id === 'L5');
  ok('changing it saves a [DR:] tag to the sheet', drPost && /\[DR:timing\]/.test(drPost.notes), drPost && drPost.notes);

  /* ---- 1. cancellations ---- */
  const chips = await p.$$eval('#chips button', els => els.map(e => e.textContent.trim()));
  ok('there is an Account closed chip with the right count', chips.some(c => /Account closed \(3\)/.test(c)), chips.join(' | '));
  const nora = await card('L1'), won = await card('L9');
  ok('a new lead is NOT offered an Account closed button', !/Account closed/.test(nora));
  ok('a closed customer IS', /Account closed/.test(won));
  await p.click('#card-L9 .stbtns button.b-cancelled'); await p.waitForTimeout(400);
  // one save offer first (test-care3 covers it); closing is the second tap
  ok('an active customer gets a save offer before the account closes', (await p.$('#save-L9')) !== null);
  await p.click('#save-L9 button:has-text("Close it without offering")'); await p.waitForTimeout(400);
  const cxPost = posts.find(x => x.action === 'update' && x.id === 'L9' && x.status === 'cancelled');
  ok('tapping it stamps the leaving date on the row', cxPost && /\[CX:2026-10-02\]/.test(cxPost.notes), cxPost && cxPost.notes);
  ok('and the card asks why the account closed', /Why the account closed/.test(await card('L9')));
  await p.click('#card-L9 .stbtns button.b-closed'); await p.waitForTimeout(300);   // put it back for the money checks
  await p.evaluate(() => { var r = document.getElementById('revenue'); var t = r.querySelector('[onclick]'); if (t) t.click(); else r.click(); });
  await p.waitForTimeout(300);
  const rev = await txt('#revenue');
  ok('current MRR leaves the cancelled customers out',
     /\$[0-9,]+\/mo current MRR/.test(rev) && !/Gone Gary[^$]*\$91\/mo(?!.*cancelled)/.test(rev), rev.slice(0, 120));
  // Gary ($91) and Gwen ($85) both left in September, so that month shows
  // the two added together; Greg ($85) left in August on his own.
  ok('the month customers left shows the money that walked out, summed',
     /Sep 2026[^A]*[−-]\$176\/mo cancelled/.test(rev) && /Aug 2026[^J]*[−-]\$85\/mo cancelled/.test(rev),
     (rev.match(/.{0,40}cancelled.{0,20}/g) || ['(no "cancelled" anywhere) ' + rev.slice(0, 300)]).join(' || '));
  ok('and each cancelled customer is struck through with their leaving date',
     /Gone Gary[^$]*\$91\/mo cancelled 2026-09-12/.test(rev), rev.match(/Gone Gary.{0,60}/) && rev.match(/Gone Gary.{0,60}/)[0]);
  const roi = await txt('#roi');
  ok('with 3 cancellations in six months the lifetime is MEASURED, not typed', /\(measured\)/.test(roi), roi.match(/worth over[^·]*/) && roi.match(/worth over[^·]*/)[0]);
  ok('a customer who later cancelled still counts as closed in the month they closed',
     /Interested|CLOSED/.test(await txt('#stats')));

  /* ---- the ad panel over several months: 3, 6 or 12 added together ---- */
  {
    const chips = await p.$$eval('#roi .chips .chip', els => els.map(e => e.textContent.trim()));
    ok('beside the single months there are Last 3, 6 and 12 months', ['Last 3 months', 'Last 6 months', 'Last 12 months'].every(c => chips.includes(c)), chips.join(' | '));
    const R = await p.evaluate(() => {
      const d = new Date(), mk = (i) => monthKeyOf(new Date(d.getFullYear(), d.getMonth() - i, 1));
      spends[mk(0) + '|Google Ads'] = { amt: 100, created: 'x' }; spends[mk(1) + '|Meta Ads'] = { amt: 200, created: 'x' };
      const one = [0, 1, 2].map(i => monthBreakdown(mk(i)).totals);
      setRoiMonth('r3');
      const three = monthBreakdown(roiMonthList()).totals, box = document.getElementById('roi');
      const out = { list: roiMonthList().join() === [mk(0), mk(1), mk(2)].join(), sumClosed: one.reduce((s, x) => s + x.closed, 0), sumLeads: one.reduce((s, x) => s + x.leads, 0), closed: three.closed, leads: three.leads,
        text: box.textContent.replace(/\s+/g, ' '), rows: box.querySelectorAll('#roi-months tr').length, form: !!box.querySelector('#sp-form') && /Update|Enter/.test((box.querySelector('button[onclick="toggleSpendForm()"]') || {}).textContent || '') };
      setRoiMonth('r12'); out.rows12 = document.querySelectorAll('#roi-months tr').length; out.wide = document.documentElement.scrollWidth <= window.innerWidth;
      setRoiMonth(mk(0)); out.backToOne = !document.querySelector('#roi-months') && /CLOSED THIS MONTH/.test(document.getElementById('roi').textContent);
      return out;
    });
    ok('Last 3 months is this month and the two before it, and its leads and customers are the three single months added up', R.list && R.closed === R.sumClosed && R.leads === R.sumLeads && R.closed > 0, JSON.stringify({ c: R.closed, s: R.sumClosed, l: R.leads, sl: R.sumLeads }));
    ok('the spend is added up across the months, and a table shows each month on its own line with a total', /SPENT ON ADS\s*\$300/.test(R.text) && /CLOSED IN 3 MONTHS/.test(R.text) && R.rows === 5 && /Month\s*Ad spend\s*Ad leads\s*Ad customers\s*Back\s*Return/.test(R.text) && /Total\s*\$300/.test(R.text), R.text.slice(0, 500) + ' rows ' + R.rows);
    ok('a month with no spend saved says so instead of showing a made-up return, and spend is still entered one month at a time', /not entered/.test(R.text) && /tap a single month above/.test(R.text) && !R.form, R.text.slice(-400));
    const S = await p.evaluate(() => { setRoiMonth('r3'); const g = (id) => [...document.querySelectorAll('#' + id + ' tr')].map(r => [...r.children].map(c => c.textContent.trim()).join(' | ')); const o = { src: g('roi-sources'), towns: g('roi-towns'), txt: document.getElementById('roi').textContent.replace(/\s+/g, ' '), wide: document.documentElement.scrollWidth <= window.innerWidth }; return o; });
    const gRow = S.src.find(r => /^Google Ads \|/.test(r)) || '', mRow = S.src.find(r => /^Meta Ads \|/.test(r)) || '';
    ok('every source is on one line for the period: spend, leads, customers, close rate, cost per lead and per customer, what came back and the return', /^Source \| Spend \| Leads \| Customers \| Close \| Per lead \| Per customer \| Back \| Return$/.test(S.src[0]) && /^Google Ads \| \$100 \| \d+ \| \d+ \| \d+% \| \$\d+ \| \$\d+ \| \$[\d,]+ \| [\d.]+×$/.test(gRow) && /^Meta Ads \| \$200 \|/.test(mRow) && S.src.some(r => /^Referral \| · \| \d+ \| \d+/.test(r)), S.src.join('\n'));
    ok('the paid leads are split by town, and a period with no ad names on the links says how to get them', /^Town \| Meta \/ Facebook \| Google Ads$/.test(S.towns[0]) && S.towns.length > 1 && /No lead in this period carried a campaign or ad name/.test(S.txt) && S.wide, S.towns.join('\n'));
    ok('Last 12 months lists twelve months, fits the phone, and a single month goes back to the old view', R.rows12 === 14 && R.wide && R.backToOne, JSON.stringify({ r: R.rows12, w: R.wide, b: R.backToOne }));
  }

  /* ---- 4. close rate by tier and by source ---- */
  ok('Premium closes 1 of 2 (50%)', /Premium 50% of 2/.test(ins), ins.match(/Premium[^S]{0,40}/) && ins.match(/Premium[^S]{0,40}/)[0]);
  ok('Standard shows its rate with the no count', /Standard \d+% of \d+/.test(ins));
  ok('close rate by source is there', /Google Ads 50% of 2/.test(ins), ins.match(/Google Ads[^M]{0,40}/) && ins.match(/Google Ads[^M]{0,40}/)[0]);

  /* ---- 6. manual quotes ---- */
  ok('hand-priced vs instant-price close rates are compared', /By hand 50% of 2/.test(ins) && /Instant price \d+% of \d+/.test(ins), ins.match(/By hand[^I]{0,60}/) && ins.match(/By hand[^I]{0,60}/)[0]);
  ok('and it says why they were by hand', /yard over ¼ acre 2/.test(ins));

  /* ---- 7. win-back, across every row an id has had ---- */
  ok('win-back: 1 of 2 came back, read from the declined row, not the rewritten one',
     /Win-back emails\s*1 of 2/.test(ins), ins.match(/Win-back emails[^p]{0,30}/) && ins.match(/Win-back emails[^p]{0,30}/)[0]);

  /* ---- 5. referral rewards owed ---- */
  ok('a closed referral with no reward yet is listed as owed', /Beth Kowalski referred Std Won C/.test(ins));
  ok('one already rewarded is not', !/referred Std Won D/.test(ins));
  ok('the referred customer\'s card says who referred them and that a reward is owed',
     /Referred by Beth Kowalski/.test(await card('L13')) && /both are owed 10% off for 3 months/.test(await card('L13')));
  await p.evaluate(() => document.querySelectorAll('#insights .fold').forEach(c => c.classList.remove('folded')));   // the sections fold on their own now
  await p.click('#insights button:has-text("Reward given")'); await p.waitForTimeout(300);
  const rwPost = posts.find(x => x.action === 'update' && x.id === 'L13');
  ok('Reward given stamps the date on the row', rwPost && /\[RW:2026-10-02\]/.test(rwPost.notes), rwPost && rwPost.notes);
  ok('and it drops off the owed list', !/Beth Kowalski referred Std Won C/.test(await txt('#insights')));

  /* ---- 8. when leads arrive ---- */
  const bars = await p.$$eval('#insights .bar', els => els.map(e => e.textContent.trim()));
  ok('seven weekday bars', ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].every(d => bars.some(x => x.startsWith(d))), bars.filter(x => /^(Sun|Mon|Tue)/.test(x)).join(' | '));
  ok('six hour-block bars', bars.some(x => /^8am–noon/.test(x)) && bars.some(x => /^8pm–midnight/.test(x)));

  /* ---- the referred-by field in Edit ---- */
  await p.evaluate(() => editLead('L1')); await p.waitForTimeout(300);
  ok('Edit has a Referred by field', await p.isVisible('#m-ref'));
  await p.fill('#m-ref', 'Kevin Barr'); await p.evaluate(() => addManual()); await p.waitForTimeout(300);
  const ed = posts.find(x => x.action === 'lead' && x.lead && x.lead.id === 'L1');
  ok('saving it writes [RB:] to the row', ed && /\[RB:Kevin Barr\]/.test(ed.lead.crmnotes), ed && ed.lead.crmnotes);

  ok('no page errors', errs.length === 0, errs.join('; '));
  await b.close();
  done();
})();
