/* The animated header for the Happy New Year email: rockets going up and
   bursting over a row of houses at night, a gold 2027 that shimmers, and a
   dog in a party hat on the lawn.
   Usage: node tools/make-newyear-hero.js <frames-dir>
   then:  python3 tools/frames-to-gif.py <frames-dir> email/newyear-2027.gif 140 64
   The FIRST frame is a complete picture (title, the thank-you, and that
   the schedule does not change: Jesse works New Year's Day), because
   classic Outlook shows only that one. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const W = 600, H = 430, FRAMES = 20, SCALE = Number(process.env.HERO_SCALE || 1.1);
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', 'images', 'logo.png')).toString('base64');
const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:${W}px;height:${H}px;overflow:hidden;position:relative;font-family:'Inter',Arial,sans-serif;background:#050B1C}
  .sky{position:absolute;inset:0;background:linear-gradient(180deg,#040A1C 0%,#0B1B40 45%,#1B2F63 78%,#3A3F78 100%)}
  .moon{position:absolute;z-index:1;right:44px;top:26px;width:44px;height:44px;border-radius:50%;background:#FFF6D6;box-shadow:0 0 26px 8px rgba(255,240,190,.35)}
  .moon:after{content:'';position:absolute;left:-10px;top:-4px;width:40px;height:40px;border-radius:50%;background:#07112B}
  .logo{position:absolute;z-index:6;left:50%;top:12px;width:54px;height:54px;margin-left:-27px;border-radius:50%;background:#fff;box-shadow:0 3px 12px rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center;overflow:hidden}
  .logo img{width:47px;height:47px;object-fit:contain}
  .txt{position:absolute;z-index:6;left:0;right:0;top:72px;text-align:center;color:#fff}
  .small{font-size:9.5px;letter-spacing:.22em;font-weight:700;color:#FFE08A}
  .big{font-family:'Bitstream Charter','Caladea','DejaVu Serif',Georgia,serif;font-size:50px;font-style:italic;font-weight:700;line-height:1.05;margin-top:3px;text-shadow:0 3px 16px rgba(0,0,0,.75)}
  #yr{position:absolute;z-index:6;left:0;right:0;top:134px;text-align:center;font-weight:900;font-size:84px;line-height:1;letter-spacing:.04em;background:linear-gradient(180deg,#FFF3B0 0%,#FFD23F 38%,#F2A900 62%,#FFE27A 100%);-webkit-background-clip:text;background-clip:text;color:transparent;filter:drop-shadow(0 4px 0 #8A5A00) drop-shadow(0 0 16px rgba(255,200,60,.55))}
  #pill{position:absolute;z-index:6;left:50%;top:228px;width:344px;margin-left:-172px;height:42px;border-radius:22px;background:linear-gradient(180deg,#18906F,#0F6E56);color:#fff;text-align:center;font-weight:900;font-size:18.5px;line-height:40px;box-shadow:0 4px 0 #0A4A3A,0 9px 18px rgba(0,0,0,.5);border:2px solid #FFD23F}
  #sub{position:absolute;z-index:6;left:0;right:0;top:280px;text-align:center;color:#F3F7FF;font-size:13.5px;font-weight:700;text-shadow:0 2px 8px rgba(0,0,0,.9)}
  #town{position:absolute;z-index:3;left:0;bottom:0}
  .ray{position:absolute;z-index:2;height:3px;border-radius:2px;transform-origin:left center}
  .tip{position:absolute;z-index:2;border-radius:50%}
  .trail{position:absolute;z-index:2;width:3px;border-radius:2px}
  .sp{position:absolute;z-index:7;font-family:'Noto Color Emoji'}
  .c{position:absolute;z-index:5;border-radius:1px}
  .e{position:absolute;z-index:8;font-family:'Noto Color Emoji'}
  .hat{position:absolute;z-index:9;width:0;height:0;border-left:17px solid transparent;border-right:17px solid transparent;border-bottom:40px solid #E53935}
  .hat:after{content:'';position:absolute;left:-17px;top:30px;width:34px;height:8px;background:#FFD23F;border-radius:2px}
  .pom{position:absolute;z-index:10;width:13px;height:13px;border-radius:50%;background:#FFD23F;box-shadow:0 0 8px 2px rgba(255,210,63,.7)}
</style></head><body>
  <div class="sky"></div><div class="moon"></div>
  <div class="logo"><img src="${logo}"></div>
  <div class="txt"><div class="small">FROM ALL OF US AT CL PROFESSIONAL PET SERVICES</div><div class="big">Happy New Year</div></div>
  <div id="yr">2027</div>
  <div id="pill">Thank you for a wonderful 2026</div><div id="sub"></div>
  <svg id="town" width="${W}" height="118" viewBox="0 0 600 118">
    <g fill="#081530">
      <path d="M0 118V62l34-26 34 26v56z"/><path d="M60 118V70h44V52l30-22 30 22v66z"/><path d="M150 118V66l40-28 40 28v52z"/>
      <path d="M372 118V64l42-30 42 30v54z"/><path d="M448 118V72h40V50l32-24 32 24v68z"/><path d="M540 118V60l36-26 36 26v58z"/>
      <rect x="92" y="30" width="9" height="20"/><rect x="398" y="30" width="9" height="16"/><rect x="556" y="26" width="8" height="18"/>
      <ellipse cx="262" cy="74" rx="30" ry="34"/><rect x="258" y="88" width="8" height="30"/><ellipse cx="345" cy="80" rx="24" ry="28"/><rect x="341" y="92" width="8" height="26"/>
    </g>
    <g fill="#FFD76A"><rect x="18" y="70" width="12" height="13" rx="1"/><rect x="40" y="70" width="12" height="13" rx="1"/><rect x="122" y="64" width="13" height="14" rx="1"/><rect x="72" y="80" width="11" height="12" rx="1"/><rect x="170" y="74" width="12" height="14" rx="1"/><rect x="198" y="74" width="12" height="14" rx="1"/>
      <rect x="392" y="72" width="13" height="14" rx="1"/><rect x="422" y="72" width="13" height="14" rx="1"/><rect x="508" y="60" width="13" height="14" rx="1"/><rect x="460" y="84" width="11" height="12" rx="1"/><rect x="560" y="72" width="12" height="13" rx="1"/></g>
    <rect x="0" y="94" width="600" height="24" fill="#0C3B2C"/><rect x="0" y="92" width="600" height="4" fill="#1B6B4E"/>
    <g fill="#EAF2F8" opacity=".9">${Array.from({length: 38}, (_, i) => `<path d="M${i * 16 + 2} 100V84l4-5 4 5v16z"/>`).join('')}<rect x="0" y="88" width="600" height="3"/><rect x="0" y="96" width="600" height="3"/></g>
    <rect x="0" y="100" width="600" height="18" fill="#0F4A36"/>
  </svg>
  <div id="fx"></div>
<script>
  var W = ${W}, H = ${H}, F = ${FRAMES};
  var rnd = function(i, k){ var x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  var COL = ['#FF5A5A', '#FFD23F', '#5AC8FF', '#7CFC8A', '#FF8AD8', '#C9A0FF'];
  // x, y, when in the loop it bursts, colour, second colour, size
  var BURST = [[92, 118, 0.02, 0, 1, 1.05], [508, 150, 0.30, 2, 5, 1.1], [176, 214, 0.55, 4, 1, .8], [438, 62, 0.74, 3, 2, .85], [56, 250, 0.40, 1, 0, .7], [552, 262, 0.88, 5, 4, .75]];
  window.draw = function(f){
    var t = f / F, h = '';
    for (var s = 0; s < 16; s++){   // stars, a few twinkling
      h += '<div class="tip" style="left:' + (rnd(s, 1) * W).toFixed(0) + 'px;top:' + (rnd(s, 2) * 230).toFixed(0) + 'px;width:2px;height:2px;background:#fff;opacity:' + ((f + s) % 6 < 2 ? .3 : .85) + '"></div>';
    }
    BURST.forEach(function(b){
      var u = ((t - b[2]) % 1 + 1) % 1, c = COL[b[3]], c2 = COL[b[4]], k, a;
      // the rocket going up, in the last sixth of the loop before it bursts
      if (u > 0.84){ var up = (u - 0.84) / 0.16, ty = (H - 100) - ((H - 100) - b[1]) * up, len = 26 * (1 - up * .4);
        h += '<div class="trail" style="left:' + (b[0] - 1) + 'px;top:' + ty.toFixed(0) + 'px;height:' + len.toFixed(0) + 'px;background:linear-gradient(180deg,#fff,rgba(255,220,140,0))"></div>'; return; }
      if (u > 0.62) return;
      var p = u / 0.62, R = 74 * b[5] * (1 - Math.pow(1 - p, 2.4)), op = p < .1 ? p / .1 : Math.max(0, 1 - Math.pow(p, 1.5)), drop = p * p * 18;
      if (p < .12) h += '<div class="tip" style="left:' + (b[0] - 11) + 'px;top:' + (b[1] - 11) + 'px;width:22px;height:22px;background:#fff;opacity:' + (1 - p / .12).toFixed(2) + ';box-shadow:0 0 26px 14px ' + c + '"></div>';
      for (k = 0; k < 20; k++){   // long streaks, and a shorter ring between them in the second colour
        a = k / 20 * Math.PI * 2; var long = k % 2 === 0, rr = R * (long ? 1 : .6), tail = rr * (long ? .62 : .5), col = long ? c : c2;
        var x0 = b[0] + Math.cos(a) * (rr - tail), y0 = b[1] + Math.sin(a) * (rr - tail) + drop;
        h += '<div class="ray" style="left:' + x0.toFixed(1) + 'px;top:' + y0.toFixed(1) + 'px;width:' + tail.toFixed(1) + 'px;opacity:' + op.toFixed(2) + ';background:linear-gradient(90deg,rgba(255,255,255,0),' + col + ');transform:rotate(' + (a * 180 / Math.PI).toFixed(1) + 'deg)"></div>';
        var tx = b[0] + Math.cos(a) * rr, ty2 = b[1] + Math.sin(a) * rr + drop, sz = long ? 6 : 4;
        h += '<div class="tip" style="left:' + (tx - sz / 2).toFixed(1) + 'px;top:' + (ty2 - sz / 2).toFixed(1) + 'px;width:' + sz + 'px;height:' + sz + 'px;background:#fff;opacity:' + op.toFixed(2) + ';box-shadow:0 0 9px 3px ' + col + '"></div>';
      }
    });
    for (var i = 0; i < 14; i++){   // a little confetti: whole falls per loop, so the loop has no jump
      var y = ((rnd(i, 3) + t) % 1) * (H + 20) - 10, x = rnd(i, 1) * W + Math.sin((t + rnd(i, 5)) * Math.PI * 2) * 12, rot = ((rnd(i, 7) + t * 2) * 360) % 360;
      h += '<div class="c" style="left:' + x.toFixed(1) + 'px;top:' + y.toFixed(1) + 'px;width:' + (5 + rnd(i, 4) * 4).toFixed(1) + 'px;height:' + (8 + rnd(i, 8) * 5).toFixed(1) + 'px;background:' + COL[i % 5] + ';transform:rotate(' + rot.toFixed(0) + 'deg)"></div>';
    }
    // sparkles on the gold 2027
    [[196, 150], [398, 146], [300, 138], [236, 208], [372, 204]].forEach(function(p, i){ if ((f + i * 3) % 8 < 3) h += '<div class="sp" style="left:' + p[0] + 'px;top:' + p[1] + 'px;font-size:' + ((f + i) % 2 ? 15 : 11) + 'px">\\u2728</div>'; });
    // the party dog, big, on the lawn in front of the fence, hopping, with poppers going off each side
    var hop = [0, 4, 7, 4][f % 4], gx = W / 2 - 40;
    h += '<div class="e" style="left:' + gx + 'px;bottom:' + (2 + hop) + 'px;font-size:76px;transform:scaleX(-1)">\\ud83d\\udc15</div>';
    h += '<div class="hat" style="left:' + (gx + 44) + 'px;bottom:' + (70 + hop) + 'px;transform:rotate(16deg) scale(.82)"></div><div class="pom" style="left:' + (gx + 62) + 'px;bottom:' + (102 + hop) + 'px;transform:scale(.82)"></div>';
    var tilt = f % 4 < 2 ? -8 : 8;
    h += '<div class="e" style="left:' + (gx - 84) + 'px;bottom:6px;font-size:52px;transform:scaleX(-1) rotate(' + tilt + 'deg)">\\ud83c\\udf89</div>';
    h += '<div class="e" style="left:' + (gx + 128) + 'px;bottom:6px;font-size:52px;transform:rotate(' + tilt + 'deg)">\\ud83c\\udf89</div>';
    document.getElementById('fx').innerHTML = h;
    var half = Math.floor(f / (F / 2)) % 2;
    document.getElementById('sub').textContent = half === 0 ? 'No schedule changes: we are working New Year\\u2019s Day' : 'Here is to a clean yard in 2027 \\u2764\\ufe0f';
    document.getElementById('yr').style.transform = (f % 10 < 2) ? 'scale(1.04)' : 'none';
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
