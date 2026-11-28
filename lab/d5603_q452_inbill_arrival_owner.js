// d5603 · 问452 漏洞 2：入库单、到货通知单导出按导出人单位过滤货主
//   集采、本部的物采、库管只出本单位寄存入库；山晋物采只出自营（不带集采、本部寄存）。
//   库管例外：用户 11-02「库管用的一个」——库房共用，山晋（贸易分公司）库管照现行规矩看三家，
//     依据 api ownerReadOk「keeper → true」（cloudfunctions/api/index.js:1226）与「库管、闻喜库不隔（库房共用）」（同文件 :1352）；
//     集采、本部的库管按问199 戊3（api ownerReadOk 先认 consignUnitOf）只看本单位，这里照同一条现行规矩。
//   运维、公司级领导照 api ownerReadOk 全看（不收紧也不放宽）；业务经理照旧拒。
//   问753（问524／526 本部同集采，export 的 inbill、arrival 口子 !!CSU）：集采领导、本部领导原「照旧拒」作废，改为能导且只出本单位寄存货主一页（严于原先：放开但锁本单位）。
//   另核：到货通知单按通知单号导（别家的号与不存在同一句）、区间里没单时「还没导的在哪几天」只数本单位的。
//   反证：--bug 把 inDocOwnerOk 撤成全放 → 必须有断言变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5603_q452_inbill_arrival_owner.js [--bug]
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load'); const { load, S, as } = L;
const XLSX = require('xlsx-js-style');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const files = {};
L.stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const BUG = process.argv.indexOf('--bug') >= 0;
const H = '物资贸易总部', J = '集采分公司', SELF = '';
const Y = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 4), D = Y + '-01-15';
const TK = { [SELF]: 'TKS', [J]: 'TKJ', [H]: 'TKH' }, PD = { [SELF]: Y + '-03-05', [J]: Y + '-03-06', [H]: Y + '-03-07' };
const U = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true, orgUnit: unit });
function seed(noticeOnlySelf) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin', ''), U('bm', 'boss', '贸易分公司'), Object.assign(U('bt', 'boss', '公司领导'), { name: '人bm' }),
    U('be', 'boss', '电商分公司'), U('bk', 'boss', '财务资产部'), U('bw', 'boss', '建材分公司'), U('cu', 'customer', ''), U('sm', 'sales', '贸易分公司'),
    U('sb', 'sales', '贸易分公司'), U('pb', 'purchase', '贸易分公司'), U('kb', 'keeper', '贸易分公司'),
    U('sh', 'sales', H), U('ph', 'purchase', H), U('kh', 'keeper', H), U('bh', 'boss', H),
    U('sj', 'sales', J), U('pj', 'purchase', J), U('kj', 'keeper', J), U('bj', 'boss', J)];
  S.orders = [];
  [SELF, J, H].forEach((ow, i) => {
    const base = { voided: false, createTime: new Date(), photos: [], orgUnit: ow || '贸易分公司', truck: TK[ow], mode: 'in', party: '供' + i, totalWeight: 10, items: [{ spec: 'Φ20×9000', weight: 10, pieces: 20, unitPrice: 3111 }] };
    if (ow) base.stockOwner = ow;
    S.orders.push(Object.assign({ _id: 'AIN' + i, code: 'AIN' + i, date: D, noticeNo: (!noticeOnlySelf || !ow) ? 'DH-Q452' : 'DH-OTHER' + i }, base));
    S.orders.push(Object.assign({ _id: 'PIN' + i, code: 'PIN' + i, date: PD[ow], arrivalExported: false }, base, { truck: TK[ow] + 'P' }));
  });
  S.prices = []; S.plans = []; S.exports = []; S.oplogs = []; S.counters = []; S.switches = []; S.millstock = [];
}
// 问454：读整本所有页（运维三家一家一页；其他人多出一页也照样查出来，只更严）
const sheetsOf = r => { const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' }); return wb.SheetNames.map(nm => JSON.stringify(XLSX.utils.sheet_to_json(wb.Sheets[nm], { header: 1, defval: '' }))); };
const sheetTxt = r => sheetsOf(r).join('\n');
const ALL = [SELF, J, H];
(async () => {
  console.log('\n【d5603】问452 漏洞2：入库单、到货通知单按导出人单位过滤货主' + (BUG ? '（--bug 撤修）' : ''));
  const NEW = "  if (csu) return so === csu;\n  if (role === 'admin' || role === 'keeper' || role === 'boss') return true;\n  const OUx";
  const mod = load('cloudfunctions/export/index.js', Object.assign({ drop: [L.FORMAL_OFF].filter(Boolean) }, BUG ? { replace: [{ from: NEW, to: "  return true;\n  const OUx" }] } : {}));
  // [openid, 说明, 应见货主]
  const CASES = [['o-pb', '山晋物采（贸易物采：自营＋本部，不给集采，问1025）', [SELF, H]], ['o-kb', '山晋库管（贸易库管：自营＋本部，不给集采，问1004-68）', [SELF, H]], ['o-a', '运维', ALL], ['o-bm', '贸易分公司领导（自营＋本部分页，不给集采，问1025）', [SELF, H]],
    ['o-ph', '本部物采', [H]], ['o-kh', '本部库管', [H]], ['o-pj', '集采物采', [J]], ['o-kj', '集采库管', [J]],
    ['o-bh', '本部领导', [H]], ['o-bj', '集采领导', [J]]];
  for (const type of ['inbill', 'arrival']) {
    for (const c of CASES) {
      seed(false); as(c[0]);
      const r = await mod.main({ type, start: Y + '-01-01', end: Y + '-01-31' });
      if (!r || !r.ok) { ok(false, type + ' ' + c[1] + ' 出表失败：' + ((r && r.msg) || '')); continue; }
      const t = sheetTxt(r);
      const seen = ALL.filter(x => t.indexOf(TK[x] + '"') >= 0);
      ok(JSON.stringify(seen) === JSON.stringify(c[2]), type + ' ' + c[1] + ' 只见 ' + c[2].map(x => x || '自营').join('、') + '（实见：' + (seen.map(x => x || '自营').join('、') || '无') + '）');
      // 问454：运维三家一家一页、不混；入库单抬头、到货通知单「客户名称」照本页货主；其他人只许一页
      const per = sheetsOf(r).map(x => ALL.filter(o => x.indexOf(TK[o] + '"') >= 0));
      if (c[0] === 'o-a') ok(per.length === 3 && per.every(p => p.length === 1) && sheetsOf(r).every((x, i) => { const ow = per[i][0], hd = o => type === 'inbill' ? (o || '山晋国际') + ' · 闻喜库入库明细' : '"' + (o || '山晋国际贸易（海南）有限公司') + '"'; return x.indexOf(hd(ow)) >= 0 && ALL.filter(o => o !== ow).every(o => x.indexOf(hd(o)) < 0); }), type + ' 运维三家一家一页、抬头照本页货主（各页：' + per.map(p => p.map(x => x || '自营').join('') || '空').join('｜') + '）');
      else if (c[0] === 'o-kb' || c[0] === 'o-pb' || c[0] === 'o-bm') ok(per.length === c[2].length && per.every(p => p.length === 1), type + ' ' + c[1] + ' 一家一页、不混（' + per.length + ' 页）');   // 问1004-68：贸易库管开选单位后一家一页
      else ok(per.length === 1, type + ' ' + c[1] + ' 只出一页');
      if (type === 'arrival') {
        const stamped = S.orders.filter(o => o.arrivalExported === true && /^AIN/.test(o._id)).map(o => String(o.stockOwner || ''));
        ok(stamped.every(x => c[2].indexOf(x) >= 0), 'arrival ' + c[1] + ' 只给本单位的单打「已导出」戳');
      }
    }
    for (const c of [['o-sh', '本部业务经理'], ['o-sj', '集采业务经理'], ['o-sm', '山晋业务经理'], ['o-be', '电商分公司领导（反证：贸易分公司领导放开不许连带放其他分公司）'], ['o-bw', '建材分公司领导（同上）'], ['o-bk', '财务资产部领导（科室领导，同上）'], ['o-cu', '客户']]) {
      seed(false); as(c[0]);
      const r = await mod.main({ type, start: Y + '-01-01', end: Y + '-01-31' });
      ok(r && r.ok === false, type + ' ' + c[1] + ' 照旧拒');
    }
  }
  // 问1081-35（原 11-08「ledger、sfc 照旧拒」已被 10-03 用户原话「贸易分公司的领导，公司领导，可以看到全部成本内容」推翻）：台账、收发存与公司领导逐单元格一致；其他分公司领导（电商）仍拒的反例在上面保留
  for (const type of ['ledger', 'sfc']) {
    seed(false); as('o-bt'); const rt = await mod.main({ type, start: Y + '-01-01', end: Y + '-01-31' });
    seed(false); as('o-bm'); const rm = await mod.main({ type, start: Y + '-01-01', end: Y + '-01-31' });
    ok(rt && rt.ok === true && rm && rm.ok === true && JSON.stringify(sheetsOf(rt)) === JSON.stringify(sheetsOf(rm)), type + ' 贸易分公司领导 与公司领导逐单元格一致');
  }
  // 按通知单号：号只挂在自营单上，本部、集采的人拿这个号导，与「不存在」同一句
  for (const c of [['o-ph', '本部物采'], ['o-pj', '集采物采'], ['o-kh', '本部库管']]) {
    seed(true); as(c[0]);
    const r = await mod.main({ type: 'arrival', noticeNo: 'DH-Q452', start: Y + '-01-01', end: Y + '-01-31' });
    ok(r && r.ok === false && r.msg === '这个到货通知单号下没有入库单：DH-Q452', 'arrival 按号 ' + c[1] + ' 拿自营的号与不存在同一句');
    ok(!S.orders.some(o => o.arrivalExported === true && /^AIN/.test(o._id)), 'arrival 按号 ' + c[1] + ' 没给别家单打戳');
  }
  // 区间里没单：「还没导的在哪几天」只数本单位的
  for (const c of [['o-ph', '本部物采', H], ['o-pj', '集采物采', J], ['o-pb', '山晋物采', SELF]]) {
    seed(false); as(c[0]);
    const r = await mod.main({ type: 'arrival', start: Y + '-06-01', end: Y + '-06-02' });
    const m = String((r && r.msg) || '');
    ok(r && r.ok === false && m.indexOf(PD[c[2]]) >= 0 && ALL.filter(x => x !== c[2] && !(c[0] === 'o-pb' && x === H)).every(x => m.indexOf(PD[x]) < 0), 'arrival 空区间 ' + c[1] + ' 提示只列本单位没导的日子');
  }
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（' + n + ' 条断言）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
