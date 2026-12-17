/* The animated header for the Friends, Family & Neighbors email: five
   houses light up one at a time and the discount climbs 10% to 50%.
   Usage: node tools/make-ffn-hero.js <frames-dir>
   then:  python3 tools/frames-to-gif.py <frames-dir> email/ffn-2026.gif 150 128
   The FIRST frame is the finished picture (all five lit, 50% off), because
   classic Outlook on Windows shows only that one and never animates. */
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const W = 600, H = 430, FRAMES = 28, SCALE = Number(process.env.HERO_SCALE || 1.5);
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(__dirname, '..', 'images', 'logo.png')).toString('base64');
const HTML = `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0}
  body{width:${W}px;height:${H}px;overflow:hidden;position:relative;font-family:'Inter',Arial,sans-serif;background:#0B5A46}
  .sky{position:absolute;inset:0;background:radial-gradient(120% 90% at 50% 0%,#2FB58A 0%,#188663 36%,#0F6E56 70%,#0A4F3E 100%)}
  #fx{position:absolute;inset:0;z-index:2}
  .c{position:absolute;border-radius:2px}
  .logo{position:absolute;z-index:3;left:50%;top:12px;width:62px;height:62px;margin-left:-31px;border-radius:50%;background:#fff;box-shadow:0 3px 12px rgba(0,40,25,.4);display:flex;align-items:center;justify-content:center;overflow:hidden}
  .logo img{width:55px;height:55px;object-fit:contain}
  .txt{position:absolute;z-index:3;left:0;right:0;top:82px;text-align:center;color:#fff}
  .small{font-size:9.5px;letter-spacing:.22em;font-weight:700;opacity:.92}
  .big{font-family:'Bitstream Charter','Caladea','DejaVu Serif',Georgia,serif;font-size:41px;font-style:italic;font-weight:700;line-height:1.05;margin-top:5px;text-shadow:0 3px 14px rgba(0,40,25,.5)}
  .disc{font-size:15px;letter-spacing:.42em;font-weight:800;color:#FFE08A;margin-top:5px;padding-left:.42em}
  #pill{position:absolute;z-index:4;left:50%;top:216px;width:230px;margin-left:-115px;height:58px;border-radius:30px;background:#FFD23F;color:#0A4F3E;text-align:center;font-weight:900;font-size:37px;line-height:58px;box-shadow:0 5px 0 #D9A400,0 9px 18px rgba(0,30,20,.35);letter-spacing:-.01em}
  #sub{position:absolute;z-index:4;left:0;right:0;top:288px;text-align:center;color:#EAFBF3;font-size:13px;font-weight:600}
  .grass{position:absolute;z-index:1;left:-10%;width:120%;bottom:-70px;height:128px;border-radius:50% 50% 0 0/100% 100% 0 0;background:#7BD389}
  .grass.g2{bottom:-84px;left:14%;background:#A6E6AE}
  .house{position:absolute;z-index:3;bottom:14px;width:70px;height:74px}
  .roof{position:absolute;left:-6px;top:0;width:0;height:0;border-left:41px solid transparent;border-right:41px solid transparent;border-bottom:30px solid #7A3B1D}
  .wall{position:absolute;left:5px;top:30px;width:60px;height:44px;background:#FFF7E8;border-radius:0 0 3px 3px}
  .door{position:absolute;left:28px;top:50px;width:14px;height:24px;background:#B3261E;border-radius:3px 3px 0 0}
  .win{position:absolute;top:38px;width:13px;height:12px;border-radius:2px;background:#5B6B66}
  .win.a{left:11px}.win.b{left:46px}
  .house.on .win{background:#FFD23F;box-shadow:0 0 9px 3px rgba(255,210,63,.85)}
  .house.off{opacity:.55}.house.off .roof{border-bottom-color:#4b4b4b}.house.off .door{background:#6c6c6c}
  .tag{position:absolute;left:50%;top:-25px;width:44px;margin-left:-22px;height:22px;border-radius:11px;background:#fff;color:#0F6E56;font-weight:900;font-size:12px;line-height:22px;text-align:center;box-shadow:0 2px 6px rgba(0,30,20,.35)}
  .dog{position:absolute;z-index:4;bottom:8px;font-size:26px;font-family:'Noto Color Emoji'}
  .spark{position:absolute;z-index:5;font-family:'Noto Color Emoji'}
</style></head><body>
  <div class="sky"></div><div id="fx"></div>
  <div class="grass"></div><div class="grass g2"></div>
  <div class="logo"><img src="${logo}"></div>
  <div class="txt"><div class="small">CL PROFESSIONAL PET SERVICES</div><div class="big">Friends, Family<br>&amp; Neighbors</div><div class="disc">DISCOUNT</div></div>
  <div id="pill"></div><div id="sub"></div><div id="row"></div>
<script>
  var W = ${W}, H = ${H}, F = ${FRAMES};
  var rnd = function(i, k){ var x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  var COL = ['#FFD23F', '#FFFFFF', '#FF8A5B', '#A6E6AE', '#8FD3FF'];
  /* frame f of F: 0-3 the finished picture, 4 the street dark, then a house every 4 frames, then held */
  window.draw = function(f){
    var t = f / F, n = f < 4 ? 5 : f < 6 ? 0 : Math.min(5, 1 + Math.floor((f - 6) / 4)), since = f < 4 ? 9 : f < 6 ? 9 : (f - 6) - (n - 1) * 4, justLit = n > 0 && since < 2 && f >= 6;
    var h = '';
    for (var i = 0; i < 42; i++){   // confetti: a whole number of falls per loop, so the loop has no jump
      var loops = 1 + Math.floor(rnd(i, 2) * 2), y = ((rnd(i, 3) + t * loops) % 1) * (H + 30) - 15, x = rnd(i, 1) * W + Math.sin((t + rnd(i, 5)) * Math.PI * 2) * 12;
      var w = 4 + rnd(i, 4) * 5, rot = Math.round((t * 360 * loops * (i % 2 ? 1 : -1)) + rnd(i, 7) * 360);
      h += '<div class="c" style="left:' + x.toFixed(1) + 'px;top:' + y.toFixed(1) + 'px;width:' + w.toFixed(1) + 'px;height:' + (w * 0.55).toFixed(1) + 'px;background:' + COL[i % COL.length] + ';opacity:' + (0.55 + rnd(i, 6) * 0.4).toFixed(2) + ';transform:rotate(' + rot + 'deg)"></div>';
    }
    document.getElementById('fx').innerHTML = h;
    var r = '';
    for (var k = 0; k < 5; k++){
      var on = k < n, pop = on && justLit && k === n - 1, x0 = 38 + k * 113, lift = pop ? (since === 0 ? -7 : -3) : 0;
      r += '<div class="house ' + (on ? 'on' : 'off') + '" style="left:' + x0 + 'px;transform:translateY(' + lift + 'px)">' + (on ? '<div class="tag"' + (pop ? ' style="transform:scale(' + (since === 0 ? 1.35 : 1.15) + ')"' : '') + '>+10%</div>' : '') + '<div class="roof"></div><div class="wall"></div><div class="door"></div><div class="win a"></div><div class="win b"></div></div>';
      if (pop) r += '<div class="spark" style="left:' + (x0 + 50) + 'px;bottom:' + (96 + since * 6) + 'px;font-size:' + (20 - since * 4) + 'px">\\u2728</div>';
    }
    // the dog trots along the street once a loop
    r += '<div class="dog" style="left:' + ((t * (W + 60)) - 40).toFixed(0) + 'px;transform:scaleX(-1) translateY(' + (f % 2 ? -2 : 0) + 'px)">\\ud83d\\udc15</div>';
    document.getElementById('row').innerHTML = r;
    var pill = document.getElementById('pill');
    pill.textContent = n ? (n * 10) + '% OFF' : 'Refer & save';
    pill.style.fontSize = n ? '37px' : '27px';
    pill.style.transform = justLit ? 'scale(' + (since === 0 ? 1.16 : 1.07) + ')' : (f < 4 && f % 2 ? 'scale(1.03)' : 'none');
    document.getElementById('sub').textContent = n === 5 ? 'Five neighbors = half off your bill' : n ? n + ' neighbor' + (n === 1 ? '' : 's') + ' = ' + (n * 10) + '% off your bill' : '10% off for every neighbor who joins';
  };
</script></body></html>`;
(async () => {
  const out = process.argv[2];
  if (!out) { console.error('usage: make-ffn-hero.js <frames-dir>'); process.exit(1); }
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE });
  await p.setContent(HTML); await p.waitForTimeout(400);
  for (let f = 0; f < FRAMES; f++) { await p.evaluate(n => window.draw(n), f); await p.screenshot({ path: path.join(out, 'f' + String(f).padStart(2, '0') + '.png') }); }
  await b.close(); console.log(FRAMES + ' frames in ' + out);
})();
