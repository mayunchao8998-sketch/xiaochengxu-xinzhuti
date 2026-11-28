# -*- coding: utf-8 -*-
# 问1090-03：演练临时目录统一清理（Python 版，和 lab/_tmpclean.js 同一规矩）。
# 用法：文件头 import _tmpclean（lab/ 下脚本同目录可直接导入）；之后 tempfile.mkdtemp / NamedTemporaryFile(delete=False)
#   建在系统临时目录下的都自动登记，进程正常退出、sys.exit、未捕获异常（atexit）、SIGALRM／SIGTERM／SIGINT／SIGHUP 都同步清；
#   信号处理：先收后代进程、再清，然后恢复默认处理再对自己补发同一信号，退出状态仍是「被该信号杀」，不吞失败。固定名的用 track(路径)。
# 盲区：SIGKILL 任何进程都接不住（JS 版有看门狗进程兜 SIGKILL，Python 版没有）。
import atexit, os, shutil, signal, tempfile

_dirs = set()
_kept = set()
_TMP = os.path.realpath(tempfile.gettempdir())


def _under(p):
    r = os.path.join(os.path.realpath(os.path.dirname(os.path.abspath(p))), os.path.basename(p))
    return r != _TMP and r.startswith(_TMP + os.sep)


def track(p):
    p = os.path.abspath(p)
    if _under(p) and p not in _kept:
        _dirs.add(p)
    return p


def keep(p):
    p = os.path.abspath(p)
    _kept.add(p)
    _dirs.discard(p)
    return p


def sweep():
    for d in list(_dirs):
        try:
            if os.path.isdir(d) and not os.path.islink(d):
                shutil.rmtree(d, ignore_errors=True)
            elif os.path.lexists(d):
                os.unlink(d)
        except OSError:
            pass
        _dirs.discard(d)


def pending():
    return sorted(_dirs)


def _kill_descendants():
    # 被信号杀时先收掉自己的后代进程（rsync、node 之类），免得它们接着往要清的目录里写
    import subprocess, time
    try:
        out = subprocess.run(['ps', '-axo', 'pid=,ppid='], capture_output=True, text=True, timeout=5).stdout
    except Exception:
        return
    kids = {}
    for l in out.split('\n'):
        a = l.split()
        if len(a) == 2:
            kids.setdefault(int(a[1]), []).append(int(a[0]))
    todo, seen = [os.getpid()], []
    while todo:
        for c in kids.get(todo.pop(), []):
            seen.append(c); todo.append(c)
    for sg in (signal.SIGTERM, signal.SIGKILL):
        for p in seen:
            try: os.kill(p, sg)
            except OSError: pass
        time.sleep(0.3)


def _on_sig(signum, frame):
    _kill_descendants()
    sweep()
    signal.signal(signum, signal.SIG_DFL)
    os.kill(os.getpid(), signum)


if not getattr(tempfile, '_lab_tmpclean', False):
    tempfile._lab_tmpclean = True
    atexit.register(sweep)
    for _n in ('SIGALRM', 'SIGTERM', 'SIGINT', 'SIGHUP'):
        try:
            signal.signal(getattr(signal, _n), _on_sig)
        except (ValueError, OSError):
            pass   # 非主线程等取不到信号时跳过，atexit 仍在
    _mk = tempfile.mkdtemp
    _nt = tempfile.NamedTemporaryFile

    def mkdtemp(*a, **k):
        d = _mk(*a, **k)
        track(d)
        return d

    def NamedTemporaryFile(*a, **k):
        f = _nt(*a, **k)
        track(f.name)
        return f
    tempfile.mkdtemp = mkdtemp
    tempfile.NamedTemporaryFile = NamedTemporaryFile
