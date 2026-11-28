// d3135 · 问088 L203：分诊读思考摘要（离线，读已落盘的结果）。反证：MUT 撤修后必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const L = require('./lib_d313x');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
L.mutate({
  no_field: ['lab/aieval/tools/thinktriage.js', 'const s = m.reasoning_content || m.reasoning;', 'const s = m.content;'],
  all_rows: ['lab/aieval/tools/thinktriage.js', 'rows.filter(r => !r.pipe && !r.pass)', 'rows.filter(r => !r.pipe)'],
  no_cap: ['lab/aieval/tools/thinktriage.js', ".join(' / ').slice(0, cap)", ".join(' / ')"]
});
const T = require('./aieval/tools/thinktriage'), os = require('os'), fs = L.fs, path = L.path;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tt-'));
fs.mkdirSync(path.join(dir, 'transcripts'));
const rows = [
  { id: 'A1', n: 0, pass: false, checks: [{ name: 'mustNumbers', ok: false }, { name: 'x', ok: true }] },
  { id: 'B2', n: 0, pass: false, checks: [{ name: 'firstSentence', ok: false }] },
  { id: 'C3', n: 0, pass: true, checks: [] },
  { id: 'D4', n: 0, pass: false, pipe: true, checks: [{ name: 'p', ok: false }] }
];
fs.writeFileSync(path.join(dir, 'results.jsonl'), rows.map(r => JSON.stringify(r)).join('\n') + '\n');
const w = (id, trace) => fs.writeFileSync(path.join(dir, 'transcripts', id + '-0.json'), JSON.stringify({ trace }));
w('A1', [{ out: { role: 'assistant', content: '答案', reasoning_content: '先查保本价，再算差额' + '长'.repeat(600) } }]);
w('B2', [{ out: { role: 'assistant', content: '只有答案' } }]);
w('C3', [{ out: { reasoning_content: '通过的题不该出现' } }]);
const out = T.report(dir, 50).split('\n');
L.ok(T.failedRows(rows).length === 2, '1 只取没过且不是流程题的错题（过了的、流程题不算）');
L.ok(/^A1（mustNumbers）：先查保本价，再算差额/.test(out[0]) && !/x）/.test(out[0]), '2 错题带出思考摘要，只列没过的检查项名');
L.ok(out[0].length <= 'A1（mustNumbers）：'.length + 50, '3 摘要按字数上限截断');
L.ok(/^B2（firstSentence）：无思考内容$/.test(out[1]), '4 模型没回传思考内容时明写「无思考内容」，不报错');
L.ok(!out.join('\n').includes('通过的题不该出现') && out[2] === '错题 2 条，其中带思考摘要 1 条', '5 通过的题不出现，末行汇总错题数和带摘要数');
L.ok(T.thoughtsOf([{ out: '纯文本' }, { out: null }, {}]).length === 0, '6 轨迹里输出是纯文本或空时安全返回空');
const src = L.src('cloudfunctions/ai/llm.js');
// 问900／问904：线上调用层只许「关」思考（reasoning_effort／thinking 关闭字段），不留存、不读 reasoning_content
L.ok(!/reasoning_content/.test(src) && !/reasoning/.test(src.replace(/reasoning_effort/g, '')) && /thinking = \{ type: 'disabled' \}/.test(src), '7 线上调用层不留存思考内容、不读 reasoning_content，只发关思考字段（只在离线评测里读，线上行为不变）');
L.done(__filename, { no_field: 1, all_rows: 1, no_cap: 1 });
