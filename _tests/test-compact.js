/* The tracker as a phone opens it now.

   Jesse, after the page had grown heavy: "let's look back through it and see
   if there's anything that we can condense, improve". Measured on his live
   data: a card was 600 to 760px, so 262 cards took about 210 screens to
   scroll; the page opened on All; the Email panel ran 5.8 screens.

   Every other test file runs against whole cards on the All view (lib.js
   sets that), so this one checks the real defaults. */
const { ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const { ok, done } = reporter();

const NOW = new Date('2026-10-02T12:00:00');
const day = n => { const d = new Date(NOW); d.setDate(d.getDate() + n); return d.toISOString(); };
const key = n => day(n).slice(0, 10);
let n = 0;
const L = o => Object.assign({ id: 'L' + (++n), type:'ENQUIRY', zip:'63376', dogs:'1', service:'weekly',
  price:'$85/mo, weekly service, 1 dog', status:'new', crmnotes:'[QA:w] ', created: day(0) }, o);
const ROWS = [
  L({ name:'New Nora', phone:'6363754301', email:'n@gmail.com', created: day(0) }),                                             // L1
  L({ name:'Called Carl', phone:'6363754302', email:'c@gmail.com', status:'called', crmnotes:'[FU:' + key(-1) + '] [ATT:1@' + key(-2) + '] [QA:w] ', created: day(-3) }),   // L2
  L({ name:'Accepted Ann', phone:'6363754303', email:'a@gmail.com', type:'ACTIVATE', crmnotes:'[IC:w] [QA:a] ', created: day(-1) }),   // L3
  L({ name:'Closed Chris', phone:'6363754304', email:'ch@gmail.com', type:'ACTIVATE', status:'closed', crmnotes:'[CD:' + key(-30) + '] [DAY:tue] [QA:a] ', created: day(-40) }),   // L4
  L({ name:'Passed Pat', phone:'6363754305', email:'p@gmail.com', status:'lost', address:'12 Oak St, St. Peters, MO 63376', crmnotes:'[QA:w] went elsewhere', created: day(-8) }),   // L5
  L({ name:'Refused Rita', phone:'6363754306', email:'r@gmail.com', type:'DECLINED', crmnotes:'[QA:d] ', created: day(-2) }),   // L6: said no on the site, still status new
  L({ name:'Gone Gary', phone:'6363754307', email:'g@gmail.com', status:'cancelled', crmnotes:'[CD:' + key(-200) + '] [CX:' + key(-20) + '] [CXR:price] [QA:a] ', created: day(-220) }),   // L7
];
for (let i = 0; i < 30; i++) ROWS.push(L({ name:'Customer ' + i, phone:'63655501' + String(i).padStart(2, '0'), status:'closed', type:'ACTIVATE', crmnotes:'[CD:' + key(-60) + '] [DAY:wed] [QA:a] ', created: day(-70 - i) }));

async function open(b){
  const p = await b.newPage({ viewport:{ width:430, height:932 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.clock.install({ time: NOW });
  // before stubNetwork: tells lib.js to leave the real defaults alone
  await p.addInitScript(() => { try { sessionStorage.setItem('real-defaults', '1'); } catch (e) {} });
  stubNetwork(p, { leads: ROWS });
  await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1200);
  return { p, errs };
}
const ids = p => p.$$eval('#list .card', els => els.map(e => e.id.replace('card-', '')));

(async () => {
  const b = await launch();
  const { p, errs } = await open(b);

  /* ---- it opens on what is waiting on us ---- */
  ok('the page opens on To do', await p.$eval('#chips .chip.on', e => /To do/.test(e.textContent)));
  const first = (await ids(p)).sort().join(',');
  ok('To do is the new lead, the called one and the one who wants to start; not customers, not the ones who said no', first === 'L1,L2,L3', first);
  ok('the chip counts them', /To do \(3\)/.test(await p.textContent('#chips')));
  ok('the filter chips are one row that slides sideways', await p.$eval('#chips', e => e.getBoundingClientRect().height < 60 && e.scrollWidth > e.clientWidth), String(await p.$eval('#chips', e => e.getBoundingClientRect().height)));
  ok('and the page itself does not slide sideways', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));

  /* ---- two lines each ---- */
  const hs = await p.$$eval('#list .card', els => els.map(e => e.getBoundingClientRect().height));
  ok('each card is two lines, under 90px (a whole card was 600 to 760)', hs.every(h => h < 90), hs.join(','));
  const nora = (await p.textContent('#card-L1')).replace(/\s+/g, ' ');
  ok('a short card names the person, the town, the price and the next thing to do', /New Nora/.test(nora) && /St\. Peters/.test(nora) && /\$85\/mo/.test(nora) && /Call them|Not called yet/.test(nora), nora);
  ok('an overdue follow-up says so', /Follow-up due/.test(await p.textContent('#card-L2')));
  ok('somebody who said yes says so', /WANTS TO START/.test(await p.textContent('#card-L3')) && /book the first visit/.test(await p.textContent('#card-L3')));
  ok('no phone number or email is on the short card', !/636|@/.test(nora));

  /* ---- tap to open, tap to close ---- */
  await p.click('#card-L1'); await p.waitForTimeout(200);
  ok('a tap opens the whole card where it sits', await p.isVisible('#note-L1') && await p.isVisible('#card-L1 .stbtns') && (await ids(p)).length === 3);
  ok('the others stay short', await p.$eval('#card-L2', e => e.classList.contains('mini')));
  await p.fill('#note-L1', 'gate code 1234'); await p.click('#card-L1 .notes button'); await p.waitForTimeout(300);
  ok('saving a note leaves the card open', await p.isVisible('#note-L1') && (await p.inputValue('#note-L1')) === 'gate code 1234');
  await p.click('#card-L1 .cardclose'); await p.waitForTimeout(200);
  ok('Close folds it back to two lines', await p.$eval('#card-L1', e => e.classList.contains('mini')));

  /* ---- everybody else is one tap along ---- */
  await p.click('#chips .chip:has-text("All")'); await p.waitForTimeout(300);
  ok('All shows every lead', (await ids(p)).length === ROWS.length, String((await ids(p)).length));
  const total = await p.evaluate(() => document.getElementById('list').getBoundingClientRect().height);
  ok('37 cards scroll in under four phone screens (37 whole cards took about 26)', total < 932 * 4, Math.round(total) + 'px');
  ok('an active customer shows their day', /Tue/.test(await p.textContent('#card-L4 .next')));
  ok('a closed account says closed', /CLOSED/.test(await p.textContent('#card-L7')));

  /* ---- a search looks at everybody, whichever view is on ---- */
  await p.click('#chips .chip:has-text("To do")'); await p.waitForTimeout(200);
  await p.fill('#search', 'Closed Chris'); await p.waitForTimeout(300);
  ok('searching from To do still finds a customer', (await ids(p)).join(',') === 'L4' && /Searching everyone/.test(await p.textContent('#viewhint')));
  await p.fill('#search', ''); await p.waitForTimeout(300);

  /* ---- a jump from a dashboard lands on the opened card ---- */
  await p.evaluate(() => jumpToLead('L5')); await p.waitForTimeout(300);
  ok('jumping to a lead opens its card', await p.isVisible('#note-L5') && !(await p.$eval('#card-L5', e => e.classList.contains('mini'))));

  /* ---- one Reach out box on a past customer's card ---- */
  const pat = (await p.textContent('#card-L5')).replace(/\s+/g, ' ');
  ok('the win-back offer and the check-in share one row of buttons', await p.$eval('#card-L5 .wb-card', e => !!e.querySelector('a.wb-text') && !!e.querySelector('.qc-card a.qc-text')) && (await p.$$('#card-L5 .qc-card')).length === 1);
  ok('the reasoning is a tap away, not on the card face', await p.$eval('#card-L5 details.wb-more', e => !e.open) && /They will be told|No price can be worked out/.test(pat));
  ok('the best day is still on the face', await p.isVisible('#card-L5 .wb-day'));
  const patH = await p.$eval('#card-L5', e => e.getBoundingClientRect().height);
  ok('that card stays under 560px with both sets of buttons on it', patH < 560, Math.round(patH) + 'px');

  /* ---- the old view is one tap away, and remembered ---- */
  await p.click('#cardsBtn'); await p.waitForTimeout(400);
  ok('Full cards brings every whole card back', await p.isVisible('#note-L4') && await p.isVisible('#note-L7') && /Short cards/.test(await p.textContent('#cardsBtn')));
  await p.reload(); await p.waitForTimeout(1200);
  ok('and the choice survives a reload', await p.isVisible('#note-L1') && (await p.evaluate(() => localStorage.getItem('clpps_cards'))) === 'full');
  await p.click('#cardsBtn'); await p.waitForTimeout(300);
  ok('Short cards goes back', await p.$eval('#card-L1', e => e.classList.contains('mini')));

  /* ---- a $75 initial clean for a heavy yard ---- */
  await p.evaluate(() => { const l = leads.find(x => x.id === 'L1'); l.crmnotes = '[IC:75] [QA:w] '; render(); openCard('L1'); });
  ok('a card with the $75 initial clean says so', /Initial clean fee: \$75 on the first invoice/.test(await p.textContent('#card-L1')));
  await p.evaluate(() => editLead('L1')); await p.waitForTimeout(200);
  ok('the form offers $40 standard, $75 and waived, and opens on the card\'s $75', (await p.$$eval('#m-ic option', o => o.map(e => e.value).join('|'))) === '|75|w' && (await p.inputValue('#m-ic')) === '75');
  ok('the money maths uses it: $75 for this card, $40 for a standard one, nothing when waived', await p.evaluate(() => icFee({ ic: '75' }) === 75 && icFee({ ic: '' }) === 40 && icFee({ ic: 'w' }) === 0 && icFee({ ic: "x');alert(1)" }) === 40));
  await p.evaluate(() => { try { toggleAdd(); } catch (e) {} });

  /* ---- a yes on a card we had given up on ---- */
  await p.evaluate(() => { auths['L5'] = '2026-10-01'; setFilter('todo'); });
  ok('somebody marked not interested who later says yes goes straight onto To do, in red', (await ids(p)).includes('L5') && /SAID YES/.test(await p.textContent('#card-L5')) && /Said yes Oct 1: put them in Sweep&Go/.test(await p.textContent('#card-L5 .next')), await p.textContent('#card-L5'));
  await p.evaluate(() => { delete auths['L5']; render(); });

  /* ---- nothing waiting ---- */
  await p.evaluate(() => { leads.forEach(l => { if (l.status !== 'closed' && l.status !== 'cancelled') l.status = 'lost'; }); render(); });
  ok('an empty To do says so and offers everyone', /Nothing is waiting on you/.test(await p.textContent('#list')) && await p.isVisible('#list button'));

  /* ---- the toolbar ---- */
  await p.evaluate(() => toggleToolMore(true)); await p.waitForTimeout(200);
  ok('More shows Email and Import but not the rare ones', await p.isVisible('#blastBtn') && await p.isVisible('#importBtn') && !(await p.isVisible('#lockBtn')) && !(await p.isVisible('#whoBtn')) && !(await p.isVisible('#testBtn')));
  await p.click('#toolSetBtn'); await p.waitForTimeout(200);
  ok('Settings opens Who am I, Test leads, Download CSV, Copy emails and Lock', await p.$eval('#toolset', e => [...e.querySelectorAll('button')].filter(x => x.offsetParent !== null).length) === 5 && await p.isVisible('#lockBtn'));

  /* ---- the Email panel in tabs ---- */
  await p.click('#blastBtn'); await p.waitForTimeout(400);
  const shown = () => p.$$eval('#blastPanel > [data-et]', els => [...new Set(els.filter(e => e.offsetParent !== null).map(e => e.getAttribute('data-et')))].sort().join(','));
  ok('it opens on Send an email, with the designed emails first', (await shown()) === 'send' && await p.isVisible('#designBox') && !(await p.isVisible('#bl-send')) && !(await p.isVisible('#optOutBox')), await shown());
  await p.click('#plainBtn'); await p.waitForTimeout(200);
  ok('the plain email opens under its own heading', await p.isVisible('#bl-send') && await p.isVisible('#bl-subject'));
  await p.click('#em-tabs .chip[data-tab="auto"]'); await p.waitForTimeout(200);
  ok('Automatic emails holds the switches and the calendar', (await shown()) === 'auto' && await p.isVisible('#campaign-cal') && !(await p.isVisible('#designBox')), await shown());
  await p.click('#em-tabs .chip[data-tab="text"]'); await p.waitForTimeout(200);
  ok('Text lists holds the neighbor promo and the quote check-in', (await shown()) === 'text' && /Neighbor promo by text/.test(await p.$eval('#blastPanel', e => e.innerText)) && /Quote check-in by text/.test(await p.$eval('#blastPanel', e => e.innerText)));
  await p.click('#em-tabs .chip[data-tab="out"]'); await p.waitForTimeout(200);
  ok('Opted out holds the list', (await shown()) === 'out' && await p.isVisible('#optOutBox'));
  const panelH = await p.$eval('#blastPanel', e => e.getBoundingClientRect().height);
  ok('the Opted out tab fits one screen', panelH < 932, Math.round(panelH) + 'px');
  await p.click('#blastBtn'); await p.click('#blastBtn'); await p.waitForTimeout(300);
  ok('the tab last used is remembered', (await shown()) === 'out');

  ok('nothing threw', errs.length === 0, errs.join(' | '));
  await b.close();
  done();
})();
