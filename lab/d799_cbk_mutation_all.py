# -*- coding: utf-8 -*-
"""d799 厂边库 d780～d793 变异总跑：每条演练先在原件上跑（末行要 ✅），再把 tools/厂边库 拷到临时目录、
做一处变异（打掉这条要守的那一处逻辑），用 CBK_TOOLS 指向变异副本再跑，末行必须是 ❌。原件一个字不改。
原文落盘：lab/d799-变异原文-20261004.txt"""
import os, sys, shutil, tempfile, subprocess, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import _tmpclean   # 问1090-03：临时目录退出／被信号杀都清
HERE = os.path.dirname(os.path.abspath(__file__))
TOOLS = os.path.join(os.path.dirname(HERE), 'tools', '厂边库')

M = [  # (演练, 文件, 原文, 变异成)
    ('d780_cbk_same_price_not_gap.py', 'sync_prices_from_mp.py', 'if lat and not changed:', 'if False:'),
    ('d781_cbk_dup_photo_no_redownload.py', 'fetch_cloud_exports.py', ' and not archived_dup(p)]', ']'),
    ('d782_cbk_ctl_records_sha.py', 'ctl.py', "record_shas(A.step, hide_src=(A.step == '1换入' and IS_REAL))", 'pass'),
    ('d783_cbk_swap_second_confirm.py', 'ctl.py', 'if b != SFF_NEW[:8]:', 'if False:'),
    ('d784_cbk_clean_sandbox.py', 'ctl.py', 'got = [lab for (pat, lab) in RULES[:4] if pat.search(txt)]', 'got = []'),
    ('d785_cbk_count_real_periods.py', 'daily_sync.py', r"return len(set(re.findall(r'^\s*计价表：(\S+) 新增一期', stdout or '', re.M)))",
     r"return len(re.findall(r'^✓ ', stdout or '', re.M))"),
    ('d786_cbk_flow_compare_answer.py', 'sync_from_flow.py', "cand = by_cs_ledger.get((x['code'], norm_spec(x['spec'])))", 'cand = None'),
    ('d787_cbk_batch_mapping.py', 'batch_sync.py', "if f.get('path') != d + str(f.get('name')):", 'if False:'),
    ('d788_cbk_batch_watermark.py', 'batch_sync.py', 'return [latest], alerts', 'return ok, alerts'),
    ('d789_cbk_batch_idempotent.py', 'batch_sync.py', "if os.path.exists(dest) and sha256_file(dest) == f['sha256']:", 'if False:'),
    ('d790_cbk_batch_reconcile.py', 'batch_sync.py', "elif sha256(b) != f.get('sha256'):", 'elif False:'),
    ('d791_cbk_batch_alerts.py', 'batch_sync.py', "if newest_any and newest_any.get('status') != 'ok':", 'if False:'),
    ('d792_cbk_batch_rollback.py', 'batch_sync.py', "if sha256_file(r['local']) != r['sha256']:", 'if False:'),
    ('d793_cbk_shadow_gate.py', 'daily_sync.py', '        if _in:\n', '        if False:\n'),
    # 问1303-12：把出库成本改回「库存台账加权均价」公式，d794 必红
    ('d794_cbk_fifo_cost.py', 'cols.py', 'ws.cell(row=r, column=O_OUTCOST, value=None)',
     "ws.cell(row=r, column=O_OUTCOST, value=f'=IF(D{r}<>\"出库\",\"\",ROUND(L{r}*SUMIFS({STOCKQ}!$G:$G,{STOCKQ}!$B:$B,H{r}),2))')"),
]


def last(r):
    lines = [x for x in (r.stdout or '').splitlines() if x.strip()]
    return lines[-1] if lines else '（没有输出）stderr 末行：' + ((r.stderr or '').strip().splitlines() or [''])[-1]


def run(drill, tools=None):
    e = dict(os.environ); e.pop('CBK_REAL_ROOT', None); e.pop('CBK_TOOLS', None)
    if tools:
        e['CBK_TOOLS'] = tools
    return subprocess.run([sys.executable, os.path.join(HERE, drill)], capture_output=True, text=True, env=e, timeout=900)


out, bad = [], 0
out.append('d799 变异总跑　%s' % datetime.datetime.now().strftime('%Y-%m-%d %H:%M'))
for drill, fn, old, new in M:
    r0 = run(drill)
    tmp = os.path.realpath(tempfile.mkdtemp(prefix='cbk_mut_'))
    try:
        t = os.path.join(tmp, '厂边库')
        shutil.copytree(TOOLS, t, ignore=shutil.ignore_patterns('__pycache__', '真跑-*'))
        p = os.path.join(t, fn)
        src = open(p, encoding='utf-8').read()
        n = src.count(old)
        open(p, 'w', encoding='utf-8').write(src.replace(old, new, 1))
        r1 = run(drill, t)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    l0, l1 = last(r0), last(r1)
    good = n == 1 and l0.startswith('✅') and l1.startswith('❌')
    bad += 0 if good else 1
    out.append('%s %s' % ('✅' if good else '❌', drill))
    out.append('   原件末行：%s' % l0)
    out.append('   变异：%s 里 %r → %r（原文出现 %d 处）' % (fn, old.strip(), new.strip(), n))
    out.append('   变异末行：%s' % l1)
out.append(('✅ d799 全部通过（%d 条演练，原件全绿、变异全红）' % len(M)) if not bad else '❌ d799 %d 条不过' % bad)
txt = '\n'.join(out) + '\n'
print(txt, end='')
open(os.path.join(HERE, 'd799-变异原文-20261004.txt'), 'w', encoding='utf-8').write(txt)
sys.exit(1 if bad else 0)
