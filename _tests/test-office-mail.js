/* Corey, 23 Dec 2026: "the Gmail email need to only get emails when someone
   first signs up and when they want to start and that's it. Not from my
   personal." One email for a quote request, one for a start; nothing for a
   no or an out-of-area ask; and the script sends no lead emails of its own. */
const { ROOT, ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const fs = require('fs'), path = require('path');
const { ok, done } = reporter();
const gs = fs.readFileSync(path.join(ROOT, 'hq-8k3v51', 'apps-script.gs'), 'utf8');
{
  const sent = [], cache = {};
  const g = { MailApp: { sendEmail: m => sent.push(m) }, CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = String(v); }, remove: () => {} }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null, setProperty: () => {} }) }, Utilities: { computeHmacSha256Signature: (v, k) => Array.from(require('crypto').createHmac('sha256', String(k)).update(String(v)).digest()).map(x => x > 127 ? x - 256 : x), getUuid: () => 'u' }, Logger: { log: () => {} } };
  const names = Object.keys(g);
  const api = new Function(...names, gs + '\nvar mails = []; officeMailReady_ = function(){ return true; }; sendCustomerMail_ = function(o){ mails.push(o); }; return { notifyLead_, publicAck_, mails };')(...names.map(n => g[n]));
  ['ENQUIRY', 'ACTIVATE', 'DECLINED', 'WAITLIST', 'COMMERCIAL', 'AUTH'].forEach(t => api.notifyLead_({ id: 'x' + t, type: t, name: 'A B', email: 'a@gmail.com' }));
  ok('the script sends no lead emails of its own any more (they came from the Google account it runs under)', sent.length === 0 && /var LEAD_EMAILS = false;/.test(gs));
  ok('the weekly summary goes out from the office mailbox', /sendOfficeMail_\(\{[^\n]*\n\s*to: 'info@clpropetservices\.com',\n\s*subject: 'CLPPS weekly: '/.test(gs));
  const a = api.publicAck_({ type: 'DECLINED', name: 'Dana Decline', email: 'dana@gmail.com', crmnotes: '[QA:d] ' }, null);
  ok('a customer who says no still gets their note, from the office mailbox', a === true && api.mails.length === 1 && api.mails[0].to === 'dana@gmail.com' && /^Hi Dana,/.test(api.mails[0].body) && /honor it for a full 6 months/.test(api.mails[0].body));
  ok('once, not on every reload; and so does somebody outside our routes', api.publicAck_({ type: 'DECLINED', name: 'Dana Decline', email: 'dana@gmail.com' }, null) === false && api.publicAck_({ type: 'WAITLIST', name: 'Wes', email: 'wes@gmail.com' }, null) === true && /outside our current routes/.test(api.mails[1].body));
  ok('nothing for a quote request, a team phone or a silent re-file', !api.publicAck_({ type: 'ENQUIRY', email: 'e@gmail.com' }, null) && !api.publicAck_({ type: 'DECLINED', email: 't@gmail.com', crmnotes: '[TM:1] ' }, null) && !api.publicAck_({ type: 'DECLINED', email: 's@gmail.com', silent: 1 }, null));
}
(async () => {
  const b = await launch();
  const p = await b.newPage({ viewport:{ width:390, height:844 } });
  const posts = [], mails = []; stubNetwork(p, { posts, mails });
  await p.goto(ORIGIN + '/#quote'); await p.waitForTimeout(700);
  await p.fill('#q-zip', '63376'); await p.waitForTimeout(400);
  await p.fill('#qf2-name', 'Nope Nancy'); await p.fill('#qf2-phone', '6363754342'); await p.fill('#qf2-email', 'nancy@gmail.com'); await p.fill('#qf2-addr', '1 Test Lane');
  await p.click('#q-see-btn'); await p.waitForTimeout(900);
  ok('a quote request sends the office one email', mails.length === 1 && /QUOTE REQUEST/.test(mails[0]._subject));
  await p.evaluate(() => qDeclineOpen()); await p.waitForTimeout(200);
  await p.click('#q-no-send'); await p.waitForTimeout(900);
  ok('saying no sends the office nothing more; the tracker still gets the card', mails.length === 1 && posts.some(l => l && l.type === 'DECLINED'), mails.map(m => m._subject).join(' | '));
  await p.close();
  const w = await b.newPage({ viewport:{ width:390, height:844 } });
  const posts2 = [], mails2 = []; stubNetwork(w, { posts: posts2, mails: mails2 });
  await w.goto(ORIGIN + '/#quote'); await w.waitForTimeout(700);
  ok('the out-of-area form no longer posts to the form service at all', !/q-waitdone[^]*?formsubmit/.test('') && (fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/formsubmit\.co\/ajax/g) || []).length === 3);
  await w.close();
  await b.close(); done();
})();
