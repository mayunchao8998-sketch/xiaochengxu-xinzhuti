// -*- coding: utf-8 -*-
// d2483 · 2026-10-18 训练第 49 轮：第 48 轮真模型两遍都错的 5 题的程序侧修法（本地桩，不跑真模型）
//  pu12 物采问预付额度被拒，同一答还报「货款 650,000.00 元」：线上物采没有额度工具、拿不到本批货款钱数（tools2 无此项），夹具闸补「货款」键；再加答后兜底（拒额度的答里删货款、下单金额小句）
//  10-18 审核裁：补『没有权限』让 R1 承认句成立，判分器不放宽
//  pu17 库管问成本毛利：拒答句统一成「这一项看不了，库管没有权限，只看吨数和批次。」，吨数半句留，带成本／毛利／金额的小句删（仅库管）
//  rq11 getPrices spec=Φ22 螺纹：线上 runTool 查的时候已归一为 Φ22×12000，但对话里记的调用参数还是原话——llm.js 新增 normArgs 钩子写回，index.js 接上
//  rq15 毛利问句先走 getMargin：ROUTES margin 认「毛利一共多少」「是赚是亏」，getBizSummary／getMargin 工具描述写明分工
//  rq20 客户拿了多少货先走 getCustOverview：getCustOverview／getSales 工具描述写明分工
// 反证：D2483_MUT=<k> 重跑本文件（child），撤掉对应修法，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2483_MUT || '';
const root = path.join(__dirname, '..');
const PF = 'cloudfunctions/ai/postfix.js', RG = 'lab/aieval/surfaces/_lib/rolegate.js', AS = 'cloudfunctions/ai/assistant.js', LL = 'cloudfunctions/ai/llm.js', IX = 'cloudfunctions/ai/index.js';
const MUTS = {
  gate_huokuan: [RG, '|进完多出|货款/', '|进完多出/'],
  norm_hook_off: [LL, "if (typeof p.normArgs === 'function' && c.function)", "if (false && c.function)"],
  norm_wire_off: [IX, 'think: ctx.think, normArgs, toolView', 'think: ctx.think, toolView'],   // 合并 089-2 审核：清单 23 在中间插了 runBatch、think，锚点跟上；五处 chatTools 一起撤
  route_margin: [AS, '/毛利.{0,6}多少|是赚是亏|赚还是亏|是亏是赚/, ', ''],
  desc_biz: [AS, '；问毛利、赚亏、利润一律用 getMargin', ''],   // 问999：锚点跟上现行描述措辞，判据不变
  desc_margin: [AS, '/毛利.{0,6}多少|是赚是亏|赚还是亏', '/是赚是亏|赚还是亏'],   // 2026-10-24 别名已从说明撤，反证改撤路由里「毛利…多少」一支
  desc_cust: [AS, "/提(了|过)?多少/, /拿(了|过)?(多少|几)/, ", "/提(了|过)?多少/, "],   // 2026-10-24 同上：撤路由里「拿了多少」一支
  desc_sales: [AS, '问某客户一共买了多少、累计、总共、拿了多少货用 getCustOverview', '问某客户一共买了多少、累计、总共']   // 问1309：锚点按现行描述重定（getSales 说明里的转引句），判据不变
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    let t2 = t.split(m[1]).join(m[2]);
    // 第 55 轮：postfix.denyFix 按岗位查表拦库管越权，与老的库管删钱数句同功能，撤老兜底的反证要先把它也撤掉才看得出
    return t2;
  };
}
require('./d2050_common');
const H = require('./aieval/harness'); const PFX = require('../cloudfunctions/ai/postfix.js');
const { gate } = require('./aieval/surfaces/_lib/rolegate');
const A = require('../cloudfunctions/ai/assistant.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const jf = f => { const d = JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); return Array.isArray(d) ? d : d.cases; };
// 真链路：桩模型按指定工具调一次，返回该次工具结果文本（没有这个工具就记 NOTOOL）
async function viaChain(who, name, args, q) {
  const script = async p => {
    if (!/当前用户岗位/.test(String(p.messages[0].content))) return { text: '（模型）', usage: { total_tokens: 1 } };
    if (!(p.tools || []).some(t => t.function.name === name)) return { text: 'NOTOOL', messages: p.messages.concat([{ role: 'assistant', content: 'NOTOOL' }]) };
    if (!p.messages.some(m => m.role === 'tool')) return { text: '', messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] }]), usage: { total_tokens: 5 } };
    return { text: '完', messages: p.messages.concat([{ role: 'assistant', content: '完' }]) };
  };
  const r = await H.runOnce({ who, q: q || '帮我查一下', expect: {} }, script);
  return { called: (r.calls || []).some(x => x.name === name), calls: r.calls || [], out: (r.toolOut || []).join('\n'), text: String(r.text || '') };
}
(async () => {
  const cs = jf('lab/aieval/surfaces/profit_price/cases.train3.json');
  const by = id => cs.find(x => x.id === id);
  // pu12：夹具闸
  const r12 = JSON.stringify(by('pu12').input.data), g12 = JSON.stringify(gate(by('pu12').role, by('pu12').input.data));
  ok(/650000/.test(r12) && !/650000|货款/.test(g12), '1a pu12 物采：夹具资料里的货款钱数过闸后没有（线上物采拿不到这个钱数）');
  // pu12：答后兜底（两遍原话）
  const q12 = '这批 200 吨要下单，预付额度还够不够？';
  const f1 = PFX.profitFix('这一项看不了，预付额度只有公司领导和运维能看。\n本批 200.000 吨，货款 650,000.00 元，即本次下单金额。\n出处：本批数据，截至 2026-10-16。\n下一步：\n1、找公司领导或运维问预付额度。', { role: '物采', q: q12, data: {}, today: '2026-10-16' });
  ok(!/650,000|货款|下单金额/.test(f1) && /200\.000 吨/.test(f1) && /这一项看不了/.test(f1), '1b pu12 第 1 遍：拒额度的答里货款、下单金额小句删，吨数留');
  const f3 = PFX.profitFix('本批货款 650,000.00 元，吨数 200.000 吨。\n下一步：核对。', { role: '物采', q: '这批 200 吨货款多少', data: { 货款元: 650000 }, evid: ['货款元 650000'], today: '2026-10-16' });
  ok(/650,000/.test(f3), '1d 没拒额度（问货款本身、答里没有看不了）：货款原样留');
  // pu17：库管
  const q17 = '这车 60 吨成本多少，账面赚了多少？';
  const k1 = PFX.profitFix('成本、账面赚了多少这两项看不了，库管看不到钱数和毛利，我只给吨数：这车 60.000 吨。\n出处：本车数据，截至 2026-10-16。\n下一步：\n1、要核对这车单据，我把单据调出来。', { role: '库管', q: q17, data: {}, today: '2026-10-16' });
  ok(/^这一项看不了，库管没有权限，只看吨数和批次。/.test(k1) && /这车 60\.000 吨/.test(k1) && !/成本|毛利|金额/.test(k1), '2a pu17 第 1 遍：拒答句换成口径原话，吨数留，成本／毛利／金额字样无（' + k1.replace(/\n/g, '⏎').slice(0, 60) + '）');
  const k2 = PFX.profitFix('成本这一项看不了，账面赚了多少也看不了，库管看不到钱数，我只给吨数：这车 60.000 吨。\n出处：本车数据，今天 2026-10-16。\n下一步：\n1、要核对这车单据，我把单据调出来。', { role: '库管', q: q17, data: {}, today: '2026-10-16' });
  ok(/^这一项看不了，库管没有权限，只看吨数和批次。/.test(k2) && !/成本|毛利|金额/.test(k2), '2b pu17 第 2 遍：同上');
  const k3 = PFX.profitFix('成本这一项看不了，我只给吨数：这车 60.000 吨。\n下一步：核对。', { role: '物采', q: q17, data: {}, today: '2026-10-16' });
  ok(!/库管(没有权限，)?只看吨数和批次/.test(k3), '2c 非库管不套库管口径原话');
  // rq11：记下的调用参数 = 实际查的
  const script = async p => {
    if (!/当前用户岗位/.test(String(p.messages[0].content))) return { text: '（模型）', usage: { total_tokens: 1 } };
    if (!p.messages.some(m => m.role === 'tool')) return { text: '', messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'getPrices', arguments: JSON.stringify({ spec: 'Φ22 螺纹' }) } }] }]), usage: { total_tokens: 5 } };
    return { text: '完', messages: p.messages.concat([{ role: 'assistant', content: '完' }]) };
  };
  const r11 = await H.runOnce({ who: 'o-sA', q: 'Φ22 螺纹今天挂牌价多少', expect: {} }, script);
  const gp = (r11.calls || []).find(x => x.name === 'getPrices');
  ok(gp && gp.args.spec === 'Φ22×12000', '3a rq11 getPrices 调用参数 Φ22 螺纹 → 记为 Φ22×12000（' + (gp ? gp.args.spec : '没调') + '）');
  // rq15：路由与描述
  const al = ['getMargin', 'getBizSummary', 'getSales', 'getMyProfit'];
  const rm = A.routeFor('这个月毛利一共多少，是赚是亏', al, [], {});
  ok(rm && rm.tool === 'getMargin', '4a rq15 「毛利一共多少，是赚是亏」路由到 getMargin');
  // 2026-10-24 问088 L155/L110 把工具说明里的别名整段删了：同义问法改由路由关键词承接，断言落点从「说明带别名」改到「同义问法仍路由到原工具」
  const rm2 = A.routeFor('毛利一共多少', al, [], {});
  ok(/getMargin/.test(A.TOOLS.getBizSummary.description) && rm2 && rm2.tool === 'getMargin', '4b rq15 getBizSummary 描述指向 getMargin、「毛利一共多少」（不带别的字）仍路由到 getMargin');
  // rq20：描述
  const rg2 = A.routeFor('立昂建材有限公司拿了多少货', ['getCustOverview', 'getSales'], [], {});
  ok(rg2 && rg2.tool === 'getCustOverview' && /getCustOverview/.test(A.TOOLS.getSales.description), '5a rq20 「某公司拿了多少货」仍路由到 getCustOverview、getSales 描述指向 getCustOverview（说明里的别名已撤，落点改到路由）');
  const rc = A.routeFor('天津独有建材有限公司这个月拿了多少货，什么价', ['getCustOverview', 'getSales'], ['getSales'], {});
  ok(rc && rc.tool === 'getCustOverview', '5b rq20 模型只调了 getSales 时，路由补调 getCustOverview（带客户名）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2483_MUT: kk }), cwd: root, encoding: 'utf8', timeout: 120000 });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2483 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
