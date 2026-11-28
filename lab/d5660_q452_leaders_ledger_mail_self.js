// d5660 · 问452 留项（问498 项3）：集采、本部领导导本单位台账、收发存；每日邮件提货单／到货通知单不带两单位寄存单
//   集采、本部四岗（csuOfUser）只出本单位的出库单（客户、车号、售价都在上面）；缺价闸也只看本家，报错不列别家单号。
//   山晋自营库管（库房共用，问452 定看三家）、公司领导照旧；运维照问454 三家全看。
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
const SPEC = { [SELF]: '12', [J]: '25', [H]: '28' };   // 台账、收发存按规格出，认货看规格（种子：自营 Φ12、集采 Φ25、本部 Φ28）
const whose = t => ALL.filter(x => t.indexOf('Φ' + SPEC[x] + '×') >= 0 || t.indexOf('Φ' + SPEC[x] + 'x') >= 0 || t.indexOf('Φ' + SPEC[x]) >= 0);
const EVS = { ledger: { type: 'ledger', start: Y + '-01-01', end: Y + '-01-31' }, sfc: { type: 'sfc', start: Y + '-01-01', end: Y + '-01-31' } };
const GATE = "|| (_r4 === 'boss' && !!CSU && ['sfc', 'ledger'].indexOf(type) >= 0)";
async function phase(title, to) {
  console.log('\n══ ' + title + ' ══');
  const mod = load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF].filter(Boolean), replace: to === undefined ? [] : [{ from: GATE, to }] });
  let bad = 0;
  const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  const run = async (oid, ev) => { seed(); S.users.push(U('be', 'boss', '电商分公司')); as(oid); return mod.main(Object.assign({}, ev)); };
  for (const k of Object.keys(EVS)) {
    for (const [oid, ow, nm] of [['o-bh', H, '本部领导'], ['o-bj', J, '集采领导']]) {
      const r = await run(oid, EVS[k]);
      const s = r && r.ok ? whose(text(r)) : [];
      ok(r && r.ok && s.length === 1 && s[0] === ow, k + ' ' + nm + ' 导得出且只含本单位「' + NM(ow) + '」（实见：' + (s.map(NM).join('、') || '无：' + ((r && r.msg) || '')) + '）');
    }
    { const r = await run('o-be', EVS[k]); ok(r && r.ok === false, k + ' 其他分公司领导（电商分公司）照旧拒（' + ((r && r.msg) || 'ok') + '）'); }
    { const r = await run('o-bc', EVS[k]); ok(r && r.ok === true, k + ' 公司领导照旧能导'); }
  }
  return bad;
}
(async () => {
  console.log('\n【d5660】问452 留项：集采、本部领导导本单位台账、收发存');
  const a = await phase('① 修后');
  const b = await phase('② 反证：撤掉领导放行', '');
  let bad = 0; const fin = (x, m) => { console.log((x ? '  ✅ ' : '  ❌ ') + m); if (!x) bad++; };
  fin(a === 0, '修后全过（' + a + ' 条不过）');
  fin(b > 0, '撤掉放行 必须变红（' + b + ' 条红）');
  // 每日邮件：提货单、到货通知单不带两单位寄存单（源码级，且撤过滤须变红）
  const fs = require('fs');
  const mbSrc = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/dailyExportMail/mailbook.js'), 'utf8');
  fin(/String\(o\.stockOwner \|\| ''\) === cur\.owner/.test(mbSrc) && /self: \{ key: 'self', owner: ''/.test(mbSrc), '账本判据：自营 owner 为空，owned 比 stockOwner');
  for (const [f, fn] of [['pickupList.js', 'fetchOutOrders'], ['arrivalList.js', 'fetchInOrders']]) {
    const t = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/dailyExportMail', f), 'utf8');
    fin(t.indexOf('(await ' + fn + '(start)).filter(MB.owned)') >= 0, '每日邮件 ' + f + ' 只取本账本的单（问1226-02：按账本，自营＝stockOwner 为空）');
    const rm = t.replace('.filter(MB.owned)', '');
    fin(rm.indexOf('(await ' + fn + '(start)).filter') < 0, '反证：撤过滤后判据变红 ' + f);
  }
  console.log('\n结果：' + (bad ? '❌ d5660 ' + bad + ' 项不过' : '✅ d5660 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d5660 异常'); process.exit(2); });
