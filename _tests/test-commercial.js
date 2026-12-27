/* Commercial (26 Dec 2026): station service prices published on the site,
   four pages for the people who buy, the request form, and the tracker's
   commercial quote and pipeline. Nothing about what other companies charge. */
const { ROOT, ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const fs = require('fs'), path = require('path');
const { ok, done } = reporter();
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const PAGES = ['commercial', 'hoa-pet-waste-removal', 'apartment-pet-waste-removal', 'pet-waste-station-service'];
const all = PAGES.map(d => read(d + '/index.html')), home = read('index.html'), sm = read('sitemap.xml');
ok('four commercial pages exist, each with one h1, its own address and a way to ask for a proposal', all.every((s, i) => (s.match(/<h1/g) || []).length === 1 && s.includes('rel="canonical" href="https://www.clpropetservices.com/' + PAGES[i] + '/"') && /href="\/#commercial"/.test(s)));
ok('and are in the sitemap', PAGES.every(d => sm.includes('/' + d + '/')));
ok('each gives the station prices: $12 a station weekly, $20 every other week, the $60 minimum, bags at $8 a roll of 200', all.every(s => /\$12 per station, per visit/.test(s) && /\$20 per station, per visit/.test(s) && /Visit minimum \$60/.test(s) && /\$8 a roll of 200/.test(s)));
ok('with what a visit covers, and worked examples that match the price list', all.every(s => /can emptied, a new liner, the bag dispenser restocked and the ground around the station cleaned/.test(s) && /6 stations: \$72 a visit, about \$312 a month/.test(s) && /4 stations: \$80 a visit, about \$174 a month/.test(s)));
ok('common-area cleanup and installation are quoted, never priced', all.every(s => /priced after we walk/.test(s)) && /Station installation<\/strong> is quoted per property/.test(all[0]));
ok('the three terms Jesse approved are on every page: a trial month, no annual contract, payment in 10 to 30 days', all.every(s => /Try us for a month/.test(s) && /No annual contract/.test(s) && /payment terms of 10 to 30 days/.test(s)));
ok('nothing internal is published: no other company, no market sizing, no margins, no lost account', !/Tidy Tails|DoodyCalls|Sentry Management|Jenning|323,000|5,750|\$275 a month per account|lost bids|maintenance staff took|\$4 to \$5 a roll/i.test(all.join(' ') + home));
ok('the home page commercial section shows the prices and links to the pages', /id="c-prices"/.test(home) && PAGES.every(d => home.includes('href="/' + d + '/"')));

(async () => {
  const b = await launch();
  const p = await b.newPage({ viewport:{ width:390, height:844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const posts = [], mails = []; stubNetwork(p, { posts, mails });
  await p.goto(ORIGIN + '/#commercial'); await p.waitForTimeout(800);
  const pr = (await p.textContent('#c-prices')).replace(/\s+/g, ' ');
  ok('the home page prices come from the price list', /WEEKLY\s*\$12 per station, per visit/.test(pr) && /EVERY OTHER WEEK\s*\$20 per station, per visit/.test(pr) && /Visit minimum \$60/.test(pr) && /\$8 a roll of 200/.test(pr), pr.slice(0, 300));
  await p.fill('#cf-nstations', '6'); await p.waitForTimeout(150);
  ok('typing a number of stations shows what it would run', /Station service for 6 stations: weekly \$72 a visit \(about \$312 a month\) · every other week \$120 a visit \(about \$260 a month\)/.test((await p.textContent('#cf-est')).replace(/\s+/g, ' ')), await p.textContent('#cf-est'));
  await p.fill('#cf-nstations', '2'); await p.waitForTimeout(150);
  ok('two stations pay the visit minimum', /weekly \$60 a visit/.test(await p.textContent('#cf-est')));
  await p.fill('#cf-nstations', '6'); await p.fill('#cf-nprops', '4');
  await p.fill('#cf-prop', 'Oak Hollow Apartments'); await p.fill('#cf-name', 'Pam Manager'); await p.fill('#cf-phone', '6363754342'); await p.fill('#cf-email', 'pam@oakhollow.com'); await p.fill('#cf-addr', '100 Oak Hollow Dr, St. Peters, MO');
  await p.click('#c-form-area .submit-btn'); await p.waitForTimeout(900);
  const lead = posts.find(l => l && l.type === 'COMMERCIAL'), mail = mails.find(m => /COMMERCIAL INQUIRY/.test(m._subject));
  ok('the request reaches the tracker and the inbox with the stations, the properties and the price they saw', lead && /6 stations/.test(lead.notes) && /manages 4 properties/.test(lead.notes) && /weekly \$72\/visit/.test(lead.notes) && mail && mail.Number_Of_Stations === 6 && mail.Properties_Managed === 4 && /weekly \$72\/visit/.test(mail.Station_Price_Shown), lead && lead.notes);
  for (const d of PAGES){ await p.goto(ORIGIN + '/' + d + '/'); await p.waitForTimeout(250); ok(d + ': no sideways scroll on a phone', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)); }
  if (process.env.SHOT){ await p.goto(ORIGIN + '/pet-waste-station-service/'); await p.waitForTimeout(400); await p.screenshot({ path: process.env.SHOT, fullPage: true }); }
  ok('nothing threw', errs.length === 0, errs.join(' | '));
  await p.close();
  /* ---- the tracker: a station quote and the pipeline ---- */
  {
    const t = await b.newPage({ viewport:{ width:430, height:932 } });
    const e2 = []; t.on('pageerror', e => e2.push(e.message));
    const cfg = []; stubNetwork(t, {});
    await t.route('**/script.google.com/**', r => { let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
      if (body.action === 'lead'){ cfg.push(body.lead); return r.fulfill({ contentType:'application/json', body:'{"ok":true}' }); }
      return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, leads: [ { id:'W1', type:'COMMERCIAL', status:'new', name:'Pam Manager — Oak Hollow Apartments', service:'commercial: Apartment community', crmnotes:'', created:'2026-12-26T12:00:00Z' } ], me:{ role:'owner', name:'Owner' } }) }); });
    await t.goto(ORIGIN + '/hq-8k3v51/'); await t.waitForTimeout(1200);
    ok('the owner has a Commercial button', await t.isVisible('#commBtn'));
    await t.click('#commBtn'); await t.waitForTimeout(300);
    await t.fill('#cm-st', '6'); await t.selectOption('#cm-fr', 'weekly'); await t.fill('#cm-ro', '2'); await t.fill('#cm-cl', '150'); await t.waitForTimeout(150);
    const out = (await t.textContent('#cm-out')).replace(/\s+/g, ' ');
    ok('the quote: 6 stations weekly is $72 a visit and $312 a month, plus $16 of bags and the $150 cleanup typed in: $478 a month', /\$478\/mo/.test(out) && /\$12 a station × 6 = \$72 a visit × 4\.33 visits = \$312/.test(out) && /\+ \$16 bags \(2 × \$8\)/.test(out) && /\+ \$150 common-area cleanup/.test(out), out);
    await t.fill('#cm-st', '2'); await t.fill('#cm-ro', '0'); await t.fill('#cm-cl', ''); await t.selectOption('#cm-fr', 'biweekly'); await t.waitForTimeout(150);
    ok('two stations every other week come up to the $60 visit minimum', /\$60 visit minimum/.test(await t.textContent('#cm-out')) && /\$130\/mo/.test((await t.textContent('#cm-out')).replace(/\s+/g, '')));
    const txt = await t.evaluate(() => cmQuoteText());
    ok('the quote can be copied as words for a proposal, with the three terms', /2 stations at \$20 per station per visit = \$60 a visit \(the \$60 visit minimum\), about \$130 a month/.test(txt) && /Bags: supplied by the property/.test(txt) && /A trial month to start\. No annual contract\. Invoiced monthly, payment terms of 10 to 30 days\./.test(txt), txt);
    ok('the plan\'s starter list is offered, marked as not contacted or checked; nothing is on the pipeline until added', /Sentry Management/.test(await t.textContent('#cm-starter')) && /None has been contacted or checked/.test(await t.textContent('#cm-starter')) && /Nobody on the pipeline yet/.test(await t.textContent('#commPanel')) && cfg.length === 0);
    ok('a request from the website shows there too, with a link to its card', /Asked through the website \(1\)/.test(await t.textContent('#commPanel')) && /Oak Hollow/.test(await t.textContent('#commPanel')));
    await t.click('#cm-starter .cm-seed >> nth=0'); await t.waitForTimeout(300);
    const first = cfg[0], rec = first && JSON.parse(first.notes);
    ok('adding one saves it as its own settings row, in the To contact stage: not a lead', first && first.type === 'CONFIG' && /^cp_/.test(first.name) && rec.name === 'Sentry Management' && rec.stage === 'target' && /To contact \(1\)/.test(await t.textContent('#commPanel')));
    t.once('dialog', d => d.accept('325'));
    await t.selectOption('.cm-row[data-id="' + rec.id + '"] .cm-move', 'proposal'); await t.waitForTimeout(300);
    ok('moving it to Proposal sent asks for the monthly value and counts it', /Proposal sent \(1\)/.test(await t.textContent('#commPanel')) && /\$325\/mo/.test(await t.textContent('#commPanel')) && JSON.parse(cfg[cfg.length - 1].notes).mo === 325);
    t.once('dialog', d => d.accept('$250 a month, another company'));
    await t.selectOption('.cm-row[data-id="' + rec.id + '"] .cm-move', 'lost'); await t.waitForTimeout(300);
    ok('a lost quote records the competing price', /Competing price: \$250 a month, another company/.test(await t.textContent('#commPanel')) && JSON.parse(cfg[cfg.length - 1].notes).lostTo === '$250 a month, another company');
    await t.fill('#cm-name', 'Oak Hollow Apartments'); await t.fill('#cm-where', 'St. Peters'); await t.selectOption('#cm-kind', 'apt'); await t.fill('#cm-contact', 'Pam, 636-375-4342');
    await t.click('button:has-text("Add to the pipeline")'); await t.waitForTimeout(300);
    const oak = JSON.parse(cfg[cfg.length - 1].notes);
    t.once('dialog', d => d.accept('260'));
    await t.selectOption('.cm-row[data-id="' + oak.id + '"] .cm-move', 'won'); await t.waitForTimeout(300);
    const nums = (await t.textContent('#cm-nums')).replace(/\s+/g, ' ');
    ok('the numbers the plan asks for: on the list, contacted, proposals, won, and the average a month per account', /2\s*on the list/.test(nums) && /2\s*contacted/.test(nums) && /2\s*proposals sent/.test(nums) && /1\s*accounts won/.test(nums) && /\$260\s*average a month per account/.test(nums), nums);
    ok('nothing threw in the tracker', e2.length === 0, e2.join(' | '));
    await t.close();
  }
  await b.close(); done();
})();
