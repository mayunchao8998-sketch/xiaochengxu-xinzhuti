# -*- coding: utf-8 -*-
import sys, os, json, glob, csv, hashlib, re
from build2 import *
from PIL import Image, ImageStat, ImageDraw, ImageFont
import numpy as np
out = []
sheets = all_sheets()
# 1 透出：条纹底上取面板区域，玻璃版标准差须高于 lite
prob = []
for S in sheets:
    r = []
    for lite in (False, True):
        html = page_html(S, 'ok', lite, False, '本周', None, True, home_html(D0, '本周', False), '') if False else page_html(S, 'ok', lite, False, '本周', None, True, '', '')
        hp = os.path.join(H, 'probe-%s-%d.html' % (S['id'], lite)); io.open(hp, 'w', encoding='utf-8').write(html)
        pp = os.path.join(H, 'probe-%s-%d.png' % (S['id'], lite)); shoot2(hp, pp)
        im = Image.open(pp).convert('L'); w, h = im.size
        reg = np.array(im.crop((6, int(h * 0.58), 26, int(h * 0.58) + 160))).astype(float)
        r.append(round(float(reg.std()), 1))
    prob.append((S['id'], r[0], r[1]))
bad = [p for p in prob if p[1] <= p[2] + 1]
out.append('probe 玻璃 vs lite（标准差）样例 %s 未透出 %s' % (prob[:3], bad))
# 2 溢出：每页注入脚本
JS = "<script>(function(){var n=0,t=[];document.querySelectorAll('.sheet *,.under *').forEach(function(e){if(e.children.length==0&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflow!='visible'){n++;window.__t=(window.__t||'')+e.textContent.slice(0,14)+'|'}});var s=document.getElementById('sheet');var r=s.getBoundingClientRect();var k=0;s.querySelectorAll('.cell,.fv,.fv2,.q,.tr').forEach(function(e){var b=e.getBoundingClientRect();if(b.right>r.right+1||b.left<r.left-1)k++;});document.body.setAttribute('data-ov',n+'/'+k+(window.__t||''));var bad=[];function sat(c){var m=c.match(/rgba?\\(([^)]*)\\)/g)||[];m.forEach(function(x){var p=x.replace(/rgba?\\(|\\)/g,'').split(',').map(parseFloat);var a=p.length>3?p[3]:1;if(a>0.01){var mx=Math.max(p[0],p[1],p[2]),mn=Math.min(p[0],p[1],p[2]);if(mx>0&&(mx-mn)/mx>0.04)bad.push(x)}})}[s].concat([].slice.call(s.querySelectorAll('*'))).forEach(function(e){if(e.closest('.opt,.spark,.act,.chip')||e.tagName=='EM')return;var b0=bad.length;var cs=getComputedStyle(e);sat(cs.backgroundColor);if(cs.backgroundImage!='none')sat(cs.backgroundImage);if(bad.length>b0){window.__bn=(window.__bn||'')+(e.className||e.tagName)+'|'}});document.body.setAttribute('data-bg',bad.length?window.__bn:'');})();</script></body>"
ovs = {}
bgs = {}
for hp in sorted(glob.glob(os.path.join(H, '9-*.html')) + glob.glob(os.path.join(H, '单位领导-F[45]*.html'))):
    t = io.open(hp, encoding='utf-8').read().replace('</body>', JS)
    tp = hp + '.ov.html'; io.open(tp, 'w', encoding='utf-8').write(t)
    ovs[os.path.basename(hp)] = dump_attr(tp, 'data-ov') if False else None
    ud = tempfile.mkdtemp(prefix='w094o_')
    r = subprocess.run(BROWSER + ['--disable-gpu', '--no-first-run', '--user-data-dir=' + ud, '--virtual-time-budget=1500', '--dump-dom', 'file://' + tp], capture_output=True, timeout=90)
    shutil.rmtree(ud, ignore_errors=True)
    dom_ = r.stdout.decode('utf-8', 'ignore'); m = re.search(r'data-ov="([^"]*)"', dom_); ovs[os.path.basename(hp)] = m.group(1) if m else '?'
    m2 = re.search(r'data-bg="([^"]*)"', dom_); bgs[os.path.basename(hp)] = m2.group(1) if m2 else '?'
    os.remove(tp)
badov = {k: v for k, v in ovs.items() if v != '0/0'}
print(badov)
badbg = {k: v for k, v in bgs.items() if v != ''}
out.append('半屏面板及子块底色饱和度 ≤0.04（白灰中性）%d 页，不符 %s' % (len(bgs), badbg))
out.append('溢出检查 %d 页，非 0/0：%s' % (len(ovs), badov))
# 3 点号串数字
dots = []
for hp in glob.glob(os.path.join(H, '*.html')):
    if 'probe' in hp: continue
    t = io.open(hp, encoding='utf-8').read(); t = re.sub(r'<style.*?</style>|<script.*?</script>', '', t, flags=re.S); t = re.sub(r'<[^>]+>', ' ', t)
    if re.search(r'\d[\d,.]*\s*[·・]\s*\d', t): dots.append(os.path.basename(hp))
out.append('点号串数字 命中页 %s' % dots)
# 4 高度
hs = {}
for f in glob.glob(os.path.join(H, 'h_*.json')): hs.update(json.load(io.open(f, encoding='utf-8')))
over = {k: v for k, v in hs.items() if v > 437}
out.append('半屏高度 %d 张，最大 %d，超 437 的 %s' % (len(hs), max(hs.values()), over))
# 5 md5
pngs = [p for p in glob.glob(os.path.join(OUT2, '*.png')) if not os.path.basename(p).startswith('00-总览')]
seen = {}
for p in pngs: seen.setdefault(hashlib.md5(open(p, 'rb').read()).hexdigest(), []).append(os.path.basename(p))
dups = [v for v in seen.values() if len(v) > 1]
out.append('图 %d 张，重复 md5 组 %s' % (len(pngs), dups))
# 6 AI 句与程序句数字一致
mis = []
nre = re.compile(r'[+−-]?\d[\d,]*\.?\d*')
for S in sheets:
    pn = set(x.lstrip('+−-').rstrip('.') for x in nre.findall(S['prog']))
    an = set(x.lstrip('+−-').rstrip('.') for x in nre.findall(S['ai']))
    scr=' '.join([S['prog'],S['fm'][0]]+S['fm'][1]+[c[1] for c in S['cells']+S['why_cells']])
    sn=set(x.lstrip('+−-').rstrip('.') for x in nre.findall(scr))
    extra = an - pn - sn - {'25','30'}
    if extra: mis.append((S['id'], sorted(extra)))
out.append('AI 句含程序句没有的数字 %s' % mis)
# 7 量价成本三格闭合到分（公司、单位领导所有期间；总表、每个规格；主页「变了什么」）
from decimal import Decimal
def dv(x): return Decimal(re.sub(r'[,+\s元吨]', '', x).replace('−', '-'))
clo = []
for nm, DD_ in list(DS.items()) + [('单位' + k, v) for k, v in DU.items()]:
    per_ = nm.replace('单位', '')
    for lab, S_ in [('9-01', S01(DD_, per_)), ('9-05', S05(DD_, per_))] + [('9-08-%d' % i, S08(DD_, i)) for i in range(5)]:
        g, gp, df = [dv(c[1]) for c in S_['cells']]
        tri = sum(dv(c[1]) for c in S_['why_cells'])
        if lab != '9-01' or True:
            if tri != g - gp or df != g - gp: clo.append((nm, lab, str(tri), str(g - gp)))
    for lab, tri_h in [('主页', re.findall(r'<b[^>]*>([^<]*)</b>', re.search(r'这周变了什么.*?</div></div>', home_html(DD_, per_, nm.startswith('单位')), re.S).group(0)))]:
        pass
    hh = home_html(DD_, per_, nm.startswith('单位'))
    blk = re.search(r'这周变了什么(.*?)data-a|这周变了什么(.*)', hh, re.S)
    seg = hh[hh.index('这周变了什么'):]; seg = seg[:seg.index('<div class="ub')] if '<div class="ub' in seg else seg
    nums = [dv(x) for x in re.findall(r'<b[^>]*>([+−\-]?[\d,]+\.\d\d)</b>', seg)]
    if len(nums) != 3 or sum(nums) != dv(n2(DD_['G'])) - dv(n2(DD_['GP'])): clo.append((nm, '主页变了什么', [str(x) for x in nums]))
out.append('三格闭合到分（%d 套数据）未闭合 %s' % (len(DS) + len(DU), clo))
# 8 谁卖的合计须等于按规格合计，行加起来等于合计
mgb = []
for nm, DD_ in list(DS.items()) + [('单位' + k, v) for k, v in DU.items()]:
    per_ = nm.replace('单位', '')
    hh = home_html(DD_, per_, nm.startswith('单位'))
    sp = re.search(r'按规格.*?tr tt.*?<div class="r"[^>]*>([^<]*)</div><div class="r"[^>]*>([^<]*)</div>', hh, re.S)
    ms_ = hh[hh.index('谁卖的'):]
    ms_ = ms_[:ms_.index('货和钱压在哪')]
    tt = re.search(r'tr tt.*?<div class="r"[^>]*>([^<]*)</div><div class="r"[^>]*>([^<]*)</div>', ms_, re.S)
    rows_ = re.findall(r'data-a="9-09"><div[^>]*>[^<]*</div><div class="r"[^>]*>([^<]*)</div><div class="r"[^>]*>([^<]*)</div>', ms_)
    st_ = sum(dv(a) for a, b in rows_); sg_ = sum(dv(b) for a, b in rows_)
    if not (sp and tt and sp.group(1) == tt.group(1) and sp.group(2) == tt.group(2) and st_ == dv(tt.group(1)) and sg_ == dv(tt.group(2))):
        mgb.append((nm, sp and sp.groups(), tt and tt.groups(), str(st_), str(sg_)))
out.append('谁卖的合计＝按规格合计且行加总相等 不符 %s' % mgb)
io.open(os.path.join(H, 'selfcheck.txt'), 'w', encoding='utf-8').write('\n'.join(out))
print('\n'.join(out))
