/* The animated header for the Closed for Christmas email: blinking lights,
   falling snow, a twinkling tree, and a dog pulling a sled of gifts.
   Usage: node tools/make-xmas-hero.js <frames-dir>
   then:  python3 tools/frames-to-gif.py <frames-dir> email/christmas-2026.gif 130 128
   The FIRST frame is a complete picture (title, the closed notice, where
   Friday's visits go), because classic Outlook shows only that one. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const W = 600, H = 400, FRAMES = 28, SCALE = Number(process.env.HERO_SCALE || 1.5);
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', 'images', 'logo.png')).toString('base64');
const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:${W}px;height:${H}px;overflow:hidden;position:relative;font-family:'Inter',Arial,sans-serif;background:#06321F}
  .sky{position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 0%,#23875C 0%,#12643F 40%,#0A4630 75%,#052A1B 100%)}
  .wire{position:absolute;z-index:2;left:-10px;right:-10px;top:-34px;height:60px;border-bottom:2px solid #0A2F20;border-radius:0 0 50% 50%}
  .logo{position:absolute;z-index:3;left:50%;top:26px;width:58px;height:58px;margin-left:-29px;border-radius:50%;background:#fff;box-shadow:0 3px 12px rgba(0,25,12,.5);display:flex;align-items:center;justify-content:center;overflow:hidden}
  .logo img{width:51px;height:51px;object-fit:contain}
  .txt{position:absolute;z-index:3;left:0;right:0;top:92px;text-align:center;color:#fff}
  .small{font-size:9.5px;letter-spacing:.2em;font-weight:700;color:#FFE08A}
  .big{font-family:'Bitstream Charter','Caladea','DejaVu Serif',Georgia,serif;font-size:54px;font-style:italic;font-weight:700;line-height:1.05;margin-top:4px;text-shadow:0 3px 14px rgba(0,25,12,.6)}
  #pill{position:absolute;z-index:4;left:50%;top:178px;width:336px;margin-left:-168px;height:48px;border-radius:25px;background:#C62828;color:#fff;text-align:center;font-weight:900;font-size:21px;line-height:48px;box-shadow:0 5px 0 #8E1B1B,0 9px 18px rgba(0,20,10,.4);border:2px solid #FFD23F}
  #sub{position:absolute;z-index:4;left:0;right:0;top:244px;text-align:center;color:#F3FFF8;font-size:14px;font-weight:700}
  .hill{position:absolute;z-index:1;left:-10%;width:120%;border-radius:50% 50% 0 0/100% 100% 0 0}
  .h1{bottom:-70px;height:128px;background:#E3EEF6}.h2{bottom:-86px;height:128px;left:20%;background:#fff}
  .s{position:absolute;z-index:2;border-radius:50%;background:#fff}
  .e{position:absolute;z-index:5;font-family:'Noto Color Emoji'}
  .bulb{position:absolute;z-index:3;width:11px;height:14px;border-radius:50% 50% 50% 50%/40% 40% 60% 60%}
</style></head><body>
  <div class="sky"></div><div class="wire"></div><div class="hill h1"></div><div class="hill h2"></div>
  <div class="logo"><img src="${logo}"></div>
  <div class="txt"><div class="small">FROM ALL OF US AT CL PROFESSIONAL PET SERVICES</div><div class="big">Merry Christmas</div></div>
  <div id="pill">Closed Friday, December 25</div><div id="sub"></div><div id="fx"></div>
<script>
  var W = ${W}, H = ${H}, F = ${FRAMES};
  var rnd = function(i, k){ var x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  var COL = ['#FF4D4D', '#FFD23F', '#4DB8FF', '#7CFC8A', '#FF8AD8'];
  window.draw = function(f){
    var t = f / F, h = '';
    for (var i = 0; i < 44; i++){   // snow: whole falls per loop, so the loop has no jump
      var loops = 1 + Math.floor(rnd(i, 2) * 2), y = ((rnd(i, 3) + t * loops) % 1) * (H + 20) - 10, x = rnd(i, 1) * W + Math.sin((t + rnd(i, 5)) * Math.PI * 2) * 9, r = 1.2 + rnd(i, 4) * 2.4;
      h += '<div class="s" style="left:' + x.toFixed(1) + 'px;top:' + y.toFixed(1) + 'px;width:' + (r * 2).toFixed(1) + 'px;height:' + (r * 2).toFixed(1) + 'px;opacity:' + (0.5 + rnd(i, 6) * 0.45).toFixed(2) + '"></div>';
    }
    for (var b = 0; b < 15; b++){   // the string of lights: every other bulb, turn about
      var bx = 12 + b * 41, u = (bx + 10) / (W + 20), by = 22 - 34 * Math.pow(2 * u - 1, 2) + 2, on = (b + Math.floor(f / 4)) % 2 === 0, c = COL[b % COL.length];
      h += '<div class="bulb" style="left:' + bx + 'px;top:' + by.toFixed(0) + 'px;background:' + c + ';opacity:' + (on ? 1 : .35) + ';box-shadow:' + (on ? '0 0 10px 4px ' + c : 'none') + '"></div>';
    }
    // the tree on the right, its star and ornaments twinkling
    h += '<div class="e" style="left:' + (W - 96) + 'px;bottom:26px;font-size:64px">\\ud83c\\udf84</div>';
    h += '<div class="e" style="left:' + (W - 76) + 'px;bottom:' + (92 + (f % 4 < 2 ? 0 : 2)) + 'px;font-size:' + (f % 4 < 2 ? 22 : 17) + 'px">\\u2b50</div>';
    [[-84, 60], [-50, 44], [-70, 34]].forEach(function(p, i){ if ((f + i * 2) % 6 < 3) h += '<div class="e" style="left:' + (W + p[0]) + 'px;bottom:' + p[1] + 'px;font-size:12px">\\u2728</div>'; });
    h += '<div class="e" style="left:22px;bottom:' + (24 + (f % 6 < 3 ? 0 : 3)) + 'px;font-size:34px">\\ud83c\\udf81</div>';
    // the dog and the sled cross the snow once a loop
    var dx = -150 + t * (W + 260), hop = f % 2 ? 2 : 0;
    h += '<div class="e" style="left:' + (dx + 66).toFixed(0) + 'px;bottom:' + (30 + hop) + 'px;font-size:34px;transform:scaleX(-1)">\\ud83d\\udc15</div>';
    h += '<div class="e" style="left:' + dx.toFixed(0) + 'px;bottom:28px;font-size:34px;transform:scaleX(-1)">\\ud83d\\udef7</div>';
    h += '<div class="e" style="left:' + (dx + 8).toFixed(0) + 'px;bottom:' + (46 + (1 - hop)) + 'px;font-size:19px">\\ud83c\\udf81</div>';
    document.getElementById('fx').innerHTML = h;
    var third = Math.floor(f / (F / 2)) % 2;
    document.getElementById('sub').textContent = third === 0 ? 'Friday visits move to Thursday or Saturday' : 'Thank you for a wonderful year \\u2764\\ufe0f';
    document.getElementById('pill').style.transform = (f % 14 === 0) ? 'scale(1.07)' : (f % 14 === 1) ? 'scale(1.03)' : 'none';
  };
</script></body></html>`;
(async () => {
  const out = process.argv[2];
  if (!out) { console.error('usage: make-xmas-hero.js <frames-dir>'); process.exit(1); }
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
  await p.setContent(HTML); await p.waitForTimeout(400);
  for (let f = 0; f < FRAMES; f++) { await p.evaluate(n => window.draw(n), f); await p.screenshot({ path: path.join(out, 'f' + String(f).padStart(2, '0') + '.png') }); }
  await b.close(); console.log(FRAMES + ' frames in ' + out);
})();
