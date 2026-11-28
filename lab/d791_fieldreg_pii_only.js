'use strict';
// d791 · U24 字段登记：电话、证件号四个字段按 M 类登记并设 only（wc56，2026-10-05；审核定第六节 ①⑧）
// ① 登记：order.phone 改 M（同 pii.js PHONE_KEYS）；driverPhone／driverIdNo／contactorPhone／phone 在各类型都是 M，only＝canFullPii 能给全号的岗位
// ② 现状不变：piiScrub 正常时，领导拿打码版、库管拿全号，字段闸不改值、不报警
// ③ 兜底：把 piiScrub 弄坏（人人判成能看全号），字段闸把领导那份打码，并记报警 pii_full_role（带动作名）
// 反证：R0 修前（fieldreg 换成 f63ba29 原文）、R1 撤掉登记、R2 撤掉闸里的打码——③ 都必须红。子进程内存换源码，盘上不动。
// 演练数据一律 FAKE_；号码用 1 开头 11 位、18 位纯数字的假号，不是真号。
const fs = require('fs'), path = require('path'), cp = require('child_process'), Module = require('module');
const ROOT = path.join(__dirname, '..');
const PHASE = process.argv[2] || '';
const MUT = process.env.D791_MUT ? JSON.parse(process.env.D791_MUT) : null;
if (MUT) {
  const hit = (f, list) => list.filter(m => String(f).replace(/\\/g, '/').endsWith(m.file));
  const apply = (t, ms) => { for (const m of ms) { if (m.whole !== undefined) { t = m.whole; continue; } if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file + ' ' + m.from.slice(0, 60)); process.exit(3); } t = t.split(m.from).join(m.to); } return t; };
  const rd = fs.readFileSync;
  fs.readFileSync = function (f) { const s = rd.apply(fs, arguments); const ms = typeof f === 'string' ? hit(f, MUT) : []; if (!ms.length) return s; const t = apply(String(s), ms); return arguments[1] ? t : Buffer.from(t); };
  const orig = Module._extensions['.js'];
  Module._extensions['.js'] = function (m, f) { const ms = hit(f, MUT); if (!ms.length) return orig(m, f); m._compile(apply(rd.call(fs, f, 'utf8'), ms), f); };
}
const PH = '10000000001', ID = '000000200001010000', PH2 = '10000000002';
const out = (o) => { process.stdout.write('JSON ' + JSON.stringify(o) + '\n'); };
const U = (id, role, x) => Object.assign({ _id: 'FAKE_u_' + id, _openid: 'FAKE_o_' + id, name: 'FAKE_' + id, role: role, status: 'active', phoneVerified: true }, x || {});

async function phaseRun() {
  const FR = require(path.join(ROOT, 'cloudfunctions/api/fieldreg.js'));
  const PII = require(path.join(ROOT, 'cloudfunctions/api/pii.js'));
  const { load, S, as } = require('./load');
  const api = load('cloudfunctions/api/index.js');
  // ① 登记
  const KINDS = { order: ['driverPhone', 'driverIdNo', 'phone'], plan: ['driverPhone', 'driverIdNo', 'contactorPhone'], custstock: ['driverPhone'] };
  const ROLES = ['admin', 'boss', 'keeper', 'sales', 'purchase', 'wenxi', 'guest', 'customer'];
  const fullRoles = ROLES.filter(r => PII.canFullPii({ role: r, _openid: 'x' }, { mine: true }, 'order')).sort();
  const reg = {};
  Object.keys(KINDS).forEach(k => KINDS[k].forEach(f => { const e = FR.REG[k] && FR.REG[k][f]; reg[k + '.' + f] = e ? { c: e.c, only: Array.isArray(e.only) ? e.only.slice().sort() : null } : null; }));
  // ②③ 出口
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const d0 = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  S.users = [U('k', 'keeper'), U('s', 'sales', { orgUnit: '华东分公司' }), U('b', 'boss', { orgUnit: '公司领导' }), U('a', 'admin')];
  S.orders = [{ _id: 'FAKE_O1', code: 'SJTH-FAKE-001', mode: 'out', date: d0, voided: false, exported: true, wxStatus: 'pending', salesOpenid: 'FAKE_o_s', orgUnit: '华东分公司', party: 'FAKE客户', truck: 'FAKE_T1', driver: 'FAKE司机',
    driverPhone: PH, driverIdNo: ID, phone: PH2, items: [{ spec: 'Φ16×9000', weight: 10, pieces: 5 }], totalWeight: 10, logs: [], planId: 'FAKE_P1' }];
  S.plans = [{ _id: 'FAKE_P1', _openid: 'FAKE_o_g', byRole: 'guest', companyKey: 'FAKE客户', customerName: 'FAKE客户', schemeCode: 'SH-FAKE', status: 'approved', salesOpenid: 'FAKE_o_s', orgUnit: '华东分公司', orderId: 'FAKE_O1',
    truckNo: 'FAKE_T1', driver: 'FAKE司机', driverPhone: PH, driverIdNo: ID, contactorPhone: PH2, trucks: [], rows: [{ spec: 'Φ16×9000', weight: 10 }], totalWeight: 10, createTime: new Date(d0) }];
  S.counters = []; S.oplogs = []; S.requests = []; S.field_registry_alarms = [];
  S.prices = [{ _id: 'FAKE_PR', date: d0, spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  const got = {};
  for (const [who, act, id, keys] of [['b', 'qOrderDoc', 'FAKE_O1', ['driverPhone', 'driverIdNo', 'phone']], ['k', 'qOrderDoc', 'FAKE_O1', ['driverPhone', 'driverIdNo', 'phone']],
    ['b', 'qPlanDoc', 'FAKE_P1', ['driverPhone', 'driverIdNo', 'contactorPhone']]]) {
    as('FAKE_o_' + who);
    const r = await api.main({ action: act, id: id });
    const d = r && r.ok && r.data ? (r.data.order || r.data.plan || r.data) : null;
    got[who + '.' + act] = d ? keys.map(k => d[k] === undefined ? 'absent' : ([PH, ID, PH2].indexOf(d[k]) >= 0 ? 'full' : 'masked')) : ['noread:' + (r && (r.code || r.msg))];
  }
  out({ fullRoles, reg, got, alarms: (S.field_registry_alarms || []).map(x => [x.kind, x.role, x.field, x.reason, x.action].join('|')) });
}
function child(mut) {
  const env = Object.assign({}, process.env); delete env.D791_MUT;
  if (mut) env.D791_MUT = JSON.stringify(mut);
  const r = cp.spawnSync(process.execPath, [__filename, 'run'], { env, encoding: 'utf8', maxBuffer: 64 << 20, timeout: 120000 });
  const m = /^JSON (.*)$/m.exec(r.stdout || '');
  return m ? JSON.parse(m[1]) : { _err: (r.stderr || r.stdout || '').slice(-400), status: r.status };
}
const BREAK = { file: 'cloudfunctions/api/pii.js', from: "  if (r === 'keeper' || r === 'wenxi' || r === 'admin') return true;", to: '  return true;' };
function check(mut) {
  const R = {};
  const A = child(mut);
  const want = ['admin', 'keeper', 'sales', 'wenxi'];
  R.r1 = !!(A.fullRoles && JSON.stringify(A.fullRoles) === JSON.stringify(want) && A.reg && Object.keys(A.reg).length === 7 &&
    Object.values(A.reg).every(e => e && e.c === 'M' && JSON.stringify(e.only) === JSON.stringify(A.fullRoles)));
  const g = A.got || {};
  R.r2 = !!(String(g['b.qOrderDoc']) === 'masked,masked,masked' && String(g['k.qOrderDoc']) === 'full,full,full' &&
    String(g['b.qPlanDoc']) === 'masked,masked,masked' && A.alarms && !A.alarms.some(x => /pii_full_role/.test(x)));
  const B = child([BREAK].concat(mut || []));
  const h = B.got || {};
  R.r3 = !!(String(h['b.qOrderDoc']) === 'masked,masked,masked' && String(h['b.qPlanDoc']) === 'masked,masked,masked' &&
    String(h['k.qOrderDoc']) === 'full,full,full' && B.alarms && B.alarms.indexOf('order|boss|driverPhone|pii_full_role|qOrderDoc') >= 0 && B.alarms.indexOf('plan|boss|contactorPhone|pii_full_role|qPlanDoc') >= 0);
  R._raw = { A: A.got || A._err, B: h && Object.keys(h).length ? h : B._err };
  return R;
}
const NAMES = {
  r1: '登记：order／plan／custstock 的电话、证件号 7 处都是 M，only＝canFullPii 给全号的岗位（admin、keeper、sales、wenxi）',
  r2: 'piiScrub 正常：领导拿打码，库管拿全号，字段闸不报 pii_full_role（现状不变）',
  r3: 'piiScrub 弄坏：领导仍是打码（字段闸兜住），库管全号照旧，报警记 pii_full_role 带动作名'
};
async function main() {
  if (PHASE === 'run') return phaseRun();
  let bad = 0;
  const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  console.log('d791 字段登记：电话证件号 M 类 only');
  const R = check(null);
  Object.keys(NAMES).forEach(k => ok(R[k], k + ' ' + NAMES[k]));
  if (Object.keys(NAMES).some(k => !R[k])) console.log('  原始：' + JSON.stringify(R._raw));
  console.log('反证');
  const FR_FILE = 'cloudfunctions/api/fieldreg.js';
  let before = null;
  try { before = cp.execSync('git show f63ba29:' + FR_FILE, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch (e) { /* 没有 git 历史就跳过 R0 */ }
  const CASES = [];
  if (before !== null) CASES.push({ id: 'R0', want: ['r1', 'r3'], list: [{ file: FR_FILE, whole: before }], why: '修前（fieldreg.js 换成 f63ba29 原文）' });
  CASES.push({ id: 'R1', want: ['r1', 'r3'], list: [{ file: FR_FILE, from: "var PII_M = function (t) { return { c: 'M', only: FULL_PII_ROLES, pii: t }; };", to: "var PII_M = function (t) { return { c: 'M' }; };" }], why: '撤掉登记（only 去掉）' });
  CASES.push({ id: 'R2', want: ['r3'], list: [{ file: FR_FILE, from: "if (b[1] === 'pii_full_role') o[b[0]] = maskPii(reg[b[0]].pii, o[b[0]]);", to: '' }], why: '撤掉闸里的打码（只报警不兜底）' });
  for (const c of CASES) {
    const r = check(c.list);
    const red = Object.keys(NAMES).filter(k => !r[k]);
    ok(c.want.every(k => red.indexOf(k) >= 0), c.id + ' ' + c.why + ' → 应红 ' + c.want.join('、') + '，实红 ' + (red.join('、') || '无'));
  }
  if (before === null) ok(false, 'R0 修前对照取不到 f63ba29 原文');
  console.log(bad ? '❌ d791 有 ' + bad + ' 项不过' : '✅ d791 全部通过（含反证 ' + CASES.length + ' 条）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(1); });
