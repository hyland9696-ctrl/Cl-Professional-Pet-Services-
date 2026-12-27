/* The commercial price sheet and the blank proposal, as one-page PDFs, with
   every price read from pricing.js. Run from the repository root:
   node tools/make-commercial-pdfs.js brand <a-folder-for-preview-pictures> */
const { chromium } = require('playwright'); const fs=require('fs'), path=require('path');
global.window = global; global.CLPPS_TODAY='9999-12-31';
const P = new Function(fs.readFileSync('pricing.js','utf8') + ';return { C: CLPPS_PRICING.commercial, st: clppsStations };')();
const C = P.C, ex = (n,f) => P.st({ stations:n, freq:f });
const logo = 'data:image/png;base64,' + fs.readFileSync('images/logo-900.png').toString('base64');
const css = `@page{size:Letter;margin:0.4in 0.55in 0.4in}*{box-sizing:border-box}body{margin:0;font-family:'Inter',Arial,Helvetica,sans-serif;color:#2b2b2b;font-size:9.6pt;line-height:1.38}
.head{background:#0F6E56;color:#fff;border-radius:12px;padding:12px 20px;display:flex;align-items:center;gap:16px;margin-bottom:10px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.head .lg{width:62px;height:62px;border-radius:50%;background:#fff;display:flex;align-items:center;justify-content:center;flex:0 0 auto;overflow:hidden}.head img{width:54px;height:54px;object-fit:contain}
.head .co{font-size:8.5pt;letter-spacing:.2em;font-weight:700;color:#FFE08A}.head h1{font-family:'Bitstream Charter','Caladea',Georgia,serif;font-style:italic;font-size:20pt;line-height:1.1;margin:2px 0 2px}.head .sub{font-size:10pt}
h2{font-size:11.5pt;color:#0F6E56;margin:9px 0 4px}table{width:100%;border-collapse:collapse;font-size:9.4pt;margin:3px 0 5px}th{background:#0F6E56;color:#fff;text-align:left;padding:5px 9px;font-size:9pt;-webkit-print-color-adjust:exact;print-color-adjust:exact}td{padding:5px 9px;border-bottom:1px solid #e4ebe7;vertical-align:top}
td b{color:#0F6E56}ul{margin:3px 0 4px;padding-left:18px}li{margin-bottom:1px}li::marker{color:#188663}.box{background:#F1FAF5;border:1px solid #C9E8D8;border-radius:10px;padding:8px 12px;margin:6px 0;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.two{display:grid;grid-template-columns:1fr 1fr;gap:0 22px}.fill{border-bottom:1px solid #999;display:inline-block;min-width:210px;height:15px}.fill.s{min-width:90px}.fill.l{min-width:100%}
.row{margin:5px 0}.sig{display:grid;grid-template-columns:1fr 1fr;gap:26px;margin-top:14px}.sig div{border-top:1px solid #555;padding-top:4px;font-size:9.2pt;color:#555}.small{font-size:9.2pt;color:#555}`;
const head = (t, sub) => `<div class="head"><div class="lg"><img src="${logo}"></div><div><div class="co">CL PROFESSIONAL PET SERVICES LLC</div><h1>${t}</h1><div class="sub">${sub}</div></div></div>`;
const visit = 'the can emptied, a new liner, the bag dispenser restocked and the ground around the station cleaned';
const terms = `<ul><li><b>A trial month to start.</b> See the work before you commit to anything longer.</li><li><b>No annual contract.</b> Service is month to month.</li><li><b>Invoiced monthly</b> at a flat price, with payment terms of 10 to 30 days.</li><li><b>One invoice for several properties</b> when you manage more than one.</li><li><b>On request:</b> certificate of insurance, W-9 and a written scope of work.</li><li><b>After every visit:</b> a photo and a completion notice.</li></ul>`;
const sheet = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${head('Commercial Price Sheet','Pet waste station service and common-area cleanup &middot; St. Louis metro')}
<h2>Pet waste station service</h2>
<table><tr><th>Schedule</th><th>Price</th><th>Examples</th></tr>
<tr><td><b>Weekly</b></td><td>$${C.station.weekly} per station, per visit</td><td>6 stations: $${ex(6,'weekly').perVisit} a visit, about $${ex(6,'weekly').service} a month<br>10 stations: $${ex(10,'weekly').perVisit} a visit, about $${ex(10,'weekly').service} a month</td></tr>
<tr><td><b>Every other week</b></td><td>$${C.station.biweekly} per station, per visit</td><td>4 stations: $${ex(4,'biweekly').perVisit} a visit, about $${ex(4,'biweekly').service} a month<br>8 stations: $${ex(8,'biweekly').perVisit} a visit, about $${ex(8,'biweekly').service} a month</td></tr></table>
<div class="box"><b>Every visit includes:</b> ${visit}, with a photo when it is done.<br><b>Visit minimum:</b> $${C.minVisit}.<br><b>Bags:</b> a separate line. Supply your own and we stock them, or we bring them at $${C.bagRoll} a roll of ${C.bagsPerRoll}.</div>
<p class="small">A month is figured at 4.33 weekly visits or 2.17 every-other-week visits.</p>
<h2>Also available</h2>
<table><tr><th>Service</th><th>How it is priced</th></tr>
<tr><td><b>Common-area cleanup</b><br>Common ground, trails, dog parks and green space on a set schedule</td><td>A flat monthly price in a written proposal, after we walk the property</td></tr>
<tr><td><b>Station installation</b></td><td>Quoted per property</td></tr>
<tr><td><b>One-time and spring cleanups</b></td><td>Quoted after we see the property</td></tr>
<tr><td><b>Deodorizing</b><br>Dog parks, runs and kennel areas</td><td>Quoted as an add-on</td></tr></table>
<h2>Working with us</h2>${terms}
<div class="box" style="text-align:center;font-weight:700;color:#0F6E56;">Request a proposal: (636) 375-4342 &middot; info@clpropetservices.com &middot; clpropetservices.com/commercial</div>
<p class="small">Starting prices. Locally owned in St. Peters, MO. Licensed and insured.</p></body></html>`;
const L = (label, cls) => `<div class="row">${label} <span class="fill ${cls||''}"></span></div>`;
const prop = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${head('Proposal &amp; Scope of Work','Commercial pet waste service')}
<div class="two"><div>${L('Prepared for:')}${L('Property:')}${L('Address:')}</div><div>${L('Contact:')}${L('Phone / email:')}${L('Date:','s')}</div></div>
<h2>Scope of work</h2>
<table><tr><th style="width:26px"></th><th style="width:170px">Service</th><th>Details</th><th style="width:120px">Monthly</th></tr>
<tr><td>&#9744;</td><td><b>Pet waste station service</b></td><td>Stations: <span class="fill s"></span> &nbsp; &#9744; Weekly ($${C.station.weekly} a station, per visit) &nbsp; &#9744; Every other week ($${C.station.biweekly} a station, per visit)<br><span class="small">Each visit: ${visit}. Visit minimum $${C.minVisit}.</span></td><td>$</td></tr>
<tr><td>&#9744;</td><td><b>Bags</b></td><td>&#9744; Supplied by the property &nbsp; &#9744; Supplied by CLPPS: <span class="fill s"></span> rolls a month at $${C.bagRoll} a roll of ${C.bagsPerRoll}</td><td>$</td></tr>
<tr><td>&#9744;</td><td><b>Common-area cleanup</b></td><td>Areas: <span class="fill l"></span><br>Schedule: <span class="fill"></span></td><td>$</td></tr>
<tr><td>&#9744;</td><td><b>Deodorizing</b></td><td>Areas and schedule: <span class="fill"></span></td><td>$</td></tr>
<tr><td></td><td colspan="2" style="text-align:right"><b>Monthly total</b></td><td><b>$</b></td></tr>
<tr><td>&#9744;</td><td><b>Station installation</b> (one time)</td><td>Stations: <span class="fill s"></span> &nbsp; Locations: <span class="fill"></span></td><td>$</td></tr>
<tr><td>&#9744;</td><td><b>One-time cleanup</b> (one time)</td><td>Areas: <span class="fill"></span></td><td>$</td></tr></table>
${L('Service day(s):')}${L('Start date:','s')}${L('Notes (gate codes, access, problem areas):','l')}
<h2>What you can count on</h2>
<ul><li>A photo and a completion notice after every visit.</li><li>Waste hauled away with us.</li><li>One local contact who answers the phone: (636) 375-4342.</li><li>Locally owned, licensed and insured. Certificate of insurance and W-9 on request.</li></ul>
<h2>Terms</h2>
<ul><li><b>Trial month:</b> the first month is a trial. Either side may end service at the end of it.</li><li><b>No annual contract:</b> service is month to month after the trial and may be ended by either side with written notice.</li><li><b>Billing:</b> invoiced monthly at the flat price above. Payment terms: <span class="fill s"></span> days (10 to 30).</li><li><b>Prices</b> may change with written notice before the change takes effect.</li></ul>
<div class="sig"><div>For the property &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Date</div><div>For CL Professional Pet Services LLC &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; Date</div></div>
<p class="small" style="margin:6px 0 0;">CL Professional Pet Services LLC &middot; St. Peters, MO &middot; (636) 375-4342 &middot; info@clpropetservices.com &middot; clpropetservices.com</p></body></html>`;
(async()=>{ const b=await chromium.launch(); for (const [html, out] of [[sheet,'CLPPS-commercial-price-sheet'],[prop,'CLPPS-commercial-proposal']]){ const p=await b.newPage(); await p.setContent(html); await p.waitForTimeout(300); await p.pdf({ path: path.join(process.argv[2], out+'.pdf'), format:'Letter', printBackground:true }); await p.setViewportSize({width:816,height:1056}); await p.screenshot({ path: path.join(process.argv[3], out+'.png'), fullPage:true }); await p.close(); } await b.close(); console.log('done'); })();
