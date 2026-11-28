// -*- coding: utf-8 -*-
// d3703 · 2026-10-25 问108-10：领导批准确认弹窗加两行——本单 FIFO 毛利、批准后余预付（客户可用预付 − 本单应付）
//   服务端：qPlans 待审卡与 qPlanDoc 同带 ppLeft；只给公司领导（无单位范围）与运维；信用单／直发／寄存货／台账读不出或没记录都不带
//   前端：planActs.approve 的确认内容含「本单 FIFO 毛利 … 元」「批准后余预付 … 元」两行
//   反证：变异体子进程内存替换，必须只让对应断言变红
// 用法：node lab/d3703_q108_approve_confirm.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3703_MUT ? JSON.parse(process.env.D3703_MUT) : null;
{
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
    const hit = fp && MUT ? MUT.list.filter(m => fp.endsWith(m.file)) : [];
    if (!hit.length) return s;
    let t = String(s);
    for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file + ' ' + m.from.slice(0, 60)); process.exit(3); } t = t.split(m.from).join(m.to); }
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  if (MUT) {
    const M = require('module'), js = M._extensions['.js'];
    M._extensions['.js'] = function (mod, filename) {
      const fp = filename.replace(/\\/g, '/'), hit = MUT.list.filter(m => fp.endsWith(m.file));
      if (!hit.length) return js(mod, filename);
      let t = orig.call(fs, filename, 'utf8');
      for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file); process.exit(3); } t = t.split(m.from).join(m.to); }
      mod._compile(t, filename);
    };
  }
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const ROOTP = path.join(__dirname, '..');
const R = {}; let bad = 0;
const ok = (id, c, m) => { if (R[id] === undefined) R[id] = true; R[id] = R[id] && !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };

const SPEC = 'Φ20×12000';
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
const api = load('cloudfunctions/api/index.js');
// 2026-11-01 问361（登记没跟上，只收严）：夹具单位由 物资贸易总部 换成 仓储物流分公司（非 FULL_UNITS、非寄存单位，才算「分公司领导」；贸易分公司领导＝公司领导不行）——本部现为寄存单位（consignUnitOf 非空，fundSeeOk 自带拦截），分公司领导读不到这张自营计划，
//   「不外泄」成了空过，X2 反证咬不住；换成自营单位后卡必须读得到（下面 S可见 断言），X2 去掉 fundSeeOk 才会真红。
const U = [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'bu', _openid: 'o-bu', name: '分公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '仓储物流分公司', unitScope: ['仓储物流分公司'] },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '仓储物流分公司' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '仓储物流分公司' }];
const IN = (id, date, w, pr) => ({ _id: id, code: 'RK-' + id, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr, costAmount: w * pr }], logs: [], createTime: new Date() });
const CUST = '演练客户';
const plan = (id, extra) => Object.assign({ _id: id, schemeCode: 'FA-' + id, status: 'pending', _openid: 'o-s', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '仓储物流分公司', customerName: CUST, projectName: '项目',
  address: '山西省运城市', planDate: TODAY, delivery: 'self', payMode: 'prepay', rows: [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', weight: 8, quotePrice: 3800 }],
  trucks: [], logs: [], totalWeight: 8, createTime: new Date() }, extra || {});
const seed = (ledgerFen, plans) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U)); S.orders = [IN('A', ago(30), 20, 3000)]; S.prices = [];
  S.plans = plans;
  ['requests', 'counters', 'oplogs', 'exports', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports'].forEach(k => { S[k] = []; });
  S.cust_credit_ledger = ledgerFen === null ? [] : [{ _id: 'cc1', companyKey: CUST, kind: 'deposit', amountFen: ledgerFen, date: ago(2), refCode: '', reverseOf: '', idemKey: 'k1' }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }]; S.config = [{ _id: 'subscribe' }];
};
const call = async (who, a) => { as(who); return api.main(a); };
const card = async (who, id) => { const r = await call(who, { action: 'qPlans', status: 'pending' }); return r.ok ? (r.data || []).find(x => x._id === id) : undefined; };
const doc = async (who, id) => { const r = await call(who, { action: 'qPlanDoc', id }); return r.ok ? r.data.plan : undefined; };
async function main() {
  // 应付 8×3800＝30,400 元；台账 50,000 元 → 余 19,600.00
  seed(5000000, [plan('P1'), plan('P2', { payMode: 'credit' }), plan('P3', { mode: 'direct' }), plan('P4', { stockOwner: '内部单位甲' }), plan('P5', { customerName: '无台账客户' })]);
  for (const [who, nm] of [['o-b', '公司领导'], ['o-a', '运维']]) {
    const c = await card(who, 'P1'), d = await doc(who, 'P1');
    ok('S卡' + nm, c && c.ppLeft === '19,600.00', nm + ' 待审卡 ppLeft ' + (c && c.ppLeft) + ' 手算 19,600.00');
    ok('S详情' + nm, d && d.ppLeft === '19,600.00', nm + ' 计划详情 ppLeft ' + (d && d.ppLeft));
  }
  for (const [who, nm] of [['o-bu', '分公司领导'], ['o-s', '业务经理'], ['o-k', '库管']]) {
    const c = await card(who, 'P1'), d = await doc(who, 'P1');
    ok('S可见' + nm, !!c && !!d, nm + ' 读得到这张待审卡与详情（非空过）');
    ok('S不外泄' + nm, (!c || c.ppLeft === undefined) && (!d || (d.ppLeft === undefined && JSON.stringify(d).indexOf('19,600') < 0)), nm + ' 卡与详情都不带 ppLeft（卡 ' + (c ? '有' : '无') + '，详情 ' + (d ? '有' : '无') + '）');
  }
  { const r = await call('o-b', { action: 'qPlans', status: 'pending' }), L = r.data || [];
    const f = id => (L.find(x => x._id === id) || {});
    ok('S信用单', f('P2').ppLeft === undefined, '先货后款的单不带');
    ok('S直发', f('P3').ppLeft === undefined, '直发单不带');
    ok('S寄存货', f('P4').ppLeft === undefined, '寄存货单不带');
    ok('S无台账', f('P5').ppLeft === undefined, '台账没记录的客户不带'); }
  seed(1000000, [plan('P1')]);
  { const c = await card('o-b', 'P1'); ok('S负数', c && c.ppLeft === '-20,400.00', '预付 10,000 元、应付 30,400 元：余 ' + (c && c.ppLeft) + ' 手算 -20,400.00'); }
  seed(null, [plan('P1')]);
  { const c = await card('o-b', 'P1'); ok('S空台账', c && c.ppLeft === undefined, '没台账记录不带'); }
  seed(5000000, [plan('P1')]); S.cust_credit_ledger.push({ _id: 'bad', companyKey: CUST, kind: 'deposit', amountFen: 1.5, date: ago(1) });
  { const c = await card('o-b', 'P1'); ok('S台账异常', c && c.ppLeft === undefined, '台账有非整数分的坏记录：不带数（' + (c && c.ppLeft) + '）'); }
  // 前端：弹窗内容
  {
    const PA = require(path.join(ROOTP, 'miniprogram/utils/planActs.js'));
    const run = p => { let got = null; PA.approve(p, { busy() {}, isBusy() { return false; }, ok() {}, reload() {}, confirm(o) { got = o; } }, {}); return got; };
    const base = { _id: 'P1', schemeCode: 'FA-P1', w: 8 };
    const o1 = run(Object.assign({}, base, { gross: '6,100.00', ppLeft: '19,600.00' }));
    const L1 = o1 ? o1.content.split('\n') : [];
    ok('F两行', L1[0] === '本单 FIFO 毛利 6,100.00 元' && L1[1] === '批准后余预付 19,600.00 元', '弹窗前两行 [' + L1.join(' ／ ') + ']');
    const o2 = run(Object.assign({}, base, { pl: { fifo: true, grossText: '−1,100.00' }, ppLeft: '-20,400.00', credit: true, amt: '1' }));
    const L2 = o2 ? o2.content.split('\n') : [];
    ok('F卡口径', L2[0] === '本单 FIFO 毛利 −1,100.00 元' && L2[1] === '批准后余预付 -20,400.00 元' && L2.length === 3, '审批卡口径（pl.grossText）与负数 [' + L2.join(' ／ ') + ']');
    const o3 = run(Object.assign({}, base, { pl: { fifo: false, grossText: '999' } }));
    ok('F暂估不入', o3 && o3.content === '', '非 FIFO 暂估毛利不进弹窗、无余预付则无两行（[' + (o3 && o3.content) + ']）');
    const o4 = run(Object.assign({}, base, { ppLeft: '5.00' }));
    ok('F只有余预付', o4 && o4.content === '批准后余预付 5.00 元', '只有余预付时只一行 [' + (o4 && o4.content) + ']');
  }
  // 接线：详情、审批页把服务端数传进来
  {
    const dj = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/detail/index.js'), 'utf8'), pj = fs.readFileSync(path.join(ROOTP, 'miniprogram/pages/planapprove/logic.js'), 'utf8');
    ok('W详情接线', /gross: rv\.pl4 && rv\.pl4\.status === 'ok' \? rv\.pl4\.fifoGrossText : '', ppLeft: p\.ppLeft \|\| ''/.test(dj), '详情 _planArg 带 gross、ppLeft');
    ok('W审批页接线', /ppLeft: p\.ppLeft \|\| ''/.test(pj), '审批页 fmtPlan 带 ppLeft');
    const reg = fs.readFileSync(path.join(ROOTP, 'cloudfunctions/api/fieldreg.js'), 'utf8');
    ok('W登记', /ppLeft: \{ c: 'D', only: \['admin', 'boss'\] \}/.test(reg), 'fieldreg REG.plan 登记 ppLeft（admin、boss）');
  }
  console.log('RESULT ' + JSON.stringify(R));
  if (MUT) process.exit(0);
  const A = 'cloudfunctions/api/index.js';
  const MUTS = [
    { id: 'X1 余额不扣应付', list: [{ file: A, from: 'sum.availableFen - need', to: 'sum.availableFen' }], want: ['S卡公司领导', 'S卡运维', 'S详情公司领导', 'S详情运维', 'S负数'] },
    { id: 'X2 不限领导', list: [{ file: A, from: "if (!fundViewOk(me) || !p || p.mode === 'direct'", to: "if (!p || p.mode === 'direct'" }], want: ['S不外泄分公司领导'] },
    { id: 'X3 信用单也带', list: [{ file: A, from: "|| p.payMode === 'credit' || p.payTerm === 'credit' || p.channel === 'internal') return '';", to: "|| p.channel === 'internal') return '';" }], want: ['S信用单'] },
    { id: 'X4 台账异常也带数', list: [{ file: A, from: "if (!sum || sum.state !== 'ok' || !Number.isSafeInteger(sum.availableFen) ||", to: "if (!sum || " }], want: ['S空台账', 'S台账异常', 'S无台账'] },
    { id: 'X5 详情不带', list: [{ file: A, from: "if (px.ppLeft) out.ppLeft = px.ppLeft;", to: "" }], want: ['S详情公司领导', 'S详情运维'] },
    { id: 'X6 弹窗去掉毛利行', list: [{ file: 'miniprogram/utils/planActs.js', from: "if (gt) warn.unshift(", to: "if (false) warn.unshift(" }], want: ['F两行', 'F卡口径'] },
    { id: 'X7 弹窗去掉余预付行', list: [{ file: 'miniprogram/utils/planActs.js', from: "if (p.ppLeft) warn.splice", to: "if (false) warn.splice" }], want: ['F两行', 'F卡口径', 'F只有余预付'] }
  ];
  for (const m of MUTS) {
    const env = Object.assign({}, process.env, { D3703_MUT: JSON.stringify({ list: m.list }) });
    const o = cp.spawnSync(process.execPath, [__filename], { env, encoding: 'utf8', maxBuffer: 64 << 20, timeout: 280000 });
    const mm = /RESULT (\{.*\})/.exec(o.stdout || ''), got = mm ? JSON.parse(mm[1]) : null, red = got ? Object.keys(got).filter(x => !got[x]) : [];
    ok(m.id, got && m.want.every(x => red.indexOf(x) >= 0) && red.every(x => m.want.indexOf(x) >= 0), '反证应红 ' + m.want.join('、') + '，实红 ' + (red.join('、') || (got ? '无' : '子进程没跑完：' + String(o.stdout || o.stderr || '').slice(-200))));
  }
  console.log(bad ? '❌ d3703 ' + bad + ' 项不过' : '✅ d3703 全过（服务端 ppLeft＋弹窗两行＋接线＋反证 ' + MUTS.length + ' 条）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); console.log('RESULT ' + JSON.stringify(R)); process.exit(1); });
