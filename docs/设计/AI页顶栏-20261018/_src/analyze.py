# -*- coding: utf-8 -*-
import io, json, os, sys
import numpy as np
from PIL import Image
from collections import deque
SP = os.path.dirname(os.path.abspath(__file__))
K = 402 / 750.0
NAMES = ['空会话', '会话中', '无痕空', '无痕会话', '客户会话', '客户空', '降级会话', '降级空', '降级无痕会话']
PRE = ('bgin', 'tor', 'hd|', 'aura')
def inter(a, b):
    w = min(a[2], b[2]) - max(a[0], b[0]); h = min(a[3], b[3]) - max(a[1], b[1]); return w > 0.5 and h > 0.5
def inside(a, b): return a[0] >= b[0] - .5 and a[1] >= b[1] - .5 and a[2] <= b[2] + .5 and a[3] <= b[3] + .5
def blk(img, tol=10):
    a = np.asarray(img.convert('RGB'))[::3, ::3].astype(int) // tol
    H, W, _ = a.shape; key = a[..., 0] * 10000 + a[..., 1] * 100 + a[..., 2]
    seen = np.zeros((H, W), bool); best = 0
    for y in range(H):
        for x in range(W):
            if seen[y, x]: continue
            k = key[y, x]; q = deque([(y, x)]); seen[y, x] = True; n = 0
            while q:
                cy, cx = q.popleft(); n += 1
                for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    ny, nx = cy + dy, cx + dx
                    if 0 <= ny < H and 0 <= nx < W and not seen[ny, nx] and key[ny, nx] == k: seen[ny, nx] = True; q.append((ny, nx))
            best = max(best, n)
    return best * 9
def run(w):
    out = []
    B = json.load(io.open('%s/m_before_%d.json' % (SP, w), encoding='utf-8'))
    A = json.load(io.open('%s/m_after_%d.json' % (SP, w), encoding='utf-8'))
    ia = Image.open('%s/s_after_%d.png' % (SP, w)).convert('RGB')
    ib = Image.open('%s/s_before_%d.png' % (SP, w)).convert('RGB')
    rp = lambda px: px / K
    for i, (b, a) in enumerate(zip(B, A)):
        p = a['phone']; L = []
        # 溢出：只数改后新增（与改前类名集合比）
        ob = set(x.split('|')[0] for x in b['ovl']); oa = [x for x in a['ovl'] if x.split('|')[0] not in ob]
        L.append('溢出 改前%d 改后%d 改后新增%d%s' % (b['ov'], a['ov'], a['ov'] - b['ov'] if a['ov'] > b['ov'] else 0, ('(' + ';'.join(oa) + ')') if oa else ''))
        hb = a['el']['hdb']; rects = [h['r'] for h in hb]
        # 互压
        n = 0
        for x in range(len(rects)):
            for y in range(x + 1, len(rects)):
                if inter(rects[x], rects[y]): n += 1
        others = [e['r'] for k in ('bar', 'dockq', 'welcome') for e in a['el'][k]]
        texts = [t for t in a['texts']]
        for r in rects:
            for o in others:
                if inter(r, o) and not inside(r, o): n += 1
            for t in texts:
                if inter(r, t['r']) and not inside(t['r'], r): n += 1
        L.append('元素互压 %d' % n)
        # 文字矩形相交（所有文字，两两）
        c = 0
        for x in range(len(texts)):
            for y in range(x + 1, len(texts)):
                if inter(texts[x]['r'], texts[y]['r']): c += 1
        L.append('文字矩形相交 %d' % c)
        # 新元素文字矩形与其它文字
        nt = [t for t in texts if t['cls'] == 'hdt']
        c2 = sum(1 for t in nt for u in texts if u is not t and inter(t['r'], u['r']))
        L.append('新元素文字相交 %d' % c2)
        # 热区
        ha = []
        for h in hb:
            r = h['r']; ha.append((round(rp(r[2] - r[0] + 8 * K)), round(rp(r[3] - r[1] + 8 * K))))
        L.append('热区(rpx 宽×高含外扩8)%s' % ha)
        # 视觉尺寸、内边距
        pads = []
        for h in hb:
            for t in nt:
                if inside(t['r'], h['r']): pads.append((h['txt'], round(rp(t['r'][0] - h['r'][0]), 1), round(rp(h['r'][2] - t['r'][2]), 1)))
        L.append('文字钮左右留白(rpx)%s' % pads)
        # 页边与间距
        if rects:
            rs = sorted(rects)
            L.append('页边 左%.1f 右%.1f rpx' % (rp(rs[0][0] - p[0]), rp(p[2] - rs[-1][2])))
            L.append('钮间距 %s rpx' % [round(rp(rs[j + 1][0] - rs[j][2]), 1) for j in range(len(rs) - 1) if rs[j + 1][1] == rs[j][1] or True])
            L.append('上下对齐 顶%s 高%s 中线%s' % (sorted(set(round(r[1], 1) for r in rects)), sorted(set(round(r[3] - r[1], 1) for r in rects)), sorted(set(round((r[1] + r[3]) / 2, 1) for r in rects))))
            tc = [round((t['r'][1] + t['r'][3]) / 2 - (hh['r'][1] + hh['r'][3]) / 2, 2) for t in nt for hh in hb if inside(t['r'], hh['r'])]
            L.append('文字中线相对钮中线偏差 px %s' % tc)
            L.append('钮高 %s rpx' % sorted(set(round(rp(r[3] - r[1]), 1) for r in rects)))
        # 腾出空间
        gb = b['el']['ghost']; barb = b['el']['bar']
        if gb and barb:
            top = min(g['r'][1] for g in gb); L.append('改前钮区占高 %.1f rpx（钮顶到输入栏顶）' % rp(barb[0]['r'][1] - top))
        # 同色最大块（顶部一排带）
        if rects:
            y0 = int((min(r[1] for r in rects) - 10) * 2); y1 = int((max(r[3] for r in rects) + 10) * 2)
            crop = ia.crop((int(p[0] * 2) + 40, y0, int(p[2] * 2) - 40, y1))
            L.append('顶带最大同色块(改后) %d px2 占带%.1f%%' % (blk(crop) / 4 * 1, 100.0 * blk(crop) / (crop.size[0] * crop.size[1])))
        out.append('[%d %s] ' % (i, NAMES[i]) + ' | '.join(L))
    return out
if __name__ == '__main__':
    for w in (750, 640):
        print('=== 宽 %d ===' % w)
        for l in run(w): print(l)
