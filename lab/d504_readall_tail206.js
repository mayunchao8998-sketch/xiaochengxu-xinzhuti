// d504 · 2026-10-03 代码：读全收尾四处（改动清单 206，审核 205 核后「顺手」）
// 一  withByLabel：USERS 混了数字 _id → readAll 置 tooMany，原来 .catch(()=>({data:[]})) 吞成空、照常回列表；改 emptyUnlessTooMany 照抛
// 二  plansAll 游标：计划混了数字 _id → 整次失败，tooMany＋readDown（同 readAll）；全是字符串 _id 照常读全
// 三  overdueSweep：计划读不全原来当没有计划、照常跑完；改 emptyUnlessTooMany 照抛（入口 16221 有 try/catch 记日志）
// 四  vehicleTrips（客户车次）：本公司计划读不全原来当「本公司没有计划」；改照抛
// 五  plansAll 超过页数上限：照抛 tooMany＋readDown（206 尾巴②）
// 反证（子进程改源码，D504_PATCH）：各自改回原样，对应条必须红
// 用法：node lab/d504_readall_tail206.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const PS = process.env.D504_PATCH ? JSON.parse(process.env.D504_PATCH) : [];
const API_RE = '[\\\\/]cloudfunctions[\\\\/]api[\\\\/]index\\.js$';
const TAIL = '\nmodule.exports.__t = { withByLabel: withByLabel, plansAll: plansAll, overdueSweep: overdueSweep, vehicleTrips: vehicleTrips };\n';
// 五（206 尾巴②）要造「超过页数上限」：演练里把 PLANS_ALL_PAGES 50 改 2（每页 1000 条，2001 条就超），只改页数常量、读法不动
const EXTRA = [[API_RE, '\nfunction emptyUnlessTooMany(', TAIL + 'function emptyUnlessTooMany('], [API_RE, 'const PLANS_ALL_PAGES = 50;', 'const PLANS_ALL_PAGES = 2;']];
const rd = fs.readFileSync;
fs.readFileSync = function (f) {
  const s = rd.apply(fs, arguments);
  let t = null;
  PS.concat(EXTRA).forEach(function (P) {
    if (new RegExp(P[0]).test(String(f))) { t = t === null ? String(s) : t; if (t.indexOf(P[1]) < 0) throw new Error('改写找不到原文：' + P[1]); t = t.split(P[1]).join(P[2]); }
  });
  return t === null ? s : t;
};
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load } = require('./load');
const apiFn = load('cloudfunctions/api/index.js');
const T = apiFn.__t;
['users', 'orders', 'plans', 'prices', 'requests', 'counters', 'cust_stock_jobs'].forEach(function (k) { if (!Array.isArray(S[k])) S[k] = []; });
let fail = 0, n = 0;
function ok(id, c, m) { n++; if (c) console.log('✅', id, m); else { fail++; console.log('❌', id, m); } }
async function caught(fn) { try { const v = await fn(); return { v: v }; } catch (e) { return { e: e }; } }

(async function () {
  // 一
  S.users.push({ _id: 'u-a', _openid: 'g-a', name: '甲', role: 'guest', status: 'active', company: '甲公司' }, { _id: 7, _openid: 'g-b', name: '乙', role: 'guest', status: 'active' });
  const w1 = await caught(function () { return T.withByLabel([{ _openid: 'g-a' }, { _openid: 'g-b' }]); });
  ok('w1', !!(w1.e && w1.e.tooMany), 'withByLabel：USERS 混数字 _id → 照抛 tooMany（' + (w1.e ? w1.e.message : '没抛，回了 ' + JSON.stringify(w1.v)) + '）');
  S.users = S.users.filter(function (u) { return u._id !== 7; });
  const w2 = await caught(function () { return T.withByLabel([{ _openid: 'g-a' }]); });
  ok('w2', !w2.e, 'withByLabel：全是字符串 _id 照常（' + (w2.e ? w2.e.message : 'ok') + '）');

  // 二
  S.plans = [{ _id: 'p-1', status: 'pending', _openid: 'g-a' }, { _id: 42, status: 'pending', _openid: 'g-a' }];
  const p1 = await caught(function () { return T.plansAll({ status: 'pending' }); });
  ok('p1', !!(p1.e && p1.e.tooMany && p1.e.readDown), 'plansAll：计划混数字 _id → 整次失败 tooMany＋readDown（' + (p1.e ? p1.e.message : '没抛，读到 ' + ((p1.v && p1.v.data) || []).length + ' 条') + '）');
  S.plans = [{ _id: 'p-1', status: 'pending', _openid: 'g-a' }, { _id: 'p-2', status: 'pending', _openid: 'g-a' }];
  const p2 = await caught(function () { return T.plansAll({ status: 'pending' }); });
  ok('p2', !p2.e && p2.v.data.length === 2, 'plansAll：全是字符串 _id 读全 ' + (p2.v ? p2.v.data.length : p2.e.message) + ' 条');

  // 三（北京 2026-10-09 周五 10:00，工作时间）
  S.plans.push({ _id: 43, status: 'approved', _openid: 'g-a' });
  const o1 = await caught(function () { return T.overdueSweep(Date.parse('2026-10-09T02:00:00Z')); });
  ok('o1', !!(o1.e && o1.e.tooMany), 'overdueSweep：计划读不全照抛，不当没有计划跑完（' + (o1.e ? o1.e.message : '没抛，回了 ' + JSON.stringify(o1.v).slice(0, 120)) + '）');

  // 四
  const me = { _openid: 'g-a', role: 'guest', status: 'active', name: '甲', company: '甲公司' };
  const v1 = await caught(function () { return T.vehicleTrips(me, '晋M95868', '2026-09-01'); });
  ok('v1', !!(v1.e && v1.e.tooMany), 'vehicleTrips（客户）：本公司计划读不全照抛（' + (v1.e ? v1.e.message : '没抛，回了 ' + JSON.stringify(v1.v).slice(0, 120)) + '）');
  S.plans = S.plans.filter(function (p) { return typeof p._id === 'string'; });
  const v2 = await caught(function () { return T.vehicleTrips(me, '晋M95868', '2026-09-01'); });
  ok('v2', !v2.e, 'vehicleTrips（客户）：计划全是字符串 _id 照常（' + (v2.e ? v2.e.message : 'ok') + '）');

  // 五（206 尾巴②，审核 bb3c4d3 核后）：超过页数上限照抛 tooMany＋readDown（原来只标 tooMany）
  const big = [];
  for (let i = 0; i < 2001; i++) big.push({ _id: 'pb-' + String(i).padStart(5, '0'), status: 'pending', _openid: 'g-a' });
  S.plans = big;
  const p3 = await caught(function () { return T.plansAll({ status: 'pending' }); });
  ok('p3', !!(p3.e && p3.e.tooMany && p3.e.readDown), 'plansAll：超过页数上限 → tooMany＋readDown（' + (p3.e ? p3.e.message + '，readDown=' + p3.e.readDown : '没抛，读到 ' + ((p3.v && p3.v.data) || []).length + ' 条') + '）');
  S.plans = big.slice(0, 1999);
  const p4 = await caught(function () { return T.plansAll({ status: 'pending' }); });
  ok('p4', !p4.e && p4.v.data.length === 1999, 'plansAll：上限内 1999 条照常读全 ' + (p4.v ? p4.v.data.length : p4.e.message) + ' 条');

  if (!process.env.D504_CHILD) {
    const CASES = [
      ['N1 withByLabel 吞成空', ['w1'], [[API_RE, '.catch(emptyUnlessTooMany);   // 清单 206（审核 205 核后顺手）：读不全照抛，不当空', '.catch(function () { return { data: [] }; });']]],
      ['N2 plansAll 不核 _id', ['p1', 'o1', 'v1'], [[API_RE, "    if (d.some(function (x) { return !x || typeof x._id !== 'string'; })) { const err = new Error('计划有非字符串 _id，游标读不全'); err.tooMany = true; err.readDown = true; throw err; }\n", '']]],
      ['N3 overdueSweep 吞成空', ['o1'], [[API_RE, "}).catch(emptyUnlessTooMany);   // 74b L1：读全；清单 206：读不全照抛", "}).catch(function () { return { data: [] }; });   // 74b L1：读全"]]],
      ['N5 超页不标 readDown', ['p3'], [[API_RE, ' err.readDown = true; throw err;   // 清单 206 尾巴', ' throw err;   // 清单 206 尾巴']]],
      ['N4 vehicleTrips 吞成空', ['v1'], [[API_RE, "{ _id: true }).catch(emptyUnlessTooMany);   // I8；74b L1：读全；清单 206", "{ _id: true }).catch(function () { return { data: [] }; });   // I8；74b L1：读全；清单 206"]]]
    ];
    CASES.forEach(function (C) {
      const o = cp.spawnSync(process.execPath, [__filename], { cwd: __dirname, env: Object.assign({}, process.env, { D504_CHILD: '1', D504_PATCH: JSON.stringify(C[2]) }), encoding: 'utf8', maxBuffer: 64 << 20 });
      const red = ((o.stdout || '').match(/❌ (\S+)/g) || []).map(function (s) { return s.slice(2); });
      const hit = C[1].every(function (k) { return red.indexOf(k) >= 0; });
      ok(C[0].split(' ')[0], o.status !== 0 && hit, '反证：' + C[0] + ' → 红 ' + (red.join(',') || ('rc=' + o.status + ' ' + (o.stderr || '').slice(-300))) + (hit ? '' : '（应红 ' + C[1].join(',') + '）'));
    });
  }
  console.log(fail ? '❌ d504 有 ' + fail + ' 处不对（' + (n - fail) + ' 过）' : '✅ d504 全部通过（' + n + ' 条）');
  process.exit(fail ? 1 : 0);
})().catch(function (e) { console.error(e); process.exit(2); });
