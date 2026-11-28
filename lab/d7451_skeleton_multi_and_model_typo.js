// -*- coding: utf-8 -*-
// d7451 · 问197 真调回考：①M0e879d「两个规格各还有多少吨」骨架只取最后一份把前一规格丢了 ②V592ca5「货直」错字原句喂给模型
// ①finalgate.skeletonAll：同工具不同参数的几份结果依次排进骨架（最多 3 份、同参数留最后一份）；单份照旧
// ②index.js 里喂模型的问句和预选、路由认同一张错字表（源码钉）
// 反证：单份不变；同参数只留最后一份；不带数的结果不排；残句带数的仍整句不要；MUT_BACK=1 退回只取最后一份／不纠错必红。
const path = require('path'), fs = require('fs');
const FG = require(path.join(__dirname, '..', 'cloudfunctions/ai/finalgate.js'));
const FC = require(path.join(__dirname, '..', 'cloudfunctions/ai/fetchcap.js'));
const ts = require(path.join(__dirname, '..', 'cloudfunctions/ai/toolsel.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok  ' : '  红  ') + m); if (!c) bad++; };
const MB = !!process.env.MUT_BACK;
const A = { args: { spec: 'Φ20×12000' }, text: 'Φ20×12000在库 97.750 吨（1 个规格）。', table: [] };
const B = { args: { spec: 'Φ25×9000' }, text: 'Φ25×9000在库 57.500 吨（1 个规格）。', table: [] };
const kept = '两个规格的数如下。Φ20 在库 156 吨。';
const sk = items => MB ? { text: FG.skeleton(items[items.length - 1].text, kept, null), n: 1 } : FG.skeletonAll(items, kept, FC.canon);
let r = sk([A, B]);
ok(r.text.indexOf('97.750') >= 0 && r.text.indexOf('57.500') >= 0, '两个规格的数都在骨架里');
ok(r.text.indexOf('97.750') < r.text.indexOf('57.500'), '按调用顺序排');
ok(r.text.indexOf('156') < 0, '残句里带数的整句不要（模型回声的 156 不进骨架）');
r = sk([A]); ok(r.n === 1 && r.text.indexOf('97.750') >= 0, '反证：单份结果走原来的单份骨架');
r = FG.skeletonAll([A, Object.assign({}, A, { text: 'Φ20×12000在库 98.000 吨（1 个规格）。' })], '', FC.canon);
ok(r.n === 1 && r.text.indexOf('98.000') >= 0 && r.text.indexOf('97.750') < 0, '反证：参数相同只留最后一份');
r = FG.skeletonAll([A, { args: { spec: 'Φ32' }, text: '没查到。', table: [] }], '', FC.canon);
ok(r.n === 1 && r.text === FG.skeleton('没查到。', '', []), '反证：只剩一份带数时不走多份（照原来取最后一份，不扩范围）');
const C = { args: { spec: 'Φ28' }, text: 'Φ28在库 10.000 吨。', table: [] }, D = { args: { spec: 'Φ32' }, text: 'Φ32在库 20.000 吨。', table: [] };
r = FG.skeletonAll([A, B, C, D], '', FC.canon);
ok(r.n === 3 && r.text.indexOf('97.750') < 0 && r.text.indexOf('20.000') >= 0, '至多 3 份（取最后 3 份）');
const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
ok(!MB && /qModel = require\('\.\/toolsel\.js'\)\.fix\(q,/.test(src) && /userOf\(qModel, fileBlock\) : qModel/.test(src), '喂模型的问句过了和预选、路由同一张错字表');
ok(/FG\.skeletonAll\(/.test(src), '兜底骨架走多份取法');
ok(ts.fix('这批货直多少') === '这批货值多少', '错字表「货直」→「货值」');
console.log(bad ? '❌ d7451 红 ' + bad : '✅ d7451 全绿'); process.exit(bad ? 1 : 0);
