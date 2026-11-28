// -*- coding: utf-8 -*-
// d7956 · 问1196-08：无缺进价、无亏损单时，异常一句固定为程序说法「未见异常。」，模型改写不采用；有异常时仍走模型行
const fs = require('fs'), path = require('path');
const RI = require('../cloudfunctions/ai/reportinsight.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const mk = (pend, loss) => ({ ok: true, grossFen: 120000, prevGrossFen: 100000, deltaFen: 20000, cells: [], main: { k: 'volume', fen: 15000 }, second: { k: 'price', fen: 3000 }, pendingMilli: pend, lossN: loss, agedMilli: 0 });
const NAMES = RI.NAME;
const model = anomaly => NAMES.volume + '因素拉高毛利 150.00 元\n' + NAMES.price + '因素拉高毛利 30.00 元\n' + anomaly;
const f0 = mk(0, 0), p0 = RI.program(f0);
ok(p0.anomaly === '未见异常。' && RI.NO_ANOMALY === '未见异常。', '无异常：程序说法固定为「未见异常。」');
for (const free of ['整体基本平稳，没有明显问题。', '本期一切正常。', '暂无风险。']) {
  const r = RI.check(model(free), f0, p0);
  ok(r && r.anomaly === '未见异常。', '无异常：模型自由说法「' + free + '」不采用，仍为固定句');
}
const f1 = mk(0, 2), p1 = RI.program(f1);
const r1 = RI.check(model('本期有 2 张亏损单，需关注。'), f1, p1);
ok(r1 && r1.anomaly === '本期有 2 张亏损单，需关注。', '有亏损单：仍采用模型改写（数字在允许集内）');
const f2 = mk(1500, 0), p2 = RI.program(f2);
ok(/缺进价或售价/.test(p2.anomaly) && !/未见异常/.test(p2.anomaly), '有缺价：程序句不含「未见异常」');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/reportinsight.js'), 'utf8');
ok((SRC.match(/未见异常/g) || []).length === 1, '「未见异常」字面只在程序侧一处定义');
console.log(bad ? '❌ d7956 有 ' + bad + ' 处失败' : '✅ d7956 全部通过'); process.exit(bad ? 1 : 0);
