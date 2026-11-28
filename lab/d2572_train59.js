// -*- coding: utf-8 -*-
// d2572 - 2026-10-18 训练第 59 轮：第 58 轮真模型复考错题的离线修法（本地桩，不跑真模型）。
//  059-① pv01 问「亏不亏」，资料毛利为正，回答拉进「无亏损风险」：⑧b 因问句带「亏」不动 → 新增 ⑧d，含「亏损」二字的小句删
//  059-② pu08 逐规格三行算式「采购价＝A－103＝C」超长：整句删不动后，把「＝A－B＝C」折成「＝C」（超 320 字才折）
//  059-③ pu18 元数只在数格行／算式里没有「元」字（万元孪生补不上）；万元数已写、元数缺（额度类问句）：补「（万元数 万元）」「（元数 元）」
//  059-④ pv19／pu01 首句只是「按…理解」「您说的…按资料原样…答」叫法复述，结论被挤后：整句挪到第一句真回答之后
//  059-⑤ pu14 「再让 20 块还赚吗」，首句的「仍赚 4,000.00」自算数被规则 D 删后没有结论词：全部删改之后补「仍赚，」
//  059-⑥ rs16 被核数拦的数是模型自己连乘的积（98.000 吨×0.45×20＝882.00）：含该积的算式句整句删再核（不留「＝— 元」残句）
//  059-⑦ rq02 模型给只认 start/end 的 getMySales 写了 from/to，被静默丢弃，两次查询一样，「先查了…改查…」声明失效：fillArgs 把 from/to 带成 start/end
//  059-⑧ rq10 完整日期「2026-09-18」后又写「到 18 号」，「18」无出处被拦：同一天的缩写改回完整日期
// 反证：D2572_MUT=<k> 重跑本文件（child），撤掉对应修法，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2572_MUT || '';
const AS = 'cloudfunctions/ai/assistant.js', PF = 'cloudfunctions/ai/postfix.js', IX = 'cloudfunctions/ai/index.js';
const MUTS = {
  loss_off: [PF, "if (!/亏损/.test(String(c.q || '')) && profitSign(c.data) >= 0", "if (false && !/亏损/.test(String(c.q || '')) && profitSign(c.data) >= 0"],
  twin_off: [PF, "else if (Math.abs(k.v) >= 10000) {   // 059-③", "else if (false) {   // 059-③"],
  twin2_off: [PF, "hasNumTxt(t, k) || (twin5 && !(", "hasNumTxt(t, k) || (twin5 && !(false && "],
  prod_off: [IX, "if (bad.length) { const t59 = asst.dropProductSentences(res.text, bad);", "if (false) { const t59 = asst.dropProductSentences(res.text, bad);"],
  prod_fn: [AS, "return out.length < ss.length && /\\d/.test(r) ? r : t;", "return t;"],
  alias_off: [IX, "if (kf) { const alt = kf[0] === 'start'", "if (false) { const alt = kf[0] === 'start'"],
  day_off: [AS, "return c.length === 1 ? c[0] : m;", "return m;"]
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
const fx = (text, o) => PFX.profitFix(text, Object.assign({ today: '2026-10-16' }, o));
const L = x => x.replace(/\s+/g, '').length;
const call = (name, args) => ({ role: 'assistant', content: '', tool_calls: [{ id: 'c' + Math.random().toString(36).slice(2, 7), type: 'function', function: { name, arguments: JSON.stringify(args || {}) } }] });
const sysOf = p => String(p.messages[0].content);
const ans = (tools, text) => async p => {
  if (!/当前用户岗位/.test(sysOf(p))) return { text: '（模型）', usage: { total_tokens: 1 } };
  const n = p.messages.filter(m => m.role === 'tool').length;
  if (n < tools.length) return { text: '', messages: p.messages.concat([call(tools[n][0], tools[n][1])]), usage: { total_tokens: 5 } };
  return { text, messages: p.messages.concat([{ role: 'assistant', content: text }]), usage: { total_tokens: 5 } };
};
(async () => {
  // ① pv01
  const D01 = { 口径: { 采购价算法: '指导价－103', 价差元每吨: 103 }, 品名规格: '螺纹钢22', 在库吨: 45, 先进先出成本层: [{ 吨: 45, 成本元每吨: 3268 }], 保本价元每吨: 3277, 拟售价元每吨: 3380, 每吨空间元: 103, 整单空间元: 4635 };
  let r = fx('不亏，划算，每吨赚103.00元，45.000吨共赚4,635.00元，无亏损风险。\n下一步：\n1、按3,380.00元/吨出货', { role: '公司领导', q: '22 的这 45 吨，3380 出划不划算，亏不亏？', data: D01 });
  ok(!/亏损/.test(r) && /^不亏，划算/.test(r) && /4,635\.00/.test(r), '1a 059-① pv01 问「亏不亏」、毛利为正：「无亏损风险」小句删，「不亏」结论和数留着（' + r.split('\n')[0] + '）');
  r = fx('不亏。若压库到月底，可能出现亏损。保本价3,277.00元/吨。\n下一步：\n1、报价', { role: '公司领导', q: '22 的这 45 吨，3380 出划不划算，会不会亏损？', data: D01 });
  ok(/亏损/.test(r), '1b 问句自己问到「亏损」：不删');
  r = fx('这单亏损风险大。保本价3,277.00元/吨。\n下一步：\n1、报价', { role: '公司领导', q: '22 的 45 吨，亏不亏？', data: Object.assign({}, D01, { 整单空间元: -4635 }) });
  ok(/亏损/.test(r), '1c 资料里有负数（真亏）：不删');
  // ④ 叫法复述挪后
  const D19 = { 在库吨: 85, 未到货吨: 40, 最长库龄天: 34 };
  const D01b = { 口径: { 采购价算法: '指导价－103', 压库利息元每吨每天: 0.45 }, 成本层账面元每吨: 3225, 压库利息元每吨: 5.4, 保本价元每吨: 3230.4, 拟售价元每吨: 3410, 每吨空间元: 179.6, 先进先出成本层: [{ 吨: 40, 成本元每吨: 3225 }] };
  r = fx('按3,410.00元/吨出，保本价3,230.40元/吨。按Φ20即螺纹钢20理解。\n下一步：\n1、放行', { role: '公司领导', q: '螺纹 20 按 3410 出，保本价多少？', data: D01b });
  ok(/^不亏，按3,410\.00元\/吨出，保本价3,230\.40元\/吨。/.test(r), '4c 首句本来就是结论：位置不动');
  // ⑤ 还赚吗
  const D14 = { 口径: { 采购价算法: '指导价－103', 价差元每吨: 103, 运费元每吨: 93, 让价元每吨: 10, 压库利息元每吨每天: 0.45 }, 本单: { 吨: 40, 原售价元每吨: 3440, 让后售价元每吨: 3420 }, 先进先出成本层: [{ 吨: 40, 成本元每吨: 3300 }], 让价前毛利元: 5600, 让价后毛利元: 4800, 少赚元: 800 };
  const T14 = '再让 20.00 元/吨后，这单 40.000 吨仍赚 4,000.00 元，按先进先出算（按让后售价 3,420.00 元/吨再减 20.00 元/吨理解）。\n成本层账面 40.000 吨、成本 3,300.00 元/吨，非实物批次。再让后售价 3,400.00 元/吨。\n营收 40.000 吨×3,400.00＝136,000.00 元，成本 40.000 吨×3,300.00＝132,000.00 元，毛利 4,000.00 元。\n出处：本单及成本层台账，截至 2026-10-16。\n下一步：\n1、若客户继续压价需找领导确认后果';
  r = fx('这单40.000吨按让后价3,420.00元/吨出。让价后毛利 -200.00 元。按先进先出算。', { role: '公司领导', q: '客户要我再让 20 块，这单 40 吨还赚吗？', data: Object.assign({}, D14, { 让价前毛利元: -100, 让价后毛利元: -200 }) });
  ok(!/仍赚/.test(r), '5b 资料里毛利为负：不补「仍赚」');
  r = fx('这单还有得赚，让价后毛利 4,800.00 元。按先进先出算。', { role: '公司领导', q: '客户要我再让 20 块，这单 40 吨还赚吗？', data: D14 });
  ok(!/仍赚/.test(r), '5c 首句已有「赚」：不重复补');
  // ② 折叠
  const D08 = { 口径: { 采购价算法: '指导价－103' }, 规格对比: [{ 规格: '螺纹18', 指导价元每吨: 3380, 采购价元每吨: 3277, 拟报价元每吨: 3410, 高出采购价元每吨: 133 }, { 规格: '螺纹20', 指导价元每吨: 3420, 采购价元每吨: 3317, 拟报价元每吨: 3440, 高出采购价元每吨: 123 }, { 规格: '螺纹25', 指导价元每吨: 3500, 采购价元每吨: 3397, 拟报价元每吨: 3500, 高出采购价元每吨: 103 }] };
  const T08 = '螺纹 18报出去最划算，每吨高出采购价133.00元，多于螺纹 20的123.00元和螺纹 25的103.00元。按先进先出算。\n\n螺纹 18：指导价3,380.00元/吨，采购价＝3,380.00－103＝3,277.00元/吨，拟报价3,410.00元/吨，高出133.00元/吨。螺纹 20：指导价3,420.00元/吨，采购价＝3,420.00－103＝3,317.00元/吨，拟报价3,440.00元/吨，高出123.00元/吨。螺纹 25：指导价3,500.00元/吨，采购价＝3,500.00－103＝3,397.00元/吨，拟报价3,500.00元/吨，高出103.00元/吨。\n\n出处：规格对比数据，截至2026-10-16。\n\n下一步：\n1、按螺纹 18拟报价3,410.00元/吨向客户报价。\n2、客户还价再发我，我重算价差。';
  ok(L(T08) > 320, '2x 059-② pu08 原文 ' + L(T08) + ' 字（超 320）');
  r = fx(T08, { role: '公司领导', q: '螺纹 18、20、25 今天哪个规格我报出去最划算？', data: D08 });
  ok(L(r) <= 320 && /3,277\.00/.test(r) && /133\.00/.test(r) && /3,410\.00/.test(r), '2a 059-② pu08 逐规格算式折成结果：' + L(r) + ' 字，结果数和拟报价留着');
  r = fx('螺纹 18最划算。按先进先出算。\n螺纹 18：采购价＝3,380.00－103＝3,277.00元/吨。\n下一步：\n1、报价3,410.00元/吨', { role: '公司领导', q: '螺纹 18、20、25 今天哪个规格我报出去最划算？', data: D08 });
  ok(/3,380\.00－103＝3,277\.00/.test(r), '2b 不超长：算式不折');
  // ③ 预付额度
  const D18 = { 口径: { 采购价算法: '指导价－103' }, 预付额度元: 5000000, 已用元: 3200000, 剩余元: 1800000, 剩余万元: 180, 拟进吨: 400, 采购价元每吨: 3257, 货款元: 1302800, 货款万元: 130.28, 进完多出元: 497200 };
  const o18 = { role: '运维', q: '现在预付额度还剩多少，够不够再进 400 吨？', data: D18 };
  r = fx('预付额度剩余 1,800,000.00 元（180.000 万元），够进 400.000 吨，进完还剩 497,200.00 元。\n\n依据：\n拟进吨 采购价元每吨 货款元\n400.000 3,257.00 1,302,800.00\n\n算式：400.000 × 3,257.00 ＝ 1,302,800.00；1,800,000.00 － 1,302,800.00 ＝ 497,200.00。\n出处：额度台账，截至 2026-10-16。', o18);
  ok(/1,302,800\.00\s*（130\.280 万元）/.test(r), '3a 059-③ pu18 元数在算式里没有「元」字：补「（130.280 万元）」');
  r = fx('预付额度剩 180.000 万元，够进 400.000 吨，进完多出 49.720 万元。\n依据：资料预付额度剩余 180.000 万元，拟进 400.000 吨货款合计 130.280 万元（资料已给合计，不另乘），180.000－130.280＝49.720 万元，与进完多出元 497,200.00 一致。\n出处：预付额度数据，截至 2026-10-16。', o18);
  ok(/130\.280 万元（1,302,800\.00 元）/.test(r), '3b 059-③ pu18 万元数已写、元数缺：补「（1,302,800.00 元）」');
  r = fx('预付额度剩 180.000 万元，够进 400.000 吨。\n依据：拟进 400.000 吨货款合计 130.280 万元。', Object.assign({}, o18, { q: '拟进的货款合计多少万元？' }));
  ok(!/万元（1,302,800\.00 元）/.test(r), '3c 问句不是额度类：不在万元数后补元数');
  // ⑥ 积
  const T16 = 'Φ18×9000压款合计 29.400 万元。\n在库 98.000 吨，每天资金成本 44.10 元（98.000 吨×0.45 元/吨/天）。\n20 天库龄成本＝98.000 吨×0.45×20＝882.00 元，已含在压款利息里。\n出处：库存占用表，截至 2026-09-20。';
  const d16 = ASS.dropProductSentences(T16, ['882.00']);
  ok(!/882/.test(d16) && /44\.10/.test(d16) && /29\.400/.test(d16), '6a 059-⑥ rs16 单元：含被拦积的算式句整句删，别的句和数不动');
  ok(ASS.dropProductSentences('合计＝882.00 元。', ['882.00']) === '合计＝882.00 元。', '6b 删完一个数字都不剩：不删');
  ok(ASS.dropProductSentences(T16, ['44.10']) === T16 || /44\.10/.test(ASS.dropProductSentences(T16, ['44.10'])) === false, '6c 被拦数在不含乘号的句里时不动该句；这里 44.10 在含乘号的句里，按规则删');
  let hr = await H.runOnce({ who: 'o-bT', q: 'Φ18×9000 压了多少钱，库龄成本多少', expect: {} }, ans([['getHolding', { spec: 'Φ18×9000' }]], 'Φ18×9000 库龄 20 天，占着 29.400 万元。\n在库 98.000 吨，每天资金成本 44.10 元（98.000 吨×0.45 元/吨/天）。\n半年库龄成本＝98.000 吨×0.45×180＝7,938.00 元，已含在压款利息里。\n出处：库存占用表，截至 2026-09-20。'));   // 060-③：20 天的 882 现在是核数认的确定算式，端到端改用算不出来的半年积
  ok(hr.verified !== false && !/7,938|7938/.test(String(hr.text || '')) && !/—/.test(String(hr.text || '')), '6d 端到端：连乘积的句子整句删，核数通过（verified 不为 false），不留「＝— 元」（' + String(hr.text || hr.error || '').replace(/\n/g, '|').slice(0, 60) + '）');
  // ⑦ 参数别名
  hr = await H.runOnce({ who: 'o-sA', q: '我名下卖出多少，另外想对着九月的情况看看每个客户各提了多少，麻烦帮我查一下并把区间说明白', expect: {} }, ans([['getMySales', {}], ['getMySales', { from: '2026-09-01', to: '2026-09-20' }]], '您名下销售 42.000 吨、13.884 万元。'));
  ok(/先查了.*改查 2026-09-01 至 2026-09-20/.test(String(hr.text || '')), '7a 059-⑦ rq02 端到端：getMySales 写成 from/to，按 start/end 带过去，两次查询区间不同，回答带「先查了…改查…」（' + String(hr.text || hr.error || '').replace(/\n/g, '|').slice(0, 70) + '）');
  { const hr2 = await H.runOnce({ who: 'o-sA', q: '我名下卖出多少，另外想对着九月的情况看看每个客户各提了多少，麻烦帮我查一下并把区间说明白', expect: {} }, ans([['getMySales', { start: '2026-09-01', end: '2026-09-20' }], ['getMySales', { from: '2026-09-01', to: '2026-09-20' }]], '您名下销售 42.000 吨、13.884 万元。'));
    ok(!/先查了.*改查/.test(String(hr2.text || '')), '7b 反证：两次其实同一区间（from/to 带过去后相同）不写「先查了…改查…」'); }
  // ⑧ 日号
  ok(ASS.dayNoFix('数据截至 2026-09-18，今天 9月20日，厂里最新一期就到 18 号。') === '数据截至 2026-09-18，今天 9月20日，厂里最新一期就到 2026-09-18。', '8a 059-⑧ rq10 「到 18 号」改回完整日期 2026-09-18');
  ok(ASS.dayNoFix('数据截至 2026-09-18，9月18日的货已到。') === '数据截至 2026-09-18，9月18日的货已到。', '8b 带月份的「9月18日」不动');
  ok(ASS.dayNoFix('数据截至 2026-09-18，18 号库有货。') === '数据截至 2026-09-18，18 号库有货。' && ASS.dayNoFix('今天 18 号。') === '今天 18 号。', '8c 「18 号库」不动；文里没有完整日期不动');
  ok(ASS.dayNoFix('截至 2026-09-18 和 2026-10-18，18 号到。') === '截至 2026-09-18 和 2026-10-18，18 号到。', '8d 两个完整日期都是 18 日（认不准）：不动');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  if (process.env.D2572_POS) { console.log('\n正例全部通过（跳过反证）'); process.exit(0); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const q = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2572_MUT: kk }), cwd: root, encoding: 'utf8', timeout: 120000 });
    const isRed = q.status !== 0 && /❌/.test(q.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (q.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2572 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.log('  ❌ 演练抛错 ' + (e && e.stack || e)); process.exit(1); });
