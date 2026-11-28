// -*- coding: utf-8 -*-
// d4700 问219 真机错题先红后绿：姚旭升出货、李杰出货、十月份、为什么搜不到、编造归因。数据全是本机桩。
const { ai, asst, S, as, d, seed, fake } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const U = (id, name, role, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }, extra || {});
function mk() {
  seed(S2 => {
    S2.users.push(U('ad', '运维', 'admin'), U('yao', '姚旭升', 'sales'), U('lj1', '李杰', 'sales'), U('lj2', '李杰', 'sales', { orgUnit: '集采' }));
    // 运维代录：salesOpenid 空，salesManager 是姚旭升
    S2.orders.push({ _id: 'oy1', code: 'SJTH-Y1', mode: 'out', voided: false, date: d(2), party: '丙客户有限公司', truck: '晋A22222', salesOpenid: '', salesManager: '姚旭升', totalWeight: 40, items: [{ spec: 'Φ16×9000', weight: 40, salePrice: 3300, saleAmount: 132000, truck: '晋A22222' }] });
    S2.orders.push({ _id: 'oy2', code: 'SJTH-Y2', mode: 'out', voided: false, date: d(1), party: '丁客户有限公司', truck: '晋A33333', salesOpenid: '', salesManager: '姚旭升', totalWeight: 25, items: [{ spec: 'Φ16×9000', weight: 25, salePrice: 3300, saleAmount: 82500, truck: '晋A33333' }] });
  });
}
const txt = r => JSON.stringify(r);
(async () => {
  // ① 姚旭升出货：名下有 2 张没挂账号的单 → 不许只答 0
  mk(); as('o-ad'); fake([{ say: '好的。' }], {});
  let r = await ai.main({ action: 'assistant', question: '姚旭升出了多少货' }); let t = txt(r);
  ok(/65\.000/.test(t) && /合并统计/.test(t) && !/没有并进/.test(t) && !/按账号归属查到 0 吨/.test(t), '①姚旭升（问434）：2 张没挂账号的单按单据上的名字并进，合计 65.000 吨，不再说没并进');
  // ② 李杰重名 → 追问带选项，不当客户名、不答「没查到」
  mk(); as('o-ad'); fake([{ say: '好的。' }], {});
  r = await ai.main({ action: 'assistant', question: '李杰出了多少货' }); t = txt(r);
  ok(/不止一|哪一位|哪个/.test(t) && /李杰/.test(t) && !/没查到客户/.test(t), '②李杰重名：追问一句');
  // ③ 十月份接上姚旭升
  const C = require('../cloudfunctions/ai/carry219.js');
  const h = [{ role: 'user', content: '姚旭升出了多少货' }, { role: 'assistant', content: '0 吨' }];
  ok(/姚旭升/.test(C.rewrite('十月份', h)) && /十月/.test(C.rewrite('十月份', h)), '③十月份沿用姚旭升');
  ok(/姚旭升/.test(C.rewrite('为什么搜不到', h)), '③为什么搜不到沿用上文');
  ok(C.rewrite('李杰出了多少货', h) === '李杰出了多少货', '③新问句不被改写');
  // ④ 无时段默认本月
  const P = require('../cloudfunctions/ai/period219.js');
  const f = P.fillDefault('getOutbound', '姚旭升出了多少货', d(0), asst.rangeOf);
  ok(f && f[0] === d(0).slice(0, 8) + '01', '④无时段 → 本月起');
  ok(P.fillDefault('getOutbound', '今天出了多少货', d(0), asst.rangeOf) === null, '④说今天不改');
  // ⑤ 编造归因拦截
  const F = require('../cloudfunctions/ai/fabgate.js');
  const outs = [{ tool: 'getPlans', result: { text: '没有查到符合条件的计划。', table: [] } }];
  const x = F.retract('计划进度没查到，可能是入口没找对，请联系管理员。', outs, '计划进度');
  ok(x.n >= 1 && !/入口没找对|联系管理员/.test(x.text) && /没有查到符合条件/.test(x.text), '⑤编造归因被撤，换真原因');
  const y = F.retract('您无权查看。', [{ tool: 'getX', result: { text: '无权限或不存在', refused: true } }], 'q');
  ok(y.n === 0, '⑤有据的话不动');
  // ⑥ 名字统一认：员工优先于客户，重名追问
  const NR = require('../cloudfunctions/ai/nameres.js'), SQ = require('../cloudfunctions/ai/staffq.js');
  const staff = SQ.build([{ _openid: 'a', name: '姚旭升', role: 'sales', status: 'active' }, { _openid: 'b', name: '李杰', role: 'sales', status: 'active' }, { _openid: 'c', name: '李杰', role: 'keeper', status: 'active' }]);
  ok(NR.resolve('姚旭升', { staff, custNames: ['甲客户有限公司'] }).kind === 'staff', '⑥姚旭升 → 员工');
  ok(NR.resolve('李杰', { staff, custNames: [] }).kind === 'ask', '⑥李杰重名 → ask');
  ok(NR.resolve('甲客户', { staff, custNames: ['甲客户有限公司'] }).kind === 'cust', '⑥客户核心名 → 客户');
  ok(NR.resolve('张三丰', { staff, custNames: ['甲客户有限公司'] }).kind === 'none', '⑥查无此人 → none');
  // ⑦ 同类变体（问223）：编造归因多种说法都撤；计划进度、本周贸易分公司利润整条链路不许出现编造话术
  const V = ['系统升级中，稍后再试。', '请联系管理员开通权限。', '可能是权限不足。', '入口没找对，换个入口。', '数据服务暂时不可用。'];
  V.forEach(v => { const z = F.retract(v, [{ tool: 'getX', result: { text: '没有查到。', table: [] } }], 'q'); ok(z.n >= 1 && !/升级|联系管理员|权限不足|入口没找对|不可用/.test(z.text), '⑦变体被撤：' + v); });
  for (const q of ['计划进度查不到', '本周贸易分公司利润', '贸易分公司本周利润多少']) {
    mk(); as('o-ad'); fake([{ say: '可能是入口没找对，请联系管理员，系统升级中。' }], {});
    const rr = await ai.main({ action: 'assistant', question: q }); const tt = txt(rr);
    ok(!/入口没找对|联系管理员|系统升级/.test(tt), '⑦' + q + '：无编造话术');
  }
  // ⑧ 待查表：点踩、重试、答零、查不到自动入表，且去敏
  const PD = require('../cloudfunctions/ai/pending219.js');
  const g = PD.digest([
    { day: d(1), role: 'admin', openid: 'o-x', bad: { at: 1, why: '数不对' }, calls: [{ prompt: '姚旭升出了多少货', output: '共 10 吨' }] },
    { day: d(1), role: 'admin', retryOf: 'e1', ok: true, calls: [{ prompt: '晋A12345 拉了多少，13812345678', output: '共 3 吨' }] },
    { day: d(1), role: 'admin', ok: true, calls: [{ prompt: '姚旭升出了多少货', output: '姚旭升本月没有出库。' }] },
    { day: d(1), role: 'admin', ok: true, calls: [{ prompt: '李杰出了多少货', output: '没查到这个客户' }] },
    { day: d(1), role: 'admin', ok: true, incog: true, bad: { at: 1 }, calls: [{ prompt: '无痕', output: '' }] },
    { day: d(1), role: 'admin', ok: true, calls: [{ prompt: '库存多少', output: '共 100 吨' }] } ]);
  ok(g.total === 4 && g.by['点踩'] === 1 && g.by['重试'] === 1 && g.by['答零'] === 1 && g.by['查不到'] === 1, '⑧待查表四类各一条、无痕与正常不入表');
  ok(!/13812345678|晋A12345|o-x/.test(JSON.stringify(g)), '⑧待查表去手机、车牌、openid');
  console.log(bad ? '红 ' + bad : 'd4700 全绿'); process.exit(bad ? 1 : 0);
})();
