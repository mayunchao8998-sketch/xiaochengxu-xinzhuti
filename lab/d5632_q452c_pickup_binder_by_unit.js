// d5632 · 问452c（Fable 复查必修）：批量提货申请单 pickup、装订清单 binder 按单位隔开
//   集采、本部四岗（csuOfUser）只出本单位的出库单（客户、车号、售价都在上面）；缺价闸也只看本家，报错不列别家单号。
//   山晋自营库管＝自营＋本部、集采不在（问1025 贸易两账、问1004-68，原问452 三家作废）；公司领导照旧；运维照问454 三家全看。
//   反证（两边撤修都必须变红）：
//     ② 撤掉本单位过滤 → 集采、本部库管见别家、缺价报错列别家单号，必须变红；
//     ③ 过滤扩到人人（运维也按本人单位收）→ 运维三家不全，必须变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5632_q452c_pickup_binder_by_unit.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load'); const { load, S, as } = L;
const XLSX = require('xlsx-js-style');
const files = {};
L.stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const H = '物资贸易总部', J = '集采分公司', SELF = '', ALL = [SELF, J, H];
const NM = x => x || '自营';
const Y = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 4), D = Y + '-01-15', YM = Y + '-01';
const TK = { [SELF]: 'TKS', [J]: 'TKJ', [H]: 'TKH' }, CUST = { [SELF]: '客户自营甲', [J]: '客户集采乙', [H]: '客户本部丙' };
const CODE = { [SELF]: 'SJCK-S-0001', [J]: 'SJCK-J-0001', [H]: 'SJCK-H-0001' };
const SALES = { [SELF]: 'o-sb', [J]: 'o-sj', [H]: 'o-sh' };
const U = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true, orgUnit: unit });
// noPrice：哪几家的出库单不填售价（考缺价闸只看本家）
function seed(noPrice) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin', ''), U('bm', 'boss', '贸易分公司'), U('bc', 'boss', '公司领导'),
    U('sb', 'sales', '贸易分公司'), U('kb', 'keeper', '贸易分公司'),
    U('sh', 'sales', H), U('kh', 'keeper', H), U('bh', 'boss', H),
    U('sj', 'sales', J), U('kj', 'keeper', J), U('bj', 'boss', J)];
  S.orders = [];
  ALL.forEach((ow, i) => {
    const sp = ['Φ12×9000', 'Φ25×9000', 'Φ28×9000'][i];
    const np = (noPrice || []).indexOf(ow) >= 0;
    const o = { _id: 'OUT' + i, code: CODE[ow], mode: 'out', wxStatus: 'done', date: D, voided: false, createTime: new Date(), photos: [],
      orgUnit: ow || '贸易分公司', truck: TK[ow], party: CUST[ow], customerName: CUST[ow], salesOpenid: SALES[ow], _openid: SALES[ow], totalWeight: 3,
      items: [Object.assign({ spec: sp, weight: 3, pieces: 0, truck: TK[ow], driver: '司机' + i }, np ? {} : { price: 3555, unitPrice: 3555, salePrice: 3555 })] };
    if (ow) o.stockOwner = ow;
    S.orders.push(o);
  });
  S.prices = []; S.plans = []; S.exports = []; S.oplogs = []; S.counters = []; S.switches = []; S.millstock = []; S.binder_marks = [];
}
const text = r => { const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' }); return wb.SheetNames.map(n => JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: '' }))).join('\n'); };
// 认货：车号、客户、单号任一出现即算见到这家
const whose = t => ALL.filter(x => t.indexOf(TK[x]) >= 0 || t.indexOf(CUST[x]) >= 0 || t.indexOf(CODE[x]) >= 0);
const FIXED = "(!CSU || String(o.stockOwner || '') === CSU)";   // 现行过滤句里「本单位」那一段（后面还有账本过滤 ADMIN_BOOKS、TRADE2 等，不再以它结尾）
const EVS = { pickup: { type: 'pickup', start: Y + '-01-01', end: Y + '-01-31' }, binder_out: { type: 'binder', ym: YM, book: 'out' }, binder_pickup: { type: 'binder', ym: YM, book: 'pickup' } };
async function phase(title, to) {
  console.log('\n══ ' + title + ' ══');
  const src = require('fs').readFileSync(path.join(__dirname, '..', 'cloudfunctions/export/index.js'), 'utf8');
  if (src.split(FIXED).length - 1 !== 2) throw new Error('修后原文应出现两处（binder、pickup），实见 ' + (src.split(FIXED).length - 1));
  // load 的 replace 换全部出现处（binder、pickup 两处一起撤或一起扩）
  const mod = load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF].filter(Boolean), replace: to === undefined ? [] : [{ from: FIXED, to: to }] });
  let adminBad = 0, normBad = 0, n = 0;
  const ok = (c, m, side) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) { if (side === 'a') adminBad++; else normBad++; } };
  const run = async (oid, ev, noPrice) => { seed(noPrice); as(oid); return mod.main(Object.assign({}, ev)); };
  for (const k of Object.keys(EVS)) {
    // 运维、公司领导、自营库管：三家（照旧）
    // 现行口径（问1025 贸易两账、问1004-68）：自营库管＝自营＋本部，集采不在；运维、公司领导仍三家
    for (const [oid, nm, side, want] of [['o-a', '运维', 'a', ALL], ['o-bc', '公司领导', 'n', ALL], ['o-kb', '自营库管', 'n', [SELF, H]]]) {
      const r = await run(oid, EVS[k]);
      const s = r && r.ok ? whose(text(r)) : [];
      ok(s.length === want.length && want.every(x => s.indexOf(x) >= 0), k + ' ' + nm + ' ' + (want.length === 3 ? '三家都在' : '只见自营＋本部、集采不在') + '（实见：' + (s.map(NM).join('、') || '无：' + ((r && r.msg) || '')) + '）', side);
    }
    // 集采、本部库管、领导：只本单位
    for (const [oid, ow, nm] of [['o-kh', H, '本部库管'], ['o-kj', J, '集采库管'], ['o-bh', H, '本部领导'], ['o-bj', J, '集采领导']]) {
      const r = await run(oid, EVS[k]);
      const s = r && r.ok ? whose(text(r)) : [];
      ok(r && r.ok && s.length === 1 && s[0] === ow, k + ' ' + nm + ' 只出本单位「' + NM(ow) + '」（实见：' + (s.map(NM).join('、') || '无：' + ((r && r.msg) || '')) + '）', 'n');
    }
  }
  // 缺价闸只看本家：自营那张没价
  { const r = await run('o-kh', EVS.pickup, [SELF]); ok(r && r.ok && whose(text(r)).join() === H, 'pickup 自营单缺价：本部库管照常导本单位，不被别家单卡住（' + ((r && r.msg) || 'ok') + '）', 'n'); }
  { const r = await run('o-kh', EVS.pickup, [SELF, H]); const m = String((r && r.msg) || '');
    ok(r && r.ok === false && m.indexOf(CODE[H]) >= 0 && m.indexOf(CODE[SELF]) < 0 && m.indexOf(CODE[J]) < 0, 'pickup 本部单也缺价：报错只列本部单号，不列别家（' + m.slice(0, 80) + '）', 'n'); }
  { const r = await run('o-kj', EVS.pickup, [SELF]); const s = r && r.ok ? whose(text(r)) : [];
    ok(r && r.ok && s.join() === J, 'pickup 集采库管（跳过缺价闸）也只出集采（实见：' + (s.map(NM).join('、') || '无') + '）', 'n'); }
  { const r = await run('o-a', EVS.pickup, [J]); const m = String((r && r.msg) || '');
    ok(r && r.ok === false && m.indexOf(CODE[J]) >= 0, 'pickup 运维三家全看：集采单缺价照拦并列出（' + m.slice(0, 60) + '）', 'a'); }
  console.log('  小计：' + n + ' 条，运维侧不过 ' + adminBad + '，其他岗位侧不过 ' + normBad);
  return { adminBad, normBad };
}
(async () => {
  console.log('\n【d5632】问452c：批量提货申请单、装订清单按单位隔开；运维三家全看');
  const a = await phase('① 修后');
  const b = await phase('② 反证：撤掉本单位过滤', '(true)');
  const c = await phase('③ 反证：过滤扩到人人（运维也按本人单位）', "(String(o.stockOwner || '') === CSU)");
  let bad = 0; const fin = (x, m) => { console.log((x ? '  ✅ ' : '  ❌ ') + m); if (!x) bad++; };
  console.log('\n══ 总判 ══');
  fin(a.adminBad === 0 && a.normBad === 0, '修后全过（运维侧 ' + a.adminBad + '、其他侧 ' + a.normBad + ' 不过）');
  fin(b.normBad > 0, '撤掉本单位过滤 其他岗位侧必须变红（' + b.normBad + ' 条红）');
  fin(c.adminBad > 0, '过滤扩到人人 运维侧必须变红（' + c.adminBad + ' 条红）');
  console.log('\n结果：' + (bad ? '❌ d5632 ' + bad + ' 项不过' : '✅ d5632 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d5632 异常'); process.exit(2); });
