# -*- coding: utf-8 -*-
"""问1303-01：集采、本部备用总表的每日刷新（18:10 跟山晋同批）。
只读取云端（fetch_raw_books.py），本机用线上同一份 exportCore 重算各账流水表（build_flow_local.js），
再由 build_book_master.py 以山晋总表为模板重建 集采分公司／物资贸易总部 两份总表。不写云端。
用法：book_refresh.py <库存台账目录> <工作目录> [结束日 yyyymmdd]
报告分三段：山晋（由 daily_sync／recon_daily 照旧写）、集采、本部；本脚本只写后两段。"""
import sys, os, subprocess, datetime, io
HERE = os.path.dirname(os.path.abspath(__file__))
BOOKS = [('cs', '集采', '集采分公司'), ('hq', '本部', '物资贸易总部')]

def run(cmd):
    p = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, universal_newlines=True, timeout=600)
    return p.returncode, p.stdout.strip().splitlines()[-1:] 

def main():
    led, work = sys.argv[1], sys.argv[2]
    end = sys.argv[3] if len(sys.argv) > 3 else datetime.date.today().strftime('%Y%m%d')
    start = (datetime.datetime.strptime(end, '%Y%m%d') - datetime.timedelta(days=90)).strftime('%Y-%m-%d')
    raw, out = os.path.join(work, 'raw'), os.path.join(work, 'out')
    os.makedirs(out, exist_ok=True)
    rc, tail = run(['python3', os.path.join(HERE, 'fetch_raw_books.py'), raw, start]); print('【取数】', rc, tail)
    if rc: sys.exit(1)
    rc, tail = run(['node', os.path.join(HERE, 'build_flow_local.js'), raw, out, start, '%s-%s-%s' % (end[:4], end[4:6], end[6:]), 'cs,hq']); print('【重算流水】', rc, tail)
    if rc: sys.exit(1)
    costs = os.path.join(out, 'costs.json')
    rc, tail = run(['node', os.path.join(HERE, 'line_costs.js'), raw, costs]); print('【采购价取小程序口径】', rc, tail)
    if rc: costs = None
    for k, t, full in BOOKS:
        flow = os.path.join(out, 'flow-%s-%s.xlsx' % (t, end))
        dst = os.path.join(led, full + '出入库总表.xlsx')
        rc, tail = run(['python3', os.path.join(HERE, 'build_book_master.py'), '--book', k, '--flow', flow,
                        '--template', os.path.join(led, '山晋国贸出入库总表.xlsx'), '--out', dst] + (['--costs', costs] if costs else []))
        if rc == 0 and os.path.exists(os.path.join(led, 'recalc.py')):   # 重算一遍，让文件里带上算好的数
            rc2, t2 = run(['python3', os.path.join(led, 'recalc.py'), dst, '180'])
            print('【%s】重算' % full, rc2)
        print('【%s】' % full, rc, tail)

main()
