// d1621 · E13补 条2：AI 详情金额照预览用「万元」三位小数（所有岗同一口径，页面换算；服务端 display 与导出不动）；数字大、单位小
// 样本：d1625 的真服务端＋合成三方案（销售 2480 万分…）。跑法 node lab/d1621_ai_detail_wan.js
const H = require('./d1625_ai_t_rich_dump.js');
const { pageHtml } = require('./e5b_expand.js');
const fx = d => (d.rb === null ? Object.assign({}, d, { rb: {} }) : d);   // 微信里 null.x 取值为 undefined 不抛；展开器会抛，所以 null 换 {}（同 d1625）
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const txt = h => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
async function detail(who) {
  await H.seed(true); H.setCur('oT-' + H.WHO[who]); H.F.as('oT-' + H.WHO[who]);
  const l = await H.F.call({ action: 'tradeList', tab: who === 'boss' ? 'mine' : undefined });
  const tid = l.data.items[0].taskId;
  const i = await H.mk('detail', who, { taskId: tid }); i.onShow(); await H.flush(); await H.flush(); await H.flush();
  return i;
}
(async () => {
  const i = await detail('boss'), d = i.data.d;
  const grids = d.scenarios.map(s => s.grid.map(g => g.label + '=' + g.display).join('|'));
  console.log('  方案数格：' + grids.join(' ／ '));
  ok(d.scenarios.length === 3, '领导三方案并列：' + d.scenarios.map(s => s.letter + s.label).join('、'));
  const A = d.scenarios[0], by = (s, l) => (s.facts.find(f => f.label === l) || {}).display;
  ok(by(A, '预计销售额') === '24.800 万元', '收入 24.800 万元：' + by(A, '预计销售额'));
  ok(by(A, '毛利') === '+0.800 万元', '毛利 +0.800 万元：' + by(A, '毛利'));
  ok(by(A, '成本/采购额') === '24.000 万元' && by(A, '资金成本') === '0.050 万元', '成本 24.000、资金 0.050 万元');
  ok(by(d.scenarios[1], '预计销售额') === '缺失' && by(d.scenarios[1], '毛利') === '缺失', '缺报价仍写「缺失」不换算：' + by(d.scenarios[1], '预计销售额'));
  ok(by(A, '方案数量') === '80 吨' || /吨$/.test(by(A, '方案数量')), '吨数原样：' + by(A, '方案数量'));
  const t = txt(pageHtml('pages/aitrade/detail', fx(i.data)));
  ok(!/\d+\.\d\d 元(?!\/)/.test(t), '渲染页里没有「N.NN 元」旧写法');
  ok(!/class="gu"/.test(pageHtml('pages/aitrade/detail', fx(i.data))), '数格单位不再写在数字后（问076：单位进标签）');
  ok(d.scenarios[0].grid.some(g => /（万元）$/.test(g.label)) && d.scenarios[0].grid.some(g => /（吨）$/.test(g.label)), '数格标签带单位：' + d.scenarios[0].grid.map(g => g.label).join('、'));
  // 所有岗同一口径：业务经理（预计销售额）虽然不出方案块，d.scenarios 里的金额也已换算
  const s = await detail('sales');
  ok((s.data.d.scenarios[0].facts.find(f => f.label === '预计销售额') || {}).display === '24.800 万元', '业务经理同口径：' + JSON.stringify((s.data.d.scenarios[0].facts || []).map(f => f.display)));
  console.log(bad ? '❌ d1621 失败 ' + bad + ' 项' : '✅ d1621 全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('ERR', e && e.stack || e); process.exit(1); });
