/* The Friends, Family & Neighbors email: an animated header, each
   customer's own referral link inside, and a page that helps them share it.
   Also: the backend script is no longer published on the website. */
const { ROOT, ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const fs = require('fs'), path = require('path');
const { ok, done } = reporter();
const gs = fs.readFileSync(path.join(ROOT, 'hq-8k3v51', 'apps-script.gs'), 'utf8');
const cfg = fs.readFileSync(path.join(ROOT, '_config.yml'), 'utf8');
ok('the backend script is kept off the published site', /^\s*- hq-8k3v51\/apps-script\.gs$/m.test(cfg) && /^\s*- hq-8k3v51\/code\.txt$/m.test(cfg));
const gif = fs.readFileSync(path.join(ROOT, 'email', 'ffn-2026.gif'));
ok('the header is an animated GIF small enough to travel inside an email', gif.slice(0, 6).toString() === 'GIF89a' && gif.includes(Buffer.from('NETSCAPE2.0')) && gif.length < 600000, gif.length + ' bytes');
{ const x = fs.readFileSync(path.join(ROOT, 'email', 'christmas-2026.gif')), tr = fs.readFileSync(path.join(ROOT, 'hq-8k3v51', 'index.html'), 'utf8');
  ok('the Closed for Christmas email: a moving header, closed Friday December 25, Friday visits on Thursday or Saturday, and a thank-you', x.slice(0, 6).toString() === 'GIF89a' && x.includes(Buffer.from('NETSCAPE2.0')) && x.length < 600000 && /key: 'xmas26'[^}]*hero: 'christmas-2026\.gif'/.test(tr) && /Closed Friday, December 25/.test(tr) && /Thursday, December 24 or Saturday, December 26/.test(tr) && /We truly appreciate you/.test(tr) && /key: 'xmas26'[^}]*groups: \['active'\]/.test(tr)); }
{ const y = fs.readFileSync(path.join(ROOT, 'email', 'newyear-2027.gif')), tr = fs.readFileSync(path.join(ROOT, 'hq-8k3v51', 'index.html'), 'utf8');
  ok('the Happy New Year email: a moving header, a thank-you, visits on their normal days, and nothing about being closed (Jesse works New Year\'s Day)', y.slice(0, 6).toString() === 'GIF89a' && y.includes(Buffer.from('NETSCAPE2.0')) && y.length < 600000 && /key: 'ny27'[^}]*hero: 'newyear-2027\.gif'/.test(tr) && /key: 'ny27'[^}]*No schedule changes/.test(tr) && !/key: 'ny27'[^}]*[Cc]losed/.test(tr) && !/[Cc]losed/.test(fs.readFileSync(path.join(ROOT, 'tools', 'make-newyear-hero.js'), 'utf8').split('const HTML')[1]) && /key: 'ny27'[^}]*groups: \['active'\]/.test(tr)); }
const fill = new Function(gs + '\nreturn fillBlastHtml_;')();
ok('the script puts each customer\'s own code where {ref} is, and nothing that is not a code', fill('<a href="https://x/?ref={ref}">{first}</a>', { first: 'Ann', ref: 'ann-a1b' }) === '<a href="https://x/?ref=ann-a1b">Ann</a>' && fill('?ref={ref}', { first: 'A', ref: '"><script>' }) === '?ref=');
ok('and tells the tracker it can', /remaining: c \? MS_DAILY_LIMIT : 0, ref: true/.test(gs));

(async () => {
  const b = await launch();
  const p = await b.newPage({ viewport:{ width:430, height:932 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const posts = []; let refOk = false;
  const rows = [
    { id:'a1', type:'ACTIVATE', status:'closed', name:'Ann Able', email:'ann@gmail.com', service:'weekly', price:'$85/mo', zip:'63376', crmnotes:'[CD:2026-01-01] ', created:'2026-01-01T12:00:00Z' },
    { id:'q1', type:'ENQUIRY', status:'new', name:'Quote Quinn', email:'quinn@gmail.com', service:'weekly', price:'$85/mo', zip:'63376', crmnotes:'[QA:w] ', created:'2026-12-01T12:00:00Z' },
  ];
  stubNetwork(p, {});
  await p.route('**/script.google.com/**', r => { let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    posts.push(body);
    if (body.action === 'quota') return r.fulfill({ contentType:'application/json', body: JSON.stringify(Object.assign({ ok:true, office:true, from:'info@clpropetservices.com', remaining: 10000 }, refOk ? { ref:true } : {})) });
    if (body.action === 'blast') return r.fulfill({ contentType:'application/json', body: JSON.stringify(body.test ? { ok:true, to:'info@clpropetservices.com' } : { ok:true, sent: body.to.map(x => x.id), failed: [] }) });
    return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, leads: rows, me:{ role:'owner', name:'Owner' } }) }); });
  await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1200);
  const code = await p.evaluate(() => { officeMail = true; officeFrom = 'info@clpropetservices.com'; renderDesign(); designPick('ffn26'); return refCode(leads.filter(l => l.id === 'a1')[0]); }); await p.waitForTimeout(300);
  const src = await p.getAttribute('#de-preview', 'srcdoc');
  ok('the design is in the list and goes to active customers only', /Friends, Family &amp; Neighbors|Friends, Family & Neighbors/.test(await p.innerHTML('#de-picks')) && /Send to 1 active customer$/.test((await p.textContent('#de-send')).trim()), await p.textContent('#de-send'));
  ok('the preview: the moving header, the greeting, the four steps', /<img src="\/email\/ffn-2026\.gif"/.test(src) && /Share the clean yard, Ann/.test(src) && /Their \$40 initial clean is free, plus 10% off their first 3 months/.test(src) && /Stack it up to five/.test(src) && /50% off your bill/.test(src));
  ok('her own link is in the email, and the button opens the share page with her code', src.includes('href="https://clpropetservices.com/?ref=' + code + '"') && src.includes('clpropetservices.com/?ref=' + code + '</a>') && src.includes('https://clpropetservices.com/refer/?c=' + code + '&amp;utm_source=email&amp;utm_campaign=ffn26') && />Share my link</.test(src) && !/\{ref\}|\{code\}/.test(src), code);
  p.on('dialog', d => d.accept());
  await p.evaluate(() => designSend(false)); await p.waitForTimeout(500);
  ok('with a script too old to fill the link in, nothing is sent and it says why', !posts.some(x => x.action === 'blast') && /newest Code\.gs/.test(await p.textContent('#de-status')));
  refOk = true; await p.evaluate(() => new Promise(res => checkOfficeMail(res))); await p.evaluate(() => designPreview());
  await p.evaluate(() => designSend(true)); await p.waitForTimeout(500);
  ok('the test carries a link too', posts.some(x => x.action === 'blast' && x.test && x.testRef === code));
  await p.evaluate(() => designSend(false)); await p.waitForTimeout(1200);
  const sent = posts.filter(x => x.action === 'blast' && x.to)[0];
  ok('the send: one email, her code with it, the link left for the script to fill, the picture attached by name', sent && sent.to.length === 1 && sent.to[0].id === 'a1' && sent.to[0].ref === code && /\?ref=\{ref\}/.test(sent.html) && sent.tag === 'ffn26' && sent.images[0].url === 'https://clpropetservices.com/email/ffn-2026.gif' && sent.html.length < 14000, sent && JSON.stringify(sent.to));
  if (process.env.SHOT){ const q = await b.newPage({ viewport:{ width:640, height:900 } }); await q.setContent(src.replace(/\/email\//g, ORIGIN + '/email/')); await q.waitForTimeout(500); await q.screenshot({ path: process.env.SHOT, fullPage: true }); await q.close(); }

  /* ---- the share page ---- */
  const s = await b.newPage({ viewport:{ width:390, height:844 } });
  const e2 = []; s.on('pageerror', e => e2.push(e.message));
  stubNetwork(s, {});
  await s.goto(ORIGIN + '/refer/?c=' + code + '&utm_source=email&utm_campaign=ffn26&e=0123456789'); await s.waitForTimeout(500);
  ok('the share page shows her link and the offer', (await s.textContent('#lk')) === 'clpropetservices.com/?ref=' + code && /\$40 initial clean is free/.test(await s.textContent('.steps')) && /noindex/.test(await s.content()));
  const sms = await s.getAttribute('#b-text', 'href'), mail = await s.getAttribute('#b-mail', 'href');
  ok('Text it and Email it open a ready message with the link in it', /^sms:\?&body=/.test(sms) && decodeURIComponent(sms).includes('https://clpropetservices.com/?ref=' + code) && /^mailto:\?subject=/.test(mail) && decodeURIComponent(mail).includes('?ref=' + code));
  await s.context().grantPermissions(['clipboard-read', 'clipboard-write']).catch(() => {});
  await s.click('#b-copy'); await s.waitForTimeout(300);
  ok('Copy says it copied', /Copied|clpropetservices\.com\/\?ref=/.test(await s.textContent('#said')));
  if (process.env.SHOT2) await s.screenshot({ path: process.env.SHOT2, fullPage: true });
  await s.goto(ORIGIN + '/refer/?c=%3Cscript%3E'); await s.waitForTimeout(300);
  ok('with no code (or a made-up one) it asks them to call, and shows no link', await s.isVisible('#none') && !(await s.isVisible('#has')));
  ok('nothing threw', errs.length === 0 && e2.length === 0, errs.concat(e2).join(' | '));
  await b.close(); done();
})();
