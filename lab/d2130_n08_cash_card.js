// d2130 · 2026-10-16 N08 问 AI「可用现金」答案卡：额度/已用/可用 三格＋出处；要的钱超出可用 → low（前端把可用格染暖色）；
// 公司领导、贸易分公司领导、运维能问，单位领导/业务/库管/物采/客户/闻喜库问不到（服务端闸）；
// 寄存货（stockOwner）不算已用（预付额度页 qOrders 默认只自营、问 AI data.orders 剔、aitrade source.readAll 来源层剔）。
// 反证：临时改源码（不动仓库）撤掉某行，对应断言必须变红。
process.env.AI_PREROUTE = '0';   // 问321：预取改默认开后，本演练的假模型按「选工具→取数→成文」两轮编排，钉在原流程；预取流程另由 d4551 专测
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as } = require('./load');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(AI, 'llm.js'));
const core = require(path.join(AI, 'core.js'));
const asst = require(path.join(AI, 'assistant.js'));
const data = require(path.join(AI, 'data.js'));
const env = { orders: data.orders, prices: data.prices, plans: data.plans, priceDocs: () => data.all('prices', {}) };
const meOf = openid => S.users.find(u => (u._openid || u.uid) === openid);
const ans = (openid, args) => asst.answer(meOf(openid), 'credit', args || {}, today(), env);
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const d = n => core.ymdAdd(today(), -n);
let AGENT = [];
llm._setModel(async p => {
  const sys = String(p.messages[0].content);
  if (/当前用户岗位/.test(sys)) {
    const step = AGENT.shift() || { say: '（没脚本）' };
    const msg = step.call
      ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: step.call, arguments: JSON.stringify(step.args || {}) } }] }
      : { role: 'assistant', content: step.say };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 30 } };
  }
  return { text: '（模型解释）', usage: { total_tokens: 10 } };
});
const line = (w, amt) => ({ spec: 'Φ16×9000', weight: w, pieces: 0, settled: true, costPrice: amt / w, costAmount: amt });
function seed(consign) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const u = (id, role, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, extra || {});
  // 2026-11-03 问499 全量新红：没填单位的领导新口径是空范围，「公司领导」夹具改填公司领导单位；贸易分公司领导（无 bookAll）只看自营账，本夹具测「同公司领导全看」，补 bookAll:true
  S.users = [u('b', 'boss', { orgUnit: '公司领导' }), u('tb', 'boss', { orgUnit: '贸易分公司', bookAll: true }), u('ad', 'admin'), u('ub', 'boss', { orgUnit: '华东分公司' }),
    u('s', 'sales'), u('k', 'keeper'), u('p', 'purchase'), u('g', 'guest', { company: '立昂' }), u('w', 'wenxi')];
  S.prices = [{ _id: 'P', date: d(1), spread: 103, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 5000000 }];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: d(20), voided: false, verified: true, totalWeight: 100, items: [line(100, 300000)] }];
  if (consign) S.orders.push({ _id: 'in2', code: 'RK-2', mode: 'in', date: d(10), voided: false, verified: true, totalWeight: 200, stockOwner: '某寄存单位', items: [line(200, 900000)] });
  S.plans = []; S.binder_marks = []; S.aidaily = []; S.ailogs = []; S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
}
const SRC = f => path.join(__dirname, '..', f);
const mutAns = async (file, from, to, fn) => {
  const orig = fs.readFileSync, t0 = orig.call(fs, file, 'utf8');
  if (t0.indexOf(from) < 0) throw new Error('找不到原文：' + from);
  fs.readFileSync = function (p) { let t = orig.apply(this, arguments); if (String(p) === file && typeof t === 'string') t = t.split(from).join(to); return t; };
  // 问584-④：子模块（如 ai/fundgate.js）走 Node 的 require 缓存，改坏前后都清掉它的缓存，改坏版才读得进、读完不留
  const drop = () => { delete require.cache[file]; };
  drop();
  try { return await fn(); } finally { fs.readFileSync = orig; drop(); }
};
async function viaMain(who, args) {
  as(who);
  AGENT = [{ call: 'getCredit', args: args || {} }, { say: '（按查到的说）' }];
  return ai.main({ action: 'assistant', question: '帮我对一下预付额度的情况' });
}

(async () => {
  console.log('\n【d2130】N08 问 AI 可用现金答案卡');
  seed();
  let r = await ans('o-b', {});
  const T = r.table.map(x => x.项目).join(',');
  ok(T === '额度,已用,可用', '1 三格标签 额度/已用/可用：' + T);
  ok(r.table[0].万元 === '500.00' || Number(r.table[0].万元) === 500, '2 额度 500 万元：' + r.table[0].万元);
  ok(Number(r.table[2].万元) === Number(r.table[0].万元) - Number(r.table[1].万元), '3 可用＝额度－已用');
  ok(r.cash && r.cash.src === '可用现金 建龙 预付额度' && r.cash.low === false, '4 带出处、够用时 low＝false');
  r = await ans('o-b', { amountWan: 100 });
  ok(r.cash.low === false && /^够。/.test(r.text), '5 要 100 万元在可用内：够，不染色');
  r = await ans('o-b', { amountWan: 9999 });
  ok(r.cash.low === true && /^不够。要 9999.000 万元，超出可用/.test(r.text), '6 要 9999 万元超出可用：不够、low＝true：' + r.text.slice(0, 30));
  // 可用已为负
  S.millstock = [{ _id: 'CONFIG', fundLimit: 100000 }];
  r = await ans('o-b', {});
  ok(Number(r.table[2].万元) < 0 && r.cash.low === true, '7 额度小于已用（可用为负）→ low＝true');
  S.millstock = [{ _id: 'CONFIG', fundLimit: 5000000 }];
  // 岗位
  ok((await ans('o-tb', {})).cash && !(await ans('o-tb', {})).refused, '8 贸易分公司领导能问');
  ok(!!(await ans('o-ad', {})).cash, '9 运维能问（可用现金卡出得来）');
  for (const [id, nm] of [['ub', '单位领导'], ['k', '库管'], ['p', '物采'], ['g', '客户'], ['w', '闻喜库']]) {
    const x = await ans('o-' + id, {});
    ok(x.refused === true && !x.cash, '10 ' + nm + ' 问不到（服务端拒，无 cash）');
  }
  {   // 问736（11-07）：业务经理放开额度只看不改，自营账本人名下可问到；不得是拒答
    const xs = await ans('o-s', {});
    ok(xs.refused !== true && !!xs.cash && xs.table && xs.table.length === 3, '10b 业务经理（自营账）问得到可用现金卡、不拒答：' + JSON.stringify(xs).slice(0, 120));
  }
  // 经 ai.main 全链：cash 随 done 下发，客户硬调拒
  let m = await viaMain('o-b', { amountWan: 9999 });
  ok(m.ok && m.data.cash && m.data.cash.low === true && m.data.cash.src === '可用现金 建龙 预付额度', '11 ai.main 下发 cash（low、src）：' + JSON.stringify(m.data && m.data.cash));
  m = await viaMain('o-g', {});
  ok(!(m.ok && m.data.cash), '12 客户硬调 getCredit → 不下发 cash');
  m = await viaMain('o-ub', {});
  ok(!(m.ok && m.data.cash), '13 单位领导硬调 → 不下发 cash');
  // 寄存货
  seed();
  const base = Number((await ans('o-b', {})).table[1].万元);
  seed(true);
  const withC = Number((await ans('o-b', {})).table[1].万元);
  ok(withC === base, '14 额度页口径：寄存货不算已用（' + base + ' → ' + withC + '）');
  // aitrade cashOf
  const src = load('cloudfunctions/aitrade/source.js');
  const cashFacts = async () => { const src = load('cloudfunctions/aitrade/source.js'), nf = load('cloudfunctions/aitrade/source-facts.js'), res = {}; for (const n of ['orders', 'plans', 'prices', 'millstock']) res[n] = await src.readAll(n, {}, { maxRows: 100 }); return nf.derive(res, today()); };
  seed(); const f0 = await cashFacts();
  seed(true); const f1 = await cashFacts();
  ok(f0.cash && f1.cash && f0.cash.usedFen === f1.cash.usedFen, '15 智能体 cash 已用：寄存货不算（' + (f0.cash && f0.cash.usedFen) + ' → ' + (f1.cash && f1.cash.usedFen) + '）');
  // 前端：shape 把可用格标 am、带出 src
  const mp = fs.readFileSync(SRC('miniprogram/pages/aiask/index.js'), 'utf8'), wx = fs.readFileSync(SRC('miniprogram/pages/aiask/index.wxml'), 'utf8'), ss = fs.readFileSync(SRC('miniprogram/pages/aiask/index.wxss'), 'utf8');
  ok(/cashLow/.test(mp) && /goCashSrc/.test(mp) && /\{ src: d\.cash\.src \}/.test(mp), '16 页面 shape 带 cashLow、出处 src、goCashSrc');
  ok(/class="cashchip"[^>]*bindtap="goCashSrc"/.test(wx) && /class="cashchip"[^>]*>出处 <text class="zf"><\/text><\/text>/.test(wx) && !/class="cashchip"[^>]*>出处 ›/.test(wx), '17 wxml 有出处 chip');
  ok(/\.gv\.am/.test(ss) && /\.lite[^{]*\.gwrap\.cash/.test(ss) && /\.lite[^{]*\.cashchip/.test(ss), '18 wxss 暖色可用格＋lite 降级帧都有');

  // 反证
  console.log('\n反证');
  let red = 0; const flag = (c, m) => { ok(c, m); if (c) red++; };
  const AS = SRC('cloudfunctions/ai/assistant.js'), FG = SRC('cloudfunctions/ai/fundgate.js'), IX = SRC('cloudfunctions/ai/index.js'), SF = SRC('cloudfunctions/aitrade/source.js');
  // a 撤掉 low 判定
  seed();
  await mutAns(AS, 'need > left)', 'false)', async () => {
    const a2 = load('cloudfunctions/ai/assistant.js');
    const x = await a2.answer(meOf('o-b'), 'credit', { amountWan: 9999 }, today(), env);
    flag(!(x.cash && x.cash.low === true), '反证 a 撤掉「超出可用」判定 → 断言 6 变红');
  }).catch(e => { flag(false, '反证 a 异常 ' + e.message); });
  // b 撤掉 index.js 下发
  await mutAns(IX, 'cash: last && last.result && last.result.cash', 'cash: undefined && last.result.cash', async () => {
    const ai2 = load('cloudfunctions/ai/index.js');
    as('o-b'); AGENT = [{ call: 'getCredit', args: { amountWan: 9999 } }, { say: 'x' }];
    const x = await ai2.main({ action: 'assistant', question: 'q' });
    flag(!(x.ok && x.data.cash), '反证 b 撤掉 done 下发 cash → 断言 11 变红');
  }).catch(e => { flag(false, '反证 b 异常 ' + e.message); });
  // c 撤掉 aitrade 寄存货剔除
  // 10-25 问089-补-C（Fable 裁 A，1fcea38a）：fundUsed 本身也剔 stockOwner，成了第二层；只撤来源层不再变红。
  // 改钉：来源层与 fundUsed 层一起撤才变红（c），并加 c2 单撤来源层仍不变红（两层互为保险，确实是双层），判据不放宽
  const PR = SRC('cloudfunctions/aitrade/runtime/price.js');
  await mutAns(SF, "coll === 'orders' && !(opts && opts.keepConsign) ? b.rows.filter(o => !(o && o.stockOwner)) : b.rows", 'b.rows', async () => {
    // runtime/price.js 是 node require 的，已在模块缓存里；撤层前先摘缓存让它按改后的原文重载，跑完还原缓存
    const pk = require.resolve(PR), saved = require.cache[pk]; delete require.cache[pk];
    try {
      // 问1201：fundUsed 的寄存货剔除不再是那一行 if，改由 bookOnly 的「混账只算自营」兜底；反证改撤这一层（撤了寄存货必占额度，判据不放宽）
      await mutAns(PR, "return (orders || []).filter(o => o && String((o && o.stockOwner) || '') === b);", "return orders || [];", async () => {
        seed(); const g0 = await cashFacts();
        seed(true); const g1 = await cashFacts();
        flag(g0.cash && g1.cash && g0.cash.usedFen !== g1.cash.usedFen, '反证 c 撤掉 aitrade 来源层与 fundUsed 层的寄存货剔除 → 断言 15 变红');
      });
    } finally { if (saved) require.cache[pk] = saved; else delete require.cache[pk]; }
  }).catch(e => { flag(false, '反证 c 异常 ' + e.message); });
  // d 撤掉岗位闸里 admin
  seed();
  // 问584-④：额度闸经 a126d315f（问499 审核裁）挪到 ai/fundgate.js，d、e 两条反证锚到 fundgate 现行行（锚不上照旧算红）
  await mutAns(FG, "  if (me.role === 'admin') return true;\n", "", async () => {
    const a2 = load('cloudfunctions/ai/assistant.js');
    const x = await a2.answer(meOf('o-ad'), 'credit', {}, today(), env);
    flag(x.refused === true, '反证 d 工具闸去掉运维 → 断言 9 变红（可见运维靠这一行）');
  }).catch(e => { flag(false, '反证 d 异常 ' + e.message); });
  // e 撤掉单位领导拒
  await mutAns(FG, "  return u !== '' && OU.isFullUnit(u) && !OU.isConsignUnit(u);\n", "  return true;\n", async () => {
    const a2 = load('cloudfunctions/ai/assistant.js');
    const x = await a2.answer(meOf('o-ub'), 'credit', {}, today(), env);
    flag(!x.refused, '反证 e 去掉单位领导排除 → 断言 10 变红');
  }).catch(e => { flag(false, '反证 e 异常 ' + e.message); });
  ok(red === 5, '反证红数＝5（实际 ' + red + '）');
  console.log(bad ? '\n❌ d2130 有 ' + bad + ' 条不过' : '\n✅ d2130 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
