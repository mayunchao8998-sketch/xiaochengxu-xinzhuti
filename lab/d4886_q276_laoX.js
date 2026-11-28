// -*- coding: utf-8 -*-
// d4886 · 问276 L012／审核③：「老X／小X」按姓在业务经理和客户两册里找。
//   ① 只命中一个业务经理（老张→张建国）：「老张拉走了多少」程序直查 getOutbound(sales=张建国)，没说时间＝本月 1 日到今天，不进模型；
//   ② 同姓业务经理有两位（老李→李杰、李明辉）：出选项卡问哪一位，不查数、不出金额；
//   ③ 老X 命中的是客户（不是业务经理）：不当业务经理直查。
//   ④老张 同时对上一位业务经理和一家客户（张记建材）：出选项卡，标明业务经理／客户，不出数；
//   ⑤老赵 名册里没有业务经理、客户里只有一家（赵氏商贸）：直接当客户用，不追问。
// 反证：D4886_MUT=nocust 撤掉客户册 → ④⑤红；D4886_MUT=noverb 撤掉「拉走」识别 → ①红；D4886_MUT=nonick 撤掉同姓多人追问 → ②红。
// 末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const MUT = process.env.D4886_MUT || '';
const SQP = path.join(__dirname, '../cloudfunctions/ai/staffq.js');
if (MUT === 'noverb') { const SQ = require(SQP); const o = SQ.direct; SQ.direct = (l, q, ...r) => o(l, String(q).replace('拉走', ''), ...r); }
if (MUT === 'nonick') { const NE = require('../cloudfunctions/ai/nameenv.js'); const o = NE.check; NE.check = (...a) => { const r = o(...a); return r && r.r && r.r.reason === '同姓有多位' ? null : r; }; }
if (MUT === 'nocust') { const NR = require('../cloudfunctions/ai/nameres.js'); const o = NR.resolve; NR.resolve = (raw, c) => o(raw, Object.assign({}, c, { custNames: [] })); }
const { ai, S, as, d, seed, fake } = require('./d2050_common');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const U = (id, name, role, unit) => ({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: unit || '贸易分公司' });
const OUT = (id, party, who, name) => ({ _id: id, code: 'SJTH-' + id, mode: 'out', voided: false, date: d(1), party: party, truck: '晋A' + id, salesOpenid: 'o-' + who, salesManager: name, orgUnit: '公司领导', totalWeight: 20, items: [{ spec: 'Φ16×9000', weight: 20, price: 3300 }] });
function mk(extra) {
  seed(S2 => {
    S2.users.push(U('ad', '运维', 'admin'), U('zj', '张建国', 'sales', '公司领导'), U('lj', '李杰', 'sales', '公司领导'), U('lm', '李明辉', 'sales', '公司领导'));
    S2.orders.push(OUT('z1', '甲客户有限公司', 'zj', '张建国'));
    if (extra) extra(S2);
  });
}
async function q(text, extra) { mk(extra); as('o-ad'); const rec = {}; fake([{ say: '好的。' }], rec); const r = JSON.stringify(await ai.main({ action: 'assistant', question: text })).replace(/\\"/g, '"'); return { r, n: rec.n || 0 }; }
(async () => {
  let x = await q('老张拉走了多少');
  ok(/张建国/.test(x.r) && /20\.000/.test(x.r) && x.n === 0, '①老张拉走了多少→张建国本月 20.000 吨，不进模型（模型调用 ' + x.n + '）');
  x = await q('老李拉走了多少');
  ok(/李杰/.test(x.r) && /李明辉/.test(x.r) && !/20\.000/.test(x.r) && x.n === 0, '②老李同姓两位→选项卡问哪一位，不出数，不进模型（模型调用 ' + x.n + '）');
  x = await q('老张拉走了多少', S2 => { S2.users.pop(); S2.users.pop(); S2.users.pop(); S2.users.push(U('ad2', '运维', 'admin')); });
  ok(!/张建国.{0,6}20\.000/.test(x.r), '③名册里没有业务经理时不凭空认人');
  x = await q('老张拉走了多少', S2 => { S2.orders.push(OUT('z2', '张记建材有限公司', 'zj', '张建国')); });
  ok(/张建国/.test(x.r) && /张记建材/.test(x.r) && /业务经理/.test(x.r) && /客户/.test(x.r) && !/20\.000|40\.000/.test(x.r), '④老张对上业务经理又对上客户→选项卡标明业务经理／客户，不出数');
  x = await q('老赵拉走了多少', S2 => { S2.orders.push(OUT('z3', '赵氏商贸有限公司', 'zj', '张建国')); });
  ok(/赵氏商贸/.test(x.r) && !/不止一位/.test(x.r) && /20\.000/.test(x.r) && !/70\.000/.test(x.r), '⑤老赵只对上一家客户→直接当客户用，不追问，只按赵氏商贸 20.000 吨，不是全部 70.000 吨');
  { const NR = require('../cloudfunctions/ai/nameres.js');
    const staff = [{ name: '张建国', role: 'sales', ids: ['o1'] }];
    const r1 = NR.resolve('老赵', { staff, custNames: ['赵氏商贸有限公司'] }), r2 = NR.resolve('老赵', { staff, custNames: [] });
    const r3 = NR.resolve('老张', { staff, custNames: ['张记建材有限公司'] });
    ok(r1 && r1.kind === 'cust' && r1.name === '赵氏商贸有限公司' && !(r2 && r2.kind === 'cust') && r3 && r3.kind === 'ask', '⑥认名层：老赵只对上一家客户→kind=cust 直接用；客户册为空不认；老张业务经理＋客户→追问（' + (r1 && r1.kind) + '/' + (r2 && r2.kind) + '/' + (r3 && r3.kind) + '）'); }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
