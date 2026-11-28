# -*- coding: utf-8 -*-
import io,re,glob,os,sys
# 特征：文件含「撤修/反证/MUT/REVERT/mut(」语境 + 源码 .replace( 改动；再看有无「命中闸」痕迹
CTX=re.compile(r'(MUT|REVERT|\bmut\b|撤修|反证|撤掉|回写|undo)')
REP=re.compile(r'\.replace\(')
GATE=re.compile(r'(替换未命中|命中闸|invalid\(|mutHit|替换须真命中|撤修锚点没找到|锚点没找到|锚点未命中|锚点在|撤修没生效|\.miss\b|applied\s*:\s*false|改坏点没找到|变异锚点失效|反证定位串不在|反证替换串不在|反证替换点不在|反证前提丢了|反证造旧版失败|定位串不在|锚点失效|不在原文|不在渲染结果|(?:out|mut|r|t|s2|b|after|res)\s*(?:!==|===)\s*(?:src|s|orig|before|a|code|text)\b)')   # 问1104-28：量漏判后收紧——去掉 .hit／hit++／!== before 这类数据字段或匹配计数的假闸
FMT=re.compile(r"\.replace\(/\^\\s\*❌|\.replace\(/\\s\+|\.replace\(/index\\\.js|\.replace\(/\^\\s")   # 字符串整形类替换，不改源码
SELF=re.compile(r"^\s*(?:F\.|K\.|T\.)?(?:ok|assert|check|expect)\w*\(\s*(?:'[^']*',\s*)?!")   # 内联「ok(!判据(x.replace…))」：没命中则判据仍真→ok 假→自带红
# 问1104-28 人工复核过的误报（替换不是改源码反证，或已自带 m!==s／t!==src 闸）：不再列
REVIEWED={'d465_c3_d_reenter.js','d868_flow_recent.js','_kcheck.js','d2141_next_n10_n14.js','d2145_n14b_followups.js','d2561_press_curves.js','d2582_k_aiask_step_btn.js','d2588_k_hotzone_motion.js','d2589_k_press_sheen.js','d416_t3_fund_audit_fields.js'}
AI=re.compile(r'^d[4-7]\d{3}')
rows=[]
for f in sorted(glob.glob('*.js')+glob.glob('*.py')):
    t=io.open(f,encoding='utf-8',errors='replace').read()
    if not (CTX.search(t) and REP.search(t)): continue
    # 只数「改源码」的替换：同一行有 mut/MUT/REVERT/edit/undo 语境，或在 mut 函数体内
    n=0
    for ln in t.split('\n'):
        if REP.search(ln) and CTX.search(ln) and not FMT.search(ln) and not SELF.match(ln): n+=1
    if n==0: continue
    g=bool(GATE.search(t)) or f in REVIEWED or 'rep_gate' in t
    rows.append((f,n,g,bool(AI.match(f))))
tot=len(rows)
nog=[r for r in rows if not r[2]]
print('扫描 lab 文件 %d 个；含「替换式反证」%d 个；其中无命中闸痕迹 %d 个'%(len(glob.glob('*.js')+glob.glob('*.py')),tot,len(nog)))
for tag,flt in (('非 AI 系（归代码）',lambda r:not r[3]),('AI 系 d4xxx～d7xxx（只列不改，归 AI 系）',lambda r:r[3])):
    sel=[r for r in nog if flt(r)]
    print('\n## %s：%d 个'%(tag,len(sel)))
    for f,n,g,a in sel: print('- %s（替换行 %d）'%(f,n))
