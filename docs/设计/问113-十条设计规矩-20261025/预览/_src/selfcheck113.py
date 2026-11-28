# -*- coding: utf-8 -*-
import io, re, os, json, hashlib
O = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
N = ['问113-P1-sand对sage', '问113-P2-celadon12阶色板', '问113-P3-审批页改前改后']
res = {}
def vis(h):
    h = re.sub(r'<style.*?</style>|<script.*?</script>', '', h, flags=re.S)
    return re.sub(r'<[^>]+>', '', h)
for n in N:
    h = io.open(os.path.join(O, n + '.html'), encoding='utf-8').read()
    css = ''.join(re.findall(r'<style>(.*?)</style>', h, flags=re.S))
    if 'P3' in n:
        i = h.index('class="phone A"')
        a = h[i:]
        txt = vis(a.split('<div class="leg">')[0])
        cs = ''.join(r + '}' for r in css.split('}') if re.search(r'(^|[\s,])\.A[\s.{:]', r))
        scope = cs + a
    else:
        txt = vis(h.split('<div class="leg">')[0]) if 'P1' in n else vis(h)
        cs = css
        scope = h
    px = [float(m.group(1)) for m in re.finditer(r'font-size:\s*([\d.]+)px', scope)]
    res[n] = {
        '无中点': ('·' not in txt),
        '最小字px': min(px) if px else None,
        '无1px实线': not re.search(r'(?<![\d.])1px solid', cs),
        '无左色条': not re.search(r'border-left:\s*[2-9]\d*(\.\d+)?px', cs),
    }
b = [hashlib.md5(open(os.path.join(O, n + '.png'), 'rb').read()).hexdigest() for n in N]
res['png三张md5互不相同'] = len(set(b)) == 3
s = json.dumps(res, ensure_ascii=False, indent=1)
print(s)
io.open(os.path.join(O, 'selfcheck.json'), 'w', encoding='utf-8').write(s)
