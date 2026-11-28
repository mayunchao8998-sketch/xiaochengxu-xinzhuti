# -*- coding: utf-8 -*-
"""问1303-01：18:10 每日入口（三家一起跑、报告分三段）。
先照旧跑山晋（fetch_cloud_exports.py --apply，内含 daily_sync、recon_daily，一字不动），
再刷新集采、本部两份总表（book_refresh.py）。集采、本部出错只记进报告，不影响山晋段结果和退出码。
用法：daily_all.py [--books-only]   环境变量 BOOK_TOOLS＝放 book_refresh.py 等脚本的目录（缺省同本目录）
          BOOK_LEDGER＝总表所在目录（缺省同本目录，试跑用）"""
import os, sys, io, subprocess, datetime
HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.environ.get('BOOK_TOOLS', HERE)
LEDGER = os.environ.get('BOOK_LEDGER', HERE)
_cfg = os.path.join(HERE, 'BOOKS_REPO.txt')   # 重算流水用的仓库（exportCore＋lab）路径；真目录放这个文本，仓库内缺省按相对位置
if os.path.exists(_cfg):
    os.environ.setdefault('BOOKS_REPO', io.open(_cfg, encoding='utf-8').read().strip())

def seg(title, lines):
    print('\n══════ 【%s】 ══════' % title)
    for l in lines:
        print(l)

def main():
    code = 0
    if '--books-only' not in sys.argv:
        p = subprocess.run([sys.executable, os.path.join(HERE, 'fetch_cloud_exports.py'), '--apply'],
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True)
        code = p.returncode
        seg('山晋国贸', p.stdout.splitlines() + ['（退出码 %d）' % code])
    work = os.path.join(LEDGER, '..', '99-临时', 'book_refresh_work')
    try:
        p = subprocess.run([sys.executable, os.path.join(TOOLS, 'book_refresh.py'), LEDGER, work],
                           stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True, timeout=900)
        txt = p.stdout.splitlines()
        for name in ('集采分公司', '物资贸易总部'):
            mine = [l for l in txt if l.startswith('【%s】' % name)]
            bad = p.returncode != 0 and not mine
            seg(name, mine + (['本段未跑成：%s' % ' / '.join(txt[-3:])] if bad else []) or ['本段没有输出'])
    except Exception as e:
        for name in ('集采分公司', '物资贸易总部'):
            seg(name, ['本段未跑成：%s' % str(e)[:120]])
    sys.exit(code)

main()
