# -*- coding: utf-8 -*-
"""d784 厂边库第 16 条：ctl.py 清沙箱——删镜像、删本工具拷出的整表，扫记录目录身份信息。
全部在临时目录：CBK_REAL_ROOT 指临时假真目录。身份信息样本运行时拼出来（FAKE_ 打头），源文件里不写。
  拒绝四种：--root 是（假）真目录；真目录在 --root 底下；--root 是软链；不是 …/沙箱/厂边库 形状；记录目录在沙箱里。
  正常：镜像删掉、5 份整表副本删掉、其余记录留着；记录里有车牌/手机号/openid 形状 → 红，只报文件名和种类不打值。"""
import os, sys, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cbk_drill_lib import Drill, Sandbox

D = Drill('d784')
S = Sandbox()
try:
    import openpyxl
    real = os.path.join(S.tmp, '假真', '厂边库'); os.makedirs(os.path.join(real, '04-库存台账'))
    open(os.path.join(real, '04-库存台账', 'FAKE_真表占位.txt'), 'w').write('x')
    env = {'CBK_REAL_ROOT': real}
    ctl = 'ctl.py'

    def run(root, out, extra_env=None):
        e = dict(env); e.update(extra_env or {})
        return S.run(ctl, '清沙箱', '--root', root, '--out', out, env=e)
    out = os.path.join(S.tmp, '记录')

    def mkout(dirty=False):
        shutil.rmtree(out, ignore_errors=True)
        os.makedirs(os.path.join(out, '手工备份'))
        for rel in ('手工备份/山晋国贸出入库总表-手工备份.xlsx', '4-写表后.xlsx', '4-手工备份-重算.xlsx', '4-写表后-重算.xlsx', '5-再跑后.xlsx'):
            wb = openpyxl.Workbook(); wb.active['A1'] = '晋' + 'A' + 'FAKE1'; wb.save(os.path.join(out, rel))
        open(os.path.join(out, '3-日志.txt'), 'w', encoding='utf-8').write('FAKE_干净日志〔车牌〕\n')
        if dirty:
            open(os.path.join(out, '4-日志.txt'), 'w', encoding='utf-8').write('FAKE ' + '1' + '39' + '0' * 8 + '\n')
            open(os.path.join(out, '备注.md'), 'w', encoding='utf-8').write('o' + 'FAKE' + 'x' * 23 + '\n')
            wb = openpyxl.Workbook(); wb.active['B2'] = '晋' + 'A' + 'FAKE2'; wb.save(os.path.join(out, '3-预期.xlsx'))

    # 拒绝
    mkout()
    r = run(real, out)
    D.ok(r.returncode == 1 and os.path.exists(os.path.join(real, '04-库存台账', 'FAKE_真表占位.txt')), '--root 是（假）真目录：拒绝、一个没删')
    inner = os.path.join(S.root, '里面', '厂边库'); os.makedirs(inner)
    r = run(S.root, out, {'CBK_REAL_ROOT': inner})
    D.ok(r.returncode == 1 and os.path.isdir(S.l4) and '真目录在它底下' in r.stdout, '真目录在 --root 底下：拒绝、沙箱没删')
    shutil.rmtree(os.path.join(S.root, '里面'))
    link_parent = os.path.join(S.tmp, '链', '沙箱'); os.makedirs(link_parent)
    link = os.path.join(link_parent, '厂边库'); os.symlink(S.root, link)
    r = run(link, out)
    D.ok(r.returncode == 1 and os.path.isdir(S.l4) and '软链' in r.stdout, '--root 是软链：拒绝、指向的沙箱没删')
    other = os.path.join(S.tmp, '别处', '厂边库'); os.makedirs(other)
    r = run(other, out)
    D.ok(r.returncode == 1 and os.path.isdir(other) and '形状' in r.stdout, '不是 …/沙箱/厂边库 形状：拒绝')
    r = run(S.root, os.path.join(S.root, '记录'))
    D.ok(r.returncode == 1 and os.path.isdir(S.l4) and '记录目录在沙箱里' in r.stdout, '记录目录在沙箱里：拒绝')
    D.ok(all(os.path.exists(os.path.join(out, x)) for x in ('4-写表后.xlsx', '5-再跑后.xlsx')), '拒绝时记录目录的整表副本也没删')

    # 正常、记录干净
    r = run(S.root, out)
    D.ok(r.returncode == 0 and not os.path.exists(S.root), '正常：沙箱镜像删了，退出 0（实际 %d）' % r.returncode)
    left = sorted(os.listdir(out))
    D.ok(not any(x.endswith('.xlsx') for x in left) and not os.listdir(os.path.join(out, '手工备份')), '5 份整表副本都删了（剩 %s）' % left)
    D.ok('3-日志.txt' in left and '清沙箱-脚本SHA1.txt' in left, '别的记录留着')

    # 记录里有身份信息形状 → 红、不打值
    S2 = Sandbox()
    try:
        mkout(dirty=True)
        r = S2.run(ctl, '清沙箱', '--root', S2.root, '--out', out, env=env)
        D.ok(r.returncode == 1 and not os.path.exists(S2.root), '有身份信息：镜像照删、但红（退出 %d）' % r.returncode)
        D.ok('4-日志.txt：〔手机号〕' in r.stdout and '备注.md：〔openid〕' in r.stdout and '3-预期.xlsx：〔车牌〕' in r.stdout, '报出文件名和种类（txt 手机号、md openid、xlsx 车牌）')
        D.ok(('39' + '0' * 8) not in r.stdout and 'FAKE2' not in r.stdout and 'x' * 23 not in r.stdout, '不打值')
        D.ok('3-日志.txt' not in r.stdout, '已打码的日志不算')
    finally:
        S2.cleanup()
finally:
    S.cleanup()
D.done()
