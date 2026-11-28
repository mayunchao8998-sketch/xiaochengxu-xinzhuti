# -*- coding: utf-8 -*-
"""问1303-12：每日同步里的「出库成本改先进先出」一步：只读取云端 → 小程序同一套 FIFO 引擎重算 → 写山晋总表 O 列（及结算量不同的入库金额）。
新出库行当天就带 FIFO 数；取数或重算失败就报 ✗ 退出码 2，总表原样不动。用法：fifo_step.py <总表.xlsx>"""
import sys, os, subprocess, tempfile, shutil, atexit, signal
HERE = os.path.dirname(os.path.abspath(__file__))
_TMP = []


def _sweep():   # 问1090-03：退出／被信号杀（含 SIGALRM）都清临时目录
    for d in _TMP:
        shutil.rmtree(d, ignore_errors=True)
    del _TMP[:]


def _on_sig(signum, frame):
    _sweep()
    signal.signal(signum, signal.SIG_DFL)
    os.kill(os.getpid(), signum)


atexit.register(_sweep)
for _n in ('SIGALRM', 'SIGTERM', 'SIGINT', 'SIGHUP'):
    signal.signal(getattr(signal, _n), _on_sig)


def sh(*cmd):
    p = subprocess.run(list(cmd), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True, timeout=600)
    print(p.stdout.rstrip())
    return p.returncode


def main():
    ledger = sys.argv[1]
    tmp = tempfile.mkdtemp(prefix='fifo_step_')
    _TMP.append(tmp)
    if True:
        raw, fj = os.path.join(tmp, 'raw'), os.path.join(tmp, 'fifo.json')
        if sh(sys.executable, os.path.join(HERE, 'fetch_raw_books.py'), raw, '2026-01-01') or sh('node', os.path.join(HERE, 'fifo_costs.js'), raw, fj):
            print('✗ FIFO 出库成本没算成（取数或重算失败），总表 O 列保持原样，新出库行成本暂空')
            return 2
        return sh(sys.executable, os.path.join(HERE, 'fifo_apply.py'), 'apply', ledger, fj)


if __name__ == '__main__':
    sys.exit(main())
