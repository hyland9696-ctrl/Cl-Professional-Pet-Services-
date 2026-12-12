/* The competitor mystery-shop log.

   Jesse: "test our competitors to see how fast they answer back and what
   their pricing is and how they answer and to see if it's automatic or
   not... an average of how everyone's pricing is, how much their speed time
   is." He sends each request himself; the tracker keeps the script he types
   from, stamps the two moments, and adds it up beside our own figures. */
const { ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const { ok, done } = reporter();

(async () => {
  const b = await launch();
  const ctx = await b.newContext({ viewport:{ width:430, height:932 }, permissions: ['clipboard-read', 'clipboard-write'] });
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const posts = [];
  const now = Date.now(), iso = ms => new Date(now - ms).toISOString();
  const rows = [
    { id:'L1', type:'ENQUIRY', name:'New Nora', phone:'6363754301', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'new', crmnotes:'', created: iso(0) },
    // already on file from another phone: asked 5 hours ago, answered after 2 hours by an automatic text, $20 a visit, $0 to start
    { id:'cfgA', type:'CONFIG', name:'comp_poop911', status:'config', crmnotes:'', created: iso(1000), notes: JSON.stringify({ id:'poop911', name:'POOP 911', url:'https://www.poop911.com/', sent: iso(5 * 3600000), reply: iso(3 * 3600000), replyBy:'text', auto:'auto', price:'20', per:'visit', initial:'0', via:'form' }) },
    // asked two days ago, nothing since
    { id:'cfgB', type:'CONFIG', name:'comp_doodycalls', status:'config', crmnotes:'', created: iso(1000), notes: JSON.stringify({ id:'doodycalls', name:'DoodyCalls', url:'https://doodycalls.com/st-louis', sent: iso(48 * 3600000) }) },
  ];
  stubNetwork(p, {});
  await p.route('**/script.google.com/**', r => { let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {} if (body.action === 'lead') posts.push(body); return r.fulfill({ contentType:'application/json', body: JSON.stringify(body.action === 'lead' ? { ok:true } : { ok:true, leads: rows, me:{ role:'owner', name:'Owner' } }) }); });
  await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1200);
  const txt = async sel => ((await p.$eval(sel, e => e.innerText)) || '').replace(/\s+/g, ' ');

  ok('a Competitors button sits with the other tools, for the owner login', await p.isVisible('#compBtn'));
  await p.click('#compBtn'); await p.waitForTimeout(300);
  ok('it opens a starting list of local companies with their sites to open', (await p.$$('#compPanel .cc')).length >= 23 && /Tidy Tails/.test(await txt('#compPanel')) && /Scoop The Lou/.test(await txt('#compPanel')) && /Little Stinkers of MO/.test(await txt('#compPanel')) && (await p.$$eval('#compPanel .cc a[target=_blank]', a => a.every(x => /^https:\/\//.test(x.href) && x.rel.includes('noopener')))));
  let s = await txt('#cp-score');
  ok('what the other phone logged is counted: 2 asked, 1 answered, 1 silent for over a day', /2 of \d+ asked for a quote/.test(s) && /1 · 1 silent/.test(s), s);
  ok('the one answer took 2 hours and was automatic', /2h 0m typical time to first answer/.test(s) && /100% first answer was automatic \(1 of 1\)/.test(s), s);
  ok('a $20-a-visit quote is compared as a month of weekly service, $87', /\$87 average a month, weekly/.test(s) && /≈ \$87\/mo weekly/.test(await txt('#comp-poop911')), s);
  ok('the one still waiting says how long, and sorts to the top', /waiting 2\.0 days/.test(await txt('#comp-doodycalls')) && (await p.$eval('#compPanel .cc', e => e.id)) === 'comp-doodycalls' && (await p.evaluate(() => { const ids = COMP_SEED.map(c => c.id); return new Set(ids).size === ids.length && COMP_SEED.every(c => !c.url || /^https:\/\//.test(c.url)); })));

  // the script: typed once, copied into each form, kept on this phone only
  await p.fill('#shop-name', 'Pat Example'); await p.dispatchEvent('#shop-name', 'change');
  await p.fill('#shop-zip', '63376'); await p.dispatchEvent('#shop-zip', 'change'); await p.waitForTimeout(200);
  await p.fill('#shop-dogs', '2'); await p.dispatchEvent('#shop-dogs', 'change'); await p.waitForTimeout(200);
  ok('the shopper details stay on the phone: nothing about them is posted', posts.length === 0 && JSON.parse(await p.evaluate(() => localStorage.getItem('clpps_shop'))).name === 'Pat Example');
  ok('the script box stays open while it is being filled in', await p.isVisible('#shop-email'));
  await p.click('#cp-script .row:has(#shop-name) button'); await p.waitForTimeout(200);
  ok('Copy puts a detail on the clipboard, ready to paste into their form', (await p.evaluate(() => navigator.clipboard.readText())) === 'Pat Example');
  const us = await txt('#cp-us');
  ok('our own price for the same ZIP and dogs sits beside theirs, with the gap', /Us, for the same request: \$\d+\/mo weekly \(\$\d+ (above|below) their average\)/.test(us) && /their average start-up fee \$0, ours \$40/.test(us), us);

  // shopping one: sent now, answered now
  await p.click('#comp-tidytails button:has-text("I sent it just now")'); await p.waitForTimeout(300);
  ok('I sent it stamps the time and saves it as a setting both owner phones share', posts.length === 1 && posts[0].lead.type === 'CONFIG' && posts[0].lead.name === 'comp_tidytails' && !!JSON.parse(posts[0].lead.notes).sent && !!posts[0].key);
  ok('nothing of the shopper\'s is in what was saved', !/Pat Example/.test(JSON.stringify(posts)));
  await p.click('#comp-tidytails button:has-text("They answered just now")'); await p.waitForTimeout(300);
  await p.selectOption('#comp-tidytails select >> nth=1', 'text'); await p.waitForTimeout(200);
  await p.selectOption('#comp-tidytails select >> nth=2', 'person'); await p.waitForTimeout(200);
  await p.fill('#comp-tidytails input[placeholder="0"]', '70'); await p.dispatchEvent('#comp-tidytails input[placeholder="0"]', 'change'); await p.waitForTimeout(300);
  s = await txt('#cp-score');
  const saved = JSON.parse(posts[posts.length - 1].lead.notes);
  ok('answered, by text, a real person, $70 a month: all on the card and in the save', saved.replyBy === 'text' && saved.auto === 'person' && saved.price === '70' && /answered in 1 min/.test(await txt('#comp-tidytails')), JSON.stringify(saved));
  ok('the scoreboard moves: 3 asked, 2 answered, half automatic, prices $70 to $87', /3 of \d+ asked/.test(s) && /50% first answer was automatic \(1 of 2\)/.test(s) && /\$70 to \$87/.test(s), s);
  // the time can be put right by hand when the button was tapped late
  await p.fill('#comp-tidytails input[type=datetime-local] >> nth=0', new Date(now - 3 * 3600000 - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16)); await p.dispatchEvent('#comp-tidytails input[type=datetime-local] >> nth=0', 'change'); await p.waitForTimeout(300);
  ok('a time tapped late can be corrected, and the answer time follows', /answered in 3h [01]m/.test(await txt("#comp-tidytails")), await txt('#comp-tidytails'));

  // add and remove
  await p.fill('#cp-name', 'Scoop Dogs STL'); await p.fill('#cp-url', 'scoopdogs.example'); await p.click('#compPanel button:has-text("Add")'); await p.waitForTimeout(300);
  ok('a company you know can be added, with its site', /Scoop Dogs STL/.test(await txt('#compPanel')) && /"url":"https:\/\/scoopdogs\.example"/.test(posts[posts.length - 1].lead.notes));
  { // "Don't double them up": the same company is one card, however it is typed
    const before = (await p.$$('#compPanel .cc')).length, n0 = posts.length;
    for (const [nm, url] of [['scoop the lou', ''], ['Scoop The Lou LLC', 'https://scoopthelou.com/'], ['Different Name', 'www.littlestinkersofmo.com/quote'], ['TIDY TAILS!', '']]){
      await p.fill('#cp-name', nm); await p.fill('#cp-url', url); await p.click('#compPanel button:has-text("Add")'); await p.waitForTimeout(250); }
    ok('adding a company already on the list, by name or by website, adds nothing and says so', (await p.$$('#compPanel .cc')).length === before && posts.length === n0, (await p.$$('#compPanel .cc')).length + ' vs ' + before);
    ok('two saved cards for one company show as one, keeping the one with work on it', await p.evaluate(() => { config['comp_dupe1'] = { value: JSON.stringify({ id:'dupe1', name:'Doggie Doodies LLC', url:'https://doggiedoodies.com/quote', sent: new Date().toISOString() }), created: new Date().toISOString() }; const all = compAll().filter(c => /doggie/i.test(c.name)); delete config['comp_dupe1']; return all.length === 1 && all[0].id === 'dupe1'; }));
    ok('Super Scoopers and Sooper Scoopers, both of St. Peters, are one card', (await p.evaluate(() => compAll().filter(c => /s[ou]+per scoopers/i.test(c.name)).length)) === 1);
  }
  p.once('dialog', d => d.accept());
  await p.click('#comp-poofighterz button:has-text("Notes")'); await p.waitForTimeout(200);
  await p.click('#comp-poofighterz button:has-text("Remove")'); await p.waitForTimeout(300);
  ok('and one that is not a real competitor can be taken off', !(await p.$('#comp-poofighterz')) && JSON.parse(posts[posts.length - 1].lead.notes).gone === 1);
  ok('a hostile company name is drawn as text', await p.evaluate(() => { config['comp_x'] = { value: JSON.stringify({ id:'x', name:'<img src=x onerror="window.__pwn=1">', url:'javascript:alert(1)', notes:"');window.__pwn=2;//" }), created: new Date().toISOString() }; renderComp(); return !window.__pwn && !document.querySelector('#comp-x img') && !document.querySelector('#comp-x a'); }));
  await p.evaluate(() => lockTracker && (window.confirm = () => true, lockTracker()));
  ok('Lock clears the shopper details from the phone', (await p.evaluate(() => localStorage.getItem('clpps_shop'))) === null);
  ok('nothing threw', errs.length === 0, errs.join(' | '));
  await b.close();
  done();
})();
