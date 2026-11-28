# 一次性：把负责范围内非 8 倍数的 margin/padding/gap 吸附到 8rpx 网格（4→8、12→16、20→24、28→32 …，10/14/18 往最近）
import re, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from spacing_scan_sp2a import PAGES, ROOT, GRIDP
def snap(n):
    s = -1 if n < 0 else 1; a = abs(n)
    if a == 0: return 0
    q = a / 8.0
    f = int(q); r = q - f
    k = f + (1 if r >= 0.5 else 0)
    if k == 0: k = 1
    return s * 8 * k
def fix_val(v):
    if 'rpx' not in v: return v
    return re.sub(r'(-?\d*\.?\d+)rpx', lambda m: ('%d' % snap(float(m.group(1)))) + 'rpx', v)
tot = 0
for pg in PAGES:
    p = os.path.join(ROOT, 'pages', pg, 'index.wxss'); t = open(p, encoding='utf-8').read()
    def rule(m):
        global tot
        body = m.group(2)
        def decl(d):
            global tot
            mm = re.match(r'(\s*)([\w-]+)(\s*:\s*)([^;]*)$', d)
            if not mm or not GRIDP.match(mm.group(2).lower()): return d
            nv = fix_val(mm.group(4))
            # 仅改非 8 倍数的数
            def only(mx):
                n = float(mx.group(1))
                return mx.group(0) if n == 0 or n % 8 == 0 else '%drpx' % snap(n)
            nv = re.sub(r'(-?\d*\.?\d+)rpx', only, mm.group(4))
            if nv != mm.group(4): tot += 1
            return mm.group(1) + mm.group(2) + mm.group(3) + nv
        return m.group(1) + '{' + ';'.join(decl(d) for d in body.split(';')) + '}'
    # 不动注释
    cm = []
    t2 = re.sub(r'/\*.*?\*/', lambda m: (cm.append(m.group(0)) or '\x00%d\x00' % (len(cm) - 1)), t, flags=re.S)
    out = re.sub(r'([^{}]*)\{([^{}]*)\}', lambda m: rule(m), t2)
    out = re.sub(r'\x00(\d+)\x00', lambda m: cm[int(m.group(1))], out)
    if out != t: open(p, 'w', encoding='utf-8').write(out)
print('改了', tot, '处')
