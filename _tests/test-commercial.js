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
  //TRACKER
  await b.close(); done();
})();
