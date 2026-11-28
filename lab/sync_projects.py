#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""新旧两个小程序的同步与一致性校验。

    python3 lab/sync_projects.py            # 只比对，列出差异，退出码 1 表示不一致
    python3 lab/sync_projects.py --sync     # 把「在用的」同步到「新主体」，再复验

为什么必须两边都改（2026-08-29 用户定）：
  旧小程序 wx6522e339a13645ea 正在用，新主体 wx120bc68c9dac2928 在审核中。
  新旧交接时，任何只改了一边的地方都会变成遗漏——审核通过一切换，
  那个 bug 就原样回来了，而且没人记得它曾经修过。
  所以规矩是：**改旧的同时改新的，改完跑这个脚本，必须零差异。**

演练台也同步（2026-08-30 用户定：「每一处改完都要和新主体同步，并自己检查一次，
确保审批完毕后新主体可以无缝交接」）：
  原来 lab/ 不同步，结果新主体那份停在旧版本——少了后来加的十来个演练，
  load.js 还硬写着绝对路径。审核一通过切过去，新主体上跑演练等于没跑，
  这几个月加的每一道验证都白加。所以 lab 里的脚本一并同步，
  只留 node_modules 和 package-lock.json 各管各的（两边各自 npm i 出来的，同步过去反而错位）。

不同步的东西（两边本来就该不一样，同步过去反而会毁掉新主体）：
  project.config.json / project.private.config.json  —— appid、项目名
  .ACTIVE-PROJECT / .NOT-ACTIVE                       —— 哪个在用的标记
  node_modules/ package-lock.json / .DS_Store         —— 各自安装出来的本地产物
"""
import os, sys, filecmp, shutil, difflib

HOME = os.path.expanduser('~')
def pick(*cands):
    for c in cands:
        if os.path.isdir(c): return c
    return None

LIVE = pick(os.path.join(HOME, 'Desktop', '小程序'),
            os.path.join(HOME, 'mnt', 'Desktop', '小程序'))
NEXT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # 2026-10-02 V1-0：本仓库根，从脚本位置相对找（不写死目录名）

SUBS = ['miniprogram', 'cloudfunctions', 'lab']
SKIP_NAMES = {'.DS_Store', '.ACTIVE-PROJECT', '.NOT-ACTIVE',
              'project.config.json', 'project.private.config.json',
              'package-lock.json'}
# _to_delete 是设备上删不掉文件时的垃圾筐（device_bash 没有 rm 权限），
# 里面全是废弃的中间产物，两边有没有、有几个都无所谓——比它等于给自己造永久红灯。
SKIP_DIRS = {'node_modules', '.git', 'miniprogram_npm', '_tmp', '_to_delete', '_bak', '_备份'}
# 打包给渲染闸门用的临时包，两边打的时间不同、内容天然不一样，
# 而设备上删不掉文件，一旦有一份漏在那边，这道闸门就会永远报「不一致」。
# 永远红着的闸门等于没闸门（自检表 3.8），所以这类中间产物一律不比。
SKIP_EXTS = ('.tgz', '.tar.gz', '.zip')


def walk(root):
    """列出 root 下该参与比对的相对路径。"""
    out = set()
    for sub in SUBS:
        base = os.path.join(root, sub)
        if not os.path.isdir(base): continue
        for dp, dns, fns in os.walk(base):
            dns[:] = [d for d in dns if d not in SKIP_DIRS]
            for fn in fns:
                if fn in SKIP_NAMES or fn.startswith('~$'): continue
                if fn.endswith(SKIP_EXTS): continue
                # skill 导出包（.skill 是 zip）：谁手边留一份都行，不是代码，不参与比对
                if fn.endswith('.skill'): continue
                out.add(os.path.relpath(os.path.join(dp, fn), root))
    return out


def main():
    if not LIVE or not NEXT:
        print('找不到两个项目目录'); return 2
    # 2026-10-02 审核：仓库换位后 NEXT 从脚本位置找，若正好放在「在用」那份里，两边是同一处，--sync 会拿自己盖自己；直接报错退出
    if os.path.realpath(LIVE) == os.path.realpath(NEXT):
        print('在用和新主体是同一个目录：' + os.path.realpath(NEXT)); return 2
    do_sync = '--sync' in sys.argv

    print('=' * 66)
    print('  新旧小程序一致性校验')
    print('  在用   ' + LIVE)
    print('  新主体 ' + NEXT)
    print('=' * 66)

    a, b = walk(LIVE), walk(NEXT)
    only_live = sorted(a - b)
    only_next = sorted(b - a)
    both = sorted(a & b)
    diff = [p for p in both
            if not filecmp.cmp(os.path.join(LIVE, p), os.path.join(NEXT, p), shallow=False)]

    if not (only_live or only_next or diff):
        print('\n✓ 两边完全一致（比对 %d 个文件）' % len(both))
        return 0

    if only_live:
        print('\n【只在「在用」里有】—— 新主体缺这些文件')
        for p in only_live: print('  + ' + p)
    if only_next:
        print('\n【只在「新主体」里有】—— 可能是迁移专有，改之前先看清楚')
        for p in only_next: print('  - ' + p)
    if diff:
        print('\n【两边内容不同】')
        for p in diff:
            la = open(os.path.join(LIVE, p), encoding='utf-8', errors='ignore').read().splitlines()
            lb = open(os.path.join(NEXT, p), encoding='utf-8', errors='ignore').read().splitlines()
            n = sum(1 for d in difflib.unified_diff(lb, la, n=0) if d[:1] in '+-' and d[:3] not in ('+++', '---'))
            print('  ≠ %-52s 约 %d 行' % (p, n))

    if not do_sync:
        print('\n✗ 不一致。确认无误后跑：python3 lab/sync_projects.py --sync')
        return 1

    print('\n── 开始同步（以「在用」为准，只覆盖 miniprogram 与 cloudfunctions）──')
    for p in only_live + diff:
        src, dst = os.path.join(LIVE, p), os.path.join(NEXT, p)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(src, dst)
        print('  → ' + p)
    if only_next:
        print('\n  新主体独有的 %d 个文件没有删除，请人工确认它们是不是迁移专有：' % len(only_next))
        for p in only_next: print('     ' + p)

    a, b = walk(LIVE), walk(NEXT)
    both = sorted(a & b)
    left = [p for p in both
            if not filecmp.cmp(os.path.join(LIVE, p), os.path.join(NEXT, p), shallow=False)]
    if left or (a - b):
        print('\n✗ 同步后仍有差异：' + '、'.join(left + sorted(a - b)))
        return 1
    print('\n✓ 同步完成，两边一致。')
    return 0


if __name__ == '__main__':
    sys.exit(main())
