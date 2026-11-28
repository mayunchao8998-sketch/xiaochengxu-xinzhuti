# -*- coding: utf-8 -*-
# 青瓷不透明度与胶囊亮边程序扫描：python3 scan.py 文件...  输出每个文件两项计数及明细
import re, io, sys
CY = re.compile(r'rgba\(\s*(92\s*,\s*170\s*,\s*172|66\s*,\s*146\s*,\s*150)\s*,\s*(\.\d+|0?\.\d+|1(?:\.0+)?)\s*\)')
HEX = re.compile(r'#(5CAAAC|4292 96|429296|5caaac)\b', re.I)
RULE = re.compile(r'([^{}<>]+)\{([^{}]*)\}')
def scan(path):
    s = io.open(path, encoding='utf-8').read()
    cy = []
    for m in CY.finditer(s):
        a = float(m.group(2))
        if a > .45: cy.append(('rgba', m.group(0), s[max(0, m.start() - 40):m.start()].replace('\n', ' ')[-40:]))
    for m in re.finditer(r'#(5CAAAC|429296)\b', s, re.I): cy.append(('hex', m.group(0), ''))
    rules = [(re.sub(r'\s+', ' ', a.strip()), b) for a, b in RULE.findall(s)]
    sels = set()
    for a, b in rules:
        for x in a.split(','): sels.add(x.strip())
    caps = []
    for a, b in rules:
        mr = re.search(r'border-radius:\s*(\d+)px', b); mh = re.search(r'(?<![-\w])height:\s*(\d+)px', b)
        if '::after' in a or '::before' in a or 'mask' in a: continue
        is_cap = False
        if mr:
            r = int(mr.group(1))
            if r >= 99: is_cap = True
            elif mh and int(mh.group(1)) >= 24 and r * 2 >= int(mh.group(1)): is_cap = True
        if not is_cap: continue
        for x in a.split(','):
            x = x.strip()
            if '::' in x or not x.startswith('.'): continue
            if (x + '::after') not in sels: caps.append(x)
    return cy, sorted(set(caps))
if __name__ == '__main__':
    for p in sys.argv[1:]:
        cy, caps = scan(p)
        print('==', p.split('/')[-1], '青瓷>.45 计数', len(cy), '| 胶囊缺::after 计数', len(caps))
        for c in cy: print('   青瓷', c)
        for c in caps: print('   胶囊缺亮边', c)
