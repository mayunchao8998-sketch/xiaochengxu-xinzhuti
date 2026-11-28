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
    'salesplan': 'pg-salesplan',
    'plan': 'pg-plan',
    'myplan': 'pg-myplan',
    'settle': 'pg-settle',
}
# 问1009 壳化（审核裁，A 方案）：planapprove 页签页只是壳，逻辑 logic.js、模板样式 components/pg-approve 是唯一真本（手改，不再生成）
#   check_shell() 比原来的「两份逐字一致」更严：页面里再出现逻辑或样式就红
SHELLED = {'planapprove': 'pg-approve'}
SHELL_JS = ("// 审批页签页：壳。逻辑在 logic.js、模板和样式在 components/pg-approve（唯一真本）；页面只管生命周期转给模块（utils/slothost.js）\n"
            "const slothost = require('../../utils/slothost.js');\n"
            "Page(slothost({}, '/pages/planapprove/index', { '/pages/planapprove/index': 'approve' }));\n")
SHELL_WXML = '<pg-approve id="mod" wx:if="{{modKey === \'approve\'}}" />\n<custom-tab-bar id="tabbar" />\n'


def check_shell():
    bad = []
    for page, comp in SHELLED.items():
        base = 'pages/%s/' % page
        def need(rel, want):
            p = os.path.join(ROOT, rel)
            if not os.path.exists(p) or open(p, encoding='utf8').read() != want:
                bad.append(rel + '（页面只许是壳，不许再放逻辑／模板）')
        need(base + 'index.js', SHELL_JS.replace('planapprove', page))
        need(base + 'index.wxml', SHELL_WXML)
        if os.path.exists(os.path.join(ROOT, base + 'index.wxss')):
            bad.append(base + 'index.wxss（页面不许再有样式，样式在 components/%s）' % comp)
        for rel in (base + 'logic.js', 'components/%s/index.wxml' % comp, 'components/%s/index.wxss' % comp):
            p = os.path.join(ROOT, rel)
            if not os.path.exists(p):
                bad.append(rel + '（真本缺失）')
            elif '本文件由 lab/pgmod.py' in open(p, encoding='utf8').read(300):
                bad.append(rel + '（壳化后是手改真本，不能再带「生成」标记）')
        pw = open(os.path.join(ROOT, 'components/%s/index.wxml' % comp), encoding='utf8').read()
        if 'custom-tab-bar' in pw:
            bad.append('components/%s/index.wxml（页内假底栏只在壳页里）' % comp)
    return bad


# 工具页（非页签）：页 → (源逻辑页, 标题)
TOOLS = {
    'add-tool': ('add', '入库'),
    'pickup-tool': ('planexport', '提货'),
    'list-tool': ('list', '流水'),   # 问837：从库存页等处看某规格流水用的二级页（navigateTo 进、左上返回回来源页）；版面＝流水页原样
}
# 问109 主包瘦身：槽内模块整套（组件＋logic.js）挪进分包；逻辑页 → 落在哪个工具页分包。
#   logic 放 pages/<工具页>/logic-<逻辑页>.js（和 pages/<逻辑页>/ 同一层深，里头 ../../utils 的 require 一字不改），组件放 pages/<工具页>/pg-xxx/
MOVED = {'settle': 'add-tool', 'salesplan': 'pickup-tool', 'plan': 'add-tool', 'myplan': 'list-tool'}   # 问1261 主包超限(1943567>1939865)：myplan 模块也挪进 list-tool 分包（宿主 list 页挂它）   # 问088补 主包瘦身：salesplan 模块也挪进 pickup-tool 分包（同 settle 做法）；问138 主包超限：plan 模块也挪进 add-tool 分包（外壳 pages/add 挂载，同 pg-settle）
# 需要 logic.js 的逻辑页（模块 + 工具页的源）
LOGIC = sorted(set(list(MODULES.keys())))   # 壳化的页（SHELLED）不在内：它的 logic.js 是手改真本
# 只给工具页用的源逻辑（add / planexport 的 logic.js 不进主包）：生成到工具页（分包）目录里，主包体积不背这两份
TOOL_LOGIC = {v[0]: t for t, v in TOOLS.items() if v[0] not in MODULES}
TABBAR_LINE = re.compile(r'^\s*<custom-tab-bar id="tabbar"\s*/>\s*\n', re.M)


def rd(p):
    with open(os.path.join(ROOT, p), encoding='utf8') as f:
        return f.read()


def gen_logic(src, page=None, rel=None):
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
    out = '\n'.join(lines)
    if page in MOVED:   # 挪进分包后同目录的 ./xxx.js 要指回原页目录（文件留在主包，页面自己也在用）
        out = out.replace("require('./", "require('../%s/" % page)
    if rel:   # 工具页逻辑生成在自己目录，同目录的 ./xxx.js 要指回源页目录（问837：list 的 flowview.js）
        out = out.replace("require('./", "require('../%s/" % rel)
        # 问837 补 a：iOS 大标题——在顶时顶栏不出标题（页内已有大标题「流水」），大标题滚出视口后顶栏才出
        _t = "wx.setNavigationBarTitle({ title: '流水' });"
        _s = "onPageScroll(e) { this._scrollTop = (e && e.scrollTop) || 0; },"
        if _t not in out or _s not in out:
            raise SystemExit('list-tool：找不到标题行或 onPageScroll，孪生页顶栏标题联动要跟着改')
        out = out.replace(_t, "wx.setNavigationBarTitle({ title: '' }); this._navTtl = false;")
        out = out.replace(_s, "onReady() {   // 量页内大标题字底：滚过这条线才让顶栏出标题（量不到按 56px 兜底，375 宽实测字底约 54px）\n    wx.createSelectorQuery().select('.sumtx').boundingClientRect(r => { if (r && r.bottom > 0) this._navEdge = Math.ceil(r.bottom) + 2; }).exec();\n  },\n  onPageScroll(e) {\n    this._scrollTop = (e && e.scrollTop) || 0;\n    const on = this._scrollTop > (this._navEdge || 56);   // 大标题整行滚出视口才算，同一个标题不同时出现两遍\n    if (on !== this._navTtl) { this._navTtl = on; wx.setNavigationBarTitle({ title: on ? '流水' : '' }); }\n  },")
    return MARK + out


def logic_path(page):
    return ('pages/%s/logic-%s.js' % (MOVED[page], page)) if page in MOVED else 'pages/%s/logic.js' % page


def comp_dir(page, name):
    return ('pages/%s/%s' % (MOVED[page], name)) if page in MOVED else 'components/%s' % name


def comp_json(page):
    j = json.loads(rd('pages/%s/index.json' % page))
    uc = dict(j.get('usingComponents') or {})
    uc.pop('custom-tab-bar', None)
    out = {'component': True, 'usingComponents': uc}
    if j.get('componentPlaceholder') and page not in MOVED:   # 挪进分包的，弹层组件就在同包，不要占位   # 问082：跨分包异步组件的占位随页走
        out['componentPlaceholder'] = j['componentPlaceholder']
    elif j.get('componentPlaceholder'):   # 问138：挪进分包后，仍在别的分包里的组件（plan 的 dup-sheet 在 pickup-tool）占位要留
        keep = {k: v for k, v in j['componentPlaceholder'].items()
                if k in uc and ('/pages/%s/' % MOVED[page]) not in uc[k] and uc[k].startswith('/pages/')}
        if keep:
            out['componentPlaceholder'] = keep
    return json.dumps(out, ensure_ascii=False, indent=2) + '\n'


def comp_js(page, name):
    if page in MOVED:
        return ("// C2 槽内模块 · %s（2026-09-24 C2 批；审核同意本岗保留原页、别岗挂模块；问109 整套挪进分包 pages/%s）。\n"
                "// 逻辑是 pages/%s/logic-%s.js（由 pages/%s/index.js 生成，一份两用）；模板 / 样式是原页那份去掉页内假底栏（lab/pgmod.py 生成，preflight【四十九】核一致）\n"
                "const pagecomp = require('../../../utils/pagecomp.js');\n"
                "Component(pagecomp(require('../logic-%s.js')(), '/pages/%s/index'));\n") % (name, MOVED[page], MOVED[page], page, page, page, page)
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
    j['navigationBarTitleText'] = '' if tool == 'list-tool' else title
    uc = dict(j.get('usingComponents') or {})
    uc.pop('custom-tab-bar', None)
    for k in [k for k in uc if k.startswith('pg-')]:
        uc.pop(k)   # 外壳挂的槽内模块，工具页不要
    j['usingComponents'] = uc
    if isinstance(j.get('componentPlaceholder'), dict):   # 问088补：外壳挂的槽内模块占位也不带进工具页
        j['componentPlaceholder'] = {k: v for k, v in j['componentPlaceholder'].items() if not k.startswith('pg-')}
    if tool != 'list-tool':   # 流水页自己有下拉刷新（onPullDownRefresh），孪生页要留
        j.pop('enablePullDownRefresh', None)
    if tool == 'add-tool':
        j.pop('componentPlaceholder', None)   # 问082：弹层组件就在 add-tool 分包里，同包不需要占位
    return {
        'pages/%s/index.js' % tool: ("// C2 工具页 · %s（非页签；2026-09-24 C2 批 2-9 / 2-10，地图 G9～G11）：navigateTo 进、返回落来源页。\n"
                                    "// 逻辑是 %s（一份两用），模板 / 样式同原页去掉页内假底栏（lab/pgmod.py 生成，preflight【四十九】核一致）\n"
                                    "Page(require('%s')());\n") % (title, ('pages/%s/logic.js' % tool) if src in TOOL_LOGIC else ('pages/%s/logic.js' % src), './logic.js' if src in TOOL_LOGIC else '../%s/logic.js' % src),
        'pages/%s/logic.js' % tool: gen_logic(rd('pages/%s/index.js' % src), None, src if tool == 'list-tool' else None) if src in TOOL_LOGIC else None,
        'pages/%s/index.json' % tool: json.dumps(j, ensure_ascii=False, indent=2) + '\n',
        'pages/%s/index.wxml' % tool: comp_wxml(src),
        'pages/%s/index.wxss' % tool: rd('pages/%s/index.wxss' % src),   # 编译器不认跨页 @import，整份照抄（preflight【四十九】核一致）
    }


def targets():
    out = {}
    for p in LOGIC:
        out[logic_path(p)] = gen_logic(rd('pages/%s/index.js' % p), p)
    for p, name in MODULES.items():
        d = comp_dir(p, name)
        out[d + '/index.js'] = comp_js(p, name)
        out[d + '/index.json'] = comp_json(p)
        out[d + '/index.wxml'] = comp_wxml(p)
        out[d + '/index.wxss'] = comp_wxss(p)
    for t, (src, title) in TOOLS.items():
        out.update(tool_files(t, src, title))
    return {k: v for k, v in out.items() if v is not None}


def main():
    check = '--check' in sys.argv
    bad = check_shell()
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
