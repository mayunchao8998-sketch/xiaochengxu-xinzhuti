#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""AI 贸易云函数 aitrade 的运行副本生成（2026-10-03 AI 手册 T01）。副本**只许由本脚本生成，禁止手改**：

    python3 tools/build_aitrade_runtime.py           # 写 cloudfunctions/aitrade/runtime/
    python3 tools/build_aitrade_runtime.py --check   # 只核：副本缺、生成头 SHA 不对、正文和正本不一致、多出未登记文件 → 退出 1

副本 = 首行「生成头」（写正本路径和正本 sha256）+ 正本原文逐字。只写 cloudfunctions/aitrade/runtime/，
不写 shared/ 的旧镜像、不写别的云函数、不写看板依赖。FIFO 引擎只复制已定正本 shared/fifo.js（V1-2 定稿后加；手册 01 T01：不生成猜测的 FIFO 引擎）。
软链／硬链／原子写规则沿 tools/gen_shared.py（E1～E3），直接复用它的 links / inside / opendir / probe / rollback，不另抄一份。
"""
import hashlib, os, stat, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gen_shared as G  # noqa: E402

ROOT = G.ROOT
TARGET = 'cloudfunctions/aitrade/runtime'
# 显式 正本 → 副本名；pii / orgunits / state12 的正本是前端 utils（三处镜像逐字一致，见各文件第 2 行）
MANIFEST = [
    ('shared/bjday.js', 'bjday.js'),
    ('shared/speckey.js', 'speckey.js'),
    ('shared/cents.js', 'cents.js'),
    ('miniprogram/utils/pii.js', 'pii.js'),
    ('miniprogram/utils/orgunits.js', 'orgunits.js'),
    ('miniprogram/utils/state12.js', 'state12.js'),
    # 2026-10-03 V1-2：FIFO 引擎已定（shared/fifo.js，d510），profitAdapter 包它；行取价 lineCost 与资金费率 HOLD_RATE 用 price.js 原样（连同它 require 的几份）
    ('shared/fifo.js', 'fifo.js'),
    ('shared/writegate.js', 'writegate.js'),   # 2026-10-10 T 路：共同停写闸
    ('shared/timer_source.js', 'timer_source.js'),   # 2026-10-03 V1-3 甲⑤：可信定时来源鉴别
    ('miniprogram/utils/price.js', 'price.js'),
    ('miniprogram/utils/specs.js', 'specs.js'),
    ('miniprogram/utils/fundbatch.js', 'fundbatch.js'),   # 2026-10-16 智能体可用现金＝预付额度：额度总数 fundLimitOf 与预付额度页同一份
    ('miniprogram/utils/holiday.js', 'holiday.js'),
    ('cloudfunctions/ai/api.js', 'api.js'),
    ('cloudfunctions/ai/remind_stock.js', 'remind_stock.js'),   # 2026-10-16 G15～G20 推送生产者与问 AI 共用同一份规则
    # 2026-10-16 G22～G29 趋势提醒推送（aitrade/remind.js）：规则正本在 ai，aitrade 用副本，不跨云函数 require
    ('cloudfunctions/ai/remind_trend.js', 'remind_trend.js'),
    ('cloudfunctions/ai/custname.js', 'custname.js'),
    ('cloudfunctions/ai/custcredit.js', 'custcredit.js'),
    # 2026-10-16 G10～G14 站外推送生产者在 aitrade 自己算（order_scan.js），不再等 api 的 scanRemind：规则与计划盈亏用的纯函数副本
    ('cloudfunctions/ai/remind_order.js', 'remind_order.js'),   # 规则与门槛（api 同名文件逐字一致）
    ('miniprogram/utils/planpl.js', 'planpl.js'),   # calcPL4／calcG06／holdBands 等（api 同名文件逐字一致）
    ('miniprogram/utils/permtable.js', 'permtable.js'),   # 谁能批这张计划（reviewPlan 判定，与 api actsOf 同一张表）
    ('cloudfunctions/api/planscope.js', 'planscope.js'),   # 问543-3：计划按单位送的唯一判据，order_scan 不再内联
]
HEAD = '// 生成文件，禁止手改：正本 %s，由 tools/build_aitrade_runtime.py 生成。正本 sha256 %s\n'


def sha(b):
    return hashlib.sha256(b).hexdigest()


def check(root=ROOT):
    """返回 (错误列表, 核过的副本数)。"""
    errs, n = [], 0
    if G.links(root, TARGET):
        return ['副本目录路径上有软链：' + '、'.join(G.links(root, TARGET))], 0
    tdir = os.path.join(root, TARGET)
    if not os.path.isdir(tdir):
        return ['副本目录缺：' + TARGET], 0
    for src, name in MANIFEST:
        if G.links(root, src):
            errs.append('正本路径上有软链：' + '、'.join(G.links(root, src)))
            continue
        sp = os.path.join(root, src)
        if not os.path.isfile(sp):
            errs.append('正本缺：' + src)
            continue
        with open(sp, 'rb') as f:
            b = f.read()
        h = sha(b)
        rel = TARGET + '/' + name
        p = os.path.join(root, rel)
        if G.links(root, rel):
            errs.append('副本是软链：' + rel)
            continue
        if not os.path.lexists(p) or not stat.S_ISREG(os.lstat(p).st_mode):
            errs.append('副本缺：' + rel)
            continue
        if os.lstat(p).st_nlink != 1:
            errs.append('副本是硬链（st_nlink=%d）：%s' % (os.lstat(p).st_nlink, rel))
            continue
        with open(p, 'rb') as f:
            m = f.read()
        first, _, rest = m.partition(b'\n')
        if first.decode('utf-8', 'replace') + '\n' != HEAD % (src, h):
            errs.append('生成头 SHA 对不上（正本改了没重生成，或手改了头）：' + rel)
        elif sha(rest) != h:
            errs.append('副本正文 SHA ≠ 正本（手改过）：' + rel)
        n += 1
    known = set(name for _, name in MANIFEST)
    for x in sorted(os.listdir(tdir)):
        if x not in known:
            errs.append('副本目录里有未登记文件：' + TARGET + '/' + x)
    return errs, n


def write_all(root=ROOT):
    """全核 → 全写临时 → 再核 → 全替换；失败清临时、换回已替换的。返回错误串；成功返回 None。"""
    try:
        rfd = os.open(root, os.O_RDONLY | getattr(os, 'O_DIRECTORY', 0))
    except OSError as e:
        return '打不开仓库根：%s' % e
    dirs, plan, temps, done = {}, [], [], []
    try:
        parent, leaf = TARGET.rsplit('/', 1)
        try:
            pfd = G.opendir(rfd, parent)
            dirs['__parent'] = pfd
        except OSError as e:
            return '目录 %s 不对（某一级是软链或不是目录）：%s' % (parent, e)
        try:
            os.stat(leaf, dir_fd=pfd, follow_symlinks=False)
        except FileNotFoundError:
            os.mkdir(leaf, 0o755, dir_fd=pfd)
        try:
            tfd = G.opendir(rfd, TARGET)
            dirs[TARGET] = tfd
        except OSError as e:
            return '副本目录不对（软链或不是目录）：%s' % e
        for src, name in MANIFEST:
            sdir, sname = src.rsplit('/', 1)
            try:
                if sdir not in dirs:
                    dirs[sdir] = G.opendir(rfd, sdir)
                st = os.stat(sname, dir_fd=dirs[sdir], follow_symlinks=False)
                if not stat.S_ISREG(st.st_mode):
                    return '正本不是普通文件：' + src
                fd = os.open(sname, os.O_RDONLY | G.NOFOLLOW, dir_fd=dirs[sdir])
                with os.fdopen(fd, 'rb') as f:
                    b = f.read()
            except OSError as e:
                return '正本读不了：%s（%s）' % (src, e)
            w = (HEAD % (src, sha(b))).encode('utf-8') + b
            try:
                old = G.probe(tfd, name)
            except OSError as e:
                return '副本 %s/%s 不能写：%s' % (TARGET, name, e)
            plan.append((TARGET, name, w, old))
        for t, name, w, old in plan:
            tmp = '.%s.build_aitrade.%d.tmp' % (name, os.getpid())
            try:
                fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL | G.NOFOLLOW, 0o644, dir_fd=dirs[t])
                temps.append((t, tmp))
                with os.fdopen(fd, 'wb') as f:
                    f.write(w)
                    f.flush()
                    os.fsync(f.fileno())
            except OSError as e:
                return '临时文件写不了：%s/%s（%s）' % (t, tmp, e)
        for t, name, w, old in plan:
            try:
                if G.probe(dirs[t], name) != old:
                    return '副本 %s/%s 在生成期间被改动' % (t, name)
            except OSError as e:
                return '副本 %s/%s 不能写：%s' % (t, name, e)
        for (t, name, w, old), (_, tmp) in zip(plan, list(temps)):
            try:
                os.replace(tmp, name, src_dir_fd=dirs[t], dst_dir_fd=dirs[t])
            except OSError as e:
                G.rollback(dirs, done)
                return '替换失败：%s/%s（%s），已换回原内容' % (t, name, e)
            temps.remove((t, tmp))
            done.append((t, name, old))
        return None
    finally:
        for t, tmp in temps:
            try:
                os.unlink(tmp, dir_fd=dirs[t])
            except OSError:
                pass
        for fd in dirs.values():
            os.close(fd)
        os.close(rfd)


def main():
    if '--check' in sys.argv:
        errs, n = check()
        for e in errs:
            print('✗ ' + e)
        if not errs:
            print('✓ aitrade 运行副本 %d 份与正本 SHA 一致' % n)
        sys.exit(1 if errs else 0)
    bad = [x for src, name in MANIFEST for rel in [src, TARGET + '/' + name] for x in G.links(ROOT, rel)]
    if not G.inside(ROOT, os.path.join(ROOT, TARGET)):
        bad.append(TARGET)
    if bad:
        print('✗ 路径上有软链或落在仓库外，不写：' + '、'.join(sorted(set(bad))))
        sys.exit(1)
    err = write_all()
    if err:
        print('✗ ' + err + '；一处没改')
        sys.exit(1)
    for src, name in MANIFEST:
        with open(os.path.join(ROOT, src), 'rb') as f:
            print('生成 %s → %s/%s（sha256 %s）' % (src, TARGET, name, sha(f.read())[:12]))


if __name__ == '__main__':
    main()
