#!/usr/bin/env python3
# A2 改后自动检查 + 记改动日志（PostToolUse：Write / Edit / MultiEdit / Bash）。
# 1) 往 docs/_改动日志.txt 追加「时间 · 会话 · 文件」；
# 2) 改的是 js：node --check；3) 跑 lab/preflight.py（静态闸），✗ 当场报回给改的那个会话。
# 检查不过**不回滚、不拦**（改已经落盘了），只把原文喂回去让它马上修。钩子自身出错只提示，exit 0。
import os, sys, time, json, subprocess
sys.path.insert(0, os.path.dirname(__file__))
try:
    import common as C
    d = C.payload()
    fs = [r for r in C.files_of(d) if r.endswith(C.EXT)]
    if fs:
        with open(C.LOG, 'a', encoding='utf-8') as f:
            for r in fs: f.write(time.strftime('%Y-%m-%d %H:%M:%S') + ' · ' + C.sess(d) + ' · ' + d.get('tool_name', '') + ' · ' + r + '\n')
        bad = []
        for r in fs:
            if r.endswith('.js') and os.path.isfile(os.path.join(C.ROOT, r)):
                p = subprocess.run(['node', '--check', os.path.join(C.ROOT, r)], capture_output=True, text=True, timeout=20)
                if p.returncode != 0:
                    ls = [x for x in p.stderr.strip().split('\n') if x.strip()]
                    hit = [x for x in ls if 'Error' in x] or ls[-1:]
                    loc = [x for x in ls if C.ROOT in x or x.lstrip().startswith(os.path.basename(r))][:1]   # 出错的行号
                    bad.append('node --check ' + r + '：' + ' '.join(loc + hit[:1])[:300])
        p = subprocess.run(['python3', os.path.join(C.ROOT, 'lab', 'preflight.py')], cwd=os.path.join(C.ROOT, 'miniprogram'),
                           capture_output=True, text=True, timeout=110)
        out = (p.stdout or '').strip().split('\n')
        if not out or not out[-1].startswith('✓'):
            # 取出不过的那几条（闸名 + ✗ 行）
            keep, title = [], ''
            for ln in out:
                if ln.startswith('【'): title = ln
                elif '✗' in ln and not ln.startswith('✗ 共'):
                    if title: keep.append(title); title = ''
                    keep.append(ln)
            bad.append('preflight 没过：\n' + '\n'.join(keep[:30]) + '\n' + (out[-1] if out else '（没有输出）'))
        if bad:
            msg = '改后检查没过（' + ', '.join(fs) + '）：\n' + '\n'.join(bad)
            print(json.dumps({'decision': 'block', 'reason': msg, 'systemMessage': '改后检查没过：' + ', '.join(fs)}, ensure_ascii=False))
except Exception as e:
    sys.stderr.write('[改后检查钩子] 没跑成：' + str(e)[:160] + '\n')
sys.exit(0)
