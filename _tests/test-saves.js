/* A tap must not be undone by a refresh.

   Jesse: "I'll press called and then it'll just go back to new, and I'll
   have to press call again before it'll actually save it... I even just
   updated a price and it changed it back to the old price." A save takes a
   few seconds to reach the sheet; a refresh that set off before it landed
   came back with the old row and the page believed it. Here the sheet takes
   three seconds to save, and refreshes are fired in the middle. */
const { ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const { ok, done } = reporter();

(async () => {
  const b = await launch();
  const p = await b.newPage({ viewport:{ width:430, height:932 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const now = new Date().toISOString();
  // the sheet, as the script would answer from it
  const sheet = { L1: { id:'L1', type:'ENQUIRY', name:'Slow Sam', phone:'6363751111', email:'s@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'new', crmnotes:'[QA:w] ', created: now, updated: now },
                  L2: { id:'L2', type:'ENQUIRY', name:'Fail Fay', phone:'6363752222', email:'f@gmail.com', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'new', crmnotes:'[QA:w] ', created: now, updated: now } };
  let failNext = false, saving = 0;
  stubNetwork(p, {});
  await p.route('**/script.google.com/**', async r => {
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {}
    if (body.action === 'update' || body.action === 'lead'){
      saving++;
      await new Promise(res => setTimeout(res, 3000));   // the sheet is slow to save
      saving--;
      if (failNext){ failNext = false; return r.fulfill({ contentType:'application/json', body: '{"ok":false,"error":"busy"}' }); }
      const id = body.id || (body.lead && body.lead.id), row = sheet[id];
      if (row){ if (body.status) row.status = body.status; if (body.notes) row.crmnotes = body.notes; if (body.lead) Object.assign(row, body.lead); row.updated = new Date().toISOString(); }
      return r.fulfill({ contentType:'application/json', body: '{"ok":true}' });
    }
    // a list: answers at once, from the sheet as it is right now
    return r.fulfill({ contentType:'application/json', body: JSON.stringify({ ok:true, leads: Object.values(sheet).map(x => Object.assign({}, x)) }) });
  });
  await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1200);
  const st = id => p.evaluate(i => (leads.find(l => l.id === i) || {}).status, id);
  const price = id => p.evaluate(i => (leads.find(l => l.id === i) || {}).price, id);
  const refresh = () => p.evaluate(() => loadLeads(false, null, true));

  await p.evaluate(() => setStatus('L1', 'called')); await p.waitForTimeout(150);
  ok('tapping Called shows Called at once', (await st('L1')) === 'called');
  await refresh(); await p.waitForTimeout(800);
  ok('a refresh that lands while the save is still on its way does not put it back to New', saving === 1 && (await st('L1')) === 'called', (await st('L1')) + ' saving=' + saving);
  await p.waitForTimeout(2600);
  await refresh(); await p.waitForTimeout(800);
  ok('once the sheet has it, a refresh agrees: Called, one tap', (await st('L1')) === 'called' && sheet.L1.status === 'called');

  // the price: an edit saved, then a refresh in the middle
  await p.evaluate(() => { editLead('L1'); document.getElementById('m-price').value = '$99/mo'; addManual(); }); await p.waitForTimeout(150);
  await refresh(); await p.waitForTimeout(800);
  ok('an edited price is not put back to the old one by a refresh in the middle of saving', (await price('L1')) === '$99/mo', await price('L1'));
  await p.waitForTimeout(2600); await refresh(); await p.waitForTimeout(800);
  ok('and the sheet ends up with it', sheet.L1.price === '$99/mo' && (await price('L1')) === '$99/mo');

  // a save the sheet refused is not hidden for ever: the next refresh after it shows the truth
  failNext = true;
  await p.evaluate(() => setStatus('L2', 'lost')); await p.waitForTimeout(3300);
  await p.waitForTimeout(1600);   // past the grace
  await refresh(); await p.waitForTimeout(800);
  ok('a save that failed is not covered up: a refresh after it shows what the sheet really holds, and the page said it failed', (await st('L2')) === 'new' && sheet.L2.status === 'new', await st('L2'));
  ok('nothing threw', errs.length === 0, errs.join(' | '));
  await b.close();
  done();
})();
