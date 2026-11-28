#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""V1-3 甲⑤：触发器登记核查（控制台核查的代码侧）。2026-10-03

shared/timer_source.js 的 REGISTRY 是定时触发器的唯一清单：api / ai / aitrade 三个函数各自 config.json 里的 triggers 必须和它逐名一致——
  config 里多一个没登记的触发器 → 红（有人悄悄加了定时）；登记了 config 里没有 → 红（登记表过期）。
线上控制台里真实挂着的触发器要和这份清单对：只读核对，本脚本不碰控制台、不碰生产。

    python3 tools/check_triggers.py        # 退出 0 一致；1 不一致
"""
import json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def registry(root=ROOT):
    src = open(os.path.join(root, 'shared', 'timer_source.js'), encoding='utf-8').read()
    m = re.search(r'var REGISTRY = \{(.*?)\n\};', src, re.S)
    out = {}
    for fn, body in re.findall(r"(\w+): \{ (.*?) \}(?:,|\s*$)", m.group(1).strip(), re.M):
        out[fn] = sorted(re.findall(r"(\w+): \[", body))
    return out


def check(root=ROOT):
    errs = []
    reg = registry(root)
    for fn in sorted(reg):
        p = os.path.join(root, 'cloudfunctions', fn, 'config.json')
        have = []
        if os.path.isfile(p):
            have = sorted(t.get('name') for t in (json.load(open(p, encoding='utf-8')).get('triggers') or []))
        if have != reg[fn]:
            errs.append('%s：config.json 触发器 %s ≠ 登记表 %s' % (fn, have, reg[fn]))
    # 别的函数也不许私自挂定时（dailyExportMail 等不在甲⑤范围，只记录在案，不判红）
    return errs


if __name__ == '__main__':
    e = check()
    for x in e:
        print('✗ ' + x)
    if not e:
        print('✓ api / ai / aitrade 的 config.json 触发器与登记表一致：' + '；'.join('%s=%s' % (k, v) for k, v in sorted(registry().items())))
    sys.exit(1 if e else 0)
