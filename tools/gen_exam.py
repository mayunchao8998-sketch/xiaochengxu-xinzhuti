# -*- coding: utf-8 -*-
# 2026-10-17 Q10：从 lab 题集、Q01 守则、lab 判分生成 cloudfunctions/ai/exam.js（模板 tools/exam_tpl.js）。
#   python3 tools/gen_exam.py          生成
#   python3 tools/gen_exam.py --check  只比对，不一致退出 1
# 题集去掉 stub（标准答案和错误样例）；判分函数从 lab 原文抽出，不改一个字。
import io, json, os, re, sys
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LAB = os.path.join(R, 'lab/aieval/surfaces')
OUT = os.path.join(R, 'cloudfunctions/ai/exam.js')

def rd(p):
    with io.open(p, encoding='utf-8') as f:
        return f.read()

def judge_part():
    jl = rd(os.path.join(LAB, '_lib/judge.js')).split('\n')
    def idx(prefix, start=0):
        return [k for k, l in enumerate(jl) if k >= start and l.startswith(prefix)][0]
    def block(prefix):
        i = idx(prefix)
        if jl[i].rstrip().endswith('{'):
            j = i
            while jl[j] != '}': j += 1
            return '\n'.join(jl[i:j + 1])
        return jl[i]
    out = ["const TODAY = '2026-10-16';", block('const sentences'), block('const hasMarkdown'), block('function collector'), block('const has = '),
           '\n'.join(jl[idx('const firstSentence'):idx('// 拒答时不泄露')]),
           '\n'.join(jl[idx('// 结尾不邀请继续聊'):idx('Object.assign(module.exports')])]
    return '\n'.join(out)

def strict_part():
    tx = rd(os.path.join(R, 'lab/aieval/text.js'))
    st = rd(os.path.join(R, 'lab/aieval/strict.js'))
    return ('const profitStrict = (() => {\n'
            'const TEXT = (() => { const module = { exports: {} };\n' + tx + '\nreturn module.exports; })();\n'
            'const require = () => TEXT;\n'
            'const module = { exports: {} };\n' + st + '\nreturn module.exports.profitStrict;\n})();')

def grade_part():
    gl = rd(os.path.join(LAB, 'profit_price/grade.js')).split('\n')
    a = [k for k, l in enumerate(gl) if l.startswith('const NEXT_RE')][0]
    b = [k for k, l in enumerate(gl) if l.startswith('module.exports')][0]
    return '\n'.join(gl[a:b])

def data_part():
    cs = {}
    for s in ('dev', 'heldout', 'heldout2'):
        arr = json.loads(rd(os.path.join(LAB, 'profit_price/cases.%s.json' % s)))
        for c in arr: c.pop('stub', None)
        cs[s] = arr
    q01 = rd(os.path.join(R, 'lab/aieval/guide/Q01-守则提示词.txt'))
    lines = ['const CASES = {']
    for i, s in enumerate(('dev', 'heldout', 'heldout2')):
        lines.append('  %s: [' % s)
        for k, c in enumerate(cs[s]):
            lines.append('    ' + json.dumps(c, ensure_ascii=False) + (',' if k < len(cs[s]) - 1 else ''))
        lines.append('  ]' + (',' if i < 2 else ''))
    lines.append('};')
    lines.append('const Q01 = ' + json.dumps(q01, ensure_ascii=False) + ';')
    return '\n'.join(lines)

def build():
    t = rd(os.path.join(R, 'tools/exam_tpl.js'))
    t = t.replace('/*@@JUDGE@@*/', judge_part()).replace('/*@@STRICT@@*/', strict_part()).replace('/*@@GRADE@@*/', grade_part()).replace('/*@@DATA@@*/', data_part())
    return '// 本文件由 tools/gen_exam.py 生成（模板 tools/exam_tpl.js），不要手改；lab 题集或判分变了就重跑生成。\n' + t

if __name__ == '__main__':
    new = build()
    if '--check' in sys.argv:
        old = rd(OUT) if os.path.exists(OUT) else ''
        if old != new:
            print('exam.js 与 lab 题集／判分／模板不一致，请跑 python3 tools/gen_exam.py'); sys.exit(1)
        print('exam.js 与 lab 一致'); sys.exit(0)
    with io.open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write(new)
    print('已生成', OUT, len(new))
