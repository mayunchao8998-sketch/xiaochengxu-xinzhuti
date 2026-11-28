// -*- coding: utf-8 -*-
// d3788 问141-01：审批页顶，待批单里有毛利为负（G10）或成交价低于近期价（G11）时出汇总条。
//   服务端：qPlans pending 对能批的公司领导／运维，在待审卡上挂 ldr（规则复用 RMD.g10／g11，订单只读一次）；
//          分公司／科室领导、业务经理一律没有 ldr；fieldreg 登记只给 admin、boss。
//   前端：utils/aipleader.js ldrStrip 汇总三格（亏损（张）、卖低了（张）、最低每吨毛利（元）），按钮去亏损最重的那张。
//   反证：把关键判定改坏（亏损判定、岗位闸、前端计数），断言必须变红。
const fs = require('fs'), path = require('path'), Module = require('module');
const ROOT = path.join(__dirname, '..');
const { load, S, as } = require('./load');
let bad = 0, n = 0, mute = 0;
const ok = (c, m) => { if (mute) return; n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000';
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
const IN = (id, code, date, w, pr) => ({ _id: id, code, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] });
const BASE = () => [IN('A', 'A', ago(30), 40, 1000), IN('B', 'B', ago(20), 25, 900), IN('C', 'C', ago(10), 60, 1010)];
const OUT = i => ({ _id: 'O' + i, code: 'CK' + i, mode: 'out', date: ago(3 + i), voided: false, party: '别家', planId: 'X' + i, orgUnit: '公司领导', items: [{ spec: SPEC, weight: 1, salePrice: 1100 }] });
const users = () => [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const plan = (id, w, pr, org) => {
  const rows = [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: w, quotePrice: pr }];
  return { _id: id, schemeCode: 'FA-' + id, status: 'pending', _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: org || '物资贸易总部', customerName: '演练客户', projectName: '项目', address: '山西省运城市',
    planDate: TODAY, delivery: 'self', payMode: 'credit', rows, trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows }], totalWeight: w, logs: [], createTime: new Date(Date.parse('2026-10-15T01:00:00Z')) };
};
const seed = (orders, plans) => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.users = users(); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = plans; S.prices = []; S.requests = []; S.counters = []; S.oplogs = []; };
const pend = async (api, who) => { as(who); const r = await api.main({ action: 'qPlans', status: 'pending' }); return r.ok ? (r.data || []) : []; };
const byId = (l, id) => l.find(x => x._id === id) || {};

const UF = path.join(ROOT, 'miniprogram/utils/aipleader.js'), USRC = fs.readFileSync(UF, 'utf8');
const loadU = src => { const m = new Module(UF); m.filename = UF; m.paths = [path.join(ROOT, 'miniprogram/utils')]; m._compile(src, UF); return m.exports; };
const ACT = ['reviewPlan'];
const card = (id, code, d, acts) => ({ _id: id, schemeCode: code, acts: acts || ACT, ldr: d });
function clientSuite(U, tag) {
  const o = {};
  const l5 = [card('p1', 'JH-031', { loss: 1, low: 0, ton: -86 }), card('p2', 'JH-032', { loss: 1, low: 1, ton: -20.5 }), card('p3', 'JH-033', { loss: 0, low: 1, ton: null }), card('p4', 'JH-034'), card('p5', 'JH-035')];
  const s = U.ldrStrip(l5);
  o.t1 = !!s && s.title === '5 张待批里有 2 张亏损、2 张卖低了';
  ok(o.t1, tag + '汇总标题照预览：「' + (s && s.title) + '」');
  o.t2 = !!s && s.cells.map(c => c.l + ':' + c.n).join('|') === '亏损（张）:2|卖低了（张）:2|最低每吨毛利（元）:-86.00';
  ok(o.t2, tag + '三数格：标签在上带单位、最低每吨毛利取最低并两位小数（' + (s && s.cells.map(c => c.l + ':' + c.n).join('|')) + '）');
  o.t3 = !!s && s.ref === 'p1' && s.act === '先看亏损单' && s.label === '待审批计划 JH-031 起' && s.tone === 'rd' && s.ai === true;
  ok(o.t3, tag + '按钮去亏损最重的那张（p1，-86）：' + (s && (s.act + '｜' + s.label)));
  o.t4 = U.ldrStrip([card('p4', 'JH-034'), card('p5', 'JH-035', { loss: 0, low: 0, ton: 12 })]) === null;
  ok(o.t4, tag + '没有亏损也没有卖低了：不出条');
  const only = U.ldrStrip([card('p3', 'JH-033', { loss: 0, low: 1, ton: null }), card('p4', 'JH-034')]);
  o.t5 = !!only && only.title === '2 张待批里有 1 张卖低了' && only.act === '先看卖低的单' && only.cells[2].n === '—' && only.cells[0].n === '0';
  ok(o.t5, tag + '只有卖低了：标题不提亏损、最低每吨毛利无数写「—」不造数（' + (only && only.title) + '）');
  o.t6 = U.ldrStrip([card('p1', 'JH-031', { loss: 1, low: 0, ton: -5 }, [])]) === null;
  ok(o.t6, tag + '不是自己能批的单（没有 reviewPlan）不算');
  return o;
}
console.log('— 前端汇总');
const c0 = clientSuite(loadU(USRC), '');
console.log('— 反证（前端）');
mute++;
const mut1 = clientSuite(loadU(USRC.replace('if (d.loss === 1) loss++;', 'if (d.loss === 2) loss++;')), 'M1 ');
const mut2 = clientSuite(loadU(USRC.replace("(p.acts || []).indexOf('reviewPlan') >= 0", "true")), 'M2 ');
mute--;
ok(mut1.t1 === false && mut1.t2 === false, '反证 M1：亏损判定改坏，标题与数格断言变红');
ok(mut2.t6 === false, '反证 M2：不核 reviewPlan，「不是自己能批的单」断言变红');

console.log('— 页面接线与云端登记');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const PJ = rd('miniprogram/pages/planapprove/logic.js'), PW = rd('miniprogram/components/pg-approve/index.wxml');
ok(/LD\.ldrStrip\(pend\)/.test(PJ) && /onLdr/.test(PJ) && /<remind-strip wx:if="\{\{ldr\.length\}\}" items="\{\{ldr\}\}" bind:act="onLdr"/.test(PW), '审批页：取待审卡 ldr 汇总、挂 remind-strip、按钮去详情');
ok(/ldr: \{ c: 'D', only: \['admin', 'boss'\] \}/.test(rd('cloudfunctions/api/fieldreg.js')), 'fieldreg：ldr 登记，只给 admin、boss');
ok(/RMD\.g10\(/.test(rd('cloudfunctions/api/index.js').split('async function planLdrMark')[1].split('async function planRemind')[0]) && /RMD\.g11\(/.test(rd('cloudfunctions/api/index.js').split('async function planLdrMark')[1].split('async function planRemind')[0]), '云端：规则复用 RMD.g10／g11，不重写');

(async () => {
  console.log('— 云端（qPlans pending）');
  const run = async (opts) => {
    const api = load('cloudfunctions/api/index.js', opts);
    seed(BASE(), [plan('P1', 30, 990), plan('P2', 30, 1040), plan('P5', 30, 1020)]);
    const l = await pend(api, 'o-b');
    seed(BASE().concat([OUT(1), OUT(2), OUT(3)]), [plan('P3', 30, 1050), plan('P4', 30, 1110)]);
    const l2 = await pend(api, 'o-b');
    seed(BASE().concat(BASE().map(b => Object.assign(b, { _id: 'E' + b._id, orgUnit: '电商分公司' }))), [plan('P1', 30, 990), plan('PE', 30, 800, '电商分公司')]);
    const le = await pend(api, 'o-be'), la = await pend(api, 'o-a'), ls = await pend(api, 'o-s');
    return { l, l2, le, la, ls };
  };
  const R = await run();
  const o = {};
  o.s1 = !!R.l.length && byId(R.l, 'P1').ldr && byId(R.l, 'P1').ldr.loss === 1 && byId(R.l, 'P1').ldr.ton === -10;
  ok(o.s1, '公司领导：成本 1000 卖 990 的 30 吨——ldr.loss=1、每吨毛利 −10（' + JSON.stringify(byId(R.l, 'P1').ldr) + '）');
  o.s2 = byId(R.l, 'P2').ldr === undefined;
  ok(o.s2, '公司领导：卖 1040 毛利为正且无近期价对照——没有 ldr');
  o.s3 = !!byId(R.l, 'P5').pl4 && byId(R.l, 'P5').ldr === undefined;
  ok(o.s3, '公司领导：卖 1020 只是毛利低于门槛、不是负——不算亏损，没有 ldr（' + JSON.stringify(byId(R.l, 'P5').ldr) + '）');
  o.s4 = !!byId(R.l2, 'P3').ldr && byId(R.l2, 'P3').ldr.low === 1 && byId(R.l2, 'P3').ldr.loss === 0;
  ok(o.s4, '卖低了：近 30 天同规格成交 1100，本单 1050——ldr.low=1、loss=0（' + JSON.stringify(byId(R.l2, 'P3').ldr) + '）');
  o.s5 = byId(R.l2, 'P4').ldr === undefined;
  ok(o.s5, '本单价高于近期价：没有 ldr');
  o.s6 = byId(R.le, 'PE').pl4 !== undefined && R.le.every(p => p.ldr === undefined);
  ok(o.s6, '分公司领导：本单位待审卡 ' + R.le.length + ' 张，不下发 ldr');
  o.s7 = R.ls.every(p => p.ldr === undefined);
  ok(o.s7, '业务经理：不下发 ldr（卡 ' + R.ls.length + ' 张）');
  o.s8 = !!byId(R.la, 'P1').ldr;
  ok(o.s8, '运维：同公司领导，下发 ldr');
  console.log('— 反证（云端）');
  mute++;
  const M1 = await run({ replace: [{ from: '  if (!fundSeeOk(me)) return;\n  const todo', to: '  const todo' }] });
  const M2 = await run({ replace: [{ from: 'const loss = ton !== null && ton < 0;', to: 'const loss = ton !== null && ton > 0;' }] });
  mute--;
  ok(M1.le.some(p => p.ldr !== undefined), '反证 C1：去掉岗位闸，分公司领导就拿到 ldr（「分公司领导不下发」断言变红）');
  ok(!(byId(M2.l, 'P1').ldr && byId(M2.l, 'P1').ldr.loss === 1), '反证 C2：亏损判定改成大于零，P1 不再算亏损（断言变红）');
  console.log('\n' + (bad ? '❌ d3788 有 ' + bad + ' 项红（共 ' + n + ' 条断言）' : '✅ d3788 全绿（共 ' + n + ' 条断言）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常：' + (e && e.stack || e)); process.exit(1); });
