#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""V1-1 共享函数镜像生成（2026-10-02）。正本在 shared/，镜像**只许由本脚本生成，禁止手改**：

    python3 tools/gen_shared.py           # 写镜像
    python3 tools/gen_shared.py --check   # 只核：镜像缺、首行 SHA 不对、正文和正本不一致 → 退出 1

镜像 = 首行「生成头」（写正本路径和正本 sha256）+ 正本原文逐字。preflight【七十六】调本文件的 check() 比 SHA。
正本、镜像、镜像所在目录都不许是软链（写之前核 realpath 在仓库内，不跟软链写到仓库外；--check 见软链即红）。
2026-10-02 审核 E1～E3：
  E1 镜像不许是硬链（st_nlink≠1）：原地截断写会顺着硬链改到仓库外那份；--check 报红，写时拒写。改成同目录临时文件（O_EXCL）写好再 os.replace。
  E2 从仓库根起每一级目录都用 dir_fd 以 O_DIRECTORY|O_NOFOLLOW 打开，核完到写之间目录被换成软链也跟不过去。
  E3 先核全部目标（目录是真目录、镜像不存在或是普通文件且不是 FIFO/设备），再写全部临时文件，最后才逐个替换；
     任一步失败退出 1、清掉已写的临时文件，替换中途失败把已替换的换回原内容——仓库里零改动。
"""
import hashlib, os, stat, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SOURCES = ['bjday.js', 'speckey.js', 'cents.js', 'fifo.js', 'timer_source.js', 'writegate.js', 'wbmismatch.js', 'oprtext.js', 'periodempty.js', 'itk.js', 'exportfmt.js', 'greetbank.js']   # 2026-10-03 V1-2：fifo.js 先进先出盈亏引擎
# 五个运行时 + 结算：前端、api、export、dailyExportMail、ai、settle（盈亏消费者清单里出现的全部运行时）
TARGETS = ['miniprogram/utils', 'cloudfunctions/api', 'cloudfunctions/export', 'cloudfunctions/dailyExportMail', 'cloudfunctions/ai', 'cloudfunctions/settle']
# 个别正本只给部分运行时（timer_source 只给 api / ai；aitrade 的副本由 build_aitrade_runtime.py 出，前端、导出、结算不要）
ONLY = {'greetbank.js': ['miniprogram/utils', 'cloudfunctions/ai'],   # 2026-11-16 问1103：问候句库，前端问候与问AI 欢迎页同一份
        'exportfmt.js': ['cloudfunctions/export', 'cloudfunctions/dailyExportMail'],   # 2026-11-11 问957：两份导出共用的版式与结算状态文案，同一处只改一次
        'itk.js': ['cloudfunctions/api', 'cloudfunctions/ai', 'cloudfunctions/export', 'cloudfunctions/demoGate'],   # 2026-11-11 问876：云函数互调的本人身份凭条；问1332 演示网关凭条调 ai
        'periodempty.js': ['cloudfunctions/api', 'cloudfunctions/ai', 'cloudfunctions/export'],   # 2026-11-09 问841：本期尚无业务判据与说法，api／ai／export 共用
        'wbmismatch.js': ['cloudfunctions/api', 'cloudfunctions/dailyExportMail'],   # 2026-10-25 问140：盘螺只差吨数不算与计划不符，读取侧统一判定；只 api（读单、库管确认）与 dailyExportMail（提货清单）用
        'timer_source.js': ['cloudfunctions/api', 'cloudfunctions/ai'],
        'oprtext.js': ['cloudfunctions/ai', 'cloudfunctions/export'],
        'writegate.js': ['cloudfunctions/api', 'cloudfunctions/settle', 'cloudfunctions/export', 'cloudfunctions/ai']}   # 2026-10-10 T 路：共同停写闸；aitrade 副本由 build_aitrade_runtime.py 出；2026-10-24 最终审：ai 也发（aiAct／histShare 归 'ai'，全停时跟着停）


def targets_of(name):
    return ONLY.get(name, TARGETS)


HEAD = '// 生成文件，禁止手改：正本 shared/%s，由 tools/gen_shared.py 生成。正本 sha256 %s\n'


def body(name):
    with open(os.path.join(ROOT, 'shared', name), 'rb') as f:
        return f.read()


def sha(b):
    return hashlib.sha256(b).hexdigest()


def want(name):
    b = body(name)
    return (HEAD % (name, sha(b))).encode('utf-8') + b


def links(root, rel):
    """rel 这条路径上（从仓库根往下每一级，含它自己）哪些是软链。"""
    out, cur = [], root
    for part in rel.split('/'):
        cur = os.path.join(cur, part)
        if os.path.islink(cur):
            out.append(os.path.relpath(cur, root))
    return out


def inside(root, p):
    r = os.path.realpath(root)
    q = os.path.realpath(p)
    return q == r or q.startswith(r + os.sep)


def check(root=ROOT):
    """返回 (错误列表, 核过的镜像数)。"""
    errs, n = [], 0
    for name in SOURCES:
        src = os.path.join(root, 'shared', name)
        if links(root, 'shared/' + name):
            errs.append('正本路径上有软链：' + '、'.join(links(root, 'shared/' + name)))
            continue
        if not os.path.isfile(src):
            errs.append('正本缺：shared/' + name)
            continue
        with open(src, 'rb') as f:
            b = f.read()
        h = sha(b)
        for t in targets_of(name):
            p = os.path.join(root, t, name)
            rel = t + '/' + name
            if links(root, rel):
                errs.append('镜像路径上有软链（会被跟着读写到别处）：' + '、'.join(links(root, rel)))
                continue
            if not os.path.lexists(p) or not stat.S_ISREG(os.lstat(p).st_mode):
                errs.append('镜像缺：' + rel)
                continue
            if os.lstat(p).st_nlink != 1:
                errs.append('镜像是硬链（st_nlink=%d，写的时候会改到别处那份）：%s' % (os.lstat(p).st_nlink, rel))
                continue
            with open(p, 'rb') as f:
                m = f.read()
            first, _, rest = m.partition(b'\n')
            first = first.decode('utf-8', 'replace') + '\n'
            if first != HEAD % (name, h):
                errs.append('生成头 SHA 对不上（正本改了没重生成，或手改了头）：' + rel)
            elif sha(rest) != h:
                errs.append('镜像正文 SHA ≠ 正本（手改过）：' + rel)
            n += 1
    return errs, n


NOFOLLOW = getattr(os, 'O_NOFOLLOW', 0)
DIRFL = os.O_RDONLY | getattr(os, 'O_DIRECTORY', 0) | NOFOLLOW


def opendir(root_fd, rel):
    """从仓库根 fd 起逐级 O_DIRECTORY|O_NOFOLLOW 打开 rel，任一级是软链/不是目录就抛 OSError。"""
    fd = os.dup(root_fd)
    try:
        for part in rel.split('/'):
            nfd = os.open(part, DIRFL, dir_fd=fd)
            os.close(fd)
            fd = nfd
            if not stat.S_ISDIR(os.fstat(fd).st_mode):
                raise OSError('不是目录：' + rel)
        return fd
    except BaseException:
        os.close(fd)
        raise


def probe(dfd, name):
    """镜像现状：None＝不存在；否则必须是普通文件且只有一个链接，返回原内容（替换失败时换回用）。"""
    try:
        st = os.stat(name, dir_fd=dfd, follow_symlinks=False)
    except FileNotFoundError:
        return None
    if stat.S_ISLNK(st.st_mode):
        raise OSError('是软链')
    if not stat.S_ISREG(st.st_mode):
        raise OSError('不是普通文件（FIFO/设备/目录）')
    if st.st_nlink != 1:
        raise OSError('是硬链（st_nlink=%d）' % st.st_nlink)
    fd = os.open(name, os.O_RDONLY | NOFOLLOW | getattr(os, 'O_NONBLOCK', 0), dir_fd=dfd)
    with os.fdopen(fd, 'rb') as f:
        return f.read()


def write_all(root=ROOT):
    """E1～E3：全核 → 全写临时 → 全替换。返回错误串；成功返回 None。"""
    try:
        rfd = os.open(root, os.O_RDONLY | getattr(os, 'O_DIRECTORY', 0))
    except OSError as e:
        return '打不开仓库根：%s' % e
    dirs, plan, temps, done = {}, [], [], []
    try:
        # 一、全核
        try:
            sfd = opendir(rfd, 'shared')
            dirs['shared'] = sfd
        except OSError as e:
            return 'shared 目录不对（软链或不是目录）：%s' % e
        for name in SOURCES:
            try:
                st = os.stat(name, dir_fd=sfd, follow_symlinks=False)
                if not stat.S_ISREG(st.st_mode):
                    return '正本不是普通文件：shared/' + name
                fd = os.open(name, os.O_RDONLY | NOFOLLOW, dir_fd=sfd)
                with os.fdopen(fd, 'rb') as f:
                    b = f.read()
            except OSError as e:
                return '正本读不了：shared/%s（%s）' % (name, e)
            w = (HEAD % (name, sha(b))).encode('utf-8') + b
            for t in targets_of(name):
                if t not in dirs:
                    try:
                        dirs[t] = opendir(rfd, t)
                    except OSError as e:
                        return '目录 %s 不对（某一级是软链或不是目录）：%s' % (t, e)
                try:
                    old = probe(dirs[t], name)
                except OSError as e:
                    return '镜像 %s/%s 不能写：%s' % (t, name, e)
                plan.append((t, name, w, old))
        # 二、全写临时
        for t, name, w, old in plan:
            tmp = '.%s.gen_shared.%d.tmp' % (name, os.getpid())
            try:
                fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL | NOFOLLOW, 0o644, dir_fd=dirs[t])
                temps.append((t, tmp))
                with os.fdopen(fd, 'wb') as f:
                    f.write(w)
                    f.flush()
                    os.fsync(f.fileno())
            except OSError as e:
                return '临时文件写不了：%s/%s（%s）' % (t, tmp, e)
        # 三、替换前再核一遍（核和写之间被换掉就不替换），然后逐个替换
        for t, name, w, old in plan:
            try:
                if probe(dirs[t], name) != old:
                    return '镜像 %s/%s 在生成期间被改动' % (t, name)
            except OSError as e:
                return '镜像 %s/%s 不能写：%s' % (t, name, e)
        for (t, name, w, old), (_, tmp) in zip(plan, list(temps)):
            try:
                os.replace(tmp, name, src_dir_fd=dirs[t], dst_dir_fd=dirs[t])
            except OSError as e:
                rollback(dirs, done)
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


def rollback(dirs, done):
    for t, name, old in reversed(done):
        try:
            if old is None:
                os.unlink(name, dir_fd=dirs[t])
            else:
                tmp = '.%s.gen_shared.%d.back' % (name, os.getpid())
                fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL | NOFOLLOW, 0o644, dir_fd=dirs[t])
                with os.fdopen(fd, 'wb') as f:
                    f.write(old)
                os.replace(tmp, name, src_dir_fd=dirs[t], dst_dir_fd=dirs[t])
        except OSError:
            pass


def main():
    if '--check' in sys.argv:
        errs, n = check()
        for e in errs:
            print('✗ ' + e)
        if not errs:
            print('✓ %d 份镜像与正本 SHA 一致' % n)
        sys.exit(1 if errs else 0)
    bad = [x for name in SOURCES for rel in ['shared/' + name] + [t + '/' + name for t in targets_of(name)] for x in links(ROOT, rel)]
    bad += [t for t in TARGETS if not inside(ROOT, os.path.join(ROOT, t))]
    if bad:
        print('✗ 路径上有软链或落在仓库外，不写：' + '、'.join(sorted(set(bad))))
        sys.exit(1)
    err = write_all()
    if err:
        print('✗ ' + err + '；一处没改')
        sys.exit(1)
    for name in SOURCES:
        print('生成 %s → %d 处（sha256 %s）' % (name, len(targets_of(name)), sha(body(name))[:12]))


if __name__ == '__main__':
    main()
