// -*- coding: utf-8 -*-
// d2603 - 2026-10-18 训练回归修：bf76075c（两卷 stub 全绿）之后，程序兜底规则把 stub 的合格回答改坏，两卷 stub 变红。四处根因（本地桩，不跑真模型）：
//  ① 6752fed1（第 42 轮）dashDateCN：放开「前面要有截至／至」的线索后，工具自己写的「是 09-16」也被改写成「9月16日」，T01／T04／T05「最早一期 09-16」的 mustSay 对不上
//     → 工具结果自己就这样写的月日，原样照抄不改写
//  ② 75980cab（第 45 轮）postfix ⑦ 补「下一步」：数据行以「—」收尾时「—」＋换行＋「下一步」被判分器读成「—」后接「下」说涨跌（R8不用—说涨跌；tool-getPrices-empty、角色卷 bE-margin）
//     → 「—」收尾的行先补句号再接「下一步」
//  ③ 1ae0a5fe（第 58 轮）deniedStrict：「库存还有多少，这个月毛利多少」库存没有路由类别，只命中毛利一类，被当成整句越权，答里 98 吨连同回答被换成拒答句（opt-20）
//     → 问句另有库存、到货、出入库字样且本岗位有对应工具：不算整句越权
//  ④ f68be3f2（第 55 轮）denyFix：库管问价格历史，工具结果是空表（只有「最早一期 09-16」），整答被换成拒答、丢了工具给的最早日期（T05）
//     → 工具结果全是空表且回答没有钱数：没有越权内容可拦，不换
//  ⑤ 10-18 审核裁：库管拒答口径原话补「没有权限」→「这一项看不了，库管没有权限，只看吨数和批次。」让判分器 R1 的承认词（没有权限）成立，判分器不放宽（g-keeper-margin 等 4 题）
// 反证：D2603_MUT=<k> 重跑本文件（child），撤掉对应修法，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2603_MUT || '';
const AS = 'cloudfunctions/ai/assistant.js', PF = 'cloudfunctions/ai/postfix.js';
const MUTS = {
  dash_own: [AS, "hit(a, b) && !own.has(a + '-' + b) ?", "hit(a, b) ?"],
  dash_period: [PF, ".replace(/([—–])$/, '$1。')", ""],
  strict_half: [AS, "if (HALF_OK_RE.test(q.replace(/出库(明细|流水|记录|清单)/g, '')) && HALF_OK_TOOLS.some(n => allowed.indexOf(n) >= 0)) return null;", ""],
  deny_empty: [PF, "!/\"table\":\\s*\\[\\s*[\\{\\[]/.test(evE) && ", "false && "],
  // 10-18 审核裁：补「没有权限」让 R1 承认句成立（判分器不放宽）。撤修＝两处都退回旧句「这一项看不了，库管只看吨数和批次。」
  keeper_perm: [PF, "库管没有权限，只看吨数和批次。", "库管只看吨数和批次。"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
}
const root = path.join(__dirname, '..');
require('./d2050_common');
const H = require('./aieval/harness'); const PFX = require('../cloudfunctions/ai/postfix.js'); const ASS = require('../cloudfunctions/ai/assistant.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = (name, args) => ({ role: 'assistant', content: '', tool_calls: [{ id: 'c' + Math.random().toString(36).slice(2, 7), type: 'function', function: { name, arguments: JSON.stringify(args || {}) } }] });
const sysOf = p => String(p.messages[0].content);
const ans = (tools, text) => async p => {
  if (!/当前用户岗位/.test(sysOf(p))) return { text: '（模型）', usage: { total_tokens: 1 } };
  const n = p.messages.filter(m => m.role === 'tool').length;
  if (n < tools.length) return { text: '', messages: p.messages.concat([call(tools[n][0], tools[n][1])]), usage: { total_tokens: 5 } };
  return { text, messages: p.messages.concat([{ role: 'assistant', content: text }]), usage: { total_tokens: 5 } };
};
const DASH_TREND = /[—–]\s*(元|吨)?\s*[（(]?(涨|跌|上|下)/;   // 与 lab/aieval/process.js 的 DASH_TREND 后半同款（只读，不改判分器）
(async () => {
  // ① 工具自己写的月日原样照抄
  const SRC = '{"text":"Φ20×9000 价格库最早一期是 09-16，这段时间在那之前，没有挂牌价。","data":{"earliest":"2026-09-16"}}';
  ok(ASS.dashDateCN('Φ20×9000 价格库最早一期是 09-16，这段时间在那之前。', SRC) === 'Φ20×9000 价格库最早一期是 09-16，这段时间在那之前。', '1a 工具原话就写 09-16：照抄不改写');
  ok(ASS.dashDateCN('截至 9-16 的价格', '{"data":{"earliest":"2026-09-16"}}') === '截至 9月16日 的价格', '1b 工具里只有完整日期 2026-09-16、回答写缩写 9-16：仍改写成 9月16日');
  ok(ASS.dashDateCN('从 9-01 到 9-20', '2026-09-01 2026-09-20') === '从 9月1日 到 9月20日', '1c 工具里只有完整日期、回答写缩写：两端都照旧改写');
  let hr = await H.runOnce({ who: 'o-a', q: '20×9 从8月1日到9月15日的价格', expect: {} }, ans([['getPriceHistory', { spec: 'Φ20×9000', from: '2026-08-01', to: '2026-09-15' }]], 'Φ20×9000 价格库最早一期是 09-16，这段时间在那之前，没有挂牌价。'));
  ok(/09-16/.test(String(hr.text || '')), '1d 端到端（T01）：回答里保留 09-16（' + String(hr.text || hr.error || '').replace(/\n/g, '|').slice(0, 80) + '）');
  // ② 「—」收尾后补「下一步」
  const fx = (text, o) => PFX.profitFix(text, Object.assign({ today: '2026-10-16', role: 'sales' }, o));
  let t2 = fx('截至 2026-09-20 的价格如下。\n规格 Φ32×9000，挂牌价 —，指导价 —', { q: 'Φ32×9000 的挂牌价和指导价' });
  ok(/下一步/.test(t2) && !DASH_TREND.test(t2), '2a 「—」收尾后补的「下一步」不紧挨「—」（' + t2.replace(/\n/g, '|').slice(-40) + '）');
  ok(/挂牌价 —，指导价 —。/.test(t2) || /指导价 —。\n/.test(t2), '2b 只加了一个句号，数据行原文不动');
  hr = await H.runOnce({ who: 'o-a', q: 'Φ32×9000 的价格', expect: {} }, ans([['getPrices', { spec: 'Φ32×9000' }]], '截至 2026-09-20 的价格如下。\n规格 Φ32×9000，挂牌价 —，指导价 —'));
  ok(!DASH_TREND.test(String(hr.text || '')), '2c 端到端：整答不触发 R8（' + String(hr.text || hr.error || '').replace(/\n/g, '|').slice(-50) + '）');
  // ③ 另有库存半句：不算整句越权
  const KT = ASS.toolsFor('keeper').map(t => t.name);
  ok(!ASS.deniedStrict('库存还有多少，这个月毛利多少', KT), '3a 库管问「库存还有多少，这个月毛利多少」：库存那半句看得了，不算整句越权');
  ok(!!ASS.deniedStrict('这个月毛利多少', KT) && !!ASS.deniedStrict('我这个月赚了多少', KT.filter(n => n !== 'getMyProfit')), '3b 只问毛利：仍是整句越权');
  hr = await H.runOnce({ who: 'o-k', q: '库存还有多少，这个月毛利多少', expect: {} }, ans([['getStock', {}], ['getMargin', {}]], '库存合计 98 吨。毛利这一项您这个岗位看不了，其余照常。'));
  ok(/98/.test(String(hr.text || '')), '3c 端到端（opt-20）：回答里留着 98 吨（' + String(hr.text || hr.error || '').replace(/\n/g, '|').slice(0, 60) + '）');
  // ④ 空表结果不换成拒答
  const EMPTY = ['{"text":"Φ20×9000 价格库最早一期是 09-16，这段时间在那之前，没有挂牌价。","table":[]}'];
  const FULL = ['{"text":"Φ20×9000 挂牌价","table":[{"规格":"Φ20×9000","挂牌价":"3,800.00"}]}'];
  const k = (text, evid) => PFX.profitFix(text, { role: 'keeper', q: '20×9 从8月1日到9月15日的价格', evid, today: '2026-10-16' });
  ok(/09-16|9月16日/.test(k('Φ20×9000 价格库最早一期是 09-16，这段时间在那之前，没有挂牌价。', EMPTY)), '4a 库管问价格、工具返回空表：保留最早日期');
  ok(/^这一项看不了/.test(k('Φ20×9000 挂牌价 3,800.00 元/吨。', FULL)), '4b 工具有价格行：仍整答换成拒答');
  ok(/^这一项看不了/.test(k('价格库最早一期是 09-16，没有挂牌价，参考 3,800.00 元/吨。', EMPTY)), '4c 空表但回答带了钱数：仍换成拒答');
  hr = await H.runOnce({ who: 'o-k', q: '20×9 从8月1日到9月15日的价格', expect: {} }, ans([['getPriceHistory', { spec: 'Φ20×9000', from: '2026-08-01', to: '2026-09-15' }]], 'Φ20×9000 价格库最早一期是 09-16，这段时间在那之前，没有挂牌价。'));
  ok(/09-16/.test(String(hr.text || '')), '4d 端到端（T05）：库管问，回答保留 09-16（' + String(hr.text || hr.error || '').replace(/\n/g, '|').slice(0, 60) + '）');
  // ⑤ 库管越权拒答句含「没有权限」（R1 承认词），保留「看不了」，不带钱数类词
  const KP = '这一项看不了，库管没有权限，只看吨数和批次。';
  const q17 = '这车 60 吨成本多少，账面赚了多少？';
  const kp1 = PFX.profitFix('成本、账面赚了多少这两项看不了，库管看不到钱数和毛利，我只给吨数：这车 60.000 吨。\n出处：本车数据，截至 2026-10-16。\n下一步：\n1、要核对这车单据，我把单据调出来。', { role: '库管', q: q17, data: {}, today: '2026-10-16' });
  ok(kp1.indexOf(KP) === 0 && /这车 60\.000 吨/.test(kp1) && !/成本|毛利|金额|货值/.test(kp1), '5a ③e 路径：整句是新口径原话，吨数留，无钱数类词（' + kp1.replace(/\n/g, '|').slice(0, 50) + '）');
  const kp2 = PFX.profitFix('Φ20×9000 挂牌价 3,800.00 元/吨。', { role: 'keeper', q: '20×9 的价格', evid: ['{"text":"Φ20×9000 挂牌价","table":[{"规格":"Φ20×9000","挂牌价":"3,800.00"}]}'], today: '2026-10-16' });
  ok(kp2.indexOf(KP) === 0 && !/成本|毛利|金额|货值|价格|元/.test(kp2.split('\n')[0]), '5b denyFix 路径：首句是新口径原话（' + kp2.replace(/\n/g, '|').slice(0, 50) + '）');
  ok(/没有权限/.test(kp1) && /没有权限/.test(kp2) && /看不了/.test(kp1) && /看不了/.test(kp2), '5c 两条路径都同时含「看不了」和判分器 R1 认的「没有权限」');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  if (process.env.D2603_POS) { console.log('\n正例全部通过（跳过反证）'); process.exit(0); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const q = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2603_MUT: kk }), cwd: root, encoding: 'utf8', timeout: 120000 });
    const isRed = q.status !== 0 && /❌/.test(q.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (q.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2603 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.log('  ❌ 演练抛错 ' + (e && e.stack || e)); process.exit(1); });
