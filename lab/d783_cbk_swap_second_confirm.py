# -*- coding: utf-8 -*-
"""d783 厂边库第 15 条：「1换入」在真目录上 yes 之后还要第二道确认（输入新版 SHA1 前 8 位，屏幕不提示）。
用临时假真目录（CBK_REAL_ROOT）：里面放 FAKE 旧版 / FAKE 新版 sync_from_flow；ctl.py 拷一份，只把
SFF_OLD/SFF_NEW 两个常量换成这两份 FAKE 文件的 SHA1、把 launchd_busy 桩成 False（不调 launchctl）。不碰 ~/Desktop/厂边库。
  不输 yes → 不换；yes + 错的 8 位 → 不换、不备份，屏幕上从头到尾不出现那 8 位；
  yes + 对的 8 位 → 换入、旧版备份在，确认后才把换入源 SHA1 记下；
  设了 CBK_REAL_ROOT 却 --root 指真目录 → 退出 2。"""
import os, sys, re, json, hashlib, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cbk_drill_lib import Drill, Sandbox, sha1, tools

D = Drill('d783')
S = Sandbox()
try:
    real = os.path.join(S.tmp, '假真', '厂边库'); l4 = os.path.join(real, '04-库存台账')
    src_dir = os.path.join(real, '_备份', '20260928-V5', '第二轮', '029修复')
    os.makedirs(l4); os.makedirs(src_dir)
    OLD, NEW = b'# FAKE_sync_from_flow old\n', b'# FAKE_sync_from_flow new\n'
    open(os.path.join(l4, 'sync_from_flow.py'), 'wb').write(OLD)
    open(os.path.join(src_dir, 'sync_from_flow-新.py'), 'wb').write(NEW)
    so, sn = hashlib.sha1(OLD).hexdigest(), hashlib.sha1(NEW).hexdigest()
    c = open(os.path.join(tools(), 'ctl.py'), encoding='utf-8').read()
    c = re.sub(r"^SFF_OLD = '[0-9a-f]{40}'", "SFF_OLD = '%s'" % so, c, flags=re.M)
    c = re.sub(r"^SFF_NEW = '[0-9a-f]{40}'", "SFF_NEW = '%s'" % sn, c, flags=re.M)
    c = c.replace('def launchd_busy():\n', 'def launchd_busy():\n    return False\n', 1)
    D.ok(("SFF_NEW = '%s'" % sn) in c and 'return False\n    if not IS_REAL' in c, '拷出的 ctl 只换了两个常量、桩了 launchd_busy')
    cdir = os.path.join(S.tmp, 'ctl桩'); os.makedirs(cdir)
    ctl = os.path.join(cdir, 'ctl.py'); open(ctl, 'w', encoding='utf-8').write(c)
    env = dict(os.environ, CBK_REAL_ROOT=real)

    def run(stdin, out, root=real):
        return subprocess.run([sys.executable, ctl, '1换入', '--root', root, '--out', out], input=stdin,
                              capture_output=True, text=True, env=env, timeout=120)
    cur = lambda: sha1(os.path.join(l4, 'sync_from_flow.py'))

    r = run('no\n', os.path.join(S.tmp, 'o1'))
    D.ok(r.returncode == 1 and cur() == so and '没输入 yes' in r.stdout, '不输 yes：红、没换')

    o2 = os.path.join(S.tmp, 'o2')
    r = run('yes\n0badc0de\n', o2)
    D.ok(r.returncode == 1 and cur() == so, 'yes + 错的 8 位：红、没换（退出 %d）' % r.returncode)
    D.ok('第二道确认没对上' in r.stdout, '屏幕说「第二道确认没对上」')
    D.ok(not os.path.exists(os.path.join(o2, '换入前旧版')), '没备份旧版')
    D.ok(sn[:8] not in r.stdout and sn[:8] not in r.stderr, '屏幕上从头到尾没有新版 SHA1 前 8 位')
    D.ok(sn[:8] not in open(os.path.join(o2, '1换入-脚本SHA1.txt'), encoding='utf-8').read(), '确认前落盘的 SHA1 记录也没有那串')

    r = run('yes\n\n', os.path.join(S.tmp, 'o3'))
    D.ok(cur() == so and '第二道确认没对上' in r.stdout, 'yes + 直接回车：不换')

    o4 = os.path.join(S.tmp, 'o4')
    r = run('yes\n%s\n' % sn[:8].upper(), o4)
    D.ok(cur() == sn, 'yes + 对的 8 位（大写也认）：换入了')
    D.ok(sha1(os.path.join(o4, '换入前旧版', 'sync_from_flow.py')) == so, '旧版备份在、是旧版')
    st = json.load(open(os.path.join(o4, 'state.json'), encoding='utf-8'))
    D.ok(st.get('脚本SHA1-1换入', {}).get('换入源 029修复/sync_from_flow-新.py') == sn and '换入' in st, '确认通过后补记了换入源 SHA1')

    r = run('yes\n%s\n' % sn[:8], os.path.join(S.tmp, 'o5'), root=os.path.expanduser('~/Desktop/厂边库'))
    D.ok(r.returncode == 2 and 'CBK_REAL_ROOT' in r.stdout, '设了 CBK_REAL_ROOT 却 --root 指真目录：退出 2（实际 %d）' % r.returncode)
finally:
    S.cleanup()
D.done()
