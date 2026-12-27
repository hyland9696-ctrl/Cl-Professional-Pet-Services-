/* Litter box exchange (23 Dec 2026): the price list, the quote form add-on,
   its own page and sign-up form, the Terms, and the tracker. Prices are
   Corey's: $20 a visit weekly, $25 every other week, $10 each extra box,
   $5 a visit for name-brand litter, $10 when the boxes are not out. */
const { ROOT, ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const fs = require('fs'), path = require('path');
const { ok, done } = reporter();
const P = new Function(fs.readFileSync(path.join(ROOT, 'pricing.js'), 'utf8') + '\nreturn { clppsQuote, clppsLitter, CLPPS_PRICING };')();
const lit = (pans, freq, brand) => P.clppsLitter({ pans, freq, brand });
ok('weekly: $20 the first box, $10 each extra; about $87 and $130 a month', lit(1, 'weekly').perVisit === 20 && lit(1, 'weekly').monthly === 87 && lit(2, 'weekly').perVisit === 30 && lit(2, 'weekly').monthly === 130);
ok('every other week: $25 the first box, $10 each extra; about $54 and $76 a month', lit(1, 'biweekly').perVisit === 25 && lit(1, 'biweekly').monthly === 54 && lit(2, 'biweekly').monthly === 76);
ok('name-brand litter is $5 more a visit; the missed put-out charge is $10; no boxes is nothing; too many is a custom quote', lit(1, 'weekly', true).perVisit === 25 && P.CLPPS_PRICING.litter.missed === 10 && lit(0, 'weekly') === null && lit(7, 'weekly').manual === true);
const yard = P.clppsQuote({ zip: '63376', dogs: 1, freq: 'biweekly' }), both = P.clppsQuote({ zip: '63376', dogs: 1, freq: 'biweekly', pans: 2, panFreq: 'weekly' });
ok('on a yard quote it is added to the month, on its own schedule, and the quote says so; a quote without it is unchanged', both.total === yard.total + 130 && both.yardMo === yard.total && /includes litter box exchange, 2 boxes weekly: \$30 a visit, about \$130\/mo/.test(both.agree) && !/litter/.test(yard.agree) && yard.litterMo === 0);
ok('a one-time cleanup never has it inside the total', P.clppsQuote({ zip: '63376', dogs: 1, freq: 'onetime', pans: 1, panFreq: 'weekly' }).total === P.CLPPS_PRICING.onetime);
const gs = fs.readFileSync(path.join(ROOT, 'hq-8k3v51', 'apps-script.gs'), 'utf8');
ok('the script keeps the litter box marker from the public form, lets the tech see it, and counts litter and liners', /PUBLIC_MARKERS = \{[^}]*LB:1/.test(gs) && /TECH_MARKERS = [^;]*\|LB\)/.test(gs) && /k: 'litter'/.test(gs) && /k: 'liners'/.test(gs));
const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), page = fs.readFileSync(path.join(ROOT, 'litter-box-exchange', 'index.html'), 'utf8');
ok('the Terms have a litter box section: our boxes, put-out and the $10, name-brand $5, no entry', /<strong>10\. Litter box exchange\.<\/strong>/.test(home) && /The litter boxes belong to CLPPS and are collected on your last visit/.test(home) && /a \$10 missed-visit charge applies/.test(home) && /name-brand litter you ask for is \$5 more per visit/.test(home) && /We do not enter your home/.test(home) && /<strong>19\. Agreement\.<\/strong>/.test(home) && /<strong>11\. Cancellation\.<\/strong>[^<]*[^]*?described in section 6/.test(home));
ok('the page is in the sitemap, linked from the home page, and says nothing about other companies or our costs', fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8').includes('/litter-box-exchange/') && /href="\/litter-box-exchange\/"/.test(home) && !/Brown Dog|Poo Patrol|Pooch Dooty|Alamo|Warrensburg|Pet Helpmate|comparable compan|dumpster|Special Kitty|Walmart|\$22 an hour/i.test(page + home));
ok('the home page card gives the price: from $20 a visit (Corey spotted "from 0 a visit")', /Swapped on your porch, weekly or every other week, from \$20 a visit\./.test(home) && !/from 0 a visit/.test(home + page));
ok('the page is built to be found: title, description, one h1, canonical, service and FAQ schema', /<title>Cat Litter Box Exchange &amp; Cleaning Service/.test(page) && /<meta name="description" content="Litter box exchange and cleaning service/.test(page) && (page.match(/<h1/g) || []).length === 1 && /rel="canonical" href="https:\/\/www\.clpropetservices\.com\/litter-box-exchange\/"/.test(page) && /"@type": "FAQPage"/.test(page) && /"@type": "Service"/.test(page));

(async () => {
  const b = await launch();
  /* ---- the quote form ---- */
  {
    const p = await b.newPage({ viewport:{ width:390, height:844 } });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    const posts = [], mails = []; stubNetwork(p, { posts, mails });
    await p.goto(ORIGIN + '/#quote'); await p.waitForTimeout(700);
    await p.fill('#q-zip', '63376'); await p.waitForTimeout(400);
    ok('the form asks about litter boxes, and the count stays hidden until they say yes', await p.isVisible('#q-lb-grid') && !(await p.isVisible('#q-lb-more')));
    await p.click('#q-lb-grid .opt-card[data-v="weekly"]'); await p.waitForTimeout(150);
    await p.click('#q-pans .opt-card[data-v="2"]'); await p.waitForTimeout(150);
    ok('picking weekly and two boxes shows the price for it', /\$30 a visit, about \$130 a month\. No setup fee/.test(await p.textContent('#q-lb-sum')), await p.textContent('#q-lb-sum'));
    await p.fill('#qf2-name', 'Cat Cathy'); await p.fill('#qf2-phone', '6363754342'); await p.fill('#qf2-email', 'cathy@gmail.com'); await p.fill('#qf2-addr', '1 Test Lane');
    await p.click('#q-see-btn'); await p.waitForTimeout(900);
    const price = (await p.textContent('#q-price')).replace(/\s+/g, ''), note = await p.textContent('#q-price-note');
    ok('the price is the yard plus the litter boxes, and the note splits it', price === '$215/mo' && /Includes your litter box exchange \(2 boxes, weekly\): about \$130\/mo\. Yard service alone is \$85\/mo/.test(note), price + ' | ' + note);
    const lead = posts.find(l => l && l.type === 'ENQUIRY'), mail = mails.find(m => /QUOTE REQUEST/.test(m._subject));
    ok('the lead carries the marker and the price that says so; the office email names it', lead && /\[LB:2@weekly\] /.test(lead.crmnotes) && /\$215\/mo \(includes litter box exchange, 2 boxes weekly/.test(lead.price) && lead.service === 'weekly' && mail && /^YES: litter box exchange, 2 boxes weekly/.test(mail.Litter_Box_Exchange), lead && lead.crmnotes + ' | ' + lead.price);
    ok('nothing threw on the quote form', errs.length === 0, errs.join(' | '));
    await p.close();
  }
  /* ---- a plain yard quote is untouched ---- */
  {
    const p = await b.newPage({ viewport:{ width:390, height:844 } });
    const posts = [], mails = []; stubNetwork(p, { posts, mails });
    await p.goto(ORIGIN + '/#quote'); await p.waitForTimeout(700);
    await p.fill('#q-zip', '63376'); await p.waitForTimeout(400);
    await p.fill('#qf2-name', 'Dog Dan'); await p.fill('#qf2-phone', '6363754343'); await p.fill('#qf2-email', 'dan@gmail.com'); await p.fill('#qf2-addr', '2 Test Lane');
    await p.click('#q-see-btn'); await p.waitForTimeout(900);
    const lead = posts.find(l => l && l.type === 'ENQUIRY'), mail = mails.find(m => /QUOTE REQUEST/.test(m._subject));
    ok('no litter boxes: the same $85, no marker, and the email says no', (await p.textContent('#q-price')).replace(/\s+/g, '') === '$85/mo' && lead && !/LB:/.test(lead.crmnotes) && !/litter/.test(lead.price) && mail && mail.Litter_Box_Exchange === 'no');
    await p.close();
  }
  /* ---- the page and its own sign-up ---- */
  {
    const p = await b.newPage({ viewport:{ width:390, height:844 } });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    const posts = [], mails = []; stubNetwork(p, { posts, mails });
    await p.goto(ORIGIN + '/litter-box-exchange/'); await p.waitForTimeout(600);
    const t = (await p.textContent('.wrap')).replace(/\s+/g, ' ');
    ok('the page gives the price table from the price list', /Weekly\s*\$20 a visit\s*\+\$10\s*about \$87\s*about \$130/.test(t) && /Every other week\s*\$25 a visit\s*\+\$10\s*about \$54\s*about \$76/.test(t) && /\$10 missed-visit charge/.test(t) && /\$5 more a visit/.test(t), t.slice(0, 900));
    ok('and how it works: porch swap, nobody inside, our boxes, you still scoop', /Nobody comes inside/.test(t) && /The litter boxes are ours/.test(t) && /You scoop as usual/.test(t) && /cat-only homes are welcome/.test(t));
    ok('no sideways scroll on a phone', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await p.selectOption('#lb-freq', 'biweekly'); await p.selectOption('#lb-pans', '2'); await p.check('#lb-brand'); await p.waitForTimeout(100);
    ok('the form prices itself as they choose', /\$40 a visit/.test(await p.textContent('#lb-price')) && /About \$87 a month for 2 litter boxes, every other week, with name-brand litter/.test(await p.textContent('#lb-price')), await p.textContent('#lb-price'));
    await p.click('#lb-send'); await p.waitForTimeout(150);
    ok('it will not send without a name', /tell us your name/.test(await p.textContent('#lb-err')) && !posts.some(l => l && l.type === 'ENQUIRY'));
    await p.fill('#lb-name', 'Cat Only Cora'); await p.fill('#lb-phone', '6363754344'); await p.fill('#lb-email', 'cora@gmail.com'); await p.fill('#lb-zip', '63376'); await p.fill('#lb-addr', '3 Test Lane'); await p.fill('#lb-notes', 'Tidy Cats please');
    await p.click('#lb-send'); await p.waitForTimeout(900);
    const lead = posts.find(l => l && l.type === 'ENQUIRY'), mail = mails.find(m => /LITTER BOX EXCHANGE REQUEST/.test(m._subject));
    ok('a cats-only sign-up lands as a lead: the marker, the price, no yard service', lead && lead.service === 'litter box' && /\[QA:w\] \[LB:2@biweekly@b\] /.test(lead.crmnotes) && /^\$87\/mo \(litter box exchange, 2 boxes every other week, name-brand litter/.test(lead.price) && /no yard service asked for\)\. Tidy Cats please/.test(lead.notes) && lead.name === 'Cat Only Cora', lead && JSON.stringify(lead).slice(0, 400));
    ok('the office gets the email, reply goes to the customer, and the page says thank you', mail && mail._replyto === 'cora@gmail.com' && mail.Schedule === 'every other week' && /YES \(\+\$5 a visit\)/.test(mail.Name_Brand_Litter) && await p.isVisible('#lb-done') && !(await p.isVisible('#lb-form')));
    if (process.env.SHOT2){ await p.goto(ORIGIN + '/litter-box-exchange/'); await p.waitForTimeout(500); await p.screenshot({ path: process.env.SHOT2, fullPage: true }); }
    ok('nothing threw on the page', errs.length === 0, errs.join(' | '));
    await p.close();
  }
  /* ---- the tracker ---- */
  {
    const p = await b.newPage({ viewport:{ width:430, height:932 } });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    const rows = [
      { id:'T1', type:'ACTIVATE', status:'closed', name:'Both Betty', service:'weekly', dogs:'1', zip:'63376', price:'$172/mo (includes litter box exchange, 1 box weekly: $20 a visit, about $87/mo)', crmnotes:'[CD:2026-01-01] [LB:1@weekly] ', created:'2026-01-01T12:00:00Z' },
      { id:'T2', type:'ENQUIRY', status:'closed', name:'Cat Only Cora', service:'litter box', dogs:'', zip:'63376', price:'$76/mo (litter box exchange, 2 boxes every other week)', crmnotes:'[CD:2026-01-01] [LB:2@biweekly] ', created:'2026-01-01T12:00:00Z' },
      { id:'T3', type:'ACTIVATE', status:'closed', name:'Plain Pete', service:'weekly', dogs:'1', zip:'63376', price:'$85/mo', crmnotes:'[CD:2026-01-01] ', created:'2026-01-01T12:00:00Z' },
    ];
    const ups = [], saved = []; stubNetwork(p, {});
    await p.route('**/script.google.com/**', r => { let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
      if (body.action === 'update'){ ups.push(body); return r.fulfill({ contentType:'application/json', body:'{"ok":true}' }); }
      if (body.action === 'lead'){ saved.push(body.lead); return r.fulfill({ contentType:'application/json', body:'{"ok":true}' }); }
      return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, leads: rows, me:{ role:'owner', name:'Owner' } }) }); });
    await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1200);
    const c1 = (await p.textContent('#card-T1')).replace(/\s+/g, ' '), c2 = (await p.textContent('#card-T2')).replace(/\s+/g, ' ');
    ok('a card shows the litter boxes, the schedule and what it comes to', /Litter box exchange: 1 litter box, weekly · \$20 a visit, about \$87\/mo/.test(c1) && /Litter box exchange: 2 litter boxes, every other week · \$35 a visit, about \$76\/mo/.test(c2), c1.slice(0, 300));
    ok('a cats-only customer says so in place of a dog count', /litter boxes only, no yard service/.test(c2) && !/\? dogs/.test(c2));
    ok('the price check compares the yard plan alone: $172 with $87 of litter boxes is $85 against an $85 table', await p.evaluate(() => { const g = tableGap(leadById('T1')); return g && g.paid === 85 && g.gap === 0; }));
    await p.click('#card-T3 .lb-add'); await p.waitForTimeout(200);
    await p.selectOption('#lb-p-T3', '3'); await p.selectOption('#lb-f-T3', 'biweekly'); await p.check('#lb-b-T3');
    await p.click('#card-T3 .lb-row button:has-text("Save")'); await p.waitForTimeout(300);
    ok('the office can add it to a customer: saved on the card as a marker', ups.length === 1 && ups[0].id === 'T3' && /\[LB:3@biweekly@b\]/.test(ups[0].notes) && /3 litter boxes, every other week, name-brand litter · \$50 a visit/.test(await p.textContent('#card-T3')), ups[0] && ups[0].notes);
    ok('and once the card has boxes the price does not name, the price check stands back instead of guessing', await p.evaluate(() => tableGap(leadById('T3')) === null));
    await p.click('#card-T3 .lb-row button:has-text("change")'); await p.waitForTimeout(150);
    await p.selectOption('#lb-p-T3', '0'); await p.click('#card-T3 .lb-row button:has-text("Save")'); await p.waitForTimeout(300);
    ok('and take it off again', ups.length === 2 && !/\[LB:/.test(ups[1].notes) && !/Litter box exchange:/.test(await p.textContent('#card-T3')));
    await p.evaluate(() => { officeMail = true; officeFrom = 'info@clpropetservices.com'; renderDesign(); designPick('litter26'); }); await p.waitForTimeout(300);
    const src = await p.getAttribute('#de-preview', 'srcdoc'), gif = fs.readFileSync(path.join(ROOT, 'email', 'litter-2026.gif'));
    ok('there is an email to tell current customers: a moving header, the price from the list, a button to the page, nothing about other companies', gif.slice(0, 6).toString() === 'GIF89a' && gif.includes(Buffer.from('NETSCAPE2.0')) && gif.length < 600000 && /<img src="\/email\/litter-2026\.gif"/.test(src) && /We do litter boxes now/.test(src) && /From \$20 a visit/.test(src) && /\$10 for each extra box/.test(src) && /clpropetservices\.com\/litter-box-exchange\/\?utm_source=email&amp;utm_campaign=litter26/.test(src) && />See how it works</.test(src) && src.length < 14000 && !/compan(y|ies) charge/i.test(src));
    if (process.env.SHOT){ const q = await b.newPage({ viewport:{ width:640, height:900 } }); await q.setContent(src.replace(/\/email\//g, ORIGIN + '/email/')); await q.waitForTimeout(500); await q.screenshot({ path: process.env.SHOT, fullPage: true }); await q.close(); }
    /* the phone quote: Jesse, "The phone quote doesn't have the new options" */
    await p.evaluate(() => togglePQ()); await p.waitForTimeout(200);
    await p.fill('#pq-zip', '63376'); await p.waitForTimeout(150);
    ok('the phone quote asks about litter boxes, and the box count waits for a yes', await p.isVisible('#pq-lb') && !(await p.isVisible('#pq-lbrow')) && /\$85/.test(await p.textContent('#pq-price')));
    await p.click('#pq-lb .chip:has-text("Weekly swap")'); await p.click('#pq-pans .chip:text-is("2")'); await p.waitForTimeout(150);
    const pq1 = (await p.textContent('#pq-price')).replace(/\s+/g, ' ');
    ok('weekly yard with two boxes weekly: $215 a month, the litter boxes and the yard shown apart', /\$215\/mo/.test(pq1) && /\+ \$130\/mo litter boxes \(2 litter boxes, weekly: \$30 a visit × 4\.33 visits a month\)\. Yard alone \$85\/mo/.test(pq1), pq1);
    await p.click('#pq-lbb .chip:has-text("Name-brand")'); await p.waitForTimeout(100);
    ok('name-brand litter adds $5 a visit', /\$35 a visit/.test(await p.textContent('#pq-price')));
    await p.click('#pq-lbb .chip:has-text("House litter")');
    await p.click('#pq-freq .chip:has-text("No yard service")'); await p.waitForTimeout(150);
    const pq2 = (await p.textContent('#pq-price')).replace(/\s+/g, ' ');
    ok('cats only: the litter boxes are the whole price, with no initial clean row', /Litter boxes only · no yard service\s*\$130\/mo/.test(pq2) && /No setup fee/.test(pq2) && !(await p.isVisible('#pq-ic')), pq2);
    await p.fill('#pq-name', 'Phone Phil'); await p.fill('#pq-phone', '6363754345');
    await p.click('button[onclick="pqSubmit(\'saved\')"]'); await p.waitForTimeout(400);
    const pl = saved.find(l => l && l.name === 'Phone Phil');
    ok('saving it makes a card that says so: the marker, the service, the price', pl && pl.service === 'litter box' && /\[LB:2@weekly\] Phone quote · litter boxes only/.test(pl.crmnotes) && /^\$130\/mo \(litter box exchange, 2 boxes weekly/.test(pl.price) && !/IC:w/.test(pl.crmnotes) && /Litter box exchange: 2 litter boxes, weekly/.test(await p.textContent('#card-' + pl.id)), pl && JSON.stringify(pl).slice(0, 300));
    await p.evaluate(() => togglePQ()); await p.waitForTimeout(150);
    await p.fill('#pq-zip', '63376'); await p.click('#pq-freq .chip:has-text("Every other week")'); await p.click('#pq-lb .chip:has-text("Every other week")'); await p.click('#pq-pans .chip:text-is("1")'); await p.waitForTimeout(150);
    await p.fill('#pq-name', 'Both Bob'); await p.fill('#pq-phone', '6363754346');
    await p.click('button[onclick="pqSubmit(\'saved\')"]'); await p.waitForTimeout(400);
    const pb = saved.find(l => l && l.name === 'Both Bob');
    ok('a yard quote with litter boxes saves one price that names them', pb && pb.service === 'every other week' && /\[LB:1@biweekly\]/.test(pb.crmnotes) && /^\$124\/mo \(includes litter box exchange, 1 box every other week: \$25 a visit, about \$54\/mo\)/.test(pb.price), pb && pb.price);
    ok('the supplies list counts cat litter and box liners', await p.evaluate(() => SUPPLIES.some(s => s.k === 'litter' && s.low === 4) && SUPPLIES.some(s => s.k === 'liners')));
    ok('nothing threw in the tracker', errs.length === 0, errs.join(' | '));
    await p.close();
  }
  await b.close(); done();
})();
