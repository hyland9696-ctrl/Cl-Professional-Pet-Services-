/* The Unsubscribe link in our emails: /unsubscribe/?d=<email>&e=<code>.
   Nothing happens until the button is pressed, so a mail scanner that only
   opens the link takes nobody off; the script's side is in
   test-sweepandgo-sync.js. */
const { ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const { ok, done } = reporter();
(async () => {
  const b = await launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  stubNetwork(p, {});
  const posts = []; let fail = false;
  await p.route('**/script.google.com/**', r => { try { posts.push(JSON.parse(r.request().postData() || '{}')); } catch (e) {} return fail ? r.abort() : r.fulfill({ contentType: 'application/json', body: '{"ok":true}' }); });
  await p.goto(ORIGIN + '/unsubscribe/?d=gift26&e=0A1b2c3d4e'); await p.waitForTimeout(500);
  ok('opening the link asks first and sends nothing: a scanner that only opens it unsubscribes nobody', /Stop emails from us\?/.test(await p.textContent('#box')) && posts.length === 0 && await p.isVisible('#go') && /invoices and anything about your own service still reach you/.test(await p.textContent('#box')));
  fail = true; await p.click('#go'); await p.waitForTimeout(500);
  ok('if it cannot get through it says so and can be pressed again', /did not go through/.test(await p.textContent('#box')) && !(await p.$eval('#go', e => e.disabled)));
  fail = false; posts.length = 0; await p.click('#go'); await p.waitForTimeout(500);
  ok('pressing the button sends only the code and the email\'s name: no key, no address, no name', posts.length === 1 && JSON.stringify(posts[0]) === JSON.stringify({ action: 'unsub', code: '0a1b2c3d4e', design: 'gift26' }), JSON.stringify(posts));
  ok('and says they are unsubscribed, with the number to call if it was a mistake', /You are unsubscribed/.test(await p.textContent('#box')) && /\(636\) 375-4342/.test(await p.textContent('#box')));
  for (const bad of ['', '?d=gift26', '?d=gift26&e=6363750001x', '?d=<script>&e=0a1b2c3d4e', '?e={code}&d=gift26']){
    posts.length = 0; await p.goto(ORIGIN + '/unsubscribe/' + bad); await p.waitForTimeout(300);
    ok('a link with no proper code (' + (bad || 'nothing') + ') offers no button and says to reply STOP', /missing its code/.test(await p.textContent('#box')) && /reply STOP/.test(await p.textContent('#box')) && !(await p.$('#go')) && posts.length === 0);
  }
  ok('kept out of search engines, fits a phone, no errors', (await p.getAttribute('meta[name=robots]', 'content')) === 'noindex, nofollow' && await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth) && errs.length === 0, errs.join('; '));
  await b.close(); done();
})();
