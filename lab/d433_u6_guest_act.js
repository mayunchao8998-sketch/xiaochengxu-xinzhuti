// d433 · 2026-09-27 代码：U6（第十一轮落实单；Codex E11）客户看转人工件——内部动作键留服务端，客户只拿映射后的文字、原单号、状态、接手岗位；
// 逐个内部动作键（DIFF_MANUAL_ACTS 九个）走客户存货详情 / 计划详情（出库单）/ 差异件三条读法，断言客户拿到的内容没有内部词；内部岗照看原键；前端客户行用 act / post
const H = require('./h83_common');
const { S, A, RID, seed, call, say } = H;
const path = require('path');
const ok = H.mkOk();
const ACTS = ['放货确认', '补账', '补认批次', '恢复执行', '差异结案', '申请重拍', '同意重拍', '退回闻喜库', '其他'];
const WANT = { '放货确认': '出库暂不能办理', '恢复执行': '出库暂不能办理', '补账': '存货账目核对', '补认批次': '存货账目核对', '差异结案': '存货账目核对',
  '申请重拍': '资料核对', '同意重拍': '资料核对', '退回闻喜库': '资料核对', '其他': '人工核对' };
const BAD = /补账|重拍|合并|补认|批次|结案|退回|闻喜库|放货确认|恢复执行/;
const S20 = 'Φ20×12000', SP = 'Φ20×12', TR1 = '晋A10001';
const R = (spec, p) => ({ spec: spec, pieces: p, weight: p * 2 });
const JIN = { _id: 'jin', code: 'KH-RK-20260927-001', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'completed', ledgered: true, truck: '晋测A0009',
  rows: [R(S20, 10)], actualRows: [R(S20, 10)], wenxiBills: [{ ver: 1 }], logs: [], rev: 5 };
function baseCs() { seed('open'); S.customer_stock_jobs = [JSON.parse(JSON.stringify(JIN))]; S.customer_stock_ledger = []; S.diff_cases = []; }
function baseOrd() {
  seed('open');
  S.plans = [{ _id: 'P1', code: 'JH-1', _openid: 'o-g', companyKey: A, company: A, byRole: 'guest', status: 'done', date: '2026-09-20', orderIds: ['O1'],
    rows: [{ spec: SP, weight: 25.6 }], trucks: [{ truck: TR1 }], logs: [], rev: 3 }];
  S.orders = [{ _id: 'O1', code: 'SJTH-T-O1', mode: 'out', date: '2026-09-20', party: A, truck: TR1, driver: '张三', driverPhone: '', exported: true, voided: false,
    salesOpenid: 'o-other', orgUnit: '公司领导', planId: 'P1', items: [{ spec: SP, weight: 25.6, pieces: 64, truck: TR1, salePrice: 3500 }], logs: [], rev: 1, createTime: new Date() }];
  S.diff_cases = [];
}
const man = () => (S.diff_cases || []).filter(d => d.kind === '转人工');
const chk = (v, act, bc, m) => {
  const j = JSON.stringify(v || {});
  ok(!!v && !BAD.test(j) && v.act === WANT[act] && v.post === '库管' && v.bizCode === bc && v.statusLabel === '处理中' && !v.spec,
    (act === '补账' || act === '申请重拍' ? '★ ' : '') + m + '「' + act + '」：客户拿「' + (v && v.act) + '」、' + (v && v.post) + '、' + (v && v.bizCode) + '，没有内部词（' + j.slice(0, 160) + '）');
};
(async () => {
  console.log('\n【d433】U6 客户看转人工件：动作映射');

  // ── 一、客户存货：客户开件 → 库管打开落人 → 客户读客户存货详情、差异件
  for (const act of ACTS) {
    baseCs();
    let r = await call('o-g', { action: 'openManual', reqId: RID('d433-cs-' + act), id: 'jin', act: act });
    const id = r.ok && r.data.id;
    await call('o-k', { action: 'qDiffCase', id: id });
    ok(man()[0] && man()[0].handlerRole === 'keeper' && man()[0].spec === act, 'U6-1 ' + act + '：开件、库管首开落人、库里仍存原键（' + say(r) + '）');
    r = await call('o-g', { action: 'qCustStockDoc', id: 'jin' });
    const gd = ((r.data && r.data.job && r.data.job.diffs) || []).filter(d => d.kind === '转人工')[0];
    chk(gd, act, JIN.code, 'U6-1b 客户存货详情');
    r = await call('o-g', { action: 'qDiffCase', id: id });
    chk(r.data && (r.data.diff || r.data.case || r.data), act, JIN.code, 'U6-1c 差异件');
    r = await call('o-k', { action: 'qDiffCase', id: id });
    ok(r.ok && JSON.stringify(r.data).indexOf(act) >= 0, 'U6-1d 库管看同一件：照看原键「' + act + '」');
  }

  // ── 二、出库单：客户按计划 + 第几张开件 → 库管落人 → 客户读计划详情（原单号换车号）、差异件
  for (const act of ACTS) {
    baseOrd();
    let r = await call('o-g', { action: 'openManual', reqId: RID('d433-o-' + act), biz: 'order', plan: 'P1', i: 0, act: act });
    const id = r.ok && r.data.id;
    await call('o-k', { action: 'qDiffCase', id: id });
    ok(man()[0] && man()[0].handlerRole === 'keeper' && man()[0].spec === act, 'U6-2 出库单 ' + act + '：开件、库管落人（' + say(r) + '）');
    r = await call('o-g', { action: 'qPlanDoc', id: 'P1' });
    const pd = ((r.data && r.data.plan && r.data.plan.diffs) || [])[0];
    chk(pd, act, TR1, 'U6-2b 计划详情');
    ok(!/SJTH-T-O1/.test(JSON.stringify(r.data && r.data.plan && r.data.plan.diffs || [])), 'U6-2c 计划详情里的件：不带内部单号');
    r = await call('o-g', { action: 'qDiffCase', id: id });
    chk(r.data && (r.data.diff || r.data.case || r.data), act, TR1, 'U6-2d 差异件');
  }

  // ── 三、前端：客户行用 act / post，内部岗行照看 spec / handler
  require('./mpload');
  const { mkPage } = require('./mpload');
  const pg = mkPage('pages/detail/index.js', { me: { role: 'guest', _openid: 'o-g', status: 'active' }, alert() {}, modal() {}, call: async () => ({}) });
  pg._guest = true;
  let rows = pg._oDiffRows([{ _id: 'd1', code: 'CY-1', kind: '转人工', spec: '', act: '存货账目核对', post: '库管', bizCode: TR1, status: 'open', statusLabel: '处理中' }]);
  ok(rows[0] && rows[0].t === '转人工 存货账目核对 ' + TR1 && rows[0].who === '库管', '★ U6-3 前端客户行：动作文字 + 车号、接手岗位（' + JSON.stringify(rows[0]) + '）');
  pg._guest = false;
  rows = pg._oDiffRows([{ _id: 'd1', code: 'CY-1', kind: '转人工', spec: '补账', handler: '人k', bizCode: 'SJTH-T-O1', status: 'open' }]);
  ok(rows[0] && rows[0].t === '转人工 补账' && rows[0].who === '人k', 'U6-3b 前端内部岗行：照看原键和经手人（' + JSON.stringify(rows[0]) + '）');
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'miniprogram/pages/detail/index.js'), 'utf8');
  const o57 = (src.match(/const o57 = [\s\S]*?who: [^\n]*/) || [''])[0];
  ok(/\(d\.act \? ' ' \+ d\.act : ''\)/.test(o57) && /this\._guest \? \(d\.post \|\| ''\) : \(d\.handler \|\| ''\)/.test(o57), '★ U6-3c 前端客户存货详情行：带 act、客户看 post');
  const wx = require('fs').readFileSync(path.join(__dirname, '..', 'miniprogram/pages/detail/index.wxml'), 'utf8');
  ok(/\{\{item\.st\}\}\{\{item\.who \? '\u3000' \+ item\.who : ''\}\}/.test(wx) && !/\{\{item\.st\}\}\{\{item\.who \? ' · ' \+ item\.who : ''\}\}/.test(wx), 'U6-3d 客户计划块：状态后带接手岗位（问113-A 起全角空格分隔，不再用「·」）');

  ok.end('d433');
})().catch(e => { console.error(e); process.exit(1); });
