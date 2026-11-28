// 2026-10-04 E13 统一搜索 qSearch（方案-E10-E13-E14 §二 3.3 四条隔离口径 + 保守取法 B-1～B-3）
// 1.4 客户按公司：外公司单号、车号、客户名、规格都搜不到；换公司后原公司的一张也搜不到；无权与不存在同一回包
// 1.7 按单位：分公司领导别单位的单（含裁成只剩实物的出库）按车号、客户、规格都搜不到；入库单不归分公司
// openid 不下发：结果行只九个字段（含 10-05 搜索-2 图的类型标、数格、状态码），不带 openid / companyKey；另核结算单（同 qSettleDoc）
// 额度：不搜额度表、结果里没有额度字段
// 另：业务经理拿客户名 / 规格 / 车号 / 单号命中别人的单都为空；认领池按 qPlanDoc 能搜；代办看得到被代办人在途计划；
//     闻喜库拒；输入最短长度、转义；每类扫描上限 200
const assert = require('assert');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let count = 0;
function check(c, message) { assert(c, message); console.log('PASS ' + (++count) + ' ' + message); }
const T0 = Date.parse('2026-09-01T00:00:00Z');
const at = n => new Date(T0 + n * 60000);
function u(id, role, extra) { return Object.assign({ _id: 'FAKE_U_' + id, _openid: 'FAKE_' + id, role, status: 'active', phoneVerified: true, name: 'FAKE_' + id,
  company: '山西建投物资贸易有限公司', companyKey: '', orgUnit: '贸易分公司' }, extra || {}); }
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwNth = null; S.__throwOn = null;
  S.users = [u('admin', 'admin'), u('keeper', 'keeper'), u('purchase', 'purchase'), u('sales', 'sales'), u('sales2', 'sales', { orgUnit: '集采分公司' }), u('sales3', 'sales'), u('sales4', 'sales', { orgUnit: '集采分公司' }),
    u('boss', 'boss', { orgUnit: '公司领导' }), u('ubos', 'boss', { orgUnit: '集采分公司' }), u('wenxi', 'wenxi'),
    u('gA', 'guest', { company: 'FAKE_甲公司', companyKey: 'FAKE_CO_A', orgUnit: '' }), u('gB', 'guest', { company: 'FAKE_乙公司', companyKey: 'FAKE_CO_B', orgUnit: '' })];
  S.plans = [
    { _id: 'FAKE_PA1', _openid: 'FAKE_gA', companyKey: 'FAKE_CO_A', customerName: 'FAKE_甲公司', schemeCode: 'FAKE-PA-1001', status: 'pending', salesOpenid: 'FAKE_sales',
      orgUnit: '贸易分公司', truckNo: 'FAKE-TA-01', rows: [{ spec: 'HRB400E 12', weight: 1 }], planDate: '2026-10-01', createTime: at(10), rev: 1, logs: [], salesManager: 'FAKE_经理甲' },
    { _id: 'FAKE_PPOOL', _openid: 'FAKE_gA', companyKey: 'FAKE_CO_A', customerName: 'FAKE_甲公司', schemeCode: 'FAKE-PA-1002', status: 'customer_submitted',
      orgUnit: '贸易分公司', truckNo: 'FAKE-TA-05', rows: [{ spec: 'HRB400E 14', weight: 1 }], planDate: '2026-10-02', createTime: at(11), rev: 1, logs: [] },
    { _id: 'FAKE_PB1', _openid: 'FAKE_gB', companyKey: 'FAKE_CO_B', customerName: 'FAKE_乙公司', schemeCode: 'FAKE-PB-2001', status: 'pending', salesOpenid: 'FAKE_sales2',
      orgUnit: '集采分公司', stockOwner: '集采分公司', truckNo: 'FAKE-TB-02', trucks: [{ truckNo: 'FAKE-TB-03', rows: [{ spec: 'HRB400E 25', weight: 1 }] }], rows: [], planDate: '2026-10-03', createTime: at(12), rev: 1, logs: [] }
  ];
  S.orders = [
    { _id: 'FAKE_OS1', mode: 'out', code: 'FAKE-OUT-3001', salesOpenid: 'FAKE_sales', orgUnit: '贸易分公司', customerName: 'FAKE_甲公司', truck: 'FAKE-TA-01',
      items: [{ spec: 'HRB400E 12', weight: 1, truck: 'FAKE-TA-01' }], date: '2026-10-01', createTime: at(20), saleSettleNo: 'FAKEST0901', saleSettleStatus: 'settled' },
    { _id: 'FAKE_OS2', mode: 'out', code: 'FAKE-OUT-4001', ticketNo: 'SJTH-261004-001', salesOpenid: 'FAKE_sales2', orgUnit: '集采分公司', stockOwner: '集采分公司', wxStatus: 'done', customerName: 'FAKE_乙公司', truck: 'FAKE-TB-02',
      items: [{ spec: 'HRB400E 25', weight: 1, truck: 'FAKE-TB-02' }], date: '2026-10-02', createTime: at(21), saleSettleNo: 'FAKEST0902', saleSettleStatus: 'settled' },
    // 同一结算单的第二车（合成一行、吨数相加）；作废的那张不算
    { _id: 'FAKE_OS3', mode: 'direct', code: 'ZZ-DIR-1', salesOpenid: 'FAKE_sales', orgUnit: '贸易分公司', customerName: 'FAKE_甲公司', truck: 'ZZ-TZ-09',
      items: [{ spec: 'Q235 8', weight: 2.5 }], date: '2026-10-03', createTime: at(19), saleSettleNo: 'FAKEST0901', saleSettleStatus: 'settled' },
    { _id: 'FAKE_OSV', mode: 'out', code: 'ZZ-OUT-V', voided: true, salesOpenid: 'FAKE_sales', orgUnit: '贸易分公司', customerName: 'FAKE_甲公司', truck: 'ZZ-TZ-08',
      items: [{ spec: 'Q235 8', weight: 9 }], date: '2026-10-03', createTime: at(18), saleSettleNo: 'FAKEST0901', saleSettleStatus: 'settled' },
    { _id: 'FAKE_OIN', mode: 'in', code: 'FAKE-IN-5001', orgUnit: '集采分公司', party: 'FAKE_供应商', truck: 'FAKE-TC-03',
      items: [{ spec: 'HRB400E 16', weight: 1 }], date: '2026-10-02', createTime: at(22) }
  ];
  S.customer_stock_jobs = [
    { _id: 'FAKE_CSA', customerOpenid: 'FAKE_gA', companyKey: 'FAKE_CO_A', company: 'FAKE_甲公司', customerName: 'FAKE_甲提交人', code: 'FAKE-CS-6001', truck: 'FAKE-TA-01',
      status: 'pending_approval', direction: 'in', rows: [{ spec: 'HRB400E 12', weight: 1 }], date: '2026-10-01', createTime: at(30), logs: [] },
    { _id: 'FAKE_CSB', customerOpenid: 'FAKE_gB', companyKey: 'FAKE_CO_B', company: 'FAKE_乙公司', customerName: 'FAKE_乙提交人', code: 'FAKE-CS-7001', truck: 'FAKE-TB-02',
      status: 'done', direction: 'in', rows: [{ spec: 'HRB400E 25', weight: 1 }], date: '2026-10-02', createTime: at(31), logs: [] },
    // 下推按 reviewBy 名字会捞到、但单上记的审批人是别人（reviewByOpenid）——逐行再判（canReadCs）要拦下
    { _id: 'FAKE_CSC', customerOpenid: 'FAKE_gB', companyKey: 'FAKE_CO_B', company: 'FAKE_乙公司', code: 'FAKE-CS-8001', truck: 'FAKE-TD-04', reviewBy: 'FAKE_boss', reviewByOpenid: 'FAKE_bossX',
      status: 'done', direction: 'in', rows: [{ spec: 'HRB400E 25', weight: 1 }], date: '2026-10-02', createTime: at(29), logs: [] },
    // 没提交完的车：内部岗一律看不到，客户本公司看得到（56）
    { _id: 'FAKE_CSD', customerOpenid: 'FAKE_gA', companyKey: 'FAKE_CO_A', company: 'FAKE_甲公司', code: 'FAKE-CS-9001', truck: 'FAKE-TE-05',
      status: 'applying', direction: 'in', rows: [{ spec: 'HRB400E 12', weight: 1 }], date: '2026-10-02', createTime: at(5), logs: [] }
  ];
  S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = []; S.diff_cases = [];
}
async function q(who, kind, text, extra) { as('FAKE_' + who); return api.main(Object.assign({ action: 'qSearch', kind, q: text }, extra || {})); }
const ids = r => (r && r.ok && r.data && r.data.rows ? r.data.rows.map(x => x.bizId).sort().join(',') : 'FAIL:' + JSON.stringify(r));
const empty = r => r && r.ok && r.data.rows.length === 0 && r.data.cursor === '';

async function main() {
  seed();
  // ── 1.4 客户按公司 ──
  check(ids(await q('gA', 'no', 'FAKE-PA')) === 'FAKE_PA1,FAKE_PPOOL', '1.4 客户甲按单号搜到本公司两张计划');
  check(ids(await q('gA', 'no', 'FAKE-CS-6')) === 'FAKE_CSA', '1.4 客户甲按单号搜到本公司存货单');
  check(empty(await q('gA', 'no', 'FAKE-PB-2001')), '1.4 知道乙公司计划单号：搜不到');
  check(empty(await q('gA', 'no', 'FAKE-CS-7001')), '1.4 知道乙公司存货单号：搜不到');
  check(empty(await q('gA', 'truck', 'FAKE-TB-02')) && empty(await q('gA', 'truck', 'FAKETB03')), '1.4 换问法：按乙公司车号（单头、分车）都搜不到');
  check(empty(await q('gA', 'cust', 'FAKE_乙')), '1.4 换问法：按乙公司名搜不到');
  check(empty(await q('gA', 'spec', 'HRB400E 25')), '1.4 换问法：按乙公司的规格搜不到');
  check(empty(await q('gA', 'no', 'FAKE-OUT')) && empty(await q('gA', 'no', 'SJTH-261004')), '1.4 客户不搜单据（出库单号、提货单号都空）');
  check(empty(await q('gA', 'cust', 'FAKE_甲提交')), '1.4 存货单提交人人名不当客户名搜');
  { const a = await q('gA', 'no', 'FAKE-PB-2001'), b = await q('gA', 'no', 'FAKE-ZZ-9999');
    check(JSON.stringify(a) === JSON.stringify(b), '1.4 无权与不存在逐字同回包'); }
  // 客户换公司：甲公司的人去了丙公司，甲公司的单一张也搜不到
  seed(); S.users.find(x => x._openid === 'FAKE_gA').company = 'FAKE_丙公司'; S.users.find(x => x._openid === 'FAKE_gA').companyKey = 'FAKE_CO_C';
  check(empty(await q('gA', 'no', 'FAKE-PA')) && empty(await q('gA', 'no', 'FAKE-CS-6')) && empty(await q('gA', 'cust', 'FAKE_甲')) && empty(await q('gA', 'truck', 'FAKETA01')),
    '1.4 换公司：原公司的计划、存货单按单号、客户名、车号都搜不到（单归提交当时的公司）');
  // 换到乙公司：看到乙公司的，仍看不到甲公司的
  seed(); S.users.find(x => x._openid === 'FAKE_gA').company = 'FAKE_乙公司'; S.users.find(x => x._openid === 'FAKE_gA').companyKey = 'FAKE_CO_B';
  check(ids(await q('gA', 'no', 'FAKE-P')) === 'FAKE_PB1' && empty(await q('gA', 'no', 'FAKE-CS-6')), '1.4 换到乙公司：只搜到乙公司的，甲公司的仍搜不到');

  // ── 1.7 按单位 ──
  seed();
  check(ids(await q('ubos', 'no', 'FAKE-P')) === 'FAKE_PB1', '1.7 分公司领导按单号只搜到本单位计划');
  check(empty(await q('ubos', 'no', 'FAKE-PA-1001')), '1.7 知道别单位计划单号：搜不到');
  check(empty(await q('ubos', 'truck', 'FAKE-TA-01')), '1.7 别单位出库裁成只剩实物（车号、规格还在）——按车号也不进结果');
  check(empty(await q('ubos', 'spec', 'HRB400E 12')), '1.7 别单位出库按规格不进结果');
  check(empty(await q('ubos', 'cust', 'FAKE_甲')), '1.7 别单位客户名搜不到');
  check(empty(await q('ubos', 'no', 'FAKE-IN-5001')) && empty(await q('ubos', 'cust', 'FAKE_供应')), '1.7 入库单不论库里 orgUnit 写的什么都不归分公司：单号、供应商都搜不到');
  check(empty(await q('ubos', 'no', 'FAKE-CS')), '1.7 分公司领导不搜客户存货');
  { const r = await q('ubos', 'no', 'SJTH-261004');
    check(ids(r) === 'FAKE_OS2' && r.data.rows[0].title === 'SJTH-261004-001', '1.7 本单位出库按提货单号搜到，标题是下发的号'); }
  check(empty(await q('ubos', 'no', 'FAKE-OUT-4001')), 'B-1 出库内部单号已被提货单号顶替、不下发——不参与匹配');
  { const a = await q('ubos', 'no', 'FAKE-PA-1001'), b = await q('ubos', 'no', 'FAKE-ZZ-9999');
    check(JSON.stringify(a) === JSON.stringify(b), '1.7 无权与不存在逐字同回包'); }
  // 公司领导：客户存货只限待审批入库等几种
  check(ids(await q('boss', 'no', 'FAKE-CS')) === 'FAKE_CSA', '公司领导客户存货只搜到待他审批的；名字对上、审批人账号不是他的不给（同 qCustStockDoc）');
  check(empty(await q('admin', 'no', 'FAKE-CS-9')) && ids(await q('gA', 'no', 'FAKE-CS-9')) === 'FAKE_CSD', '没提交完的车内部岗搜不到、本公司客户搜得到（同 qCustStockDoc）');

  // ── 业务经理：换个问法查别人的单 ──
  check(ids(await q('sales', 'no', 'FAKE-')) === 'FAKE_OS1,FAKE_PA1,FAKE_PPOOL', '业务经理按单号只搜到本人名下和认领池（U-E13-2）');
  check(empty(await q('sales', 'no', 'FAKE-OUT-4001')) && empty(await q('sales', 'no', 'SJTH-261004')) && empty(await q('sales', 'no', 'FAKE-PB-2001')), '业务经理知道别人的单号：搜不到');
  check(empty(await q('sales', 'cust', 'FAKE_乙')), '业务经理拿别人的客户名搜：空');
  check(empty(await q('sales', 'spec', 'HRB400E 25')) && empty(await q('sales', 'truck', 'FAKE-TB-02')), '业务经理按别人的规格、车号搜：空');
  // 2026-10-05 终版合并期望值改（口径变化，不是为变绿）：V1-5 返修 b78480b7「认领池按单位」（poolUnitOk，canReadPlan 已吃）——
  //   认领池那张属贸易分公司，别单位（集采分公司）的业务经理不再看得到；同单位另一业务经理 sales3 照旧只搜到认领池那张。
  check(empty(await q('sales2', 'no', 'FAKE-PA')), '别单位业务经理：认领池那张也搜不到（认领池按单位）');
  check(ids(await q('sales3', 'no', 'FAKE-PA')) === 'FAKE_PPOOL', '同单位另一业务经理只搜到认领池那张');
  // 代办：sales2 休假、sales 代办——sales 看得到 sales2 在途计划（同 qPlanDoc 代办白名单）
  seed(); S.users.find(x => x._openid === 'FAKE_sales2').away = { byRole: 'admin', cover: 'FAKE_sales4', from: '2026-01-01', to: '2099-12-31' };
  check(ids(await q('sales4', 'no', 'FAKE-PB')) === 'FAKE_PB1' && empty(await q('sales4', 'no', 'SJTH-261004')), '代办：被代办人的在途计划能搜，出库单不能（同 qOrderDoc）');

  // ── 结算单（搜索-2 图结算行；读权同 qSettleDoc）──
  seed();
  { const r = await q('admin', 'no', 'FAKEST09'); const a = r.data.rows.find(x => x.bizId === 'FAKEST0901');
    check(ids(r) === 'FAKEST0901,FAKEST0902' && a.bizType === 'settle' && a.tag === '结算' && a.title === 'FAKEST0901' && a.status === '已完成' && a.stCode === 'completed' && a.parent === '/pages/list/index' &&
      JSON.stringify(a.cells) === JSON.stringify([{ k: '客户', v: 'FAKE_甲公司' }, { k: '吨数', v: '3.500' }]), '结算单按单号：同号合成一行、吨数相加、作废的不算'); }
  check(ids(await q('sales', 'no', 'FAKEST09')) === 'FAKEST0901' && ids(await q('sales3', 'cust', 'FAKE_甲')) === 'FAKE_PPOOL', '结算单：业务经理只搜到本人名下的（单号、客户名都一样）');   // 2026-10-05 终版合并：另一业务经理换成同单位的 sales3（认领池按单位，同上）
  check(ids(await q('ubos', 'no', 'FAKEST09')) === 'FAKEST0902' && ids(await q('ubos', 'cust', 'FAKE_')).indexOf('FAKEST0901') < 0, '1.7 结算单：分公司领导只搜到本单位的');
  check(empty(await q('purchase', 'no', 'FAKEST09')) && empty(await q('gA', 'no', 'FAKEST09')) && empty(await q('gA', 'cust', 'FAKE_甲')) === false &&
    ids(await q('gA', 'cust', 'FAKE_甲')).indexOf('FAKEST') < 0, '结算单：物采、客户都搜不到（同 qSettleDoc 不放这两岗）');
  check(ids(await q('admin', 'truck', 'ZZTZ09')).indexOf('FAKEST') < 0 && ids(await q('admin', 'spec', 'Q235')).indexOf('FAKEST') < 0, '结算单不按车号、规格搜');
  // ── 类型标、数格（搜索-2 图）──
  { const c = r => JSON.stringify((r.data.rows[0] || {}).cells), t = r => (r.data.rows[0] || {}).tag;
    const p1 = await q('gA', 'no', 'FAKE-PA-1001'), o1 = await q('admin', 'truck', 'faketb02'), o2 = await q('admin', 'spec', 'Q235'), p2 = await q('admin', 'cust', 'FAKE_乙公司'), i1 = await q('purchase', 'no', 'FAKE-IN');
    check(t(p1) === '计划' && c(p1) === JSON.stringify([{ k: '规格', v: 'HRB400E 12' }, { k: '吨数', v: '1.000' }]), '计划按单号：规格 · 吨数');
    check(o1.data.rows.some(x => x.tag === '出库单' && JSON.stringify(x.cells) === JSON.stringify([{ k: '车号', v: 'FAKE-TB-02' }, { k: '吨数', v: '1.000' }])), '出库单按车号：车号 · 吨数（取命中的那个车号）');
    check(t(o2) === '直发单' && c(o2) === JSON.stringify([{ k: '规格', v: 'Q235 8' }, { k: '吨数', v: '2.500' }]), '直发单按规格：规格 · 吨数');
    check(p2.data.rows.some(x => x.bizId === 'FAKE_PB1' && JSON.stringify(x.cells) === JSON.stringify([{ k: '客户', v: 'FAKE_乙公司' }, { k: '规格', v: 'HRB400E 25' }])), '计划按客户：客户 · 规格');
    check(ids(await q('admin', 'spec', 'HRB400E 25')).split(',').indexOf('FAKE_PB1') >= 0 && ids(await q('gB', 'spec', 'HRB400E 25')).split(',').indexOf('FAKE_PB1') >= 0, '分车计划的规格（trucks 里的 rows）也能搜到');
    check(t(i1) === '入库单' && (await q('gA', 'no', 'FAKE-CS-6001')).data.rows[0].tag === '寄存', '入库单、寄存的类型标'); }

  // ── 物采 ──
  seed();
  check(ids(await q('purchase', 'no', 'FAKE-')) === 'FAKE_OIN', '物采只搜到进货单');
  check(empty(await q('purchase', 'cust', 'FAKE_甲')) && empty(await q('purchase', 'truck', 'FAKE-TA-01')), '物采按出库客户名、车号搜不到');

  // ── 闻喜库 ──
  { const r = await q('wenxi', 'no', 'FAKE-PA-1001'); check(!r.ok, '闻喜库不放行 qSearch'); }

  // ── openid / companyKey / 额度不下发 ──
  { const all = [];
    for (const who of ['admin', 'keeper', 'boss', 'ubos', 'sales', 'purchase', 'gA', 'gB']) for (const k of [['no', 'FAKE-'], ['no', 'SJTH-26'], ['cust', 'FAKE_'], ['spec', 'HRB4'], ['truck', 'FAKET']]) all.push(await q(who, k[0], k[1]));
    const rows = [].concat(...all.map(r => (r.ok ? r.data.rows : [])));
    check(rows.length > 20 && rows.every(x => Object.keys(x).sort().join(',') === 'bizId,bizType,cells,parent,stCode,status,sub,tag,title' &&
      Array.isArray(x.cells) && x.cells.length <= 2 && x.cells.every(c => Object.keys(c).sort().join(',') === 'k,v')), '结果行只九个字段、数格只 {k,v}（字段闸 search）');
    const s = JSON.stringify(all);
    check(!/FAKE_(gA|gB|sales2?|admin|boss|ubos|keeper|purchase)\b|openid|companyKey|FAKE_CO_|fund|quota|额度/i.test(s), '回包不带 openid、companyKey、额度'); }

  // ── 输入 ──
  { const r1 = await q('admin', 'no', 'FAK'), r2 = await q('admin', 'truck', 'FAKE'), r3 = await q('admin', 'cust', 'F'), r4 = await q('admin', 'bad', 'FAKE-PA');
    check(!r1.ok && !r2.ok && !r3.ok && !r4.ok, '最短长度：单号 4、车号 5、客户 2；类别不对拒'); }
  { const r = await q('admin', 'cust', '((');
    check(empty(await q('admin', 'no', 'FAKE.*')) && empty(await q('admin', 'cust', '.*.*')) && empty(r), '输入先转义：正则元字符按原字面搜，不成句的正则也不报错'); }
  check(ids(await q('admin', 'truck', ' fake ta 01 ')) === 'FAKE_CSA,FAKE_OS1,FAKE_PA1', '车号去分隔、不分大小写（同 plateKey）');
  { const r = await q('admin', 'no', 'FAKE-', { limit: 3 });
    const r2 = await q('admin', 'no', 'FAKE-', { limit: 3, cursor: r.data.cursor });
    const r3 = await q('admin', 'no', 'FAKE-', { limit: 3, cursor: r2.data.cursor });
    check(r.data.rows.length === 3 && r.data.cursor === '3' && r2.data.rows.length === 3 && r3.data.rows.length === 2 && r3.data.cursor === '' &&
      r.data.rows[0].bizId === 'FAKE_CSB', '分页：按建单时间倒序、游标接续（八条：出库 FAKE-OUT-4001 已被提货单号顶替不算、没提交完的车不算）'); }
  // ── B-3 每类扫描上限 200 ──
  seed();
  for (let i = 0; i < 205; i++) S.plans.push({ _id: 'FAKE_CAP' + i, _openid: 'FAKE_gA', companyKey: 'FAKE_CO_A', customerName: 'FAKE_甲公司', schemeCode: 'FAKE-CAP-' + i,
    status: 'pending', orgUnit: '贸易分公司', rows: [], createTime: at(100 + i), logs: [] });
  { let cur = '', n = 0, sawOld = false;
    for (let k = 0; k < 10; k++) { const r = await q('admin', 'no', 'FAKE-CAP', { limit: 50, cursor: cur }); n += r.data.rows.length; sawOld = sawOld || r.data.rows.some(x => x.bizId === 'FAKE_CAP0'); cur = r.data.cursor; if (!cur) break; }
    check(n === 200 && !sawOld, 'B-3 每类最多扫 200 行，取完就停（最老的不在）'); }
  // ── 只读 ──
  seed(); const before = JSON.stringify([S.plans, S.orders, S.customer_stock_jobs]);
  await q('admin', 'no', 'FAKE-'); await q('gA', 'no', 'FAKE-');
  check(JSON.stringify([S.plans, S.orders, S.customer_stock_jobs]) === before, '搜索只读，不补写业务单');
  console.log('d780 passed ' + count);
}
main().catch(e => { console.error(e); process.exitCode = 1; });
