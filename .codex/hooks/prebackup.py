#!/usr/bin/env python3
# A1 改前自动备份（PreToolUse：Write / Edit / MultiEdit / Bash）。
# 改 miniprogram/、cloudfunctions/ 下文件之前，把原文件复制到 _备份/钩子/<日期>/，文件名带时间和会话。
# 同一文件内容和最近一份备份一样就不再复制（省得一个下午几百份）。**永远 exit 0，不拦改动。**
import os, sys, time, shutil
sys.path.insert(0, os.path.dirname(__file__))
try:
    import common as C
    d = C.payload()
    if d.get('tool_name') == 'Bash':
        try: C.pre_mark(d)   # 改后检查靠这个时间戳认「这条命令真改了哪些」
        except Exception: pass
    day = time.strftime('%Y%m%d'); hm = time.strftime('%H%M%S')
    for r in C.files_of(d):
        src = os.path.join(C.ROOT, r)
        if not os.path.isfile(src): continue          # 新建的文件没有原文可备
        flat = r.replace(os.sep, '__')
        ddir = os.path.join(C.BACKUP, day); os.makedirs(ddir, exist_ok=True)
        prev = sorted(x for x in os.listdir(ddir) if x.startswith(flat + '@'))
        if prev and C.md5(os.path.join(ddir, prev[-1])) == C.md5(src): continue
        shutil.copy2(src, os.path.join(ddir, flat + '@' + hm + '-' + C.sess(d)))
except Exception as e:
    sys.stderr.write('[改前备份钩子] 没备上：' + str(e)[:120] + '\n')
sys.exit(0)
