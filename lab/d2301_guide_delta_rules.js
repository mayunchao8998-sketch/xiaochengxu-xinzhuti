// d2301 · 2026-10-17 Codex 复核 AI 第 1 条：线上精简守则补四类约束，增量字数受控
// 正例：预测只给依据和区间、不保证、上下行都说；无来源的日期/销量/库龄/利息不推；报行情价格结论注明来源和截至时间；
//       回答不出现「赊账、赊销、应收」字样只说先款后货；GUIDE_DELTA 比改前多 100～150 个中文字（总字符不超 150）
// 反证：D2301_MUT=<k> 重跑（子进程），撤掉对应短句，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2301_MUT || '';
const P = path.join(__dirname, '../cloudfunctions/ai/guide.js');
let SRC = fs.readFileSync(P, 'utf8');
const MUTS = {
  no_forecast: ['预测行情只给依据和区间，不保证，上行情形和下行情形都要说清，不写「一定涨」「必跌」。', ''],
  no_noinvent: ['没有来源的日期、销量、库龄、利息一律不推、不凭感觉估，说缺哪个数。', '说缺哪个数。'],
  no_source: ['报行情、价格、结论时注明来源（哪个工具、哪张单）和截至哪天几点；拿不准的数不报，不补一个差不多的。', ''],
  no_ban_words: ['山晋自营不给放账期、先发后收建议，不说「赊销」「应收」；集采、本部账期、应收按工具结果说。', '不给放账期。']
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  if (SRC.indexOf(m[0]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
  SRC = SRC.split(m[0]).join(m[1]);
}
require('./load');
const Module = require('module');
const mod = new Module(P, module); mod.filename = P; mod.paths = Module._nodeModulePaths(path.dirname(P)); mod._compile(SRC, P);
const D = String(mod.exports.GUIDE_DELTA);
const BASE_LEN = 419, BASE_CJK = 283;   // 改前（HEAD ec0e5195）GUIDE_DELTA 总字符、中文字
const cjk = (D.match(/[一-鿿]/g) || []).length;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d2301】线上精简守则补短句' + (MUT ? '（撤修：' + MUT + '）' : ''));
ok(/预测[^。]*依据和区间/.test(D) && /不保证/.test(D), 'g1 预测只给依据和区间、不保证');
ok(/上行/.test(D) && /下行/.test(D), 'g2 同时说清上行和下行');
ok(/没有来源的日期、销量、库龄、利息/.test(D) && /不推/.test(D), 'g3 没有来源的日期、销量、库龄、利息不推');
ok(/报行情、价格[^。]*结论[^。]*来源/.test(D) && /截至/.test(D), 'g4 报行情、价格、结论注明来源和截至时间');
// 问1188-03：集采账有账期、应收台账，G6 改为「自营、本部不说；集采按工具结果如实说」
ok(/山晋自营不给放账期、先发后收建议，不说「赊销」「应收」/.test(D) && /集采、本部账期、应收按工具结果说/.test(D) && /先款后货/.test(D), 'g5 山晋自营不说赊销、应收，只说先款后货；集采、本部按工具结果如实说');
// 禁词本身只能出现在这一句禁令里，不能散在别处教模型用
const rest = D.replace(/不说「赊销」「应收」；集采、本部账期、应收按工具结果说/, '');
ok(!/赊账|赊销|应收/.test(rest), 'g6 禁词只出现在禁令里，别处没有');
ok(cjk - BASE_CJK >= 100 && cjk - BASE_CJK <= 150, 'g7 增量中文字 ' + (cjk - BASE_CJK) + '（要求 100～150）');
ok(D.length - BASE_LEN <= 150, 'g8 增量总字符 ' + (D.length - BASE_LEN) + '（上限 150）');
ok(/G1\./.test(D) && /G9\./.test(D) && /我不替领导定/.test(D) && /由领导确认/.test(D) && /先进先出/.test(D), 'g9 原有 G1～G9 要点还在');
if (!MUT) {
  const reds = Object.keys(MUTS).map(k => {
    const o = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D2301_MUT: k }), encoding: 'utf8', timeout: 120000 });
    const red = o.status !== 0 && /❌/.test(o.stdout) && !/撤修锚点没找到/.test(o.stdout);
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后' + (red ? '变红' : '没变红'));
    if (!red) bad++;
    return red;
  });
  console.log(bad ? '\n❌ d2301 有 ' + bad + ' 处不过' : '\n✅ d2301 正例全过，反证 ' + reds.filter(Boolean).length + '/' + reds.length + ' 全红');
}
process.exit(bad ? 1 : 0);
