/* Cards on file: four lists (new customers before the first visit, card
   failed, no card and behind, pays by check), and an email for the first
   three, editable before it goes. */
const { ROOT, ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const fs = require('fs'), path = require('path');
const { ok, done } = reporter();
const gs = fs.readFileSync(path.join(ROOT, 'hq-8k3v51', 'apps-script.gs'), 'utf8');
ok('the welcome email carries the important note: card and Terms before the first visit, or the visit moves', /IMPORTANT, BEFORE YOUR FIRST VISIT: two things must be done in your Sweep&Go client account\. 1\) Put a credit or debit card on file\. 2\) Accept our Terms of Service\./.test(gs) && /move your visit to the next available day/.test(gs));
ok('the script sends how each customer\'s newest invoice is paid', /ptype\[pk\] = String\(r\[H\.pay_type\]\)/.test(gs) && /ptype: ptype/.test(gs));
(async () => {
  const b = await launch();
  const p = await b.newPage({ viewport:{ width:430, height:932 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const L = o => Object.assign({ type:'ACTIVATE', status:'closed', service:'weekly', dogs:'1', zip:'63376', price:'$85/mo', created:'2026-01-01T12:00:00Z', crmnotes:'[CD:2026-01-01] ' }, o);
  const rows = [
    L({ id:'N1', name:'New Nora', email:'nora@gmail.com', phone:'6365550101', status:'called', crmnotes:'[SD:' + day(3) + '] [QA:a] ' }),
    L({ id:'N2', name:'Ready Rita', email:'rita@gmail.com', status:'called', crmnotes:'[SD:' + day(4) + '] [QA:a] [CC:2026-12-01] [TA:2026-12-01] ' }),
    L({ id:'F1', name:'Failed Fred', email:'fred@gmail.com' }),
    L({ id:'F2', name:'Failed Flo', email:'' }),
    L({ id:'O1', name:'Overdue Ollie', email:'ollie@gmail.com' }),
    L({ id:'O2', name:'Optout Opal', email:'opal@gmail.com', crmnotes:'[CD:2026-01-01] [NOEM:2026-12-01] ' }),
    L({ id:'K1', name:'Check Chuck', email:'chuck@gmail.com' }),
    L({ id:'G1', name:'Gone Gina', email:'gina@gmail.com', status:'cancelled' }),
    L({ id:'P1', name:'Paid Pam', email:'pam@gmail.com' }),
    { id:'cfg1', type:'CONFIG', name:'pay_link', notes:'https://client.sweepandgo.com/login', status:'config', crmnotes:'', created:'2026-01-01T00:00:00Z' },
  ];
  const posts = []; let withPtype = false;
  const bill = () => Object.assign({ ok:true, months:{ '2026-12':{} }, declining:[], last:{}, paid:{}, unpaid:[
    { name:'Failed Fred', owed:160, n:2, oldest:'2026-11-01', statuses:{ failed:2 }, items:[] },
    { name:'Failed Flo', owed:85, n:1, oldest:'2026-12-01', statuses:{ failed:1 }, items:[] },
    { name:'Overdue Ollie', owed:255, n:3, oldest:'2026-10-01', statuses:{ overdue:3 }, items:[] },
    { name:'Optout Opal', owed:85, n:1, oldest:'2026-12-01', statuses:{ overdue:1 }, items:[] },
    { name:'Gone Gina', owed:300, n:3, oldest:'2026-08-01', statuses:{ failed:3 }, items:[] } ] },
    withPtype ? { ptype:{ 'check chuck':'check', 'paid pam':'credit_card', 'overdue ollie':'check', 'failed fred':'credit_card' } } : {});
  stubNetwork(p, {});
  await p.route('**/script.google.com/**', r => { let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    posts.push(body);
    if (body.action === 'billing') return r.fulfill({ contentType:'application/json', body: JSON.stringify(bill()) });
    if (body.action === 'quota') return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, office:true, from:'info@clpropetservices.com', remaining:10000, ref:true }) });
    if (body.action === 'blast') return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, sent: body.to.map(x => x.id), failed: [] }) });
    if (body.action === 'update') return r.fulfill({ contentType:'application/json', body:'{"ok":true}' });
    return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, leads: rows, me:{ role:'owner', name:'Owner' } }) }); });
  await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1200);
  await p.evaluate(() => { localStorage.removeItem('clpps_billing'); loadBilling(true); toggleCards(true); }); await p.waitForTimeout(800);
  const text = async k => (await p.textContent('.cd-list[data-k="' + k + '"]')).replace(/\s+/g, ' ');
  ok('new customers who still need a card or the Terms are their own list, soonest first visit first; one who is ready is not on it', /\(1\)/.test(await text('new')) && /New Nora first visit .* needs card on file and Terms accepted/.test(await text('new')) && !/Ready Rita/.test(await text('new')), await text('new'));
  const chip = await p.textContent('#chips .chip:has-text("Needs card or Terms")');
  ok('the front page has a tab for them, with the count', /Needs card or Terms \(1\)/.test(chip), chip);
  await p.click('#chips .chip:has-text("Needs card or Terms")'); await p.waitForTimeout(400);
  const shown = await p.$$eval('#list [id^="card-"]', els => els.map(e => e.id));
  ok('the tab shows only those customers', shown.length === 1 && shown[0] === 'card-N1', shown.join());
  const tx = decodeURIComponent(await p.getAttribute('.cd-list[data-k="new"] .cd-text', 'href').catch(() => '') || '');
  ok('each one has a Text button with the message written: no service until the card and the Terms are done', /^sms:/.test(tx) && /We can’t start service until a card is on file and the Terms of Service are accepted/.test(tx) && /Hi New,/.test(tx), tx);
  await p.evaluate(() => setFilter('all'));
  ok('card failed: active customers whose card did not go through, with what and since when', /Card failed \(2 · \$245\)/.test(await text('failed')) && /Failed Fred \$160 unpaid since Nov 1 · 2 invoices/.test(await text('failed')) && /Failed Flo .* no email on file: call or text/.test(await text('failed')), await text('failed'));
  ok('no card on file and behind is a separate list', /behind \(2 · \$340\)/.test(await text('nocard')) && /Overdue Ollie \$255 unpaid since Oct 1/.test(await text('nocard')) && /Optout Opal .* unsubscribed: call or text/.test(await text('nocard')), await text('nocard'));
  ok('a former customer who owes is on none of them', !/Gone Gina/.test(await p.textContent('#cardsPanel')));
  ok('the pays-by-check list waits for the newer script', /fills in once the newest Code\.gs/.test(await text('check')));
  withPtype = true; await p.evaluate(() => loadBilling(true)); await p.waitForTimeout(600);
  ok('then it lists active customers with no card who are paid up, to look at only: no email button', /\(1\)/.test(await text('check')) && /Check Chuck/.test(await text('check')) && !/Paid Pam|Overdue Ollie/.test(await text('check')) && /Corey handles these/.test(await text('check')) && !(await p.$('.cd-list[data-k="check"] button')));
  /* every active customer: card on file and Terms accepted */
  const sum = (await p.textContent('#cd-sum')).replace(/\s+/g, ' ');
  ok('the top line counts every active customer: who has accepted the Terms and who has a card (worked out from how Sweep&Go bills them)', /Of 6 active customers: .* 0 have accepted the Terms · .* 2 have a card on file/.test(sum), sum);
  ok('the Terms list is every active customer with no tick, each with their card status, and an email to ask them', /not accepted yet \(6\)/.test(await text('terms')) && /Paid Pam card on file/.test(await text('terms')) && /Check Chuck no card on file/.test(await text('terms')) && !/New Nora/.test(await text('terms')) && /Email 4 of them/.test(await text('terms')), await text('terms'));
  await p.evaluate(() => { setFilter('all'); }); await p.waitForTimeout(300);
  const row = (await p.textContent('#card-P1 .acct-row')).replace(/\s+/g, ' '), rowK = (await p.textContent('#card-K1 .acct-row')).replace(/\s+/g, ' ');
  ok('every active card says it too: card on file or not, and a box for the Terms', /✓ card on file/.test(row) && /Terms accepted/.test(row) && /✗ no card on file/.test(rowK) && /I see one in Sweep&Go/.test(rowK) && !(await p.$('#card-N1 .acct-row')), row + ' | ' + rowK);
  await p.click('#card-P1 .acct-ta'); await p.waitForTimeout(300);
  ok('ticking Terms accepted on a card saves it, dated, and the count goes up and the list down', posts.some(x => x.action === 'update' && x.id === 'P1' && /\[TA:\d{4}-\d\d-\d\d\]/.test(x.notes)) && await p.evaluate(() => { renderCards(); return /1 have accepted the Terms/.test(document.getElementById('cd-sum').textContent) && !/Paid Pam/.test(document.querySelector('.cd-list[data-k="terms"]').textContent); }));
  await p.click('.cd-list[data-k="terms"] .cd-row:has-text("Check Chuck") .cd-ta'); await p.waitForTimeout(300);
  ok('and it can be ticked from the list', posts.some(x => x.action === 'update' && x.id === 'K1' && /\[TA:/.test(x.notes)) && /2 have accepted the Terms/.test(await p.textContent('#cd-sum')));
  await p.click('.cd-list[data-k="terms"] button:has-text("Email")'); await p.waitForTimeout(200);
  ok('the email asks them to accept the Terms in their account, with the link', /please accept our updated Terms of Service/.test(await p.textContent('#cd-pv-terms')) && /https:\/\/client\.sweepandgo\.com\/login/.test(await p.textContent('#cd-pv-terms')) && /clpropetservices\.com\/#terms/.test(await p.textContent('#cd-pv-terms')));
  await p.click('.cd-list[data-k="terms"] button:has-text("Hide the email")'); await p.waitForTimeout(150);
  // card failed: write, preview, send
  await p.click('.cd-list[data-k="failed"] button:has-text("Email 1 of them")'); await p.waitForTimeout(200);
  const pv = await p.textContent('#cd-pv-failed');
  ok('the email is written, shown as the first person will get it, with the Pay now link in it', /To: fred@gmail\.com/.test(pv) && /Subject: Failed, your card didn’t go through/.test(pv) && /Hi Failed,/.test(pv) && /https:\/\/client\.sweepandgo\.com\/login/.test(pv) && /— Jesse/.test(pv) && !/\{link\}|\{first\}/.test(pv), pv);
  await p.fill('#cd-body-failed', 'Hi {first}, new words. {link}'); await p.waitForTimeout(150);
  ok('the words can be changed before it goes', /Hi Failed, new words\. https:\/\/client/.test(await p.textContent('#cd-pv-failed')));
  p.on('dialog', d => d.accept());
  await p.click('#cd-send-failed'); await p.waitForTimeout(600);
  const sent = posts.filter(x => x.action === 'blast')[0], month = new Date().toISOString().slice(0, 7);
  ok('Send posts one email for the one with an address, tagged for this month so next month can go again', sent && sent.to.length === 1 && sent.to[0].id === 'F1' && sent.tag === 'card-failed-' + month && /new words\. https:\/\/client\.sweepandgo\.com\/login/.test(sent.body) && /\{first\}/.test(sent.body), sent && JSON.stringify(sent).slice(0, 300));
  ok('afterwards the card carries it and the list shows who was emailed; nobody is left to send to', /Failed Fred .* emailed /.test(await text('failed')) && /1 already emailed/.test(await text('failed')) && /Send to 0 people/.test(await text('failed')) && await p.evaluate(() => /card-failed-/.test(fuParse(leadById('F1').crmnotes).em)));
  // no card: cannot send until the deadline is typed
  await p.click('.cd-list[data-k="nocard"] button:has-text("Email 1 of them")'); await p.waitForTimeout(200);
  ok('the card-on-file email will not send until a deadline replaces [DATE]', await p.$eval('#cd-send-nocard', e => e.disabled) && /Type the deadline/.test(await p.textContent('#cd-st-nocard')));
  await p.fill('#cd-body-nocard', (await p.inputValue('#cd-body-nocard')).replace('[DATE]', 'January 15')); await p.waitForTimeout(150);
  ok('with a date typed it can', !(await p.$eval('#cd-send-nocard', e => e.disabled)) && /by January 15/.test(await p.textContent('#cd-pv-nocard')));
  await p.click('#cd-send-nocard'); await p.waitForTimeout(600);
  const s2 = posts.filter(x => x.action === 'blast')[1];
  ok('it goes to the one who has not unsubscribed', s2 && s2.to.length === 1 && s2.to[0].id === 'O1' && s2.tag === 'card-onfile' && /by January 15/.test(s2.body));
  // new customers: tick the boxes from the list
  await p.click('.cd-list[data-k="new"] button:has-text("Email 1 of them")'); await p.waitForTimeout(200);
  ok('the new-customer email says both steps and what happens if they are not done', /We can’t start service until two things are done/.test(await p.textContent('#cd-pv-new')) && /Put a credit or debit card on file/.test(await p.textContent('#cd-pv-new')) && /Accept our Terms of Service/.test(await p.textContent('#cd-pv-new')) && /move your visit to the next available day/.test(await p.textContent('#cd-pv-new')));
  const cbs = await p.$$('.cd-list[data-k="new"] input[type=checkbox]'); await cbs[0].click().catch(() => {}); await p.waitForTimeout(250);
  ok('ticking Card on file there saves it on the card', posts.some(x => x.action === 'update' && x.id === 'N1' && /\[CC:\d{4}-\d\d-\d\d\]/.test(x.notes)) && /needs Terms accepted/.test(await text('new')));
  const cb2 = await p.$$('.cd-list[data-k="new"] input[type=checkbox]'); await cb2[1].click().catch(() => {}); await p.waitForTimeout(250);
  ok('with both ticked they drop off the list', /Nobody/.test(await text('new')));
  ok('nothing threw', errs.length === 0, errs.join(' | '));
  await b.close(); done();
})();
