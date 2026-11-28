// F 路 d1150～d1154 共用（2026-10-10，核2「qFlow 翻页」）：桩库 + 真云函数 + 真流水页 / 我的页。
// 反证：子进程带 FLOWCUR_PATCH=[[文件正则, 原文, 改成]...] 重跑，读源码时就地改写（找不到原文当场抛，不静默）。
const fs = require('fs'), path = require('path'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();

const PS = process.env.FLOWCUR_PATCH ? JSON.parse(process.env.FLOWCUR_PATCH) : [];
const rd = fs.readFileSync;
fs.readFileSync = function (f) {
  const s = rd.apply(fs, arguments);
  let t = null;
  PS.forEach(function (P) {
    if (new RegExp(P[0]).test(String(f))) { t = t === null ? String(s) : t; if (t.indexOf(P[1]) < 0) throw new Error('改写找不到原文：' + P[1]); t = t.split(P[1]).join(P[2]); }
  });
  return t === null ? s : t;
};
const API = '[\\\\/]cloudfunctions[\\\\/]api[\\\\/]index\\.js$', LIST = '[\\\\/]pages[\\\\/]list[\\\\/]index\\.js$', MINE = '[\\\\/]pages[\\\\/]mine[\\\\/]index\\.js$';

const CHILD = process.env.FLOWCUR_CHILD === '1';
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const tick = () => new Promise(r => setTimeout(r, 2));
const pad = (n, w) => String(n).padStart(w || 3, '0');

const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
// 2026-10-10 F 路 d1210（Codex 0003 F-2）：本组演练的桩库按类型比较（同云库）——Date 只和 Date 比，数 / 串 / null 各管各；
// 原来宽松比较会让 _.lt(Date) 顺手比中数值型 createTime，旧类型漏单在桩里就看不出来
S.__typedCmp = true;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, orgUnit: '公司领导' }, x || {});
const T0 = Date.UTC(2026, 9, 1, 2, 0, 0);
// i 越大录入越晚（越靠前）；tie 给了就用同一时刻（验 _id 决胜）
const O = (i, x) => Object.assign({ _id: 'F' + pad(i), code: 'SJTH-F-' + pad(i), mode: 'out', date: '2026-10-05', party: '甲', totalWeight: 1, totalPieces: 1,
  items: [{ spec: 'Φ16×9000', weight: 1, pieces: 1 }], createTime: new Date(T0 + i * 60000) }, x || {});
function reset(users, orders) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = users; S.orders = orders;
  ['plans', 'requests', 'counters', 'oplogs', 'prices', 'diffCases', 'diff_cases', 'reqResults', 'diff_open'].forEach(k => { S[k] = S[k] || []; });
}
async function q(openid, d) { as(openid); return api.main(Object.assign({ action: 'qFlow' }, d || {})); }
const RANGE = { start: '2026-10-01', end: '2026-10-31' };

// 真流水页接真云函数；calls 记每次 qFlow 的参数
function listPage(openid, role, hook) {
  const { mkPage } = require('./mpload');
  globalThis.wx._store = { user_role: role };
  const calls = [];
  const pg = mkPage('pages/list/index.js', { call: async (a, d) => {
    if (a === 'qFlow') calls.push(Object.assign({}, d || {}));
    as(openid); const r = await api.main(Object.assign({ action: a }, d || {}));
    if (hook) await hook(a, d, r);
    if (!r || !r.ok) throw new Error((r && r.msg) || a + ' 失败');
    return r.data;
  } });
  pg.onLoad();
  pg.setData({ ym: '2026-10', ymLabel: '2026-10', ymTouched: true, view: 'flow' });
  pg.settle = async () => { for (let i = 0; i < 2000; i++) { await tick(); if (!pg.data.loading) { await tick(); if (!pg.data.loading) return; } } };
  pg.calls = calls;
  return pg;
}
const idsOf = l => (l || []).map(x => x._id);
const dupOf = ids => ids.filter((x, i) => ids.indexOf(x) !== i);

function mutate(file, patches) {
  const r = cp.spawnSync(process.execPath, [file], { env: Object.assign({}, process.env, { FLOWCUR_CHILD: '1', FLOWCUR_PATCH: JSON.stringify(patches) }), encoding: 'utf8', maxBuffer: 1 << 26 });
  return { out: r.stdout || '', err: r.stderr || '' };
}
async function run(file, title, main, MUTS) {
  console.log('\n【' + path.basename(file, '.js') + '】' + title);
  try { await main(); } catch (e) { console.error(e); bad++; ok('crash', false, '主体抛错：' + (e && e.message)); }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：撤掉修复，目标项必须报红 ══');
  Object.keys(MUTS || {}).forEach(k => {
    const M = MUTS[k], x = mutate(file, M.patch);
    const red = M.want.filter(id => x.out.indexOf('RESULT ' + id + '=0') >= 0);
    ok('m' + k, red.length === M.want.length, k + '（' + M.what + '）报红 ' + red.length + '/' + M.want.length + '（' + M.want.join('、') + '）' + (red.length === M.want.length ? '' : ' 子进程末行：' + (x.out + x.err).trim().split('\n').slice(-3).join(' | ')));
  });
  const name = path.basename(file, '.js').split('_')[0];
  console.log(bad ? `\n❌ ${name} 有 ${bad} 处不对` : `\n✅ ${name} 全部通过`);
  process.exit(bad ? 1 : 0);
}

module.exports = { ok, tick, pad, S, as, api, U, O, T0, reset, q, RANGE, listPage, idsOf, dupOf, run, API, LIST, MINE, R };
