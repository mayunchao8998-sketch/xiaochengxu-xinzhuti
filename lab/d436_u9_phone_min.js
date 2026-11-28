// d436 · 2026-09-27 代码：U9（第十一轮落实单；Codex E13）司机电话最低合法性
// 写动作带进来的 driverPhone：去掉不可见字符后有数字的，必须 1 开头 11 位纯数字（全角数字按半角核）；没数字算没填（删空另有规则）；带 * 归打码闸。
// 只查位数和纯数字，不做归属地、实名、短信。拒的时候零副作用。
// 2026-10-04 用户定第 3 条（「电话号码不用卡那么死」）期望值改（口径变化，不是为变绿）：不再按位数 / 纯数字拦，只去零宽、控制字符和首尾空格再存；
//   ①②③ 原「拒」改成「照收、不出 11 位提示、存归一后的串」；436-9 全角转半角照旧；打码值（带 *）照旧归打码闸。新规专核在 d882
const { S, call, seed, snap, say, mkOk, A, RID } = require('./h83_common');
let N = 0;
const ok = mkOk();
const MSG = '司机电话要 11 位数字';
const SP = 'Φ14×9000';
const bad = r => !!r && !r.ok && r.msg === MSG;
const job = { _id: 'j1', code: 'KH-j1', customerOpenid: 'o-g', _openid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'keeper_export',
  truck: '晋测A0001', driver: '张三', driverPhone: '13900000000', rows: [{ spec: SP, pieces: 10, weight: 26.03 }], wenxiBills: [], logs: [], rev: 1 };
const one = ph => ({ action: 'submitCustStock', reqId: RID('d436-' + (++N)), direction: 'in', truck: '晋测A0009', driver: '王五', driverPhone: ph, rows: [{ spec: SP, pieces: 2, weight: 5.206 }] });
const multi = ph => ({ action: 'submitCustStock', reqId: RID('d436-' + (++N)), direction: 'out',
  trucks: [{ truck: '晋测A0001', driver: '甲', driverPhone: '13800000001', rows: [{ spec: SP, pieces: 1, weight: 2.603 }] }, { truck: '晋测A0002', driver: '乙', driverPhone: ph, rows: [{ spec: SP, pieces: 1, weight: 2.603 }] }] });
(async () => {
  let r, s0;
  // ① 原「明显垃圾、错位数、非 1 开头、带分隔符」：照收，存的就是填的（没有看不见字符）
  const JUNK = [['123', '三位'], ['1380000000', '十位'], ['138000000001', '十二位'], ['23800000000', '非 1 开头'], ['abc13800000', '夹字母'], ['138-0000-0000', '带横杠'], ['138 0000 0000', '带空格'], ['00000000000x', '垃圾']];
  for (const [ph, tag] of JUNK) {
    seed('open');
    r = await call('o-g', one(ph));
    ok(r.ok && (S.customer_stock_jobs || []).some(j => j.driverPhone === ph), '★ 436-1 客户存货单车提交「' + tag + '」照收、原样存（' + say(r) + '）');
  }
  seed('open');
  r = await call('o-g', multi('1380000'));
  ok(r.ok, '★ 436-2 客户存货多车提交：第二车电话七位，照收（' + say(r) + '）');
  seed('open'); S.customer_stock_jobs = [JSON.parse(JSON.stringify(job))];
  r = await call('o-g', { action: 'applyCustChange', id: 'j1', rows: job.rows, driverPhone: '1390000000', reason: '换号' });
  ok(r.ok && S.customer_stock_jobs[0].versions.slice(-1)[0].head.driverPhone === '1390000000', '★ 436-3 客户存货改单换成十位号：照收（' + say(r) + '）');
  seed('open'); S.customer_stock_jobs = [JSON.parse(JSON.stringify(job))];
  r = await call('o-g', { action: 'applyCustChange', id: 'j1', rows: job.rows, driverPhone: '13922223333', reason: '换号' });
  ok(r.ok && S.customer_stock_jobs[0].versions.slice(-1)[0].head.driverPhone === '13922223333', '436-3b 同一张改成合法号：收（' + say(r) + '）');
  // ② 计划、库管补车、导出、改单申请：原在入口拒的错号，现在不出 11 位提示（这几条事件本身不全，可能因别的缘故拒，只核不是电话拒）
  const EV = [
    ['o-s', { action: 'submitPlan', trucks: [{ truckNo: '晋测A0001', driver: '甲', driverPhone: '138000', driverIdNo: '000000199001010011', rows: [{ spec: SP, weight: 10 }] }] }, '业务经理提计划'],
    ['o-g', { action: 'submitPlan', trucks: [{ truckNo: '晋测A0001', driver: '甲', driverPhone: '1380000000x', driverIdNo: '000000199001010011', rows: [{ spec: SP, weight: 10 }] }] }, '客户提计划'],
    ['o-s', { action: 'fillLockTrucks', id: 'p1', trucks: [{ truckNo: '晋测A0001', driver: '甲', driverPhone: '12', driverIdNo: '000000199001010011' }] }, '锁价补车'],
    ['o-k', { action: 'savePlanTrucks', id: 'o1', rows: [{ truck: '晋测A0001', driver: '甲', driverPhone: '1380000000' }] }, '库管补车辆'],
    ['o-k', { action: 'markPlanExported', id: 'o1', rev: 1, rows: [{ truck: '晋测A0001', driver: '甲', driverPhone: '0351-1234567', driverIdNo: '000000199001010011' }] }, '库管导出带车辆'],
    ['o-s', { action: 'applyRequest', orderId: 'o1', cars: [{ truck: '晋测A0001', driver: '甲', driverPhone: '138000000000' }] }, '改单申请'],
    ['o-g', { action: 'updateMyPlan', id: 'p1', trucks: [{ truckNo: '晋测A0001', driverPhone: 13800000 }] }, '客户改计划（数字类型）']
  ];
  for (const [who, ev, tag] of EV) {
    seed('open');
    r = await call(who, ev);
    ok(!bad(r) && !/11 位/.test(String(r && r.msg)), '★ 436-4 ' + tag + '：不按电话格式拒（' + say(r) + '）');
  }
  // ③ 不误伤：合法号、全角数字、打码值、只有不可见字符（算没填）、空串、读动作
  const NOT = [['13800000001', '合法号'], ['１３８０００００００１', '全角 11 位'], [' 13800000001 ', '首尾空格'], ['​', '零宽（算没填）'], ['', '空串'], ['138****0001', '打码值（归打码闸）']];
  for (const [ph, tag] of NOT) {
    seed('open');
    r = await call('o-g', one(ph));
    ok(!bad(r), '★ 436-5 「' + tag + '」不按错号拒（' + say(r) + '）');
  }
  seed('open');
  r = await call('o-g', one('13800000001'));
  ok(r.ok && S.customer_stock_jobs.some(j => j.driverPhone === '13800000001'), '436-6 合法号照常建单（' + say(r) + '）');
  // 2026-09-27 U10 批（审核 5ia 问）：放行的全角 / 零宽 / 首尾空格号写库前规范成半角 11 位
  for (const [ph, tag, want] of [['１３８０００００００２', '全角', '13800000002'], ['1380000\u200B0002', '夹零宽', '13800000002'], [' 13800000002\u3000', '首尾空格（含全角空格）', '13800000002'], ['\uFEFF１３８0000000２', '混合', '13800000002']]) {
    seed('open');
    r = await call('o-g', one(ph));
    const j = (S.customer_stock_jobs || []).find(x => x.driverPhone && /[2２]$/.test(String(x.driverPhone)));
    ok(r.ok && !!j && j.driverPhone === want, '★ 436-9 「' + tag + '」入库是半角 11 位（' + say(r) + ' / 存的 ' + JSON.stringify(j && j.driverPhone) + '）');
  }
  seed('open');
  r = await call('o-s', { action: 'qPlans', driverPhone: '123' });
  ok(!bad(r), '436-7 读动作不查（' + say(r) + '）');
  seed('open');
  r = await call('o-s', { action: 'reqVerifyOpen', reqId: 'rx', body: { action: 'submitPlan', trucks: [{ driverPhone: '123' }] } });
  ok(!bad(r), '436-8 转核实带的原请求体不查（' + say(r) + '）');
  ok.end('d436');
})().catch(e => { console.error(e); process.exit(1); });
