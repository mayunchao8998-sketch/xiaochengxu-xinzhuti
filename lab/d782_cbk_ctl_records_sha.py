# -*- coding: utf-8 -*-
"""d782 厂边库第 13 条：ctl.py 每一步开头记「跑的脚本 SHA1」（屏幕 + <步骤>-脚本SHA1.txt + state.json）。
CBK_REAL_ROOT 指向临时假真目录，ctl 不读 ~/Desktop/厂边库。步骤用「回滚」「还原脚本」（前一步没做会退出 2，
但 SHA1 记录在分派之前，照样要落）。改一下沙箱里的 sync_from_flow.py 再跑，记下来的 SHA1 必须跟着变。"""
import os, sys, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cbk_drill_lib import Drill, Sandbox, sha1

D = Drill('d782')
S = Sandbox()
try:
    fake_real = os.path.join(S.tmp, '假真', '厂边库'); os.makedirs(os.path.join(fake_real, '04-库存台账'))
    out = os.path.join(S.tmp, '记录')
    env = {'CBK_REAL_ROOT': fake_real}
    r = S.run('ctl.py', '回滚', '--root', S.root, '--out', out, env=env)
    f = os.path.join(out, '回滚-脚本SHA1.txt')
    D.ok(r.returncode == 2, '「回滚」前一步没做，退出 2（实际 %d）' % r.returncode)
    D.ok(os.path.isfile(f), '照样落了 回滚-脚本SHA1.txt')
    txt = open(f, encoding='utf-8').read() if os.path.isfile(f) else ''
    D.ok(sha1(os.path.join(S.l4, 'ctl.py')) in txt and sha1(os.path.join(S.l4, 'ctl.py')) in r.stdout, 'ctl.py 自己的 SHA1 在文件里、也打在屏幕上')
    sff = sha1(os.path.join(S.l4, 'sync_from_flow.py'))
    D.ok(sff in txt, '04-库存台账/sync_from_flow.py 的 SHA1 在文件里')
    D.ok('换入源 029修复/sync_from_flow-新.py' in txt and '（没有）' in txt, '换入源不在时写「（没有）」')
    st = json.load(open(os.path.join(out, 'state.json'), encoding='utf-8'))
    D.ok(st.get('脚本SHA1-回滚', {}).get('04-库存台账/sync_from_flow.py') == sff, 'state.json 记了 脚本SHA1-回滚')

    with open(os.path.join(S.l4, 'sync_from_flow.py'), 'a', encoding='utf-8') as fh:
        fh.write('\n# FAKE_改动\n')
    sff2 = sha1(os.path.join(S.l4, 'sync_from_flow.py'))
    r = S.run('ctl.py', '还原脚本', '--root', S.root, '--out', out, env=env)
    st = json.load(open(os.path.join(out, 'state.json'), encoding='utf-8'))
    D.ok(st.get('脚本SHA1-还原脚本', {}).get('04-库存台账/sync_from_flow.py') == sff2 != sff, '改了脚本再跑：记下的是新 SHA1')
    D.ok(os.path.isfile(os.path.join(out, '还原脚本-脚本SHA1.txt')) and '脚本SHA1-回滚' in st, '每步各一份，前一步的记录还在')
finally:
    S.cleanup()
D.done()
