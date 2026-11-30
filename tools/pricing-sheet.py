"""Refresh brand/pricing.html (the printable pricing reference for the office)
from pricing.js: every price in the tier tables, the every-other-week worked
example, the ZIP lists and their counts, and the date. The rest of the sheet
(rules in words, add-ons, one-time table) is left as written.
Run after any change to pricing.js:   python3 tools/pricing-sheet.py [YYYY-MM-DD]"""
import json, pathlib, re, subprocess, sys, datetime
root = pathlib.Path(__file__).resolve().parent.parent
NODE = r"""
const fs=require('fs');const w={};new Function('window',fs.readFileSync(process.argv[1],'utf8')+';window.P=CLPPS_PRICING;window.q=clppsQuote;')(w);
const P=w.P, rep={}; Object.keys(P.zips).forEach(z=>{ if(!rep[P.zips[z]]) rep[P.zips[z]]=z; });
const out={zips:P.zips, tiers:P.tiers, eow:P.eowFactor, prices:{}};
Object.keys(P.tiers).forEach(t=>{ out.prices[t]={}; ['twiceweekly','weekly','biweekly'].forEach(f=>{ out.prices[t][f]=[1,2,3,4].map(d=>w.q({zip:rep[t],dogs:d,freq:f,deo:'none'}).total); }); });
out.base=[1,2,3,4].map(d=>w.q({zip:rep.Standard,dogs:d,freq:'weekly',deo:'none'}).total);
out.ex=w.q({zip:'63031',dogs:3,freq:'biweekly',deo:'none'}).total; out.exTier=P.zips['63031']||'Value';
console.log(JSON.stringify(out));
"""
D = json.loads(subprocess.run(['node', '-e', NODE, str(root / 'pricing.js')], capture_output=True, text=True, check=True).stdout)
p = root / 'brand' / 'pricing.html'; t = p.read_text()

def row(label, nums): return '<tr><th scope="row">' + label + '</th>' + ''.join('<td><strong>$%d</strong></td>' % n for n in nums) + '</tr>'
for tier in ['Value', 'Core', 'Standard', 'Premium']:
    pat = re.compile(r'(<h3 style="font-size:15px;margin:16px 0 5px;">' + tier + r' <span class="mult">[^<]*</span></h3><table><thead>.*?</thead><tbody>).*?(</tbody></table>)', re.S)
    body = row('Twice a week', D['prices'][tier]['twiceweekly']) + row('Weekly', D['prices'][tier]['weekly']) + row('Every other week', D['prices'][tier]['biweekly'])
    t, n = pat.subn(lambda m: m.group(1) + body + m.group(2), t, count=1); assert n == 1, tier

# the every-other-week worked example
mult = D['tiers'][D['exTier']]; raw = D['base'][2] * mult * D['eow']
ex = ('<li><strong>3 dogs, every other week, ZIP 63031</strong> (%s)<br><span class="math">$%d &times; %.2f &times; %.2f = $%.2f &rarr; <strong>$%d</strong></span><br>'
      '<span class="fi">First invoice $%d with the $40 initial clean.</span></li>') % (D['exTier'], D['base'][2], mult, D['eow'], raw, D['ex'], D['ex'] + 40)
t, n = re.subn(r'<li><strong>3 dogs, every other week, ZIP 63031</strong>.*?</li>', lambda m: ex, t, count=1, flags=re.S); assert n == 1, 'example'

# ZIP lists, Missouri then Illinois, and the counts
by = {}
for z, tier in D['zips'].items(): by.setdefault(tier, []).append(z)
spans = lambda zs: ''.join('<span class="zip">%s</span>' % z for z in sorted(zs))
for tier in ['Value', 'Core', 'Standard', 'Premium']:
    zs = by.get(tier, []); mo = [z for z in zs if z.startswith('63')]; il = [z for z in zs if z.startswith('62')]
    pat = re.compile(r'(<div class="tierhead[^"]*"><h3>' + tier + r' <span class="mult">[^<]*</span></h3><span class="cnt">)\d+( ZIPs</span></div><p class="tnote">.*?</p>).*?(?=<div class="tierhead|<div class="foot|<p class="where|<h2|<div class="note)', re.S)
    block = ('<p class="tnote" style="margin-top:6px;"><strong>Missouri</strong></p><div class="zips">' + spans(mo) + '</div>' if mo else '') + \
            ('<p class="tnote" style="margin-top:8px;"><strong>Illinois</strong></p><div class="zips">' + spans(il) + '</div>' if il else '') + '\n'
    t, n = pat.subn(lambda m: m.group(1) + str(len(zs)) + m.group(2) + block, t, count=1); assert n == 1, 'zips ' + tier
t, n = re.subn(r'<p class="lead">\d+ ZIP codes assigned', '<p class="lead">%d ZIP codes assigned' % len(D['zips']), t, count=1); assert n == 1

day = datetime.date.fromisoformat(sys.argv[1]) if len(sys.argv) > 1 else datetime.date.today()
nice = day.strftime('%B ') + str(day.day) + day.strftime(', %Y')
t, n = re.subn(r'<div class="stamp">Generated [^<]*<br>', '<div class="stamp">Generated %s<br>' % nice, t, count=1); assert n == 1
t, n = re.subn(r'(<strong>This sheet was generated from that file</strong> on )[A-Z][a-z]+ \d+, \d{4}', lambda m: m.group(1) + nice, t, count=1); assert n == 1
p.write_text(t); print('pricing sheet refreshed:', nice, '|', len(D['zips']), 'ZIPs |', {k: len(v) for k, v in by.items()})
