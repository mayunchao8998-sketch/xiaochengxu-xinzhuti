// -*- coding: utf-8 -*-
// d7940 · 问1093-23／问896：①写入拦截——出库单、计划有 salesManager 却没有 salesOpenid 一律不落库（真走 api 写口）
//   ②回补干跑脚本只出清单：唯一匹配／不唯一／无匹配，不连云端。反证 MUT=1：拿掉写口的 OWNERGUARD.gap 判断 → 红。
const path = require('path'), fs = require('fs'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const ROOT = path.join(__dirname, '..');
if (process.argv[2] === '--child') {
  if (process.env.D7940_MUT) {
    const orig = fs.readFileSync;
    fs.readFileSync = function (f) { const s = orig.apply(this, arguments); return (typeof s === 'string' && /cloudfunctions[\\/]api[\\/]index\.js$/.test(String(f))) ? s.split('if (OWNERGUARD.gap(').join('if (false && OWNERGUARD.gap(') : s; };
  }
  // 前一道闸（proxyNoPick）模拟失效，只剩本守卫：证明它是兜底，不靠前面某道闸碰巧在
  const o0 = fs.readFileSync;
  fs.readFileSync = function (f) { const s = o0.apply(this, arguments); return (typeof s === 'string' && /cloudfunctions[\\/]api[\\/]index\.js$/.test(String(f))) ? s.replace('function proxyNoPick(px) { return', 'function proxyNoPick(px) { return false &&') : s; };
  const { load, S, as } = require('./load');
  const api = load('cloudfunctions/api/index.js');
  const ROW = [{ cat: '螺纹钢', spec: 'Φ14×9000', weight: 10, pieces: 4, quotePrice: 3100 }];
  const call = async (who, ev) => { as(who); return api.main(ev); };
  const seed = () => {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.__sent = [];
    S.users = [
      { _id: 'sE', _openid: 'o-sE', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
      { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '' },
      { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '' },
      { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, orgUnit: '贸易分公司', company: '演练客户公司', companyKey: '演练客户公司' }
    ];
    S.orders = [{ _id: 'in-stock', code: 'RK-0', mode: 'in', voided: false, date: '2026-08-01', items: [{ spec: 'Φ14×9000', weight: 500, pieces: 200 }], totalWeight: 500, settleStatus: 'none' }];
    S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = [];
  };
  const out = [], t = (c, m) => out.push([!!c, m]);
  const ordEv = (who, mode, truck, x) => ({ action: 'addOrder', salesManager: (x && x.salesManager) || undefined, order: Object.assign({ mode, truck, date: '2026-09-20', party: '演练客户', items: [{ spec: 'Φ14×9000', weight: 2, pieces: 1, salePrice: 3100 }] }, x || {}) });
  const planEv = x => Object.assign({ action: 'submitPlan', customerName: '演练客户', projectName: '项目', address: '演练地点', delivery: 'self', rows: ROW }, x || {});
  (async () => {
    seed();
    let r = await call('o-a', ordEv('a', 'out', '测A10001', { salesManager: '随手写的名字' }));
    t(!S.orders.some(o => o.mode !== 'in' && o.salesManager && !o.salesOpenid), '出库：运维手填名字、没绑账号 → 落库的单没有无主单（现行代码此路写空名，守卫另在静态项钉死）（' + (r.msg || r.ok) + '）');
    r = await call('o-sE', ordEv('sE', 'out', '测A10003'));
    const mine = S.orders.find(o => o.truck === '测A10003');
    t(r.ok && mine && mine.salesOpenid === 'o-sE' && mine.salesManager === '电商业务', '业务经理本人出库：照常落库且有归属（' + (r.msg || '') + '）');
    r = await call('o-a', ordEv('a', 'out', '测A10004', { salesUid: 'sE' }));
    t(r.ok, '运维代录选了在册业务经理：照常（' + (r.msg || '') + '）');
    r = await call('o-a', ordEv('a', 'in', '测A10005', { stockOwner: '' }));
    t(r.ok, '入库：照常（' + (r.msg || '') + '）');
    seed();
    r = await call('o-a', planEv({ salesManager: '随手写的名字' }));
    t(!S.plans.some(p => p.salesManager && !p.salesOpenid && p.status !== 'customer_submitted'), '计划：运维手填名字、没绑账号（前闸失效）→ 守卫拦下（' + (r.msg || r.ok) + '）');
    r = await call('o-g', Object.assign(planEv(), { salesManager: '电商业务' }));
    t(r.ok && S.plans.some(p => p.status === 'customer_submitted'), '客户提计划进认领池：不受拦（' + (r.msg || '') + '）');
    r = await call('o-sE', planEv({ salesManager: '随手写的名字' }));
    t(r.ok && S.plans.some(p => p.salesOpenid === 'o-sE'), '业务经理本人提计划：照旧归本人（' + (r.msg || '') + '）');
    console.log(JSON.stringify(out));
  })().catch(e => { console.log(JSON.stringify([[false, '子进程异常 ' + (e && e.message)]])); });
  return;
}
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function run(mut) {
  const env = Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1', D7940_MUT: mut ? '1' : '' });
  const r = cp.spawnSync(process.execPath, [__filename, '--child'], { env, encoding: 'utf8', timeout: 150000 });
  const line = (r.stdout || '').split('\n').filter(l => l.charAt(0) === '[').pop();
  try { return JSON.parse(line); } catch (e) { return [[false, '子进程没出结果：' + String(r.stderr || '').slice(0, 300)]]; }
}
console.log('\n【d7940】问896 无主单写入拦截＋回补干跑');
const MUT = process.env.MUT === '1';
const res = run(MUT);
res.forEach(x => ok(x[0], x[1]));
const G = require('../cloudfunctions/api/ownerguard.js');
ok(G.gap({ salesManager: '张', salesOpenid: '' }) && !G.gap({ salesManager: '张', salesOpenid: 'o' }) && !G.gap({ salesManager: '', salesOpenid: '' }) && !G.gap({ salesManager: '张' }, { pool: true }), '守卫函数：有名无账号＝缺；有账号、无名、认领池＝不缺');
const src = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
ok((src.match(/if \(OWNERGUARD\.gap\(/g) || []).length >= 4, '静态：出库手建、计划、批准建单（单车、多车）四个写口都挂了守卫');
const T = require('../tools/q896_owner_backfill_dryrun.js');
const users = [{ _id: 'u1', name: '甲', role: 'sales', status: 'active', _openid: 'o1', orgUnit: '本部' }, { _id: 'u2', name: '乙', role: 'sales', status: 'active', _openid: 'o2' }, { _id: 'u3', name: '乙', role: 'sales', status: 'active', _openid: 'o3' }, { _id: 'u4', name: '丙', role: 'sales', status: 'inactive', _openid: 'o4' }];
const orders = [{ code: 'A', salesManager: '甲', salesOpenid: '', mode: 'out' }, { code: 'B', salesManager: '乙', mode: 'out' }, { code: 'C', salesManager: '丙', mode: 'out' }, { code: 'D', salesManager: '甲', salesOpenid: 'o1', mode: 'out' }, { code: 'E', salesManager: '甲', mode: 'out', voided: true }];
const pl = T.plan(orders, users);
ok(pl.unique.length === 1 && pl.unique[0].code === 'A' && pl.ambiguous.length === 1 && pl.ambiguous[0].code === 'B' && pl.ambiguous[0].candidates.length === 2 && pl.none.length === 1 && pl.none[0].code === 'C', '干跑：甲唯一、乙不唯一并列候选、丙停用＝无匹配；已有归属、已作废的不入清单');
const tsrc = fs.readFileSync(path.join(ROOT, 'tools/q896_owner_backfill_dryrun.js'), 'utf8');
ok(!/wx-server-sdk|cloud\.database|\.update\(|\.add\(|\.remove\(/.test(tsrc), '干跑脚本：不含任何云端读写调用');
console.log(bad ? '\n❌ d7940 有 ' + bad + ' 处不对' : '\n✅ d7940 全部通过');
process.exit(bad ? 1 : 0);
