/* The email blast. Jesse: "send out a seasonal promotion to their email to
   try and get them interested." One message, one email per person from the
   business account, everyone stamped so a re-run only reaches the missed. */
const { ROOT, ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const fs = require('fs');
const path = require('path');
const { ok, done } = reporter();

/* ---- the backend's pure parts ---- */
{
  const gs = fs.readFileSync(path.join(ROOT, 'hq-8k3v51', 'apps-script.gs'), 'utf8');
  ok('code.txt is byte-identical to apps-script.gs', gs === fs.readFileSync(path.join(ROOT, 'hq-8k3v51', 'code.txt'), 'utf8'));
  const fill = new Function(gs + '\nreturn fillBlast_;')();
  ok('the backend fills first name, price and plan', fill('Hi {first}, {price} for {plan}', { first: 'Dana', price: '$85/mo', plan: 'weekly' }) === 'Hi Dana, $85/mo for weekly');
  ok('and has words for the blanks', fill('Hi {first}, {price} for {plan}', {}) === 'Hi there, your quoted price for your plan');
  ok('blast and quota need the key', /action === 'blast'[^]*?bad pin/.test(gs) && /action === 'quota'[^]*?bad pin/.test(gs));
  ok('a batch is capped and the message clipped', /BLAST_MAX = 60/.test(gs) && /slice\(0, BLAST_MAX\)/.test(gs) && /clip_\(body\.body, BLAST_BODY_MAX\)/.test(gs));
  ok('every send is stamped on the lead and goes through the office mailbox only, reply-to the office', /\[EM:' \+ tag \+ '@/.test(gs) && /var o = \{ to: email, subject: fillBlast_\(subject, r\) \};/.test(gs) && /sendCustomerMail_\(o\);/.test(gs) && /if \(!officeMailReady_\(\)\) return \{ ok:false, error: NO_OFFICE_MAIL \};/.test(gs) && /address: o\.replyTo \|\| c\.from/.test(gs) && !/MailApp\.sendEmail\(\{ to: o\.to/.test(gs));
}

(async () => {
  const b = await launch();
  const ctx = await b.newContext({ viewport:{ width:430, height:1400 } });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  p.on('dialog', d => d.accept());
  const now = new Date().toISOString();
  const rows = [
    { id:'q1', type:'ENQUIRY', name:'Quoted Quinn', phone:'6363750001', email:'quinn@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'new', crmnotes:'[QA:w] ', created: now },
    { id:'q2', type:'ENQUIRY', name:'Called Cal', phone:'6363750002', email:'cal@gmail.com', zip:'63376', dogs:'2', service:'every other week', price:'$75/mo', status:'called', crmnotes:'[QA:w] ', created: now },
    { id:'q3', type:'ENQUIRY', name:'No Email Ned', phone:'6363750003', email:'', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'new', crmnotes:'[QA:w] ', created: now },
    { id:'q4', type:'ENQUIRY', name:'Dup Dora', phone:'6363750004', email:'Quinn@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'new', crmnotes:'[QA:w] ', created: now },
    { id:'q5', type:'ENQUIRY', name:'Opted Out Olive', phone:'6363750005', email:'olive@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'called', crmnotes:'[NOEM:1] [QA:w] ', created: now },
    { id:'q6', type:'ENQUIRY', name:'Already Al', phone:'6363750006', email:'al@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'called', crmnotes:'[EM:fall2026@2026-11-01] [QA:w] ', created: now },
    { id:'q7', type:'ENQUIRY', name:'Team Tess', phone:'6363750007', email:'tess@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'new', crmnotes:'[TM:1] [QA:w] ', created: now },
    { id:'n1', type:'DECLINED', name:'Said No Sam', phone:'6363750008', email:'sam@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'new', crmnotes:'[QA:d] too much', created: now },
    { id:'a1', type:'ENQUIRY', name:'Active Ann', phone:'6363750009', email:'ann@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'closed', crmnotes:'[CD:2026-06-01] [QA:a] ', created: now },
    { id:'g1', type:'ENQUIRY', name:'Gone Gus', phone:'6363750010', email:'gus@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'cancelled', crmnotes:'[CD:2026-01-01] [CX:2026-08-01] [CXR:moved] [QA:a] ', created: now },
    { id:'g2', type:'ENQUIRY', name:'Nonpay Nick', phone:'6363750011', email:'nick@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'cancelled', crmnotes:'[CD:2026-01-01] [CX:2026-08-01] [CXR:nonpay] [QA:a] ', created: now },
  ];
  const posts = []; let officeUp = true;
  stubNetwork(p, {});
  await p.route('**/script.google.com/**', r => {
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    if (body.action) posts.push(body);
    if (body.action === 'quota') return r.fulfill({ contentType:'application/json', body: JSON.stringify(officeUp ? { ok:true, office:true, from:'info@clpropetservices.com', remaining: 10000 } : { ok:true, office:false, from:'', remaining: 0 }) });
    if (body.action === 'blast'){
      if (body.test) return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, test:true, to:'info@clpropetservices.com' }) });
      // the backend sends all but one, whose address bounces
      const sent = body.to.filter(x => x.id !== 'q2').map(x => x.id), failed = body.to.filter(x => x.id === 'q2').map(x => ({ id: x.id, error: 'Invalid email' }));
      return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, sent, failed, remaining: 97 - sent.length, tag: body.tag }) });
    }
    return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, leads: rows }) });
  });
  await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1200);
  await p.click('#blastBtn'); await p.waitForTimeout(600);
  ok('the panel asks the script whether the office mailbox is connected, and says who the emails come from', posts.some(x => x.action === 'quota' && x.key) && /Sending as info@clpropetservices\.com through Microsoft/.test(await p.textContent('#bl-quota')), await p.textContent('#bl-quota'));
  const who = (await p.textContent('#bl-who')).replace(/\s+/g, ' ');
  ok('the groups show who has an email: quoted 4 (Quinn, Cal, Dora, Olive, Al minus... counts those with an email)', /Quoted, not signed up yet .*· 5 with an email/.test(who) && /Said no .*· 1 with an email/.test(who) && /Active customers .*· 1 with an email/.test(who) && /Former customers .*· 1 with an email/.test(who), who);
  ok('the team phone\'s test lead is not counted anywhere', !/6 with an email/.test(who));
  ok('nothing can be sent before the message is written', await p.$eval('#bl-send', e => e.disabled));

  await p.click('button:has-text("Seasonal promotion")'); await p.waitForTimeout(300);
  ok('the preset fills the name, subject and body', (await p.inputValue('#bl-tag')) === 'fall2026' && /leaves are coming/.test(await p.inputValue('#bl-subject')) && /\{price\}/.test(await p.inputValue('#bl-body')));
  const pv = await p.textContent('#bl-preview');
  ok('the preview is the first person\'s actual email, filled in, with the legal footer', /To: quinn@gmail\.com/.test(pv) && /Subject: Quoted, your yard price is still good/.test(pv) && /Your price of \$85\/mo for weekly still stands/.test(pv) && /Reply STOP/.test(pv) && /St\. Peters, MO/.test(pv), pv.slice(0, 300));
  const status = await p.textContent('#bl-status');
  ok('it says who is left out and why', /1 with no email/.test(status) && /1 asked not to be emailed/.test(status) && /1 already got “fall2026”/.test(status) && /1 duplicate address/.test(status), status);
  ok('the button counts the real audience: Quinn, Cal, Sam', /Send to 3 people/.test(await p.textContent('#bl-send')), await p.textContent('#bl-send'));

  // widen to active customers too
  await p.$$eval('#bl-who input', els => els[2].click()); await p.waitForTimeout(200);
  ok('ticking Active customers adds Ann', /Send to 4 people/.test(await p.textContent('#bl-send')));
  await p.click('#bl-send'); await p.waitForTimeout(1200);
  const blast = posts.find(x => x.action === 'blast');
  ok('one signed post carries the message once and the people as small records', blast && blast.key && blast.tag === 'fall2026' && /\{first\}/.test(blast.subject) && /Reply STOP/.test(blast.body) && blast.to.length === 4 && blast.to.every(r => r.id && r.email && r.first), blast && JSON.stringify(blast.to));
  ok('each person\'s record has their price and plan words', blast.to.some(r => r.id === 'q2' && r.price === '$75/mo' && r.plan === 'every other week'));
  const out = (await p.textContent('#bl-out')).replace(/\s+/g, ' ');
  ok('the result says what went and what did not', /3 emails sent as “fall2026”/.test(out) && /1 not sent: Called \(Invalid email\)/.test(out), out);
  const quinn = await p.evaluate(() => fuParse(leads.filter(l => l.id === 'q1')[0].crmnotes).em);
  ok('the sent ones are stamped on the phone too', /^fall2026@\d{4}-\d{2}-\d{2}$/.test(quinn), quinn);
  await p.waitForTimeout(300);
  ok('and would not be picked again for the same promotion', /Send to 1 person/.test(await p.textContent('#bl-send')) && /4 already got “fall2026”/.test(await p.textContent('#bl-status')), await p.textContent('#bl-status'));
  ok('the card shows what they were sent', /emailed: fall2026 on \d{4}-\d{2}-\d{2}/.test(await p.textContent('#card-q1')));

  /* ---- the opt-out, from the card ---- */
  await p.evaluate(() => openMore('a1')); await p.waitForTimeout(200);
  await p.click('#card-a1 .noem-box'); await p.waitForTimeout(400);
  const noem = posts.find(x => x.action === 'update' && x.id === 'a1' && /\[NOEM:(1|\d{4}-\d\d-\d\d)\]/.test(x.notes));
  ok('No marketing emails writes the marker', !!noem, JSON.stringify(posts.filter(x => x.id === 'a1').slice(-1)));
  await p.click('button:has-text("Referral ask")'); await p.waitForTimeout(300);
  ok('the referral preset goes to active customers only, and Ann is now left out', /Send to 0 people/.test(await p.textContent('#bl-send')) && /1 asked not to be emailed/.test(await p.textContent('#bl-status')), await p.textContent('#bl-status'));
  ok('the win-back preset skips accounts closed over money', (await p.click('button:has-text("Win-back")'), await p.waitForTimeout(300), /Send to 1 person/.test(await p.textContent('#bl-send'))) && /To: gus@gmail\.com/.test(await p.textContent('#bl-preview')));
  /* ---- before Corey's Microsoft setup: nothing can be sent, and it says so ---- */
  officeUp = false;
  await p.click('#blastPanel button:has-text("Close")'); await p.waitForTimeout(200);
  await p.click('#blastBtn'); await p.waitForTimeout(600);
  await p.click('button:has-text("Win-back")'); await p.waitForTimeout(300);
  ok('with the office mailbox not connected the Send button stays off and the panel says why, in plain words', await p.$eval('#bl-send', e => e.disabled) && /Customer emails are off: the office mailbox is not connected yet/.test(await p.textContent('#bl-quota')) && /Nothing is ever sent from a Gmail address/.test(await p.textContent('#bl-quota')), await p.textContent('#bl-quota'));
  ok('and every automatic switch, all eleven, carries the same warning', (await p.$$eval('#blastPanel .office-note', ns => ns.filter(n => /Waits for the office mailbox/.test(n.textContent)).length)) === 11);
  const before = posts.filter(x => x.action === 'blast').length;
  await p.evaluate(() => sendBlast());
  await p.waitForTimeout(300);
  ok('even called directly, nothing is posted', posts.filter(x => x.action === 'blast').length === before && /office mailbox is not connected/.test(await p.textContent('#toast')));
  /* ---- opted out: the list, and taking someone off by the address they replied from ---- */
  {
    await p.evaluate(() => { renderOptOuts(); }); await p.waitForTimeout(150);
    const n0 = parseInt(await p.textContent('#oo-count'), 10);
    await p.click('button:has-text("Show the list")'); await p.waitForTimeout(150);
    ok('the Email panel counts and lists everyone who has opted out, with their address and what they are to us', n0 >= 1 && /Opted Out Olive/.test(await p.textContent('#oo-list')) && /olive@gmail\.com/.test(await p.textContent('#oo-list')) && (await p.$$('#oo-list .oo-row')).length === n0, await p.textContent('#oo-list'));
    await p.fill('#oo-email', 'nobody@nowhere.com'); await p.click('button:has-text("Take them off")'); await p.waitForTimeout(150);
    ok('an address nobody has says so and changes nothing', /Nobody in the tracker has nobody@nowhere\.com/.test(await p.textContent('#oo-msg')) && parseInt(await p.textContent('#oo-count'), 10) === n0);
    const before = posts.length;
    await p.fill('#oo-email', '  QUINN@gmail.com '); await p.click('button:has-text("Take them off")'); await p.waitForTimeout(300);
    const ups = posts.slice(before).filter(x => x.action === 'update');
    ok('the address from a STOP reply takes off every card that carries it, whatever the capitals, dated today, and tells the script', /is off the email list \(2 cards with that address\)/.test(await p.textContent('#oo-msg')) && ups.length === 2 && ups.every(u => /\[NOEM:\d{4}-\d\d-\d\d\]/.test(u.notes)) && ups.map(u => u.id).sort().join() === 'q1,q4' && parseInt(await p.textContent('#oo-count'), 10) === n0 + 2 && /Quoted Quinn[^]*since \d{4}-\d\d-\d\d/.test(await p.textContent('#oo-list')), await p.textContent('#oo-msg'));
    ok('they are out of the next send at once', await p.evaluate(() => { blastPick = { quotes: true, saidno: true, active: true, gone: true }; return !blastAudience().list.some(l => /quinn@gmail\.com/i.test(l.email)); }));
    await p.fill('#oo-email', 'quinn@gmail.com'); await p.click('button:has-text("Take them off")'); await p.waitForTimeout(200);
    ok('doing it twice says they were already off, and posts nothing more', /was already off the email list/.test(await p.textContent('#oo-msg')) && posts.slice(before).filter(x => x.action === 'update').length === 2);
  }

  /* ---- designed emails: a finished email with a moving header, previewed, tested, then sent ---- */
  {
    const gif = fs.readFileSync(path.join(ROOT, 'email', 'thanksgiving-2026.gif'));
    ok('the header picture is a real animated GIF on the site, small enough to travel inside an email', gif.slice(0, 6).toString() === 'GIF89a' && gif.length < 600000 && gif.includes(Buffer.from('NETSCAPE2.0')), gif.length + ' bytes');
    { const g2 = fs.readFileSync(path.join(ROOT, 'email', 'gift-week2.gif'));
      ok('the Winter Off email uses the flyer with moving snow: an animated GIF small enough to travel inside an email, and the design points at it', g2.slice(0, 6).toString() === 'GIF89a' && g2.includes(Buffer.from('NETSCAPE2.0')) && g2.length < 600000 && /key: 'winter26'[^}]*hero: 'gift-week2\.gif'/.test(fs.readFileSync(path.join(ROOT, 'hq-8k3v51', 'index.html'), 'utf8')), g2.length + ' bytes'); }
    officeUp = true;
    const annWas = await p.evaluate(() => { const l = leads.filter(x => x.id === 'a1')[0], was = l.crmnotes; const m = fuParse(l.crmnotes); m.noem = ''; l.crmnotes = fuCompose(m); officeMail = true; officeFrom = 'info@clpropetservices.com'; renderDesign(); return was; }); await p.waitForTimeout(300);
    const src = await p.getAttribute('#de-preview', 'srcdoc');
    ok('the Email panel opens on the Thanksgiving design with every word filled in and changeable', /Thanksgiving \+ snow notice/.test(await p.textContent('#de-picks')) && /Happy Thanksgiving, \{first\}!/.test(await p.inputValue('#de-subject')) && /Thanksgiving is this Thursday/.test(await p.inputValue('#de-rows')) && /big snow/.test(await p.inputValue('#de-rows')) && /taken care of this week/.test(await p.inputValue('#de-rows')));
    ok('the preview is the real email for the first customer: the greeting up front, the picture, the notice, the footer', /<h1[^>]*>Happy Thanksgiving, Active!<\/h1>/.test(src) && /<img src="\/email\/thanksgiving-2026\.gif" width="600" alt="Happy Thanksgiving from CL Professional Pet Services"/.test(src) && /A heads-up about this week/.test(src) && /Your yard is covered/.test(src) && /reply STOP/.test(src) && /Unsubscribe<\/a>/.test(src) && /\(636\) 375-4342/.test(src), src.slice(0, 300));
    ok('it is built the way Outlook needs: tables, widths and colours written on the cells, no scripts, no outside styles', /<table role="presentation"/.test(src) && /<!--\[if mso\]>/.test(src) && /bgcolor="#FFFFFF"/.test(src) && !/<script|<link|@import|background-image/i.test(src));
    ok('only active customers with an email are counted', /Send to 1 active customer$/.test((await p.textContent('#de-send')).trim()) && !(await p.$eval('#de-send', e => e.disabled)), await p.textContent('#de-send'));
    await p.fill('#de-rows', '❄️ | Snow day | We <b>will</b> be out Friday instead.'); await p.waitForTimeout(200);
    const src2 = await p.getAttribute('#de-preview', 'srcdoc');
    ok('changing the words changes the preview, and anything typed is shown as words, never run as code', /Snow day/.test(src2) && /We &lt;b&gt;will&lt;\/b&gt; be out Friday instead\./.test(src2) && !/Thanksgiving is this Thursday/.test(src2));
    const n0 = posts.filter(x => x.action === 'blast').length;
    await p.click('#de-test'); await p.waitForTimeout(600);
    const tp = posts.filter(x => x.action === 'blast').pop();
    ok('Send a test posts the email once for the office only: the picture named for embedding, nobody on the list', posts.filter(x => x.action === 'blast').length === n0 + 1 && tp.test === true && !tp.to && tp.tag === 'thanksgiving26' && /src="cid:hero"/.test(tp.html) && /\{first\}/.test(tp.html) && tp.images.length === 1 && tp.images[0].cid === 'hero' && tp.images[0].url === 'https://clpropetservices.com/email/thanksgiving-2026.gif' && JSON.stringify(tp).length < 19000 && /Test sent to info@clpropetservices\.com/.test(await p.textContent('#de-status')), JSON.stringify(tp).length + ' ' + await p.textContent('#de-status'));
    await p.click('#de-send'); await p.waitForTimeout(1200);
    const sp = posts.filter(x => x.action === 'blast').pop();
    ok('Send goes to the active customer, by id and first name, under the design\'s name', !sp.test && sp.tag === 'thanksgiving26' && sp.to.length === 1 && sp.to[0].id === 'a1' && sp.to[0].email === 'ann@gmail.com' && sp.to[0].first === 'Active', JSON.stringify(sp.to));
    ok('afterwards it says how many went, the card carries the date, and a second press reaches nobody', /1 sent\./.test(await p.textContent('#de-status')) && /Send to 0 active customers/.test(await p.textContent('#de-send')) && await p.$eval('#de-send', e => e.disabled) && await p.evaluate(() => /thanksgiving26@\d{4}-\d\d-\d\d/.test(fuParse(leads.filter(l => l.id === 'a1')[0].crmnotes).em)), await p.textContent('#de-status'));
    {
      const R2 = await p.evaluate(() => {
        designPick('gift26'); const d = designOf(), ann = leads.filter(l => l.id === 'a1')[0], gus = leads.filter(l => l.id === 'g1')[0], code = designCode(ann, d);
        const html = designHtml(d, { subject: d.subject, head: d.head, intro: d.intro, rows: d.rows, close: d.close }, 'cid:hero');
        const today = new Date().toISOString().slice(0, 10);
        [ann, gus].forEach(l => { const m = fuParse(l.crmnotes); m.em = (m.em ? m.em + ',' : '') + 'gift26@' + today; l.crmnotes = fuCompose(m); });
        const before = designStats(d);
        views.push({ id: 'vx1', type: 'VIEW', name: 'gift-week1', yard: 'sx1', service: 'Email', notes: 'how=utm:email em=' + code, created: new Date().toISOString() });
        views.push({ id: 'vx2', type: 'VIEW', name: 'quote', yard: 'sx1', service: 'Email', notes: 'how=utm:email em=' + code, created: new Date().toISOString() });
        views.push({ id: 'vx3', type: 'VIEW', name: 'home', yard: 'sx9', service: 'Email', notes: 'how=utm:email', created: new Date().toISOString() });
        views.push({ id: 'vx4', type: 'VIEW', name: 'home', yard: 'sx8', service: 'Email', notes: 'how=utm:email em=ffffffffff', created: new Date().toISOString() });
        const s = designStats(d); designPreview();
        return { code, same: designCode(ann, d) === code, other: designCode(gus, d), thx: designCode(ann, EMAIL_DESIGNS[0]), links: (html.match(/href="[^"]*"/g) || []).filter(h => /clpropetservices\.com/.test(h)), before: before.clickers.length, sent: s.sent, who: s.clickers.map(c => c.l.name + ':' + Object.keys(c.pages).join('+')), other2: s.other, text: document.getElementById('de-stats').textContent.replace(/\s+/g, ' ') };
      });
      ok('each person\'s click code is ten hex characters, the same every time, different per person and per email, and never their id or phone', /^[0-9a-f]{10}$/.test(R2.code) && R2.same && R2.other !== R2.code && R2.thx !== R2.code && !/a1|6363750009/.test(R2.code), JSON.stringify(R2));
      ok('the tracker makes the same click code the script does (the same fixed example), using the script\'s salt when it has one', await p.evaluate(() => { const was = mailSalt; mailSalt = 'saltsalt'; const c = designCode({ id: 'a1' }, { key: 'gift26' }); mailSalt = was; return c; }) === '0405fe0003');
      ok('the footer has an Unsubscribe link carrying the email\'s name and the code slot, and still says reply STOP', R2.links.some(h => /href="https:\/\/clpropetservices\.com\/unsubscribe\/\?d=gift26&amp;e=\{code\}"/.test(h)), R2.links.join(' '));
      ok('every link to our site in the email carries the code slot and the email tag', R2.links.length >= 4 && R2.links.every(h => /e=\{code\}/.test(h)) && R2.links.filter(h => /utm_source=email/.test(h)).length === 3, R2.links.join(' '));
      ok('results: who it went to, who clicked and what they looked at; a code that matches nobody is nobody; an email click with no code is counted apart', R2.before === 0 && R2.sent === 2 && R2.who.join() === 'Active Ann:gift-week1+quote' && R2.other2 === 1, JSON.stringify(R2));
      ok('the Results panel shows it as tiles and names, and says plainly that opens are not counted', /Results: sent \d{4}-\d\d-\d\d/.test(R2.text) && /2\s*sent/.test(R2.text) && /1\s*clicked \(50%\)/.test(R2.text) && /Active Ann/.test(R2.text) && /gift page, quote form/.test(R2.text) && /opens are not/.test(R2.text), R2.text);
      await p.evaluate(() => designPick('thanksgiving26')); await p.waitForTimeout(150);
    }
    ok('the panel still fits the phone', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  }
  ok('no page errors', errs.length === 0, errs.join('; '));
  await ctx.close(); await b.close();
  done();
})();
