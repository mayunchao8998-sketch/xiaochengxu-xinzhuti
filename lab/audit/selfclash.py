#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""第 0 道闸门的补丁：**同页「裸单类」与「复合选择器里的同名类」撞车**。
   2026-09-05 踩的：看板页八字是 <view class="phrase p1">，同一份 wxss 里
   我又给额度水位写了裸的 .p1{background:...}。两条规则合并，八字背后就多了一块赤陶色。
   clash.py 只查 页面↔app.wxss，preflight 第七道只查「同名裸选择器重复定义」，
   这一类两边都漏。"""
import re, os, sys

ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'

def rules(css):
    """返回 [(选择器串, 是否裸单类, 类名集合)]，注释先剥掉"""
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    out = []
    for m in re.finditer(r'([^{}]+)\{', css):
        sel = m.group(1).strip()
        if not sel or sel.startswith('@'): continue
        for one in sel.split(','):
            one = one.strip()
            if not one: continue
            names = set(re.findall(r'\.([A-Za-z_][\w-]*)', one))
            bare = bool(re.fullmatch(r'\.[A-Za-z_][\w-]*', one))
            out.append((one, bare, names))
    return out

bad = 0
# ── 判据（2026-09-05 定，从 .p1 那次撞车里总结的）──
# 结构上分不开「基类+修饰类」（.sbar / .sbar.neg，正常）和「作用域修饰类被人抢了名字」
# （.creed .phrase.p1 / 裸 .p1，撞车）—— 两者的选择器形状一模一样。
# 分得开的是**名字长度**：1~2 个字符的类名天生就是修饰类（.t .b .on .p1 .w2），
# 给它写一条**裸规则**等于在全页范围内认领这个名字，跟别处的修饰类必然合并。
# 所以规矩就一条：**短名不许写裸规则**。要全局用就起个说得出意思的名字。
SHORT = 2

for dirpath, _, files in os.walk(ROOT):
    for f in files:
        if not f.endswith('.wxss'): continue
        p = os.path.join(dirpath, f)
        rs = rules(open(p, encoding='utf-8').read())
        seen = set()
        for sel, is_bare, names in rs:
            if not is_bare: continue
            n = sel[1:]
            if len(n) > SHORT or n in seen: continue
            seen.add(n)
            # 同一份文件里这个名字还被当修饰类用过吗？用过才是真撞
            used_as_mod = any((not b) and n in nm and re.search(r'[.\w-]\.' + re.escape(n) + r'\b', sl)
                              for sl, b, nm in rs)
            if used_as_mod:
                print('%-40s 裸 .%-6s 是个短名，同页还被当修饰类用 —— 两条规则会在别的元素上合并'
                      % (p.replace(ROOT + '/', ''), n))
                bad += 1
print('---- 短名裸规则撞车 %d 处 ----' % bad)
import sys as _s; _s.exit(0)

_OLD = 0

for dirpath, _, files in os.walk(ROOT):
    for f in files:
        if not f.endswith('.wxss'): continue
        p = os.path.join(dirpath, f)
        rs = rules(open(p, encoding='utf-8').read())
        bares = {r[0][1:] for r in rs if r[1]}
        for sel, is_bare, names in rs:
            if is_bare: continue
            # 只看**同一个简单选择器**上的叠加（.phrase.p1 / view.p1），
            # 不看后代（.card .title 是正常的作用域写法，不是撞车）
            units = re.split(r'[\s>+~]+', sel)
            for ui, unit in enumerate(units):
                # 基类 + 修饰类（.sbar / .sbar.neg）是正常写法，那是同一个元素的两档状态，
                # 只在**第一个**简单选择器上出现，跳过。
                # 真正危险的是「作用域里的修饰类」——.creed .phrase.p1 这种：
                # .p1 只在 .creed 里当修饰用，一旦别处又写了裸的 .p1，
                # 两条规则会在八字那个元素上合并，而作者根本想不到它们有关系。
                if ui == 0: continue
                cls = re.findall(r'\.([A-Za-z_][\w-]*)', unit)
                if len(cls) < 2: continue
                for n in set(cls) & bares:
                    if unit == '.' + n: continue
                    print('%-40s 裸 .%-12s 又叠在 %s（同一个元素上，两条规则会合并）'
                          % (p.replace(ROOT + '/', ''), n, unit))
                    bad += 1
print('---- 自撞 %d 处 ----' % bad)
