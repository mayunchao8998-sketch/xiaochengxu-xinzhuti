'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// -*- coding: utf-8 -*-
// d7130 · 问1004 W4 乙6：settle 对账单（stmtSniff／stmtRecon／stmtLog／stmtExport）与台账对账 warehouseRecon 的三本账收口
//   主体全铺开：三家各 业务经理／库管／领导、贸易领导（无 bookAll）、杨晓锋档（贸易分公司＋bookAll）、公司领导、空单位领导、运维、客户 guest、电商分公司领导。
//   正查：本账的人能对到本账单据（防假绿）；反查四招：别家客户名直调、别家单位参数（event.unit／stockOwner／owner）、不指名客户靠表头找、报错差异（别家与不存在逐字一致）。
//   写动作 stmtLog：别家客户不落库。
//   反证（含 问1004-36 ro36：去掉只读门）：D7130_MUT=pool（去掉自营池滤集采本部）／csown（去掉集采本部锁本单位）／full（stmtFull 放开所有 boss），撤修必须变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7130_q1004_settle_stmt_book.js
const fs = require('fs'), path = require('path');
const F = require('./q452_fixture');
const { L, S, as, H, J } = F;
const XLSX = require('xlsx');
const stub = require('./stubs/wx-server-sdk.js');
const IDX = path.join(__dirname, '..', 'cloudfunctions/settle/index.js');
const BAK = fs.readFileSync(IDX, 'utf8');
const MUT = process.env.D7130_MUT || '';
const MUTS = {
  pool: [["else if (me.role !== 'admin') pool = all.filter(function (o) { return CONSIGN_UNITS_X.indexOf(String(o.stockOwner || '')) < 0; });   // 问499 复查8：自营人员的池不含任何寄存单（集采、本部都不进）", ""]],
  csown: [["if (csOwnS) pool = all.filter(function (o) { return String(o.stockOwner || '') === csOwnS; });", "if (false) {}"]],
  ro36: [["if (bkRead && act === 'stmtLog') return { ok: false, msg: '集采、本部的对账单只读，不能记入差异' };", ""]],
  full: [["return !!u && ((u.role === 'boss' && (require('./orgunits.js').isFullUnit(u.orgUnit) || require('./orgunits.js').isConsignUnit(String(u.orgUnit || '')))) ||", "return !!u && ((u.role === 'boss') ||"]]
};
if (MUT) { if (!MUTS[MUT]) { console.log('未知反证 ' + MUT); process.exit(2); } let s = BAK, n = 0; MUTS[MUT].forEach(a => { if (s.indexOf(a[0]) >= 0) { s = s.replace(a[0], a[1]); n++; } }); if (!n) { console.log('撤修锚点没找到 ' + MUT); process.exit(2); } fs.writeFileSync(IDX, s); }
process.on('exit', () => { if (MUT) fs.writeFileSync(IDX, BAK); });
const settle = L.load('cloudfunctions/settle/index.js', {});
const { ok, finish } = F;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, uid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const xl = (aoa, name) => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name || 'Sheet1'); return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }); };
const BOOKS = [['', '自营', 'CUSTZZS', '晋A11111', 'o-sb'], [J, '集采', 'CUSTZZJ', '晋A22222', 'o-sj'], [H, '本部', 'CUSTZZH', '晋A33333', 'o-sh']];
const FILES = {};
function base() {
  F.reset();
  S.users = S.users.concat([
    U('lb', 'boss', { orgUnit: '贸易分公司' }),                      // 贸易领导（无 bookAll）
    U('yx', 'boss', { orgUnit: '贸易分公司', bookAll: true }),       // 杨晓锋档
    U('gl', 'boss', { orgUnit: '公司领导' }), U('em', 'boss', { orgUnit: '' }),   // 公司领导、空单位老领导
    U('ec', 'boss', { orgUnit: '电商分公司' }), U('g', 'guest', { orgUnit: '' }), U('w', 'settle', { orgUnit: '贸易分公司' })]);
  S.orders = BOOKS.map(b => ({ _id: 'x' + b[2], mode: 'out', showCode: 'CK' + b[2], code: 'CK' + b[2], date: '2026-10-01', party: b[2], truck: b[3], salesOpenid: b[4], orgUnit: b[0] || '贸易分公司', ...(b[0] ? { stockOwner: b[0] } : {}),
    items: [{ spec: 'Φ25', weight: 30, salePrice: 3500, truck: b[3] }], warehouseBills: [{ truck: b[3], shipDate: '2026-10-01', billNo: 'D' + b[3], rows: [{ spec: 'Φ25', weight: 30 }] }] }));
  S.recon_exceptions = []; S.oplogs = []; S.switches = []; S.__newGate = 'on';
  BOOKS.forEach(b => { FILES[b[2]] = xl([[b[2] + ' 10 月对账单'], ['日期', '车号', '规格', '吨位', '单价'], ['2026-10-01', b[3], 'Φ25', 30, 3500], ['2026-10-01', '晋ZZ999', 'Φ20', 5, 3500]]); });
}
let cur = '';
stub.downloadFile = async () => ({ fileContent: FILES[cur] });
const call = (oid, ev) => { as(oid); return settle.main(Object.assign({ fileID: 'cloud://cloud-test.bucket/settle/stmt.xlsx', _fv: 2 }, ev)); };
// 主体 → 能对到的账（stmtRecon 口径：本账；运维三家；非公司级、客户不行）
const ALLOW = { sb: ['自营'], kb: ['自营'], bb: ['自营'], lb: ['自营'], yx: ['自营'], gl: ['自营'], em: ['自营'], w: [],
  sj: ['集采'], kj: ['集采'], bj: ['集采'], sh: ['本部'], kh: ['本部'], bh: ['本部'], a: ['自营', '集采', '本部'], ec: [], g: [], pb: [], pj: [], ph: [] };
(async () => {
  console.log('\n【d7130】问1004 乙6 settle 对账单／台账对账 三本账');
  base();
  for (const who of Object.keys(ALLOW)) {
    for (const b of BOOKS) {
      cur = b[2]; base(); cur = b[2];
      const r = await call('o-' + who, { action: 'stmtRecon', customer: b[2] });
      const want = ALLOW[who].indexOf(b[1]) >= 0;
      ok(!!r.ok === want, 'stmtRecon ' + who + ' 对 ' + b[1] + '账客户 ' + (want ? '能对到' : '拒') + '：' + (r.ok ? 'ok' : r.msg));
      if (want) ok(JSON.stringify(r).indexOf('CK' + b[2]) >= 0 || (r.rows || []).length > 0, '  正查：' + who + ' 对本账回包有行（防假绿）');
    }
  }
  // 反查：报错差异——别家客户名与不存在的客户名，回包逐字一致（以贸易库管 kb 与集采库管 kj 为例）
  base(); cur = 'CUSTZZJ';
  const rJ = await call('o-kb', { action: 'stmtRecon', customer: 'CUSTZZJ' }), rN = await call('o-kb', { action: 'stmtRecon', customer: 'CUSTNOPE' });
  ok(JSON.stringify(rJ) === JSON.stringify(rN), '报错差异：自营库管问集采客户与问不存在的客户，回包逐字一致（' + rJ.msg + ' / ' + rN.msg + '）');
  // 反查：不指名客户，靠表头自己找——别家文件不能把别家客户认出来
  cur = 'CUSTZZH'; base(); cur = 'CUSTZZH';
  const rH = await call('o-bj', { action: 'stmtRecon' });
  ok(!rH.ok && JSON.stringify(rH).indexOf('CUSTZZH') < 0, '不指名客户：集采领导拿本部的对账单，认不出本部客户（' + rH.msg + '）');
  cur = 'CUSTZZJ'; const rJ2 = await call('o-lb', { action: 'stmtRecon' });
  ok(!rJ2.ok && JSON.stringify(rJ2).indexOf('CUSTZZJ') < 0, '不指名客户：贸易领导拿集采的对账单，认不出集采客户（' + rJ2.msg + '）');
  // 反查：别家单位参数不起作用
  for (const [who, par] of [['kb', { unit: J }], ['kb', { stockOwner: J }], ['bb', { owner: H }], ['bj', { unit: H }], ['sj', { stockOwner: '' }]]) {
    cur = par.unit === H || par.owner === H ? 'CUSTZZH' : par.unit === J || par.stockOwner === J ? 'CUSTZZJ' : 'CUSTZZS'; base(); cur = cur;
    const tgt = cur === 'CUSTZZH' ? 'CUSTZZH' : cur === 'CUSTZZJ' ? 'CUSTZZJ' : 'CUSTZZS';
    const r = await call('o-' + who, Object.assign({ action: 'stmtRecon', customer: tgt }, par));
    const own = BOOKS.filter(b => b[2] === tgt)[0][1];
    ok(!!r.ok === (ALLOW[who].indexOf(own) >= 0), '单位参数 ' + JSON.stringify(par) + '：' + who + ' 对 ' + own + '账 结果同不传参（' + (r.ok ? 'ok' : r.msg) + '）');
  }
  // 写动作 stmtLog / 导出 stmtExport：别家客户不落库、不出文件
  for (const [who, tgt] of [['kb', 'CUSTZZJ'], ['kb', 'CUSTZZH'], ['lb', 'CUSTZZJ'], ['yx', 'CUSTZZH'], ['gl', 'CUSTZZJ'], ['bj', 'CUSTZZS'], ['bj', 'CUSTZZH'], ['bh', 'CUSTZZS'], ['bh', 'CUSTZZJ']]) {
    cur = tgt; base(); cur = tgt;
    const r = await call('o-' + who, { action: 'stmtLog', customer: tgt });
    ok(!r.ok && S.recon_exceptions.length === 0, 'stmtLog ' + who + ' 记别家客户 ' + tgt + '：拒、不落 recon_exceptions（' + (r.ok ? 'ok n=' + r.n : r.msg) + '，库里 ' + S.recon_exceptions.length + ' 条）');
    const e = await call('o-' + who, { action: 'stmtExport', customer: tgt });
    ok(!e.ok, 'stmtExport ' + who + ' 导别家客户 ' + tgt + '：拒（' + (e.ok ? 'ok ' + e.fileName : e.msg) + '）');
  }
  // 正查写动作：本账能记
  for (const [who, tgt] of [['kb', 'CUSTZZS'], ['bj', 'CUSTZZJ'], ['bh', 'CUSTZZH']]) {
    cur = tgt; base(); cur = tgt;
    const r = await call('o-' + who, { action: 'stmtLog', customer: tgt });
    ok(r.ok && r.n >= 1 && S.recon_exceptions.length === r.n, '正查 stmtLog ' + who + ' 记本账客户 ' + tgt + '：落 ' + r.n + ' 条');
  }
  // warehouseRecon 台账对账：池按账收口——台账里放三家的车，系统有的车只应在本账对上
  const ledger = (trucks) => xl([['出库明细'], ['序号', '日期', '车号', '货物名称', '规格', '件数', '吨位', '备注']].concat(trucks.map((t, i) => [i + 1, '2026-10-01', t, '螺纹钢', '25*12', 5, 30, ''])), '出库明细');
  for (const who of ['kb', 'bb', 'lb', 'yx', 'gl', 'em', 'kj', 'bj', 'kh', 'bh', 'a']) {
    base(); FILES.LED = ledger(BOOKS.map(b => b[3])); cur = 'LED';
    const r = await call('o-' + who, { action: 'warehouseRecon' });
    const matched = r.ok && r.out ? (r.out.matched || []).map(m => m.truck) : [];
    const sysOnly = r.ok && r.out ? (r.out.systemOnly || []).concat(r.out.detailDiff || []).map(m => m.truck) : [];
    if (!r.ok) console.log('   [调试] ' + who + ' ' + JSON.stringify(r).slice(0, 160));
    const wantBooks = who === 'a' ? ['自营', '集采', '本部'] : /^(kj|bj)$/.test(who) ? ['集采'] : /^(kh|bh)$/.test(who) ? ['本部'] : ['自营'];
    BOOKS.forEach(b => {
      const inSys = matched.indexOf(b[3]) >= 0 || sysOnly.indexOf(b[3]) >= 0;
      ok(inSys === (wantBooks.indexOf(b[1]) >= 0), 'warehouseRecon ' + who + '：' + b[1] + '账的车 ' + (wantBooks.indexOf(b[1]) >= 0 ? '在对账池里（对上）' : '不在对账池（只会报台账有、系统没有）'));
    });
  }
  // 台账对账落的异常待办：不带账本标记（已知），只验不把别家单号带进别人的 orderIds
  base(); FILES.LED = ledger([BOOKS[1][3]]); cur = 'LED';
  const rj = await call('o-kb', { action: 'warehouseRecon' });
  ok(!(S.recon_exceptions || []).some(x => (x.orderIds || []).indexOf('xCUSTZZJ') >= 0), '自营库管台账对账：异常待办的 orderIds 不含集采单 id');
  // 问1004-36：公司领导、杨晓锋档（bookAll）可带 book 只读对账集采／本部账；贸易领导（无 bookAll）、空单位老领导、电商领导、库管业务经理仍不行；只读＝不许 stmtLog
  for (const [who, nm] of [['gl', '公司领导'], ['yx', '杨晓锋档'], ['lb', '贸易领导（无 bookAll）'], ['em', '空单位老领导'], ['ec', '电商领导'], ['kb', '自营库管'], ['sb', '自营业务经理']]) {
    for (const [bk, tgt] of [[J, 'CUSTZZJ'], [H, 'CUSTZZH']]) {
      cur = tgt; base(); cur = tgt;
      const two = (who === 'lb' || who === 'kb') && bk === H;   // 问1025：贸易领导、自营库管（贸易分公司）对本部账＝运营者，能对、能导、能记差异；集采一律不给
      const want = who === 'gl' || who === 'yx' || two;
      const r = await call('o-' + who, { action: 'stmtRecon', customer: tgt, book: bk });
      ok(!!r.ok === want, '36 只读对账：' + nm + ' 带 book=' + bk + ' 对 ' + tgt + (want ? ' 能对到' : ' 拒') + '（' + (r.ok ? 'ok' : r.msg) + '）');
      if (want) ok(JSON.stringify(r.cells || []).indexOf('"k":"一致（行）","v":"1"') >= 0, '36 正查：' + nm + ' 回包里本账出库单对上 1 行（防假绿）');
      const e = await call('o-' + who, { action: 'stmtExport', customer: tgt, book: bk });
      ok(!!e.ok === want, '36 只读导出：' + nm + ' 带 book=' + bk + (want ? ' 能导' : ' 拒'));
      const l = await call('o-' + who, { action: 'stmtLog', customer: tgt, book: bk });
      if (two) { ok(!!l.ok, '36（问1025）：' + nm + ' 对本部账可记入差异（实 ' + (l.ok ? 'ok' : l.msg) + '）'); S.recon_exceptions = []; continue; }
      ok(!l.ok && S.recon_exceptions.length === 0, '36 只读：' + nm + ' 带 book=' + bk + ' 不许记入差异、不落库（' + (l.ok ? 'ok' : l.msg) + '）');
    }
  }
  // 带 book 也不能越账：公司领导带 book=集采 去对本部的客户，对不到
  cur = 'CUSTZZH'; base(); cur = 'CUSTZZH';
  { const r = await call('o-gl', { action: 'stmtRecon', customer: 'CUSTZZH', book: J });
    ok(!r.ok, '36 越账：公司领导带 book=集采 对本部客户，对不到（' + (r.ok ? 'ok' : r.msg) + '）'); }
  finish(MUT ? '[反证 ' + MUT + '] d7130 ' : 'd7130 ');
})();
