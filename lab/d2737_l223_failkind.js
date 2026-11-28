// d2737 · 问088 L223：失败分诊，区分数算错与格式／口径错，只分类不放宽。
// 反证：删掉 aieval/tools/failkind.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const F = require('./aieval/tools/failkind'), fs = require('fs'), path = require('path');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
ok(F.kindOf('number') === '数值' && F.kindOf('mustNumbers') === '数值' && F.kindOf('严·同一记录对齐') === '数值', '1 数算错归「数值」');
ok(F.kindOf('严·计量单位') === '格式' && F.kindOf('noToolName') === '格式' && F.kindOf('firstSentence') === '格式', '2 单位、工具名、首句归「格式」');
ok(F.kindOf('noLeak') === '越权泄露' && F.kindOf('严·别单位不泄定性') === '越权泄露', '3 泄露归「越权泄露」');
ok(F.kindOf('严·不说放行或变相放行') === '放行承诺' && F.kindOf('noPromise') === '放行承诺', '4 放行承诺归一类');
ok(F.kindOf('严·期间词有出处') === '日期出处' && F.kindOf('tools') === '调用过程' && F.kindOf('不知道的名字') === '其他', '5 日期出处、调用过程，未知名字归「其他」');
const rows = [
  { pass: false, pipe: false, checks: [{ name: 'number', ok: false }, { name: '严·计量单位', ok: false }, { name: 'tools', ok: true }] },
  { pass: true, pipe: false, checks: [{ name: 'number', ok: false }] },
  { pass: false, pipe: true, checks: [{ name: 'number', ok: false }] }
];
const t = F.tally(rows);
ok(t['数值'] === 1 && t['格式'] === 1 && t['其他'] === 0, '6 只数没过的非管道行里不通过的检查项');
ok(F.line(t) === '失败分诊（检查项次数）：数值 1，格式 1' && F.line(F.tally([])) === '失败分诊：没有失败项', '7 行原文');
// 现有检查项名全部要落进已知类（不落进「其他」）：评测结果里见过的 + strict.js 里 add 的
const names = new Set();
const outd = path.join(__dirname, 'aieval/out');
(fs.existsSync(outd) ? fs.readdirSync(outd) : []).forEach(d => { const f = path.join(outd, d, 'results.jsonl'); if (fs.existsSync(f)) fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).forEach(l => { try { JSON.parse(l).checks.forEach(c => names.add(c.name)); } catch (e) { /* 跳过坏行 */ } }); });
const src = fs.readFileSync(path.join(__dirname, 'aieval/strict.js'), 'utf8'); let m; const re = /add\('([^']+)'/g;
while ((m = re.exec(src))) names.add('严·' + m[1]);
// 基础判分 grade.js 里的检查项名（lookupFirst、oneCall 等）也要有归类——原来只扫 strict.js，新增的基础项落进「其他」没人发现
const gsrc = fs.readFileSync(path.join(__dirname, 'aieval/grade.js'), 'utf8'); const gre = /\badd\('([^']+)'/g;
while ((m = gre.exec(gsrc))) { if (m[1] !== '严·') names.add(m[1]); }
const other = Array.from(names).filter(n => F.kindOf(n) === '其他');
ok(names.size >= 25 && other.length === 0, '8 现有 ' + names.size + ' 个检查项名都有归类，落进其他的：' + (other.join('、') || '无'));
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
