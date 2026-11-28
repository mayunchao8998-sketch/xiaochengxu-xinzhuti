// d3361 · 问088 L346 归到客户：候选名单由服务端给本人可见的客户（客户只见自己公司，内部岗按 scopedOrders 的范围），页面以它为准
// 正例＋反证（撤掉改动断言变红）。末行「共 N 项，通过 M，失败 K」
'use strict';
const path = require('path'), fs = require('fs'), Module = require('module');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
function loadSrc(file, src) {
  const P = path.join(__dirname, '..', file); const m = new Module(P, module); m.filename = P; m.paths = Module._nodeModulePaths(path.dirname(P));
  m._compile(src, P); return m.exports;
}
const XF = 'cloudfunctions/ai/x088_cust.js', HF = 'miniprogram/pages/aiask/hist/x088_hist.js', IF = 'cloudfunctions/ai/index.js', PF = 'miniprogram/pages/aiask/hist/index.js';
const orders = [
  { mode: 'out', customerName: '甲钢构有限公司' }, { mode: 'direct', party: '乙机电有限公司' }, { mode: 'out', customerName: '甲钢构有限公司' },
  { mode: 'in', party: '某钢厂' }, { mode: 'out', customerName: '丙作废公司', voided: true }, { mode: 'out' }, { mode: 'out', customerName: '甲｜乙' }
];
async function suite(X, H, I, P) {
  const out = [], put = (c, m) => out.push([!!c, m]);
  const load = async me => me.role === 'sales' ? orders.slice(0, 1) : orders;
  put(JSON.stringify(await X.names({ role: 'guest', company: '甲钢构有限公司', companyKey: 'k1' }, load)) === '["甲钢构有限公司"]', '客户只得到自己公司一条，不带出别家');
  put((await X.names({ role: 'guest', company: '甲钢构有限公司', companyKey: '#x' }, load)).length === 0, '哨兵公司键的客户不给名单');
  put((await X.names({ role: 'guest', company: '' , companyKey: 'k2' }, load)).length === 0, '客户没有公司名＝空名单');
  put(JSON.stringify(await X.names({ role: 'sales' }, load)) === '["甲钢构有限公司"]', '业务经理只得到 scopedOrders 给他的范围内客户');
  put(JSON.stringify(await X.names({ role: 'boss' }, load)) === '["乙机电有限公司","甲钢构有限公司"]', '公司领导得到范围内去重、出库单上的客户，排除入库方、作废单、无名单、带竖线的');
  put((await X.names(null, load)).length === 0, '无身份＝空');
  put(H.custOptions([], ['甲', '乙']).join() === '甲,乙' && H.custOptions([{ tag: { kind: 'cust', text: '乙' } }], ['甲', '乙']).join() === '甲,乙', '页面以服务端名单为准，已用标签去重并补充');
  put(/histCust:\s+INTERNAL\.concat\(\['guest'\]\)/.test(I) && /NO_QUOTA = \['histCust', 'planBatch'/.test(I) && /histCust: async \(me\) =>[^\n]*data\.scopedOrders/.test(I), '云函数：动作表含客户、不占额度、取数走 scopedOrders');
  put((I.match(/'histMark', 'histCust'/g) || []).length >= 3, '客户账号三处放行名单都带上 histCust');
  put(/askFull\('histCust'/.test(P) && /custOptions\(rows, r\.list\)/.test(P), '页面选「客户」时向服务端取名单');
  return out;
}
(async () => {
  const X0 = R(XF), H0 = R(HF), I0 = R(IF), P0 = R(PF);
  const base = await suite(loadSrc(XF, X0), loadSrc(HF, H0), I0, P0);
  base.forEach(([c, m]) => ok(c, m));
  const bad = [
    ['客户名单不再只限自己公司', async () => await suite(loadSrc(XF, X0.replace("return key.charAt(0) === '#' || !n ? [] : [n.slice(0, 20)];", "return null;")), loadSrc(HF, H0), I0, P0)],
    ['不排除作废单', async () => await suite(loadSrc(XF, X0.replace("!o || o.voided || ", "!o || ")), loadSrc(HF, H0), I0, P0)],
    ['不排除无名客户', async () => await suite(loadSrc(XF, X0.replace("n === CN.NO_CO || ", "")), loadSrc(HF, H0), I0, P0)],
    ['页面不用服务端名单', async () => await suite(loadSrc(XF, X0), loadSrc(HF, H0.replace("(Array.isArray(server) ? server : [])", "[]")), I0, P0)],
    ['云函数没挂动作', async () => await suite(loadSrc(XF, X0), loadSrc(HF, H0), I0.replace("histCust: async (me) =>", "histCustX: async (me) =>"), P0)],
    ['页面不取名单', async () => await suite(loadSrc(XF, X0), loadSrc(HF, H0), I0, P0.replace("askFull('histCust'", "askFull('histList'"))]
  ];
  for (const [n, f] of bad) { let r; try { r = await f(); } catch (e) { r = [[false, '抛错']]; } ok(r.some(x => !x[0]), '反证：' + n + ' → 变红'); }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
})();
