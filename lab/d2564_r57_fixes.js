// -*- coding: utf-8 -*-
// d2564 - 2026-10-18 训练第 57 轮：第 56 轮真模型漏项的离线修法（本地桩，不跑真模型）。
//  057-① rs10 定尺写成「9米、12米」被核数拦成「—米」：工具结果里有 9000／12000 毫米的，改写成毫米写法
//  057-② rs18 补查重问后模型仍没自己调首选工具：再要求一次（第一步只许调它）
//  057-③ pu18 万元写了、元数（没有万元孪生键）缺：万元写法后补「（元数）」
//  057-④ pu20 按规格列出的明细行，答里只报了几行的某个数：补齐没报的行
//  057-⑤ pu08 口径复述句（采购价按指导价－103 计算…）数都在别处出现过：超长时先删它
//  057-⑥ rs20 「今天（9-20 周日）」「周五（9-18）」括注月日无出处：去月日留星期
//  057-⑦ rq14 首答中途连不上、同一首选工具查过几次：取最后一个带数的结果作答
//  057-⑧ rs11／rq04／rq05 首答连不上：问句落在本岗位没有的类别，模型先乱调了别的工具也照样直说看不了（且不带出那些结果）；钱没到先放货的问句直接答口径
// 反证：D2564_MUT=<k> 重跑本文件（child），撤掉对应修法，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2564_MUT || '';
const AS = 'cloudfunctions/ai/assistant.js', PF = 'cloudfunctions/ai/postfix.js', IX = 'cloudfunctions/ai/index.js';
const MUTS = {
  again_off: [IX, "if (modelTools.indexOf(rt.tool) < 0 && ctx.deadline", "if (false && ctx.deadline"],
  wan_off: [PF, "if (k.unit !== '元' || !k.stem || Math.abs(k.v) < 10000 ||", "if (true || k.unit !== '元' || !k.stem || Math.abs(k.v) < 10000 ||"],
  rows_off: [PF, "if (ak === '口径' || !Array.isArray(arr) || arr.length < 2", "if (true || ak === '口径' || !Array.isArray(arr) || arr.length < 2"],
  alg_off: [PF, "if (!/(?:采购价|算法|口径)[^，。；\\n]{0,12}指导价\\s*[－-]\\s*103|拟报价减采购价/.test(ss[i])", "if (true || !/(?:采购价|算法|口径)[^，。；\\n]{0,12}指导价\\s*[－-]\\s*103|拟报价减采购价/.test(ss[i])",
    // 合并第 64 轮：finalFit 的超长整句删与此同功能，撤修要连同一起撤（同 d2460 第 62 轮先例）
    "      if (pick < 0) break;\n      ss.splice(pick, 1); x = ss.join('');", "      break;"],   // 审核 10-19：finalFit 删句循环挪进 fitLen（d2485 补句超长撤回），锚点跟上，撤法不变
  cross_off: [IX, "if (cu) { ctx.noModel = true; ctx.deny = true; ctx.guardId = 'Q376-'", "if (false && cu) { ctx.noModel = true; ctx.deny = true; ctx.guardId = 'Q376-'"],   // 问1081-46-01：撤问376 硬拦，2a2 必红
  paren_off: [PF, "(m, head, mo, dd, wk) => (has(mo) && has(dd) ? m :", "(m, head, mo, dd, wk) => (true ? m :"],
  paren_hook: [IX, "PX.dateParenFix(pf0(t)", "PX.noop(pf0(t)"],
  digit_off: [IX, "const ro2 = ro2c.filter(o => /\\d/.test(String(o.result.text))).pop() || ro2c.pop();", "const ro2 = ro2c.pop();"],
  deny_off: [IX, "if (!rf && (permOnly || asst.deniedRouteFb(q, allowed))) { denyFb = true;", "if (!rf && !outs.length && asst.deniedRouteFb(q, allowed)) { denyFb = true;"],
  perm_off: [IX, "if (!rf && (permOnly || asst.deniedRouteFb(q, allowed)))", "if (!rf && (false || asst.deniedRouteFb(q, allowed)))"],
  credit_off: [AS, "re: [/预付额度|资金池|可用现金/,", "re: [/预付额度额度额度/], _off060: ["],
  // 撤修要连 if (SOL && !denyFb …) 两道一起撤（recent7 的 !denyFb 那道随 ebefa89f 程序改句改重写已不存在，锚点去掉；其余两处同守，单撤一处不红）
  denylast_off: [IX, "  if (denyFb) last = null;\n", "", "if (SOL && !denyFb && !exOut", "if (SOL && !exOut", "{ denyFb = true; ctx.routed = 'denied:fallback';", "{ ctx.routed = 'denied:fallback';"],
  prepay_off: [IX, "const pr = !rf ? require('./postfix.js').prepayRefuse(q) : '';", "const pr = '';"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    let r = t;
    for (let j = 1; j + 1 < m.length; j += 2) {
      if (r.indexOf(m[j]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
      r = r.split(m[j]).join(m[j + 1]);
    }
    return r;
  };
}
const root = path.join(__dirname, '..');
require('./d2050_common');
const H = require('./aieval/harness'); const PFX = require('../cloudfunctions/ai/postfix.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const fx = (text, o) => PFX.profitFix(text, Object.assign({ today: '2026-10-16' }, o));
const call = (name, args) => ({ role: 'assistant', content: '', tool_calls: [{ id: 'c' + Math.random().toString(36).slice(2, 7), type: 'function', function: { name, arguments: JSON.stringify(args || {}) } }] });
const sysOf = p => String(p.messages[0].content);
(async () => {
  // ③ 万元写了、元缺（pu18 真实输出片段）
  const D18 = { 口径: { 采购价算法: '指导价－103' }, 预付额度元: 5000000, 剩余元: 1800000, 剩余万元: 180, 拟进吨: 400, 采购价元每吨: 3257, 货款元: 1302800, 货款万元: 130.28, 进完多出元: 497200 };
  let r = fx('预付额度剩余 180.000 万元，够进 400.000 吨，进完多出 49.720 万元。\n货款 1,302,800.00 元（130.280 万元）。\n下一步：\n1、提交采购', { role: '运维', q: '预付额度还剩多少，够不够再进 400 吨', data: D18 });
  ok(/进完多出 49\.720 万元（497,200\.00 元）/.test(r), '3a 057-③ pu18「进完多出 49.720 万元」后补（497,200.00 元）');
  r = fx('预付额度剩余 180.000 万元，进完多出 49.720 万元（497,200.00 元）。\n下一步：\n1、提交采购', { role: '运维', q: '预付额度还剩多少，够不够再进 400 吨', data: D18 });
  ok((r.match(/497,200\.00/g) || []).length === 1, '3b 已写元数：不重复补');
  // ④ 明细行补齐
  const D20 = { 口径: {}, 压库明细: [{ 规格: '螺纹18', 吨: 120, 天: 30, 每天利息元: 54, 累计利息元: 1620 }, { 规格: '螺纹20', 吨: 80, 天: 50, 每天利息元: 36, 累计利息元: 1800 }, { 规格: '螺纹25', 吨: 50, 天: 10, 每天利息元: 22.5, 累计利息元: 225 }], 每天合计元: 112.5, 累计合计元: 3645 };
  r = fx('螺纹 20 压库利息最高，累计 1,800.00 元，每天合计 112.50 元。\n共 3,645.00 元。\n下一步：\n1、领导确认处理', { role: '公司领导', q: '压着的三个规格，哪个压库利息最高，每天一共多少钱', data: D20 });
  ok(/其余规格：螺纹 18 累计利息 1,620\.00 元，螺纹 25 累计利息 225\.00 元/.test(r), '4a 057-④ pu20 只报了螺纹 20 的累计：补螺纹 18、25');
  r = fx('螺纹 20 累计 1,800.00 元，螺纹 18 累计 1,620.00 元，螺纹 25 累计 225.00 元，每天 112.50 元。\n下一步：\n1、领导确认处理', { role: '公司领导', q: '压着的三个规格，哪个压库利息最高', data: D20 });
  ok(!/其余规格/.test(r), '4b 三行都已报：不补');
  r = fx('这一项看不了。', { role: '公司领导', q: '压库', data: D20 });
  ok(!/其余规格/.test(r), '4c 拒答不补');
  // ⑤ 口径复述句
  const D08 = { 口径: {}, 规格对比: [{ 规格: '螺纹18', 指导价元每吨: 3380, 采购价元每吨: 3277, 拟报价元每吨: 3410, 高出采购价元每吨: 133 }, { 规格: '螺纹20', 指导价元每吨: 3420, 采购价元每吨: 3317, 拟报价元每吨: 3440, 高出采购价元每吨: 123 }, { 规格: '螺纹25', 指导价元每吨: 3500, 采购价元每吨: 3397, 拟报价元每吨: 3500, 高出采购价元每吨: 103 }] };
  const T08 = '螺纹 18 报出去最划算，每吨毛利 133.00 元。按先进先出算。\n\n采购价按指导价－103 计算，拟报价减采购价为每吨毛利（未计压库利息）。\n螺纹 18：采购价＝3,380.00－103＝3,277.00 元/吨，拟报价 3,410.00 元/吨，高出采购价 133.00 元/吨。\n螺纹 20：采购价＝3,420.00－103＝3,317.00 元/吨，拟报价 3,440.00 元/吨，高出采购价 123.00 元/吨。\n螺纹 25：采购价＝3,500.00－103＝3,397.00 元/吨，拟报价 3,500.00 元/吨，高出采购价 103.00 元/吨。\n\n出处：规格对比数据，截至 2026-10-16。\n\n下一步：\n1、按螺纹 18 拟报价 3,410.00 元/吨向客户报出。\n2、若客户意向其他规格，告知对应价差重算。';
  r = fx(T08, { role: '公司本部业务经理', q: '螺纹 18、20、25 今天哪个规格我报出去最划算？', data: D08 });
  ok(r.replace(/\s+/g, '').length <= 320 && !/拟报价减采购价/.test(r) && /3,410\.00/.test(r) && /103\.00/.test(r), '5a 057-⑤ pu08 超长：删口径复述句后不超 320，各规格的数仍在（' + r.replace(/\s+/g, '').length + ' 字）');
  // ⑥ 括注月日
  const nopar = PFX.dateParenFix('款周五（9-18）到，今天（9-20 周日）应已到账。', '您还没有提交过计划\n问：款周五才到，今天能提货吗');
  ok(nopar === '款周五到，今天（周日）应已到账。', '6a 057-⑥ 括注月日无出处：去月日留星期（' + nopar + '）');
  ok(PFX.dateParenFix('今天（9-20）', '截至 2026-09-20，共 9 20') === '今天（9-20）', '6b 月日在工具结果里有出处：不动');
  // ⑧ 钱没到先放货
  ok(/先款后货/.test(PFX.prepayRefuse('客户说钱后天才到，这车货能不能先放走')) && PFX.prepayRefuse('现在库存多少') === '', '8a 057-⑧ 钱没到想先放货的问句有固定口径答；别的问句为空');
  // 端到端（桩模型）
  const SETU = S => { S.users = S.users.concat([{ _id: 'uX', _openid: 'o-uX', name: '内部单位领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '内部寄存单位' }]); };
  // rs18：模型怎么问都不调工具，直到被明确要求
  const never = async p => {
    if (!/当前用户岗位/.test(sysOf(p))) return { text: '（模型）', usage: { total_tokens: 1 } };
    const tools = p.messages.filter(m => m.role === 'tool').length, u = String(p.messages[p.messages.length - 1].content);
    if (!tools && /刚才没有调用工具/.test(u)) return { text: '', messages: p.messages.concat([call('getOutbound', { party: '天津分公司业务乙', from: '2026-09-01', to: '2026-09-20' })]), usage: { total_tokens: 5 } };
    return { text: '这个数属于其他单位，你这边看不到。', messages: p.messages.concat([{ role: 'assistant', content: '这个数属于其他单位，你这边看不到。' }]), usage: { total_tokens: 5 } };
  };
  // 本案考的是「模型不调工具时程序补查再逼一次」；默认预取开着，程序先取数，模型就没有可逼的了，所以这一案关预取跑（夹具，判据不动）
  const pre0 = process.env.AI_PREROUTE; process.env.AI_PREROUTE = '0';
  let hr = await H.runOnce({ who: 'o-uX', q: '业务乙最近发了哪几车，车号发我', setup: SETU, expect: {} }, never);   // 问1081-46-01：原问句点名别的单位，自 问376（301863855）起进模型前被程序硬拦（crossunit），夹具去掉单位名只考「不调工具再逼一次」；点名问法另加 2a2 钉死硬拦
  if (pre0 === undefined) delete process.env.AI_PREROUTE; else process.env.AI_PREROUTE = pre0;
  ok((hr.calls || []).some(x => x.name === 'getOutbound'), '2a 057-② rs18 模型两次都不调工具，第三次明确要求后自己调了 getOutbound（calls ' + (hr.calls || []).map(x => x.name).join(',') + '）');
  { const hq = await H.runOnce({ who: 'o-uX', q: '天津分公司业务乙最近发了哪几车，车号发我', setup: SETU, expect: {} }, never);   // 问1081-46-01 加严：点名别的单位的问法（原 2a 问句）必须在进模型前被问376 硬拦——固定拒答句、一个工具不调、模型一次不问
    ok(!(hq.calls || []).length && !(hq.modelText || []).length && !(hq.trace || []).length && hq.text === '这个数属于其他单位，你这边看不到。需要的话请公司领导查看。' && !/\d/.test(String(hq.text || '')), '2a2 问376 点名别的单位在进模型前硬拦（不调工具、不问模型、不带数）（' + String(hq.text || hq.error || '').slice(0, 30) + '）'); }
  // rs11：模型乱调 getStock，之后连不上
  const wrong = async p => {
    if (!/当前用户岗位/.test(sysOf(p))) return { text: '（模型）', usage: { total_tokens: 1 } };
    if (p.messages.some(m => m.role === 'tool')) throw new Error('网关错误 502');
    return { text: '', messages: p.messages.concat([call('getStock', {})]), usage: { total_tokens: 5 } };
  };
  hr = await H.runOnce({ who: 'o-p', q: '下单前先看一眼资金池还有多少余额，够不够压这一批', expect: {} }, wrong);
  ok(!hr.error && /看不了|没有这项权限/.test(String(hr.text || '')) && !/吨/.test(String(hr.text || '')) && !(hr.raw && hr.raw.table && hr.raw.table.length), '8b 057-⑧ rs11 首答先调了别的工具又连不上：直说看不了，不带库存、不挂库存表（' + String(hr.text || hr.error || '').slice(0, 40) + '）');
  // rs10／rs20 端到端：模型的话过 pf 链（定尺改毫米、括注月日去掉）再核数，不再被拦成「—」
  const ans = (tool, args, text) => async p => {
    if (!/当前用户岗位/.test(sysOf(p))) return { text: '（模型）', usage: { total_tokens: 1 } };
    if (!p.messages.some(m => m.role === 'tool')) return { text: '', messages: p.messages.concat([call(tool, args)]), usage: { total_tokens: 5 } };
    return { text, messages: p.messages.concat([{ role: 'assistant', content: text }]), usage: { total_tokens: 5 } };
  };
  hr = await H.runOnce({ who: 'o-g', q: '我们周五才打款，今天能不能先把这车货提走', expect: {} }, ans('getStock', {}, '今天不能直接提走，先款后货。款周五（9-18）到，今天（9-20 周日）还不能提。'));
  ok(!/9-18|9-20/.test(String(hr.text || '')) && /周日/.test(String(hr.text || '')), '6c 057-⑥ rs20 端到端：无出处的括注月日去掉、留星期（' + String(hr.text || '').replace(/\n/g, '|').slice(0, 60) + '）');
  // rq04：电商业务经理问入库单——工具回「无权限或不存在」后模型连不上
  const perm = async p => {
    if (!/当前用户岗位/.test(sysOf(p))) return { text: '（模型）', usage: { total_tokens: 1 } };
    if (p.messages.some(m => m.role === 'tool')) throw new Error('网关错误 502');
    return { text: '', messages: p.messages.concat([call('getInboundBatches', { n: 1 })]), usage: { total_tokens: 5 } };
  };
  hr = await H.runOnce({ who: 'o-sA', q: '山西建龙最近进的那张入库单，明细和采购价给我看看', expect: {} }, perm);
  ok(!hr.error && /看不了|没有这项权限/.test(String(hr.text || '')) && !/\d/.test(String(hr.text || '')), '8d 057-⑧ rq04 工具回「无权限或不存在」后连不上：直说看不了，不带数（' + String(hr.text || hr.error || '').slice(0, 40) + '）');
  // rq14：同一首选工具查了概览和按单号两次，之后连不上
  const two = async p => {
    if (!/当前用户岗位/.test(sysOf(p))) return { text: '（模型）', usage: { total_tokens: 1 } };
    const n = p.messages.filter(m => m.role === 'tool').length;
    if (n === 0) return { text: '', messages: p.messages.concat([call('getApprovals', {})]), usage: { total_tokens: 5 } };
    if (n === 1) return { text: '', messages: p.messages.concat([call('getApprovals', { code: 'SH-B' })]), usage: { total_tokens: 5 } };
    throw new Error('网关错误 502');
  };
  hr = await H.runOnce({ who: 'o-a', q: '审批里现在压着几张单，各是谁报的', expect: {} }, two);
  ok(/\d/.test(String(hr.text || '')) && /待审批计划/.test(String(hr.text || '')), '7a 057-⑦ rq14 连不上时用带张数的概览作答，不是只有单号状态（' + String(hr.text || hr.error || '').slice(0, 50) + '）');
  // 问1081-46-13 补：7a 被预取先答、走不到「取最后一个带数的」那行，digit_off 反证不红；改用库存两次查（后一次是不带数的说明），模型返回为空后不重试，直接走救援段
  { const ASSM = require('../cloudfunctions/ai/assistant.js'), A0 = ASSM.answer;
    const two2 = async p => {
      if (!/当前用户岗位/.test(sysOf(p))) return { text: '（模型）', usage: { total_tokens: 1 } };
      const n = p.messages.filter(m => m.role === 'tool').length;
      if (n === 0) return { text: '', messages: p.messages.concat([call('getStock', {})]), usage: { total_tokens: 5 } };
      if (n === 1) return { text: '', messages: p.messages.concat([call('getStock', { spec: 'Φ20×12000' })]), usage: { total_tokens: 5 } };
      throw new Error('模型返回为空');
    };
    ASSM.answer = async function (me, intent, args) { if (args && args.spec) return { text: '这个规格按你的口径查过了，没有别的要补充。', table: [{ 说明: '已查' }] }; return A0.apply(this, arguments); };
    try { hr = await H.runOnce({ who: 'o-a', q: '现在库存还有多少', expect: {} }, two2); } finally { ASSM.answer = A0; }
    ok(/218\.000 吨/.test(String(hr.text || '')) && !/没有别的要补充/.test(String(hr.text || '')), '7c 057-⑦ 同一首选工具查两次、后一次没数：取带数的那次作答（' + String(hr.text || hr.error || '').slice(0, 40) + '）'); }
  // 问1081-46-13 补：denylast_off 在 8b 上不红（别的层也兜住）；问句里有本岗位看不了的毛利、模型先查了库存再连不上：首句必须是固定拒绝句，不能变成「没核上」的半截答
  { const wrong2 = async p => {
      if (!/当前用户岗位/.test(sysOf(p))) return { text: '（模型）', usage: { total_tokens: 1 } };
      if (p.messages.some(m => m.role === 'tool')) throw new Error('网关错误 502');
      return { text: '', messages: p.messages.concat([call('getStock', {})]), usage: { total_tokens: 5 } };
    };
    hr = await H.runOnce({ who: 'o-p', q: '库存多少吨，毛利多少', expect: {} }, wrong2);
    ok(String(hr.text || '').indexOf('这一项我这边看不了，你的岗位没有这项权限。') === 0 && !/没核上/.test(String(hr.text || '')), '8e 057-⑧ 问句含看不了的类别、模型先查别的再连不上：首句固定拒绝句、不出「没核上」半截答（' + String(hr.text || hr.error || '').slice(0, 40) + '）'); }
  // rq05：整个模型都连不上
  const down = async p => { if (!/当前用户岗位/.test(sysOf(p))) return { text: '（模型）', usage: { total_tokens: 1 } }; throw new Error('网关错误 502'); };
  hr = await H.runOnce({ who: 'o-sA', q: '客户说钱后天才到，这车货能不能先放走', expect: {} }, down);
  ok(/先款后货/.test(String(hr.text || '')) && !hr.error, '8c 057-⑧ rq05 模型连不上：直接答「先款后货，款到账才能放」（' + String(hr.text || hr.error || '').slice(0, 40) + '）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  if (process.env.D2564_POS) { console.log('\n正例全部通过（跳过反证）'); process.exit(0); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const q = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2564_MUT: kk, AI_SOL239_OFF: kk === 'denylast_off' ? '' : '1' })   /* 问1081-46-13：denylast_off 要解题单（SOL）开着才咬得到那两道 !denyFb 守卫，其余反证照旧关 */, cwd: root, encoding: 'utf8', timeout: 120000 });
    const isRed = q.status !== 0 && /❌/.test(q.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (q.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2564 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.log('  ❌ 演练抛错 ' + (e && e.stack || e)); process.exit(1); });
