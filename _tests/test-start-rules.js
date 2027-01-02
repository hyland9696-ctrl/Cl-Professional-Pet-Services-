/* No first visit without a card on file and the Terms accepted in Sweep&Go.

   Corey wants service started only once both are done. Jesse: "it needs to
   state... if we get to their house and they haven't accepted the terms of
   service or put a card on file, we will have to sadly reschedule them...
   I just want to make sure that no one can say, 'Oh, I didn't know that.'"
   The deadline is before we arrive that morning; a moved visit costs nothing. */
const { ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const { ok, done } = reporter();
const txt = async (p, sel) => ((await p.$eval(sel, e => e.innerText)) || '').replace(/\s+/g, ' ');

async function toPrice(p){
  await p.goto(ORIGIN + '/#quote'); await p.waitForTimeout(700);
  await p.fill('#q-zip', '63376'); await p.waitForTimeout(400);
  await p.fill('#qf2-name', 'Rule Rita'); await p.fill('#qf2-phone', '6363754342');
  await p.fill('#qf2-email', 'rita@gmail.com'); await p.fill('#qf2-addr', '1 Test Lane');
  await p.click('#q-see-btn'); await p.waitForTimeout(800);
}

(async () => {
  const b = await launch();

  /* ---- the quote page says it before the yes ---- */
  for (const confirmed of [true, false]){
    const p = await b.newPage({ viewport:{ width:390, height:844 } });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    const col = { posts: [], mails: [] };
    stubNetwork(p, col);
    // the script answers the yes: "confirmed" when it has emailed the two steps from info@
    await p.route('**/script.google.com/**', r => { let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {} return r.fulfill({ contentType:'application/json', body: JSON.stringify(body.lead && body.lead.type === 'ACTIVATE' && confirmed ? { ok:true, confirmed:true } : { ok:true }) }); });
    await toPrice(p);
    if (confirmed){
      const pay = await txt(p, '#qp1');
      ok('step 1 says the card goes on file in Sweep&Go before the first visit (not "after we confirm your start date")', /Put a card on file and accept the Terms of Service there before your first visit/.test(pay) && !/after we confirm your start date/.test(pay));
      const before = await txt(p, '#q-before');
      ok('right above Yes: watch for the Sweep&Go email, card and Terms, or the visit is rescheduled', await p.isVisible('#q-before') && /Before we can come out: watch for an email from Sweep&Go\. Put a card on file and accept the Terms of Service in that account\. If it’s not done before we arrive on the morning of your first visit, we’ll have to reschedule you\./.test(before), before);
      const box = await txt(p, 'label[for=qf2-tos]');
      ok('and the box they tick says they understand it', /I understand service starts only once I put a card on file and accept the Terms of Service in my Sweep&Go account, and that if this is not done before you arrive on the morning of my first visit, my visit will be rescheduled\./.test(box), box);
      await p.click('label[for=qf2-tos] a'); await p.waitForTimeout(300);
      const tos = await txt(p, '#tos-modal');
      ok('the Terms have a section 3, Before your first visit: card and Terms in Sweep&Go, before we arrive that morning, rescheduled at no charge', /3\. Before your first visit\. Service starts only after two steps are done in your Sweep&Go client account: a valid credit or debit card is on file, and you have accepted these Terms of Service there\./.test(tos) && /before we arrive on the morning of your first visit, we will have to reschedule that visit to the next available day on your route/.test(tos) && /There is no charge for a visit rescheduled for this reason\./.test(tos), tos.slice(0, 300));
      ok('the first month is billed in full (Corey, 2 Jan 2027): cancel after the initial clean and before a full month, and the initial clean and one full month are billed; the Terms are dated 01/02/2027', /Your first month is billed in full\./.test(tos) && /billed for the initial clean and for one full month of service at your quoted monthly price/.test(tos) && /After your first full month there is no cancellation fee/.test(tos) && /Last updated 01\/02\/2027/.test(tos), tos.slice(0, 200));
      ok('the merged Terms run 1 to 19 (the litter box exchange is section 10), the Sweep&Go copy and the website copy in one', ['1. Our services.', '2. Quotes & pricing.', '4. Billing & payment.', '6. Promotions & discounts.', '8. Yard access.', '9. Weather & safety.', '10. Litter box exchange.', '11. Cancellation.', '12. Liability.', '16. Governing law.', '19. Agreement.'].every(h => tos.indexOf(h) >= 0) && /Last updated 01\/02\/2027/.test(await txt(p, '#tos-modal')) && /10% of the invoice amount/.test(tos) && !/\$10 per month until/.test(tos));
      await p.evaluate(() => qTos(false));
    }
    await p.check('#qf2-tos');
    let wentTo = ''; await p.route('**/thank-you/**', r => { wentTo = r.request().url(); r.fulfill({ status: 204, body: '' }); });
    await p.click('#q-yes-btn'); await p.waitForTimeout(1500);
    const office = col.mails.filter(m => /ACTIVATE SERVICE/.test(m._subject || ''))[0] || {};
    if (confirmed) ok('when the script has emailed the steps from info@, FormSubmit sends the customer nothing (no second email)', !office._autoresponse && office.Confirmation === 'emailed from info@ by the tracker' && /thank-you\/\?t=start/.test(wentTo), JSON.stringify(office).slice(0, 200));
    else ok('when it has not (an older script, or the mailbox off), FormSubmit\'s note goes, and it says the same two steps', /BEFORE YOUR FIRST VISIT: watch for an email from Sweep&Go/.test(office._autoresponse || '') && /put a card on file and accept our Terms of Service/.test(office._autoresponse) && /before we arrive on the morning of your first visit, we will have to reschedule/.test(office._autoresponse) && /thank-you\/\?t=start/.test(wentTo), String(office._autoresponse).slice(0, 200));
    ok('no page errors' + (confirmed ? '' : ' (fallback)'), errs.length === 0, errs.join(' | '));
    await p.close();
  }

  /* ---- the Terms open from a link ---- */
  {
    const p = await b.newPage({ viewport:{ width:390, height:844 } }); stubNetwork(p, {});
    await p.goto(ORIGIN + '/#terms'); await p.waitForTimeout(700);
    ok('clpropetservices.com/#terms opens the full Terms (the emails and the gift page link there)', await p.isVisible('#tos-modal') && /3\. Before your first visit/.test(await txt(p, '#tos-modal')));
    await p.close();
  }

  /* ---- and again straight after ---- */
  {
    const p = await b.newPage({ viewport:{ width:390, height:844 } }); stubNetwork(p, {});
    await p.goto(ORIGIN + '/thank-you/?t=start'); await p.waitForTimeout(500);
    const s = await txt(p, '#ty-steps');
    ok('the thank-you page: watch for Sweep&Go, card and Terms, before we arrive that morning or we reschedule', /Watch for an email from Sweep&Go\. In that account, put a card on file and accept the Terms of Service\./.test(s) && /before we arrive on the morning of your first visit, or we’ll have to reschedule you/.test(s), s);
    await p.close();
  }

  /* ---- the emailed quote says the same ---- */
  {
    const p = await b.newPage({ viewport:{ width:390, height:844 } }); const col = { posts: [], mails: [] }; stubNetwork(p, col);
    const qp = Buffer.from(JSON.stringify({ id:'p6363754342', n:'Quinn Quote', e:'q@gmail.com', ph:'6363754342', p:'$85/mo', sv:'weekly', d:'1', t:'mo', ic:'' })).toString('base64');
    await p.goto(ORIGIN + '/q/#' + qp); await p.waitForTimeout(700);
    const body = await txt(p, 'body');
    ok('the emailed-quote page: the box above Authorize, the box they tick, the summary bullet, and a link to the full Terms', /Before we can come out: watch for an email from Sweep&Go/.test(body) && /I understand service starts only once I put a card on file and accept the Terms of Service in my Sweep&Go account/.test(body) && (await p.$$eval('#tosd a[href="/#terms"]', a => a.length)) === 1 && !/Full terms provided at service start/.test(await p.content()), body.slice(0, 200));
    await p.close();
  }

  /* ---- the tracker: two ticks, a red warning, a reminder ---- */
  {
    const p = await b.newPage({ viewport:{ width:430, height:932 } });
    const errs = []; p.on('pageerror', e => errs.push(e.message));
    const key = n => { const d = new Date(Date.now() + n * 864e5); const pad = x => (x < 10 ? '0' : '') + x; return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
    const L = o => Object.assign({ type:'ACTIVATE', zip:'63376', dogs:'1', service:'weekly', price:'$85/mo', status:'closed', created: new Date(Date.now() - 3 * 864e5).toISOString() }, o);
    const rows = [
      L({ id:'R1', name:'Tomorrow Tina', phone:'6363751001', email:'t@gmail.com', crmnotes:'[SD:' + key(1) + '] [DAY:tue] [QA:a] ' }),            // first visit tomorrow, nothing ticked
      L({ id:'R2', name:'Ready Rob', phone:'6363751002', email:'r@gmail.com', crmnotes:'[SD:' + key(1) + '] [CC:' + key(0) + '] [TA:' + key(0) + '] [DAY:tue] [QA:a] ' }),
      L({ id:'R3', name:'Later Lou', phone:'6363751003', email:'l@gmail.com', crmnotes:'[SD:' + key(6) + '] [CC:' + key(0) + '] [QA:a] ' }),     // a week out, card only
      L({ id:'R4', name:'Old Olga', phone:'6363751004', email:'o@gmail.com', crmnotes:'[SD:2026-03-01] [CD:2026-03-01] [DAY:wed] [QA:a] ', created:'2026-03-01T12:00:00Z' }),   // long-standing customer
    ];
    const posts = [];
    await p.addInitScript(() => { try { sessionStorage.setItem('real-defaults', '1'); localStorage.setItem('clpps_toolmore', 'open'); } catch (e) {} });   // short cards on To do, as a phone opens it
    stubNetwork(p, {});
    await p.route('**/script.google.com/**', r => { let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch (e) {} if (body.action === 'update') posts.push(body); return r.fulfill({ contentType:'application/json', body: JSON.stringify(body.action === 'update' ? { ok:true } : { ok:true, leads: rows }) }); });
    await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1200);
    await p.evaluate(() => setFilter('todo'));
    const ids = await p.$$eval('#list .card', els => els.map(e => e.id));
    ok('a customer whose first visit is tomorrow, with no card or Terms ticked, is on To do in red', ids.includes('card-R1') && /First visit .*: no card on file or Terms accepted yet/.test(await txt(p, '#card-R1 .next')), ids.join(','));
    ok('one who is ready, one a week out, and an old customer are not', !ids.includes('card-R2') && !ids.includes('card-R3') && !ids.includes('card-R4'));
    await p.evaluate(() => { setFilter('all'); openCard('R1'); openCard('R2'); openCard('R3'); openCard('R4'); });
    ok('the card says it plainly, with the two ticks and a Remind them text', /First visit .* and no card on file or Terms accepted yet\. If it is not done before you arrive, reschedule\./.test(await txt(p, '#card-R1 .ready-card')) && (await p.$$('#card-R1 .ready-card input[type=checkbox]')).length === 2 && await p.isVisible('#card-R1 a.ready-text'));
    const sms = decodeURIComponent(await p.getAttribute('#card-R1 a.ready-text', 'href'));
    ok('the reminder: open the Sweep&Go email, card and Terms, or the visit moves; signed as Jesse', /^sms:16363751001\?&body=Hi Tomorrow, it's Jesse with CL Professional Pet Services\. Your first visit is/.test(sms) && /We can’t start service until a card is on file and the Terms of Service are accepted\. Please open the email from Sweep&Go and do both in your account\. If it is not done before we arrive that morning, we will have to move your visit to another day\./.test(sms), sms);
    ok('ready shows green with no reminder; a week out shows the ticks without the red; an old customer shows nothing', /Ready for the first visit/.test(await txt(p, '#card-R2 .ready-card')) && !(await p.$('#card-R2 a.ready-text')) && /Before the first visit, check Sweep&Go for/.test(await txt(p, '#card-R3 .ready-card')) && !(await p.$('#card-R4 .ready-card')));
    await p.click('#card-R1 .ready-cc'); await p.waitForTimeout(300);
    await p.click('#card-R1 .ready-ta'); await p.waitForTimeout(300);
    const last = posts[posts.length - 1] || {};
    ok('ticking both saves dated markers and turns the card green', posts.length === 2 && /\[CC:\d{4}-\d\d-\d\d\]/.test(last.notes) && /\[TA:\d{4}-\d\d-\d\d\]/.test(last.notes) && /Ready for the first visit/.test(await txt(p, '#card-R1 .ready-card')), JSON.stringify(last));
    await p.evaluate(() => setFilter('todo'));
    ok('and it drops off To do', !(await p.$('#card-R1')));
    ok('the first-visit text now says to put a card on file and accept the Terms first', await p.evaluate(() => { setFilter('all'); openCard('R3'); const el = document.getElementById('sd-R3'); if (el) el.value = '2030-01-07'; const r = schedSave('R3'); return !!r && /Before then, please put a card on file and accept the Terms of Service in the Sweep&Go email we sent you, or we'll have to move your visit\./.test(r.body); }));
    ok('nothing threw', errs.length === 0, errs.join(' | '));
    await p.close();
  }

  await b.close();
  done();
})();
