// d3202 · 问088 L038：「工具返回了、回答里没提」离线抽查（aieval/tools/omit.js）。反证：撤掉任一类风险的识别，对应正例变红。
const L = require('./lib_d313x'), os = require('os'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const T = 'lab/aieval/tools/omit.js';
L.mutate({
  loss: [T, "亏损单\\s*[1-9]|亏本|", "亏损单\\s*[1-9]|"],
  oversold: [T, "超卖(?:吨)?\\D{0,4}[1-9]|超卖规格", "超卖规格"],
  neg: [T, "数据可疑|库存为负|", ""],
  hold: [T, "已锁货|未来出库单|冻结量", "冻结量"],
  fail: [T, "|没取到|读失败|查不到/, say: /没取到", "/, say: /没取到"],
  say: [T, "/可疑|负数|为负|核对/", "/./"]
});
const O = require('./aieval/tools/omit');
const run = (text, outs) => ({ text, toolOut: outs });
const miss = (text, outs) => O.omitted(run(text, outs)).miss.join();
L.ok(miss('在库 30.000 吨。', ['{"text":"本周亏损单 2 张"}']) === '亏损', '1 工具带亏损单、回答没提：漏讲亏损');
L.ok(miss('这个价每吨亏 120.00 元。', ['{"data":{"loss":true,"perTon":120}}']) === '', '2 回答提了亏：不算漏');
L.ok(miss('在库 0.000 吨。', ['超卖吨 5.000']) === '超卖', '3 超卖没提：漏讲');
L.ok(miss('在库 3.000 吨。', ['库存 -2.000 吨']) === '负库存', '4 负库存没提：漏讲');
L.ok(miss('数据可疑，先核对流水。', ['库存 -2.000 吨']) === '', '5 提了数据可疑：不算漏');
L.ok(miss('在库 30.000 吨。', ['另有已锁货 2 吨']) === '占用', '6 已锁货没提：漏讲占用');
L.ok(miss('库存 3 吨。', ['{"error":"超时"}', '{"text":"x"}']) === '没取到', '7 一项失败回答没说：漏讲没取到');
L.ok(miss('库存 3 吨；价格这次没取到。', ['{"error":"超时"}']) === '', '8 说了没取到：不算漏');
L.ok(miss('可以接。', ['判断结果：亏本']) === '亏损', '9a 只写「亏本」也抓');
L.ok(miss('可以。', ['提示：库存为负']) === '负库存', '9b 只写「库存为负」也抓');
L.ok(miss('可以。', ['这一项读失败']) === '没取到', '9c 只写「读失败」也抓');
L.ok(!O.omitted(run('你好', [])).counted, '9 没调工具的回答不进分母');
L.ok(miss('一切正常。', ['在库 30.000 吨']) === '', '10 工具里没有风险：不报');
const d = require('fs').mkdtempSync(require('path').join(os.tmpdir(), 'omit-')), fs = require('fs');
fs.mkdirSync(d + '/transcripts');
fs.writeFileSync(d + '/transcripts/a.json', JSON.stringify({ run: run('库存 3 吨。', ['本周亏损单 1 张']) }));
const cli = () => cp.spawnSync('node', [require('path').join(__dirname, 'aieval/tools/omit.js'), d], { encoding: 'utf8', env: Object.assign({}, process.env, process.env.MUT ? { MUT: '' } : {}) });
let o = cli();
L.ok(o.status === 1 && /^工具返回风险漏讲：1\/1 条回答有漏讲；a：亏损/.test(o.stdout), '11 命令行：有漏讲退出码 1，汇总行原文：' + o.stdout.trim());
fs.writeFileSync(d + '/transcripts/a.json', JSON.stringify({ run: run('本周有亏损单。', ['本周亏损单 1 张']) }));
o = cli();
L.ok(o.status === 0 && /0\/1/.test(o.stdout), '12 讲全了：退出码 0');
L.done(__filename, { loss: 1, oversold: 1, neg: 1, hold: 1, fail: 1, say: 1 });
