// 演练五十五 · 2026-09-11 马超：「录计划的时候，已经输过的司机姓名电话、车牌、身份证、客户名字，直接有备选项」
// + 「业务经理名字必填」。验五件：
//   ① 客户只拿到自己计划里用过的司机，拿不到别家的，也拿不到客户名
//   ② 业务经理只拿自己名下的（2026-09-23 待办 0.3：Codex 09-22 收紧 + 0.9 只按账号认单）：
//      计划 trucks、单车老计划单头、出库单单头/行上的司机 + 客户名；别的业务经理名下的一概拿不到
//   ③ 「晋A12345 等 3 车」「待补」不进备选；同车牌同司机只出一条；车牌去空格、转大写
//   ④ 返回的是完整号码（前端选中要原样填表），打码只在前端做
//   ⑤ 提计划：客户和业务经理都必须写业务经理名字
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };

Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
S.users = [
  { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
  { _id: 'u-g1', _openid: 'o-g1', name: '客户甲', role: 'guest', status: 'active', company: '陕西华欣创建筑材料有限公司' },
  { _id: 'u-g2', _openid: 'o-g2', name: '客户乙', role: 'guest', status: 'active', company: '山西立昂钢铁有限公司' }
];
S.plans = [
  { _id: 'p1', _openid: 'o-g1', salesOpenid: 'o-s', customerName: '陕西华欣创建筑材料有限公司', createTime: 3,
    trucks: [{ truckNo: '晋M00343D', driver: '常建峰', driverPhone: '13850000007', driverIdNo: '142729199001013917', rows: [] },
             { truckNo: '晋 lc1554', driver: '张志峰', driverPhone: '13850000003', driverIdNo: '14052119800101123X', rows: [] }] },
  { _id: 'p2', _openid: 'o-g2', salesOpenid: 'o-s2', customerName: '山西立昂钢铁有限公司', createTime: 2,
    trucks: [{ truckNo: '晋L65338', driver: '段冲辉', driverPhone: '13850000016', driverIdNo: '142701199001012345', rows: [] }] },
  { _id: 'p3', _openid: 'o-s', salesOpenid: 'o-s', customerName: '山西超跃贸易有限公司', createTime: 1,
    truckNo: '晋L97965', driver: '薛红亮', driverPhone: '13850000004', driverIdNo: '142701198801016789', rows: [] }
];
S.orders = [
  { _id: 'o1', mode: 'out', salesOpenid: 'o-s', party: '西安五创万鑫供应链管理有限公司', createTime: 5,
    truck: '晋M05377D', driver: '张仁贵', driverPhone: '13850000005', driverIdNo: '142729199001013917', items: [] },
  { _id: 'o2', mode: 'out', salesOpenid: 'o-s', party: '陕西华欣创建筑材料有限公司', createTime: 4,
    truck: '晋M00343D 等 3 车', driver: '常建峰', driverPhone: '13850000007', driverIdNo: '142729199001013917',
    items: [{ truck: '晋L52480', driver: '崔明明', driverPhone: '13850000010', driverIdNo: '1' }, { truck: '晋M00343D' }] },
  { _id: 'o5', mode: 'out', salesOpenid: 'o-s2', party: '别家业务的客户', createTime: 7,
    truck: '晋B55555', driver: '别家司机', driverPhone: '13850000099', driverIdNo: '142701199001019999', items: [] },
  { _id: 'o3', mode: 'out', salesOpenid: 'o-s', party: '作废客户', voided: true, createTime: 6, truck: '晋A99999', driver: '不该出现' },
  { _id: 'o4', mode: 'out', party: '', createTime: 0, truck: '待补', driver: '某人' },
  // 给 ⑤ 垫库存：提计划先过库存闸，才轮得到查业务经理名字
  { _id: 'in1', mode: 'in', date: '2026-08-13', party: '山西建龙实业', createTime: 0,
    items: [{ spec: 'Φ16×12000', grade: 'HRB400E', weight: 100, pieces: 40 }] },
  // 客户提计划按本部账（物资贸易总部）查库存，业务经理（贸易分公司）按自营账查：两本账各垫一份（问1014 起入库单要带货主）
  { _id: 'in2', mode: 'in', stockOwner: '物资贸易总部', date: '2026-08-13', party: '山西建龙实业', createTime: 0,
    items: [{ spec: 'Φ16×12000', grade: 'HRB400E', weight: 100, pieces: 40 }] }
];
S.counters = []; S.oplogs = []; S.requests = [];

(async function () {
  console.log('\n══ ① 客户只看自己的 ══');
  let r = await call('o-g1', { action: 'qPlanSuggest' });
  const g = (r && r.data) || {};
  const gt = (g.drivers || []).map(x => x.truck);
  ok(r && r.ok, '客户能调 qPlanSuggest（在 GUEST_ALLOW 里）');
  ok(gt.indexOf('晋M00343D') >= 0 && gt.indexOf('晋LC1554') >= 0, '客户甲拿到自己计划里的两辆车：' + gt.join('、'));
  ok(gt.indexOf('晋L65338') < 0 && gt.indexOf('晋L97965') < 0 && gt.indexOf('晋M05377D') < 0, '拿不到别家（客户乙、业务经理录的、出库单里的）司机');
  ok(!(g.customers || []).length, '客户拿不到客户名单');

  console.log('\n══ ② 业务经理只看自己名下的 ══');
  r = await call('o-s', { action: 'qPlanSuggest' });
  const s = (r && r.data) || {};
  const st = (s.drivers || []).map(x => x.truck + '|' + x.driver);
  ok(st.indexOf('晋M00343D|常建峰') >= 0 && st.indexOf('晋L97965|薛红亮') >= 0, '自己名下计划 trucks 与单车老计划单头的司机都在');
  ok(st.indexOf('晋L65338|段冲辉') < 0, '别的业务经理名下计划的司机拿不到');
  ok(st.indexOf('晋M05377D|张仁贵') >= 0 && st.indexOf('晋L52480|崔明明') >= 0, '自己名下出库单单头、行上的司机都在');
  ok(st.indexOf('晋B55555|别家司机') < 0, '别的业务经理名下出库单的司机拿不到');
  const cs = s.customers || [];
  ok(cs.indexOf('陕西华欣创建筑材料有限公司') >= 0 && cs.indexOf('西安五创万鑫供应链管理有限公司') >= 0 && cs.indexOf('山西超跃贸易有限公司') >= 0,
     '客户名来自自己名下的计划与出库单：' + cs.join('、'));
  ok(cs.indexOf('山西立昂钢铁有限公司') < 0 && cs.indexOf('别家业务的客户') < 0, '别的业务经理的客户拿不到');

  console.log('\n══ ③ 脏数据不进备选、去重 ══');
  ok(!st.some(x => /等/.test(x)), '「晋M00343D 等 3 车」不进备选');
  ok(!st.some(x => /^待补/.test(x)), '「待补」不进备选');
  ok(!st.some(x => /不该出现/.test(x)) && cs.indexOf('作废客户') < 0, '作废出库单的司机、客户不进备选');
  ok(st.filter(x => x === '晋M00343D|常建峰').length === 1, '同车牌同司机只出一条（计划、出库单各出现一次也只算一条）');
  ok(st.indexOf('晋LC1554|张志峰') >= 0, '车牌去空格、转大写：「晋 lc1554」→ 晋LC1554');
  ok(!st.some(x => x.indexOf('晋M00343D|') === 0 && x !== '晋M00343D|常建峰'), '行上没司机的车不会被安上单头司机');

  console.log('\n══ ④ 返回完整号码 ══');
  const d1 = (s.drivers || []).find(x => x.truck === '晋L97965');
  ok(d1 && d1.phone === '13850000004' && d1.idNo === '142701198801016789', '服务端给完整电话与证件号（选中后原样填表），打码在前端');

  console.log('\n══ ⑤ 业务经理名字必填 ══');
  const truck = [{ truckNo: '晋A12345', driver: '甲', driverPhone: '13800000000', driverIdNo: '142701199001010000',
                   rows: [{ cat: '螺纹钢', spec: 'Φ16×12000', weight: 24.65, pieces: 10, quotePrice: 3120 }] }];
  r = await call('o-s', { action: 'submitPlan', trucks: truck, customerName: '山西超跃贸易有限公司', projectName: '测试项目', address: '山西省运城市闻喜县', salesManager: '' });
  ok(r && r.ok === false && /业务经理/.test(r.msg || ''), '业务经理自己录计划、不填业务经理名字：被拦「' + (r && r.msg) + '」');
  r = await call('o-g1', { action: 'submitPlan', trucks: truck, projectName: '测试项目', address: '山西省运城市闻喜县', salesManager: '' });
  ok(r && r.ok === false && /业务经理/.test(r.msg || ''), '客户提计划不选业务经理：被拦「' + (r && r.msg) + '」');

  console.log('\n' + (bad ? '❌ d55 有 ' + bad + ' 处不对' : '✅ d55 录计划备选 + 业务经理必填 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ 演练崩了：', e); process.exit(1); });
