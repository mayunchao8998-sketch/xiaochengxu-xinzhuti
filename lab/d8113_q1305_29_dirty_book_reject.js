// -*- coding: utf-8 -*-
// d8113 · 问1305-29：book 带脏值（'xyz'、对象、数组、数字、true、前后带空格的单位名）一律拒，不落到三账合并视图；
//   不带／'self'／单位全称照常。反证：M0 bookDirty 恒假；M1 只拦字符串（旧行为）；M2 不拦带空格的单位名。撤即红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8113_q1305_29_dirty_book_reject.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load'); const { S, as } = L;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const FROM = "  if (b === undefined || b === null || b === '') return false;\n  return !(typeof b === 'string' && (b === 'self' || BOOK_UNITS.indexOf(b) >= 0));";
const MUTS = [
  ['M0 恒假', '  return false;'],
  ['M1 只拦字符串（旧行为）', "  return typeof b === 'string' && !!b && b !== 'self' && BOOK_UNITS.indexOf(b) < 0 && false;"],
  ['M2 不拦带空格单位名', "  if (b === undefined || b === null || b === '') return false;\n  if (typeof b === 'string' && BOOK_UNITS.indexOf(String(b).trim()) >= 0) return false;\n  return !(typeof b === 'string' && (b === 'self' || BOOK_UNITS.indexOf(b) >= 0));"],
];
const MI = process.env.D8113_MUT === undefined || process.env.D8113_MUT === '' ? -1 : Number(process.env.D8113_MUT);
const api = L.load('cloudfunctions/api/index.js', { replace: MI >= 0 ? [{ from: FROM, to: MUTS[MI][1] }] : [] });
const mk = (id, name, role, orgUnit, extra) => Object.assign({ _id: id, _openid: 'o-' + id, name, role, status: 'active', phoneVerified: true, orgUnit }, extra || {});
const U = {
  admin: mk('ua', '运维', 'admin', '公司领导'),
  yang: mk('uy', '杨晓锋', 'boss', '公司领导'),
  bookAll: mk('uba', '全账领导', 'boss', '集采分公司', { bookAll: true }),
  trade: mk('ut', '贸易物采', 'purchase', '贸易分公司'),
  shared: mk('uk', '共用库管', 'keeper', ''),
  csboss: mk('ucs', '集采领导', 'boss', '集采分公司'),
  sales: mk('us', '业务经理', 'sales', '贸易分公司'),
};
const DIRTY = [['xyz', 'xyz'], ['对象', { a: 1 }], ['数组', ['集采分公司']], ['数字 1', 1], ['true', true], ['前空格单位', ' 集采分公司'], ['后空格单位', '物资贸易总部 '], ['false', false], ['数字 0', 0]];
const CLEAN = [['不带', undefined], ['null', null], ['空串', ''], ['self', 'self'], ['集采分公司', '集采分公司'], ['物资贸易总部', '物资贸易总部']];
const READS = ['qFlow', 'qTodo', 'qTaskIndex', 'qSaleUnsettled', 'qTrace', 'qWeeklyReport'];
const WRITES = [{ action: 'setFundLimit', fundLimit: 123456 }, { action: 'addFundBatch', amount: 1000, date: '2026-11-01' }, { action: 'delFundBatch', id: 'no_such' }];
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  S.orders = []; S.plans = []; S.prices = []; S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }]; S.config = [{ _id: 'subscribe' }];
  ['requests', 'counters', 'oplogs', 'exports', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports', 'notices'].forEach(k => { S[k] = []; });
}
(async () => {
  console.log('\n【d8113】问1305-29 脏 book 值一律拒' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  seed();
  let dirtyRej = 0, dirtyTry = 0;
  for (const who of Object.keys(U)) {
    for (const a of READS) for (const [nm, v] of DIRTY) {
      as(U[who]._openid); dirtyTry++;
      const r = await api.main({ action: a, book: v });
      const rej = !!r && r.ok === false && r.msg === '无权限或不存在';
      if (rej) dirtyRej++; else ok(false, who + ' 调 ' + a + ' 带 ' + nm + '：应被「无权限或不存在」拒（实际 ' + (r && (r.ok ? '放行' : r.msg)) + '）');
    }
  }
  ok(dirtyRej === dirtyTry, '读接口：' + Object.keys(U).length + ' 身份 × ' + READS.length + ' 接口 × ' + DIRTY.length + ' 脏值全拒（' + dirtyRej + '／' + dirtyTry + '）');
  let wRej = 0, wTry = 0;
  for (const who of ['admin', 'yang', 'bookAll']) for (const w of WRITES) for (const [nm, v] of DIRTY) {
    as(U[who]._openid); wTry++;
    const r = await api.main(Object.assign({}, w, { book: v }));
    if (r && r.ok === false && r.msg === '无权限或不存在') wRej++; else ok(false, who + ' 调 ' + w.action + ' 带 ' + nm + '：应被拒（实际 ' + (r && (r.ok ? '放行' : r.msg)) + '）');
  }
  ok(wRej === wTry, '额度写口：领导、运维 × 3 口 × ' + DIRTY.length + ' 脏值全拒（' + wRej + '／' + wTry + '）');
  // 反向：合法值不被这句拒（防写死全拒）；运维、领导带单位全称必须能成功读到
  for (const who of ['admin', 'yang', 'bookAll']) for (const [nm, v] of CLEAN) {
    as(U[who]._openid);
    const r = await api.main({ action: 'qFlow', book: v });
    ok(!(r && r.ok === false && r.msg === '无权限或不存在'), who + ' 调 qFlow 带「' + nm + '」：不被脏值闸拒（实际 ' + (r && (r.ok ? '放行' : r.msg)) + '）');
  }
  { as(U.yang._openid); const r = await api.main({ action: 'qFlow', book: '集采分公司' }); ok(r && r.ok === true, '杨晓锋 qFlow 点集采账成功（防空转）'); }
  console.log(bad ? '\n❌ d8113 红 ' + bad : '\n✅ d8113 全绿');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
