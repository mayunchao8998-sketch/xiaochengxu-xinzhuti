# 静态一致性扫描：wxml ↔ js ↔ wxss 三边对不对得上。
# 用法：cd 到 miniprogram/ 目录，python3 check_consistency.py
# 查五件事：
#   1 wxml 里 bind/catch 的方法，js 里存不存在（改名/误删的重灾区）
#   2 wxml 用的 class，wxss 或 app.wxss 里有没有规则（只靠底色区分状态的那种漏洞就是这么冒出来的）
#   3 wxss 有没有 * 通配符和 > 子选择器（微信两个都不支持，会静默失效或编译失败）
#   4 js 从工具模块解构引入的名字，那个模块到底导出没有（漏一个就是运行时崩）
#   5 wxml 用了 {{x}} 但 data 里没声明 x（首帧空白）
# 输出 0 条才算过。

import re,os,glob,collections,os
BAD=[]
def rep(c,f,m): BAD.append((c,f,m))
def strip_c(s):
    s=re.sub(r'/\*.*?\*/','',s,flags=re.S)
    return re.sub(r'//[^\n]*','',s)
appws=open('app.wxss',encoding='utf-8').read() if os.path.exists('app.wxss') else ''
def classes_in(wx):
    out=set()
    for m in re.findall(r'class="([^"]*)"', wx):
        for expr in re.findall(r'\{\{(.*?)\}\}', m):
            for lit in re.findall(r"(?:\?|:|&&|\|\|)\s*'([^']*)'", expr): out.update(lit.split())
        # 把插值换成一个不可能出现在类名里的记号，再按空白切。
        # 贴着插值的那一段（比如 class="mp-pill mp-{{item.tone}}" 里的 mp-）
        # 不是一个静态类名，是「前缀 + 变量」拼出来的，切完要连记号一起扔掉。
        # 不扔的话它永远报「无样式」，而你又没法给它写规则——闸门就永远挂着一条假阳性。
        # （2026-09-06 C-10：myplan 的状态徽章就是这么拼的）
        out.update(t for t in re.sub(r'\{\{.*?\}\}','\x00',m).split() if '\x00' not in t)
    return {c for c in out if c}
TIERS={22,24,26,30,34,56,76,108}

# 组件目录以前**整个没查过**：这五道只跑 pages/ 和 custom-tab-bar/。
# 也就是说一个组件的 wxml 用了没样式的类名，全项目没有任何一道闸门会吭声
# （2026-09-06 UI 线做全量排查时发现）。这里补上第 2 道（class ↔ 样式）。
# 只补第 2 道、不补另外四道：组件的 js 是 Component({properties,methods})，
# 结构跟 Page() 不一样，「data 里有没有声明」「bind 的方法在不在」两道照搬会一片假阳性，
# 那种闸门挂上去没人看，等于没有（自检表 3.8-7）。要补得另写判法。
COMP_SKIP = {'cloudTipModal'}   # 微信官方组件原样引入，样式是它自带的，不归我们管
for d in sorted(glob.glob('components/*/')):
    n=d.rstrip('/')
    if os.path.basename(n) in COMP_SKIP: continue
    ws=''.join(open(f,encoding='utf-8').read() for f in glob.glob(d+'*.wxss'))
    for f in sorted(glob.glob(d+'*.wxml')):
        for c in sorted(classes_in(open(f,encoding='utf-8').read())):
            if c in ('none',): continue
            if not re.search(r'\.'+re.escape(c)+r'(?![\w-])', ws+appws):
                rep('无样式',n,'class "%s"'%c)
for d in sorted(glob.glob('pages/*/'))+['custom-tab-bar/']:
    n=d.rstrip('/')
    js=strip_c(open(d+'index.js',encoding='utf-8').read()) if os.path.exists(d+'index.js') else ''
    jsr=open(d+'index.js',encoding='utf-8').read() if os.path.exists(d+'index.js') else ''
    wx=open(d+'index.wxml',encoding='utf-8').read() if os.path.exists(d+'index.wxml') else ''
    ws=open(d+'index.wxss',encoding='utf-8').read() if os.path.exists(d+'index.wxss') else ''
    for h in sorted(set(re.findall(r'(?:bind|catch):?[a-zA-Z]+\s*=\s*"([A-Za-z_$][\w$]*)"', wx))):
        if not re.search(r'(?:^|[\s,{])'+re.escape(h)+r'\s*(?:\(|:\s*(?:async\s*)?(?:function|\())', js):
            rep('缺方法',n,'wxml 绑定 %s()，js 里没有'%h)
    for c in sorted(classes_in(wx)):
        if c in ('none',): continue
        if not re.search(r'\.'+re.escape(c)+r'(?![\w-])', ws+appws): rep('无样式',n,'class "%s"'%c)
    # 注释里的字要先抹掉再扫，只留下换行——不然注释里写一句「整页宽 795>750」
    # 就会被当成 CSS 子选择器报出来。假阳性挂久了，这条断言就没人信了（自检表 3.8）。
    ws_scan = re.sub(r'/\*.*?\*/', lambda m: re.sub(r'[^\n]',' ',m.group(0)), ws, flags=re.S)
    for i,(l,lo) in enumerate(zip(ws_scan.split('\n'), ws.split('\n')),1):
        if re.search(r'^\s*\*\s*\{',l): rep('禁用选择器',n,'%d 行 通配符'%i)
        if re.search(r'[.\w\]]\s*>\s*[.\w]',l): rep('禁用选择器',n,'%d 行 子选择器'%i)
        # 几何上真的越不过去的（图标里那几个字），就地写 TIER-OK + 理由放行；
        # 不写理由不许放行，也别默默把字阶表改大——那等于把尺子改了去迁就画。
        if 'TIER-OK' in lo: continue
        for m in re.finditer(r'font-size:\s*([\d.]+)rpx',l):
            if float(m.group(1)) not in TIERS: rep('字阶越界',n,'%d 行 %srpx'%(i,m.group(1)))
    for m in re.finditer(r"const\s*\{([^}]+)\}\s*=\s*require\('([^']+)'\)", js):
        # 解构可以改名：const { today: fmtToday } = require(...)
        # 要查的是**冒号左边**那个（源模块导出的名字），不是改名后的。
        # 不这么切的话，全项目每一处改名解构都会被报成「导出缺失」——
        # 这一条假阳性一天里咬过六次，看久了这条断言就没人信了（自检表 3.8）。
        names=[x.strip().split(':')[0].strip() for x in m.group(1).split(',') if x.strip()]
        tgt=os.path.normpath(os.path.join(d,m.group(2)))
        if not os.path.exists(tgt): rep('模块缺失',n,'require '+m.group(2)); continue
        src=strip_c(open(tgt,encoding='utf-8').read())
        exp=re.search(r'module\.exports\s*=\s*\{(.*?)\}\s*;',src,re.S)
        if not exp: continue
        exported={e.split(':')[0].strip() for e in exp.group(1).split(',') if e.strip()}
        for nm in names:
            if nm not in exported: rep('导出缺失',n,'从 %s 引入 %s'%(m.group(2),nm))
    dm=re.search(r'\n  data:\s*\{(.*?)\n  \},',jsr,re.S)
    if dm:
        declared=set(re.findall(r'^\s{4}([A-Za-z_$][\w$]*)\s*:',dm.group(1),re.M))
        loop={'item','index'}|set(re.findall(r'wx:for-item="([^"]+)"',wx))|set(re.findall(r'wx:for-index="([^"]+)"',wx))
        used=set()
        for expr in re.findall(r'\{\{(.*?)\}\}',wx,re.S):
            used|=set(re.findall(r'(?<![\w.\'"])([A-Za-z_$][\w$]*)(?=\s*[.\[]|\s*[=!<>?)&|+*/-]|\s*\}|\s*$)',expr))
        for u in sorted(used):
            if u in loop or u in ('true','false','null','undefined'): continue
            if u not in declared and not re.search(r'\b'+re.escape(u)+r'\b',dm.group(1)):
                rep('未声明字段',n,'wxml 用了 {{%s}}'%u)
# 弹窗按钮文字：showModal 的 confirmText / cancelText 最多 4 个字。
# 超了开发者工具照样弹，真机整个弹窗不出、也不报错——「点了没反应」（2026-09-09 第 28 条，5 个字的「开单并导出」）。
import glob
for jf in glob.glob('**/*.js', recursive=True):
    if 'node_modules' in jf: continue
    txt=open(jf,encoding='utf-8').read()
    for k,v in re.findall(r"(confirmText|cancelText)\s*:\s*'([^']*)'",txt):
        if len(v)>4: rep('弹窗按钮超4字',jf,'%s=「%s」(%d 字)'%(k,v,len(v)))
for c,f,m in sorted(BAD): print('[%s] %s: %s'%(c,f,m))
print('\n共 %d 条'%len(BAD))
