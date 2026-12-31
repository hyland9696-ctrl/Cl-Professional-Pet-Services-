/* The animated header for the Happy New Year email: fireworks over a night
   sky, falling confetti, a big gold 2027, and a dog in a party hat.
   Usage: node tools/make-newyear-hero.js <frames-dir>
   then:  python3 tools/frames-to-gif.py <frames-dir> email/newyear-2027.gif 150 64
   The FIRST frame is a complete picture (title, the thank-you, and that
   the schedule does not change: Jesse works New Year's Day), because classic Outlook shows only that one. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const W = 600, H = 430, FRAMES = 20, SCALE = Number(process.env.HERO_SCALE || 1.1);
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', 'images', 'logo.png')).toString('base64');
const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:${W}px;height:${H}px;overflow:hidden;position:relative;font-family:'Inter',Arial,sans-serif;background:#07162E}
  .sky{position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 0%,#1E3F78 0%,#122B57 40%,#0A1B3B 75%,#050E22 100%)}
  .logo{position:absolute;z-index:3;left:50%;top:18px;width:58px;height:58px;margin-left:-29px;border-radius:50%;background:#fff;box-shadow:0 3px 12px rgba(0,0,0,.5);display:flex;align-items:center;justify-content:center;overflow:hidden}
  .logo img{width:51px;height:51px;object-fit:contain}
  .txt{position:absolute;z-index:3;left:0;right:0;top:84px;text-align:center;color:#fff}
  .small{font-size:9.5px;letter-spacing:.2em;font-weight:700;color:#FFE08A}
  .big{font-family:'Bitstream Charter','Caladea','DejaVu Serif',Georgia,serif;font-size:50px;font-style:italic;font-weight:700;line-height:1.05;margin-top:4px;text-shadow:0 3px 14px rgba(0,0,0,.6)}
  #yr{position:absolute;z-index:3;left:0;right:0;top:158px;text-align:center;font-weight:900;font-size:58px;letter-spacing:.06em;color:#FFD23F;text-shadow:0 0 18px rgba(255,210,63,.55),0 4px 0 #B8860B}
  #pill{position:absolute;z-index:4;left:50%;top:230px;width:350px;margin-left:-175px;height:44px;border-radius:23px;background:#0F6E56;color:#fff;text-align:center;font-weight:900;font-size:19px;line-height:44px;box-shadow:0 5px 0 #0A4A3A,0 9px 18px rgba(0,0,0,.4);border:2px solid #FFD23F}
  #sub{position:absolute;z-index:4;left:0;right:0;top:288px;text-align:center;color:#F3F7FF;font-size:14px;font-weight:700}
  .ground{position:absolute;z-index:1;left:0;right:0;bottom:0;height:34px;background:#0C2A22;border-top:4px solid #145343}
  .d{position:absolute;z-index:2;border-radius:50%}
  .c{position:absolute;z-index:2;border-radius:1px}
  .e{position:absolute;z-index:5;font-family:'Noto Color Emoji'}
  .hat{position:absolute;z-index:6;width:0;height:0;border-left:13px solid transparent;border-right:13px solid transparent;border-bottom:30px solid #E53935}
  .pom{position:absolute;z-index:7;width:10px;height:10px;border-radius:50%;background:#FFD23F}
</style></head><body>
  <div class="sky"></div><div class="ground"></div>
  <div class="logo"><img src="${logo}"></div>
  <div class="txt"><div class="small">FROM ALL OF US AT CL PROFESSIONAL PET SERVICES</div><div class="big">Happy New Year</div></div>
  <div id="yr">2027</div>
  <div id="pill">Thank you for a wonderful 2026</div><div id="sub"></div><div id="fx"></div>
<script>
  var W = ${W}, H = ${H}, F = ${FRAMES};
  var rnd = function(i, k){ var x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  var COL = ['#FF5A5A', '#FFD23F', '#5AC8FF', '#7CFC8A', '#FF8AD8', '#FFFFFF'];
  var BURST = [[86, 110, 0, 0], [514, 118, 0.33, 2], [70, 300, 0.62, 4], [530, 310, 0.15, 1], [470, 40, 0.8, 3]];
  window.draw = function(f){
    var t = f / F, h = '';
    for (var s = 0; s < 14; s++){   // stars, a few twinkling
      var tw = (f + s) % 7 < 2 ? .35 : .9;
      h += '<div class="d" style="left:' + (rnd(s, 1) * W).toFixed(0) + 'px;top:' + (rnd(s, 2) * 250).toFixed(0) + 'px;width:2px;height:2px;background:#fff;opacity:' + tw + '"></div>';
    }
    BURST.forEach(function(b, bi){   // fireworks: each one opens and fades once a loop, at its own moment
      var u = ((t - b[2]) % 1 + 1) % 1, r = 10 + 78 * Math.pow(u, .6), op = u < .08 ? u / .08 : Math.max(0, 1 - Math.pow(u, 1.6) * 1.15), c = COL[b[3]];
      if (op <= 0.02) return;
      for (var k = 0; k < 18; k++){
        var a = k / 18 * Math.PI * 2, rr = r * (k % 2 ? 1 : .66), x = b[0] + Math.cos(a) * rr, y = b[1] + Math.sin(a) * rr + u * u * 16, sz = k % 2 ? 6.5 : 4.6;
        h += '<div class="d" style="left:' + x.toFixed(1) + 'px;top:' + y.toFixed(1) + 'px;width:' + sz + 'px;height:' + sz + 'px;background:' + (k % 3 === 0 ? '#fff' : c) + ';opacity:' + op.toFixed(2) + ';box-shadow:0 0 10px 3px ' + c + '"></div>';
      }
    });
    for (var i = 0; i < 18; i++){   // confetti: whole falls per loop, so the loop has no jump
      var loops = 1 + Math.floor(rnd(i, 2) * 2), y = ((rnd(i, 3) + t * loops) % 1) * (H + 20) - 10, x = rnd(i, 1) * W + Math.sin((t + rnd(i, 5)) * Math.PI * 2) * 12, rot = ((rnd(i, 7) + t * (1 + loops)) * 360) % 360;
      h += '<div class="c" style="left:' + x.toFixed(1) + 'px;top:' + y.toFixed(1) + 'px;width:' + (4 + rnd(i, 4) * 4).toFixed(1) + 'px;height:' + (7 + rnd(i, 8) * 5).toFixed(1) + 'px;background:' + COL[i % 5] + ';opacity:.9;transform:rotate(' + rot.toFixed(0) + 'deg)"></div>';
    }
    // the party dog: hops in place in the middle of the ground, hat on, with a popper each side
    var hop = [0, 4, 7, 4][f % 4], gx = W / 2 - 34;
    h += '<div class="e" style="left:' + gx + 'px;bottom:' + (12 + hop) + 'px;font-size:60px;transform:scaleX(-1)">\\ud83d\\udc15</div>';
    h += '<div class="hat" style="left:' + (gx + 40) + 'px;bottom:' + (66 + hop) + 'px;transform:rotate(14deg) scale(.8)"></div><div class="pom" style="left:' + (gx + 52) + 'px;bottom:' + (90 + hop) + 'px;transform:scale(.8)"></div>';
    h += '<div class="e" style="left:' + (gx - 78) + 'px;bottom:14px;font-size:40px;transform:scaleX(-1) rotate(' + (f % 4 < 2 ? -6 : 6) + 'deg)">\\ud83c\\udf89</div>';
    h += '<div class="e" style="left:' + (gx + 112) + 'px;bottom:14px;font-size:40px;transform:rotate(' + (f % 4 < 2 ? -6 : 6) + 'deg)">\\ud83c\\udf89</div>';
    h += '<div class="e" style="left:' + (gx - 150) + 'px;bottom:16px;font-size:28px">\\ud83e\\udd42</div><div class="e" style="left:' + (gx + 184) + 'px;bottom:16px;font-size:28px">\\ud83c\\udf88</div>';
    document.getElementById('fx').innerHTML = h;
    var half = Math.floor(f / (F / 2)) % 2;
    document.getElementById('sub').textContent = half === 0 ? 'No schedule changes: we are working New Year\\u2019s Day' : 'Here is to a clean yard in 2027 \\u2764\\ufe0f';
    document.getElementById('yr').style.transform = (f % 7 < 2) ? 'scale(1.06)' : 'none';
    document.getElementById('pill').style.transform = (f % 10 === 0) ? "scale(1.05)" : "none";
  };
</script></body></html>`;
(async () => {
  const out = process.argv[2];
  if (!out) { console.error('usage: make-newyear-hero.js <frames-dir>'); process.exit(1); }
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
  await p.setContent(HTML); await p.waitForTimeout(400);
  for (let f = 0; f < FRAMES; f++) { await p.evaluate(n => window.draw(n), f); await p.screenshot({ path: path.join(out, 'f' + String(f).padStart(2, '0') + '.png') }); }
  await b.close(); console.log(FRAMES + ' frames in ' + out);
})();
