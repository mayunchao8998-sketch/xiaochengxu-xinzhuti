# -*- coding: utf-8 -*-
# 2026-09-24 C2 批 · 槽内模块 / 工具页生成器（审核同意：本岗保留原页、别岗挂模块；施工单 3-2 / 3-4 / 3-6 改按行为验收，见 d269）
#
# 为什么「生成」而不是把页面代码搬进 logic.js：
#   原页 pages/X/index.js 是几十份演练、preflight 直接读的真本；搬家等于同时改几十处演练，改漏一处就是假绿。
#   所以真本留在 index.js（页面照旧 Page(...)），logic.js 由它机械生成：唯一差别是把 `Page({ … });` 换成工厂
#   `module.exports = function () { return { … }; };`。槽内模块（components/pg-*）和工具页引 logic.js——逻辑一份、两处用。
#   模块的 wxml / wxss 同理：页面那份去掉页内假底栏（custom-tab-bar id="tabbar"）一行、wxss 头上 @import app.wxss。
#   preflight【四十九】核：生成物和真本逐字对得上，改了 index.js / wxml / wxss 没重跑本脚本就红。
#
# 用法：python3 lab/pgmod.py          生成 / 覆盖
#       python3 lab/pgmod.py --check  只核，不写（preflight 用）
import os, re, sys, json

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'miniprogram')
MARK = '// ★ 本文件由 lab/pgmod.py 从 index.js 生成，别手改——改 index.js 后重跑 `python3 lab/pgmod.py`（preflight【四十九】核一致）\n'

# 逻辑页 → 槽内模块组件名（外壳按 slot.js SLOT_OF 挂）
MODULES = {
    'planapprove': 'pg-approve',
    'salesplan': 'pg-salesplan',
    'plan': 'pg-plan',
    'myplan': 'pg-myplan',
    'settle': 'pg-settle',
}
# 工具页（非页签）：页 → (源逻辑页, 标题)
TOOLS = {
    'add-tool': ('add', '入库'),
    'pickup-tool': ('planexport', '提货'),
}
# 需要 logic.js 的逻辑页（模块 + 工具页的源）
LOGIC = sorted(set(list(MODULES.keys()) + [v[0] for v in TOOLS.values()]))
TABBAR_LINE = re.compile(r'^\s*<custom-tab-bar id="tabbar"\s*/>\s*\n', re.M)


def rd(p):
    with open(os.path.join(ROOT, p), encoding='utf8') as f:
        return f.read()


def gen_logic(src):
    lines = src.split('\n')
    # 外壳页（add / list / planexport）写的是 Page(slothost({ … }, HOST[0], HOST[1]))——logic.js 只要里面那份原页逻辑，不带外壳
    idx = [i for i, l in enumerate(lines) if l.startswith('Page({') or l.startswith('Page(slothost({')]
    if len(idx) != 1:
        raise SystemExit('Page({ 不是正好一处')
    i = idx[0]
    head = 'Page(slothost({' if lines[i].startswith('Page(slothost({') else 'Page({'
    lines[i] = 'module.exports = function () { return {' + lines[i][len(head):]
    # 最后一个非空行必须是 `});`
    j = len(lines) - 1
    while j >= 0 and not lines[j].strip():
        j -= 1
    if lines[j].strip() not in ('});', '}, HOST[0], HOST[1]));'):
        raise SystemExit('结尾不是 });')
    lines[j] = '}; };'
    return MARK + '\n'.join(lines)


def comp_json(page):
    j = json.loads(rd('pages/%s/index.json' % page))
    uc = dict(j.get('usingComponents') or {})
    uc.pop('custom-tab-bar', None)
    return json.dumps({'component': True, 'usingComponents': uc}, ensure_ascii=False, indent=2) + '\n'


def comp_js(page, name):
    return ("// C2 槽内模块 · %s（2026-09-24 C2 批；审核同意本岗保留原页、别岗挂模块）。\n"
            "// 逻辑是 pages/%s/logic.js（由 index.js 生成，一份两用）；模板 / 样式是原页那份去掉页内假底栏（lab/pgmod.py 生成，preflight【四十九】核一致）\n"
            "const pagecomp = require('../../utils/pagecomp.js');\n"
            "Component(pagecomp(require('../../pages/%s/logic.js')(), '/pages/%s/index'));\n") % (name, page, page, page)


SLOTHOST_LINE = re.compile(r'^.*<!--SLOTHOST.*\n', re.M)


def comp_wxml(page):
    # 去掉页内假底栏；外壳页的「本岗 / 别岗」包裹和槽内模块那几行（带 SLOTHOST 标记）也去掉——工具页只要原页本身
    return SLOTHOST_LINE.sub('', TABBAR_LINE.sub('', rd('pages/%s/index.wxml' % page)))


def comp_wxss(page):
    return '@import "/app.wxss";\n' + rd('pages/%s/index.wxss' % page)


def tool_files(tool, src, title):
    j = json.loads(rd('pages/%s/index.json' % src))
    j['navigationBarTitleText'] = title
    uc = dict(j.get('usingComponents') or {})
    uc.pop('custom-tab-bar', None)
    for k in [k for k in uc if k.startswith('pg-')]:
        uc.pop(k)   # 外壳挂的槽内模块，工具页不要
    j['usingComponents'] = uc
    j.pop('enablePullDownRefresh', None)
    return {
        'pages/%s/index.js' % tool: ("// C2 工具页 · %s（非页签；2026-09-24 C2 批 2-9 / 2-10，地图 G9～G11）：navigateTo 进、返回落来源页。\n"
                                    "// 逻辑是 pages/%s/logic.js（一份两用），模板 / 样式同原页去掉页内假底栏（lab/pgmod.py 生成，preflight【四十九】核一致）\n"
                                    "Page(require('../%s/logic.js')());\n") % (title, src, src),
        'pages/%s/index.json' % tool: json.dumps(j, ensure_ascii=False, indent=2) + '\n',
        'pages/%s/index.wxml' % tool: comp_wxml(src),
        'pages/%s/index.wxss' % tool: rd('pages/%s/index.wxss' % src),   # 编译器不认跨页 @import，整份照抄（preflight【四十九】核一致）
    }


def targets():
    out = {}
    for p in LOGIC:
        out['pages/%s/logic.js' % p] = gen_logic(rd('pages/%s/index.js' % p))
    for p, name in MODULES.items():
        out['components/%s/index.js' % name] = comp_js(p, name)
        out['components/%s/index.json' % name] = comp_json(p)
        out['components/%s/index.wxml' % name] = comp_wxml(p)
        out['components/%s/index.wxss' % name] = comp_wxss(p)
    for t, (src, title) in TOOLS.items():
        out.update(tool_files(t, src, title))
    return out


def main():
    check = '--check' in sys.argv
    bad = []
    for rel, txt in targets().items():
        p = os.path.join(ROOT, rel)
        cur = open(p, encoding='utf8').read() if os.path.exists(p) else None
        if cur == txt:
            continue
        if check:
            bad.append(rel)
        else:
            os.makedirs(os.path.dirname(p), exist_ok=True)
            with open(p, 'w', encoding='utf8') as f:
                f.write(txt)
            print('写了', rel)
    if check:
        if bad:
            print('\n'.join(bad))
            sys.exit(1)
        print('ok')


if __name__ == '__main__':
    main()
