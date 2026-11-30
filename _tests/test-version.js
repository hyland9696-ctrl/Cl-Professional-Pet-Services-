/* A tracker left open keeps running the code it loaded. Refresh re-reads the
   list, not the page, so a fix that was already live looked as if it had not
   worked. The page carries a build stamp, version.json carries the latest
   one, and a bar offers the reload when they differ. */
const { ROOT, ORIGIN, launch, reporter, stubNetwork } = require('./lib');
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const { ok, done } = reporter();

{
  const html = fs.readFileSync(path.join(ROOT, 'hq-8k3v51', 'index.html'), 'utf8');
  const build = (html.match(/var BUILD = '([0-9a-f]{8})';/) || [])[1];
  const want = crypto.createHash('md5').update(html.replace(/var BUILD = '[0-9a-f]{8}';/, "var BUILD = '00000000';")).digest('hex').slice(0, 8);
  const file = JSON.parse(fs.readFileSync(path.join(ROOT, 'hq-8k3v51', 'version.json'), 'utf8')).build;
  ok('the tracker\'s stamp matches its content and version.json (run python3 tools/stamp-assets.py after editing the tracker)', build === want && file === want, JSON.stringify({ build, want, file }));
}

(async () => {
  const b = await launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  stubNetwork(p, { leads: [] });
  let answer = null, asked = 0;
  await p.route('**/hq-8k3v51/version.json**', r => { asked++; return answer === null ? r.continue() : answer === 'down' ? r.abort() : r.fulfill({ contentType: 'application/json', body: JSON.stringify(answer) }); });
  await p.goto(ORIGIN + '/hq-8k3v51/'); await p.waitForTimeout(1200);
  ok('on the current version the page checks and shows no bar', asked >= 1 && !(await p.isVisible('#newBuild')));
  answer = { build: 'abcdef12' };
  await p.evaluate(() => loadLeads(false)); await p.waitForTimeout(700);
  ok('when a newer version has been published, the next refresh shows a bar with a reload button', await p.isVisible('#newBuild') && /updated/.test(await p.textContent('#newBuild')) && await p.isVisible('#newBuild button'));
  ok('the bar does not push the page wider than the phone', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  answer = 'down';
  await p.evaluate(() => { document.getElementById('newBuild').style.display = 'none'; loadLeads(false); }); await p.waitForTimeout(600);
  ok('no connection or a garbled answer never raises the bar', !(await p.isVisible('#newBuild')));
  answer = { build: 'not-a-build' };
  await p.evaluate(() => checkBuild()); await p.waitForTimeout(400);
  ok('nor does a version that is not a real stamp', !(await p.isVisible('#newBuild')));
  ok('no page errors', errs.length === 0, errs.join('; '));
  await b.close();
  done();
})();
