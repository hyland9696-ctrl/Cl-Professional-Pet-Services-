/* The gift page, /gift/: the Cyber Monday flyer's sign-up. 12 months for
   the price of 11, or a gift certificate; the price comes from the shared
   price list; the order goes to the tracker as a card for the yard. No
   card is taken here. */
const { ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const { ok, done } = reporter();

(async () => {
  const b = await launch();
  const open = async (when, path) => {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await ctx.newPage();
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.clock.install({ time: new Date(when) });
    const posts = [], mails = [], seen = []; let fail = false;
    stubNetwork(p, {});
    await p.route('**/script.google.com/**', r => { let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {} if (body.lead) (body.lead.type === 'VIEW' ? seen : posts).push(body.lead); return fail ? r.abort() : r.fulfill({ contentType: 'application/json', body: JSON.stringify({ ok: true }) }); });
    await p.route('**/formsubmit.co/**', r => { try { mails.push(JSON.parse(r.request().postData() || '{}')); } catch (e) {} r.fulfill({ contentType: 'application/json', body: '{"success":"true"}' }); });
    await p.goto(ORIGIN + (path || '/gift/week1/') + '?utm_source=email&utm_campaign=gift-week1'); await p.waitForTimeout(700);
    return { ctx, p, errs, posts, mails, seen, setFail: v => { fail = v; } };
  };
  const sum = async (p) => (await p.textContent('#g-sum')).replace(/\s+/g, ' ');

  /* ---- during the deal: Sunday before Cyber Monday ---- */
  {
    const { ctx, p, errs, posts, mails, seen, setFail } = await open('2026-11-29T18:00:00Z');
    {
      const v = seen;
      ok('opening the page is logged once as a visit to that deal, from Email, with nothing personal in it', v.length === 1 && v[0].name === 'gift-week1' && v[0].service === 'Email' && /^how=utm:email$/.test(v[0].notes) && !v[0].phone && !v[0].email && !!v[0].yard, JSON.stringify(v));
    }
    ok('the flyer is the top of the page and the deadline is stated', (await p.getAttribute('img.hero', 'src')) === '/email/gift-2026.jpg' && !(await p.isVisible('#term-box')) && /Cyber Monday price: good through December 31/.test(await p.textContent('#dead')));
    ok('no price until there is a ZIP', /Enter the yard’s ZIP code/.test(await sum(p)));
    await p.fill('#g-zip', '63376'); await p.waitForTimeout(200);
    ok('1 dog weekly in St. Peters: $85 a month, so 11 months is $935 against $1,020, the 12th month free and the initial clean waived', /\$935 for the year/.test(await sum(p)) && /\$1,020/.test(await sum(p)) && /12th month free\s*−\$85/.test(await sum(p)) && /\$40\s*waived/.test(await sum(p)), await sum(p));
    await p.click('#g-dogs [data-v="2"]'); await p.click('#g-freq [data-v="biweekly"]'); await p.waitForTimeout(200);
    const q = await p.evaluate(() => clppsQuote({ zip: '63376', dogs: 2, freq: 'biweekly', deo: 'none' }).total);
    ok('dogs and frequency change it, always eleven times the price list\'s monthly figure', new RegExp('\\$' + (q * 11).toLocaleString('en-US') + ' for the year').test(await sum(p)), q + ' | ' + await sum(p));
    await p.click('#g-dogs [data-v="5"]'); await p.waitForTimeout(150);
    ok('5 or more dogs is priced by hand, and can still be ordered', /price from us by hand \(5 or more dogs\)/.test(await sum(p)));
    await p.fill('#g-zip', '90210'); await p.waitForTimeout(150);
    ok('a ZIP outside the routes says so', /don’t have a route in 90210/.test(await sum(p)));
    await p.click('#g-go'); await p.waitForTimeout(150);
    ok('and cannot be ordered', /outside our routes/.test(await p.textContent('#g-err')) && posts.length === 0);
    await p.fill('#g-zip', '63376'); await p.click('#g-dogs [data-v="1"]'); await p.click('#g-freq [data-v="weekly"]');
    await p.click('#g-go'); await p.waitForTimeout(150);
    ok('nothing is sent with blanks: it asks for what is missing, one thing at a time', /who the gift is for/.test(await p.textContent('#g-err')) && posts.length === 0);
    await p.fill('#g-rname', 'Grandma Jo'); await p.fill('#g-addr', '12 Elm St, St. Peters'); await p.fill('#g-name', 'Sam Buyer'); await p.fill('#g-phone', '(636) 375-0199'); await p.fill('#g-email', 'not-an-email');
    await p.click('#g-go'); await p.waitForTimeout(150);
    ok('a bad email is caught, since that is where the invoice goes', /where the invoice goes/.test(await p.textContent('#g-err')) && posts.length === 0);
    await p.fill('#g-email', 'sam@gmail.com'); await p.fill('#g-note', 'Start after Christmas');
    setFail(true); await p.click('#g-go'); await p.waitForTimeout(700);
    ok('if the order cannot be filed it says so and can be sent again; no false thank-you', /did not go through/.test(await p.textContent('#g-err')) && !(await p.isVisible('#thanks')) && !(await p.$eval('#g-go', e => e.disabled)));
    setFail(false); posts.length = 0; await p.click('#g-go'); await p.waitForTimeout(800);
    const L = posts[0];
    ok('the order is one card for the yard: the person being serviced, the address, the plan and the monthly price with the prepaid total', posts.length === 1 && L.type === 'ACTIVATE' && L.name === 'Grandma Jo (gift from Sam Buyer)' && L.address === '12 Elm St, St. Peters' && L.zip === '63376' && L.dogs === '1' && L.service === 'weekly' && L.price === '$85/mo, weekly service, prepaid $935 for 12 months' && L.phone === '6363750199' && L.email === 'sam@gmail.com', JSON.stringify(L));
    ok('the notes say what to do: a gift order, what was bought, who pays, where the invoice goes', /^GIFT ORDER \(Cyber Monday\): a year of weekly service: pay \$935 for 12 months \(\$85\/mo, 12th month free, normally \$1,020\), initial clean waived\. It is a gift for Grandma Jo\. Buyer: Sam Buyer\. Send the invoice to sam@gmail\.com\. Note: Start after Christmas$/.test(L.notes), L.notes);
    ok('it is marked as accepted, initial clean waived, from the email campaign; and never sets a status itself', /\[SRC:Email\]/.test(L.crmnotes) && /\[CAMP:gift-week1\]/.test(L.crmnotes) && /\[IC:w\]/.test(L.crmnotes) && /\[QA:a\]/.test(L.crmnotes) && L.status === undefined && /^g[a-z0-9]{6,}$/.test(L.id), L.crmnotes);
    ok('the office gets a copy by email with the invoice amount; the buyer is not sent anything from this page', mails.length >= 1 && /GIFT ORDER: Sam Buyer, a year of weekly/.test(mails[mails.length - 1]._subject) && mails[mails.length - 1].Invoice_Amount === '$935' && mails.every(m => !m._autoresponse), JSON.stringify(mails[mails.length - 1]));
    const th = (await p.textContent('#thanks')).replace(/\s+/g, ' ');
    ok('the thank-you says what happens next: invoice within a business day, gift card once paid', await p.isVisible('#thanks') && !(await p.isVisible('#order')) && /Thank you, Sam\. We have your order for a year of weekly service\./.test(th) && /email your invoice within one business day/.test(th) && /gift card to hand over/.test(th), th);
    ok('the page fits a phone and has no errors', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth) && errs.length === 0, errs.join('; '));
    await ctx.close();
  }

  /* ---- a certificate, for a gift, with no yard address ---- */
  {
    const { ctx, p, posts } = await open('2026-11-29T18:00:00Z');
    await p.click('#pk-cert'); await p.waitForTimeout(150); await p.click('#g-amt [data-v="150"]'); await p.waitForTimeout(150);
    ok('a certificate shows its amount and that it never expires', /\$150/.test(await sum(p)) && /toward any service/.test(await sum(p)) && /Never expires/.test(await sum(p)));
    await p.fill('#g-rname', 'Neighbor Ned'); await p.fill('#g-name', 'Sam Buyer'); await p.fill('#g-phone', '6363750199'); await p.fill('#g-email', 'sam@gmail.com');
    await p.click('#g-go'); await p.waitForTimeout(800);
    ok('a gifted certificate needs no address or ZIP, and files as a one-time amount, not a monthly customer', posts.length === 1 && posts[0].price === '$150 one-time gift certificate' && posts[0].service === 'gift certificate' && !/\[IC:w\]/.test(posts[0].crmnotes) && /\$150 gift certificate\. It is a gift for Neighbor Ned/.test(posts[0].notes), JSON.stringify(posts[0]));
    await ctx.close();
  }

  /* ---- the deal stays live all month, at its own address and at /gift/ ---- */
  {
    const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..', 'gift');
    ok('each deal has its own address, a plain copy of the one page', ['week1', 'week2'].every(w => fs.readFileSync(path.join(root, w, 'index.html'), 'utf8') === fs.readFileSync(path.join(root, 'index.html'), 'utf8')));
    for (const where of ['/gift/week1/']){
      const { ctx, p } = await open('2026-12-20T18:00:00Z', where);
      await p.fill('#g-zip', '63376'); await p.waitForTimeout(200);
      ok(where + ' on December 20 still gives the 12-for-11 price', /\$935 for the year/.test(await sum(p)) && /good through December 31/.test(await p.textContent('#dead')) && (await p.textContent('#year-tag')) === 'CYBER MONDAY', await sum(p));
      await ctx.close();
    }
  }

  /* ---- January: the deal is over, the page says so and charges the full year ---- */
  {
    const { ctx, p, posts } = await open('2027-01-02T15:00:00Z', '/gift/week1/');
    await p.fill('#g-zip', '63376'); await p.waitForTimeout(200);
    ok('after December 31 the 12-for-11 price is gone: the banner says ended and the year is twelve months', /Cyber Monday price has ended/.test(await p.textContent('#dead')) && /\$1,020 for the year/.test(await sum(p)) && !/12th month free/.test(await sum(p)) && !/pay for 11/.test(await p.textContent('#pk-year')), await sum(p));
    await p.click('#g-who [data-v="me"]'); await p.fill('#g-addr', '5 Oak St'); await p.fill('#g-name', 'Late Larry'); await p.fill('#g-phone', '6363750188'); await p.fill('#g-email', 'larry@gmail.com');
    await p.click('#g-go'); await p.waitForTimeout(800);
    ok('an order then is filed at the full price, for their own yard, with no deal named', posts.length === 1 && posts[0].name === 'Late Larry' && /prepaid \$1,020 for 12 months/.test(posts[0].price) && /^GIFT ORDER \(gift page\)/.test(posts[0].notes) && /their own yard/.test(posts[0].notes) && !/12th month free/.test(posts[0].notes), JSON.stringify(posts[0]));
    await ctx.close();
  }
  /* ---- week 2, The Winter Off: 3, 6 or 12 months paid up front, code SANTASCOOP ---- */
  {
    const { ctx, p, errs, posts, mails, seen } = await open('2026-12-08T18:00:00Z', '/gift/week2/');
    ok('week 2 has its own flyer, its own banner, and a choice of months with a promo code box', (await p.getAttribute('img.hero', 'src')) === '/email/gift-week2.jpg' && /The Winter Off: code SANTASCOOP takes 10% off the first month, through December 31/.test(await p.textContent('#dead')) && /Give 3, 6 or 12 months of scooping/.test(await p.textContent('#pk-year')) && await p.isVisible('#g-term') && await p.isVisible('#g-code') && seen.length === 1 && seen[0].name === 'gift-week2');
    await p.fill('#g-zip', '63376'); await p.waitForTimeout(200);
    ok('3 months weekly in St. Peters with no code is three times the monthly price, $255, and the page mentions the code', /\$255 for 3 months/.test(await sum(p)) && /Enter SANTASCOOP above for 10% off the first month/.test(await sum(p)) && /\$40\s*waived/.test(await sum(p)), await sum(p));
    await p.fill('#g-code', 'santascoop'); await p.waitForTimeout(200);
    ok('the code, typed in any case, takes 10% off the first month only: $246', /\$246 for 3 months/.test(await sum(p)) && /Code SANTASCOOP: 10% off the first month\s*−\$9/.test(await sum(p)) && /\$255/.test(await sum(p)), await sum(p));
    await p.click('#g-term [data-v="12"]'); await p.waitForTimeout(150);
    ok('12 months is twelve times the price less the same one-month discount, not the week 1 deal', /\$1,011 for a year/.test(await sum(p)) && !/12th month free/.test(await sum(p)), await sum(p));
    await p.fill('#g-code', 'FREEYEAR'); await p.waitForTimeout(150);
    ok('a wrong code takes nothing off', /\$1,020 for a year/.test(await sum(p)) && !/Code FREEYEAR/.test(await sum(p)));
    await p.click('#g-term [data-v="6"]'); await p.fill('#g-code', 'SANTASCOOP'); await p.click('#g-who [data-v="me"]');
    await p.fill('#g-addr', '5 Oak St, St. Peters'); await p.fill('#g-name', 'Wendy Winter'); await p.fill('#g-phone', '6363750177'); await p.fill('#g-email', 'wendy@gmail.com');
    await p.click('#g-go'); await p.waitForTimeout(800);
    const L = posts[0];
    ok('the order names the deal, the months, the code and the amount to invoice, and files the monthly price with the prepaid stretch', posts.length === 1 && L.price === '$85/mo, weekly service, prepaid $501 for 6 months' && /^GIFT ORDER \(The Winter Off\): 6 months of weekly service: pay \$501 \(\$85\/mo, code SANTASCOOP 10% off the first month, normally \$510\), initial clean waived\. It is their own yard\./.test(L.notes) && /\[CAMP:gift-week2\]/.test(L.crmnotes) && /\[IC:w\]/.test(L.crmnotes) && mails.pop().Invoice_Amount === '$501', JSON.stringify(L));
    ok('the thank-you names what was ordered; no errors; fits a phone', /We have your order for 6 months of weekly service\./.test(await p.textContent('#thanks')) && errs.length === 0 && await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), errs.join('; '));
    await ctx.close();
    const a = await open('2026-12-08T18:00:00Z', '/gift/week2/'); await a.p.goto(ORIGIN + '/gift/week2/?utm_source=email&code=SANTASCOOP'); await a.p.waitForTimeout(500); await a.p.fill('#g-zip', '63376'); await a.p.waitForTimeout(200);
    ok('the button in the email fills the code in for them', (await a.p.inputValue('#g-code')) === 'SANTASCOOP' && /\$246 for 3 months/.test(await sum(a.p)), await sum(a.p));
    await a.ctx.close();
    const c = await open('2026-12-08T18:00:00Z', '/gift/'); await c.p.fill('#g-zip', '63376'); await c.p.waitForTimeout(200);
    ok('/gift/ on its own shows the newest deal', (await c.p.getAttribute('img.hero', 'src')) === '/email/gift-week2.jpg' && /\$255 for 3 months/.test(await sum(c.p)));
    await c.ctx.close();
    const z = await open('2027-01-02T15:00:00Z', '/gift/week2/'); await z.p.goto(ORIGIN + '/gift/week2/?code=SANTASCOOP'); await z.p.waitForTimeout(500); await z.p.fill('#g-zip', '63376'); await z.p.waitForTimeout(200);
    ok('after December 31 the code no longer works and the page says so; months are still sold at the normal price', /The Winter Off code has ended/.test(await z.p.textContent('#dead')) && /\$255 for 3 months/.test(await sum(z.p)) && !/Code SANTASCOOP/.test(await sum(z.p)) && !/Have the code/.test(await sum(z.p)), await sum(z.p));
    await z.ctx.close();
  }
  await b.close();
  done();
})();
