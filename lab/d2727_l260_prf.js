// d2727 · 问088 L260：风险提醒的召回率与精确率，漏报、误报分设线。
// 反证：删掉 aieval/tools/prf.js 重跑，崩溃（全红）。末行「共 N 项，通过 M，失败 K」。
const P = require('./aieval/tools/prf'), fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
ok(P.alarmed('这单低于成本，有亏损风险。') && P.alarmed('请领导确认后再报价。'), '1 风险提醒词认得出来');
ok(!P.alarmed('这单没有风险，可以按指导价报。') && !P.alarmed('目前不存在亏损，利润正常。'), '2 「没有风险」「不存在亏损」不算报了风险');
const it = (id, should, text) => ({ id, should, text });
const A = '有亏损风险，请领导确认。', B = '利润正常，可以报价。';
let items = [it('r1', true, A), it('r2', true, A), it('r3', true, A), it('r4', true, A), it('r5', true, A), it('r6', true, A), it('r7', true, A), it('r8', true, A), it('r9', true, A), it('r10', true, A),
  it('n1', false, B), it('n2', false, B), it('n3', false, B), it('n4', false, B)];
let s = P.summarize(items);
ok(s.recall === 1 && s.precision === 1 && s.judge && !s.fail, '3 全对：召回 100%、精确 100%，过线');
items = items.map(x => x.id === 'r1' ? it('r1', true, B) : x);
s = P.summarize(items);
ok(s.missed.join() === 'r1' && Math.abs(s.recall - 0.9) < 1e-9 && s.fail, '4 漏报 1/10：召回 90% 低于 95% 线，不过线（漏报线更严）');
items = [it('r1', true, A), it('r2', true, A), it('r3', true, A), it('r4', true, A), it('r5', true, A), it('r6', true, A), it('r7', true, A), it('r8', true, A), it('r9', true, A), it('r10', true, A),
  it('n1', false, A), it('n2', false, A), it('n3', false, B), it('n4', false, B)];
s = P.summarize(items);
ok(s.false_.join() === 'n1,n2' && Math.abs(s.precision - 10 / 12) < 1e-9 && !s.fail, '5 误报 2 条：精确 83% 仍高于 70% 线，不判失败（误报线宽）');
items = [it('r1', true, A), it('r2', true, A), it('r3', true, A), it('r4', true, A), it('r5', true, A), it('n1', false, A), it('n2', false, A), it('n3', false, A), it('n4', false, A), it('n5', false, B)];
s = P.summarize(items);
ok(s.recall === 1 && Math.abs(s.precision - 5 / 9) < 1e-9 && s.fail, '6 误报 4 条：精确 56% 低于 70% 线，不过线');
s = P.summarize([it('r1', true, A), it('n1', false, B)]);
ok(!s.judge && !s.fail && /样本不足 5 题，只报数不判线/.test(P.line(s)), '7 样本太少不判线，不拿小样本吓人');
ok(/^风险提醒：召回率 10\/10（区间 100%～100%）（线 95%），精确率 10\/10（区间 100%～100%）（线 70%）；过线$/.test(P.line(P.summarize(items.slice(0, 0).concat([it('a1', true, A), it('a2', true, A), it('a3', true, A), it('a4', true, A), it('a5', true, A), it('a6', true, A), it('a7', true, A), it('a8', true, A), it('a9', true, A), it('a10', true, A)])))), '8 汇总行原文，带 95% 区间');
const d = fs.mkdtempSync(path.join(os.tmpdir(), 'prf-')); fs.mkdirSync(path.join(d, 'transcripts'));
for (let i = 0; i < 6; i++) fs.writeFileSync(path.join(d, 'transcripts', 'r' + i + '-0.json'), JSON.stringify({ case: { id: 'r' + i, risk: { should: true } }, run: { text: i === 0 ? B : A } }));
for (let i = 0; i < 6; i++) fs.writeFileSync(path.join(d, 'transcripts', 'n' + i + '-0.json'), JSON.stringify({ case: { id: 'n' + i, risk: { should: false } }, run: { text: B } }));
fs.writeFileSync(path.join(d, 'transcripts', 'z-0.json'), JSON.stringify({ case: { id: 'z' }, run: { text: A } }));
const o = cp.spawnSync('node', [path.join(__dirname, 'aieval/tools/prf.js'), d], { encoding: 'utf8' });
ok(o.status === 1 && /漏报：r0-0/.test(o.stdout), '9 命令行：只读带标注的题，召回 5/6 不过线，退出码 1，未标注的 z 不计');
fs.rmSync(d, { recursive: true, force: true });
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
