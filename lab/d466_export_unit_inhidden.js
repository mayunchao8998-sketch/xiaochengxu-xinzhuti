// d466 · 2026-10-02 代码：export 分公司领导越权（审核报：sfc、ledger、inbill、arrival 四类是全公司口径，loadOrdersTo 不分单位，
//   分公司领导直接 callFunction('export') 就能把别单位入库、采购成本导走）。
// 修法（2026-10-02 待办 1.7）：四类改白名单——运维、库管（含老结算岗）、总公司领导；物采导入库单、到货通知单；业务经理、物采导台账
//   （台账原就对内部各岗开放，这次不动；物采导入库单、到货通知单依 DOC_ROLE 原有配置）；其余一律「无权限或不存在」。
//   08-31 只管放行，不是分公司领导收紧的依据（2026-10-02 待办 1.7，审核口径审）。
//   依据：待办总表 1.7 细则 D9 第 3 条（用户 09-23 定）——无业务经理的单（纯入库、调拨）归公司领导范围，只有公司领导和运维看；分公司领导只看本单位的单据、利润；库存不分单位（另，审核 10-02 对 D9 1.7 第 3 条的解读：汇总成本可给，入库单据层面（单号、供应商、车牌、逐批进价，以及能把日期对上批次成本的批次明细）不给）。
//   角色只认库里的字符串原值：'boss '、'BOSS'、['boss'] 这类脏值落到拒（原黑名单按 unitScopeOf 判，role 不是 'boss' 就漏过去）。
// 跑 export 云函数真本（桩库，xlsx 用真库），放行的读回上传的表核内容，拒的核没上传。
//   2026-10-02 待办 1.7 补丁甲（审核令：脏角色 findMe 之后统一当未启用）：脏值在 export 门口就回「账号未启用，无权导出」，e1～e3 跟改成这句。
// 反证（临时副本改坏，子进程重跑）：G1 删白名单 → a1～a4 红；G4 本部领导调集采账入库单：去掉三层货主／单位闸 → a5b、a5c 红（原 G3 的 a5 夹具单位已撤，由 G4 接替）；G2 去掉门口原值核验、再换回原黑名单 → e1～e3 红。
const fs = require('fs'), os = require('os'), path = require('path'), vm = require('vm'), Module = require('module'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const { stub, ROOT, S } = require('./load');
const CHILD = process.env.D466_CHILD === '1';
const EXP = process.env.D466_EXP || path.join(ROOT, 'cloudfunctions/export/index.js');
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

function loadEx(file) {
  const m = new Module(file, null);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([path.join(__dirname, 'node_modules')]);
  const STUBS = { 'adm-zip': function () {}, jszip: (require('./d7373_zip_real').realJSZip() || {}), 'iconv-lite': { decode: x => String(x) } };
  const req = id => (id === 'wx-server-sdk' ? stub : Object.prototype.hasOwnProperty.call(STUBS, id) ? STUBS[id] : m.require(id));
  vm.runInThisContext(Module.wrap(fs.readFileSync(file, 'utf8')), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}

const U = (id, oid, role, x) => Object.assign({ _id: id, _openid: oid, name: id, role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('be', 'o-be', 'boss', { orgUnit: '电商分公司' }), U('bh', 'o-bh', 'boss'), U('bt', 'o-bt', 'boss', { orgUnit: '公司领导' }),
    U('s1', 'o-s', 'sales'), U('p1', 'o-p', 'purchase'), U('k1', 'o-k', 'keeper'), U('st', 'o-st', 'settle'),
    U('d1', 'o-d1', 'boss ', { orgUnit: '电商分公司' }), U('d2', 'o-d2', 'BOSS', { orgUnit: '电商分公司' }), U('d3', 'o-d3', ['boss'], { orgUnit: '电商分公司' }),
    U('bb', 'o-bb', 'boss', { orgUnit: '物资贸易总部' })];   // 问1169①：本部领导，用于跨账本越界反证
  S.prices = [];
  S.orders = [
    { _id: 'IN1', mode: 'in', code: 'RK-TJ', date: '2026-09-10', orgUnit: '天津分公司', party: '建龙供应商TJ', noticeNo: 'N1',
      items: [{ spec: 'Φ16×9000', weight: 50, pieces: 20, costPrice: 3000, costAmount: 150000, settled: true }], totalWeight: 50 },
    { _id: 'IN2', mode: 'in', code: 'RK-DS', date: '2026-09-11', orgUnit: '电商分公司', party: '建龙供应商DS', noticeNo: 'N2',
      items: [{ spec: 'Φ18×9000', weight: 30, pieces: 12, costPrice: 3100, costAmount: 93000, settled: true }], totalWeight: 30 },
    { _id: 'IN3', mode: 'in', code: 'RK-JC', date: '2026-09-13', orgUnit: '集采分公司', stockOwner: '集采分公司', party: '建龙供应商JC', noticeNo: 'N3',
      items: [{ spec: 'Φ20×9000', weight: 40, pieces: 16, costPrice: 3200, costAmount: 128000, settled: true }], totalWeight: 40 },
    { _id: 'OUT1', mode: 'out', code: 'CK-TJ', date: '2026-09-12', orgUnit: '天津分公司', party: '天津客户甲', salesOpenid: 'o-s',
      items: [{ spec: 'Φ16×9000', weight: 10, pieces: 4, salePrice: 3500, saleAmount: 35000, truck: '晋A11111' }], totalWeight: 10 }];
}
const RANGE = { start: '2026-09-01', end: '2026-09-30' };
const DENY = '无权限或不存在';

async function main() {
  const ex = loadEx(EXP);
  const XLSX = require(path.join(__dirname, 'node_modules', 'xlsx'));
  const call = async (oid, ev) => { seed(); S.__uploads = []; stub.__setOpenid(oid); let r; try { r = await ex.main(Object.assign({}, RANGE, ev)); } catch (e) { r = { ok: false, msg: '抛错：' + e.message }; } return { r: r, up: S.__uploads.slice() }; };
  const text = x => x.up.map(u => { try { const wb = XLSX.read(u.content); return wb.SheetNames.map(n => XLSX.utils.sheet_to_csv(wb.Sheets[n])).join('\n'); } catch (e) { return ''; } }).join('\n');
  const show = x => (x.r && x.r.ok) ? '导出' + x.up.length + ' 份' : '拒（' + ((x.r && x.r.msg) || '?') + '）、上传 ' + x.up.length + ' 份';
  const denied = x => x.r && x.r.ok === false && x.r.msg === DENY && x.up.length === 0;
  // 放行时核表里真有两张入库单（天津 50 吨、电商 30 吨）；台账另核进价 3000、采购金额 150000 在
  // 2026-10-17 审核：22d829ea（X8）导出金额改两位加千分位（150,000.00），金额判据先去千分位再找
  const full = (x, ty, noMoney) => { const t = text(x).replace(/(\d),(?=\d{3})/g, '$1'); return x.r && x.r.ok === true && x.up.length === 1 && /Φ16/.test(t) && /Φ18/.test(t) && (ty !== 'ledger' || (noMoney ? (t.indexOf('150000') < 0 && t.indexOf('3000') < 0) : (t.indexOf('150000') >= 0 && t.indexOf('3000') >= 0))); };   // 2026-10-10 M 路 K-5：库管（含老结算岗）台账不带进价、采购金额

  console.log('\n① 分公司领导（电商分公司）调四类 → 一律拒、一份不上传');
  for (const [id, ty] of [['a1', 'sfc'], ['a2', 'ledger'], ['a3', 'inbill'], ['a4', 'arrival']]) {
    const x = await call('o-be', { type: ty });
    ok(id, denied(x), ty + '：' + show(x));
  }
  const x5 = await call('o-be', { type: 'arrival', orderId: 'IN2' });
  ok('a5', denied(x5), '带本单位入库单号 arrival（IN2 电商分公司）也拒，同一句：' + show(x5));

  // 问1169①（审核 11-20 裁定）：a5 的反证保留；另造「本部单位领导调集采账」的越界合法单位，必须同一句拒、一份不上传（问1201／1203 三账隔离）
  const x5b = await call('o-bb', { type: 'arrival', orderId: 'IN3' });
  ok('a5b', denied(x5b), '本部领导带集采账入库单号 arrival（IN3 货主集采分公司）拒，同一句：' + show(x5b));
  const x5c = await call('o-bb', { type: 'inbill', orderId: 'IN3' });
  ok('a5c', denied(x5c), '本部领导带集采账入库单号 inbill 拒：' + show(x5c));

  console.log('\n② 总公司领导（没填单位 / 填「公司领导」）照常，表里是全公司两张入库单');
  for (const [id, oid, ty] of [['b1', 'o-bh', 'sfc'], ['b2', 'o-bh', 'ledger'], ['b3', 'o-bh', 'inbill'], ['b4', 'o-bh', 'arrival'], ['b5', 'o-bt', 'ledger'], ['b6', 'o-bt', 'sfc']]) {
    const x = await call(oid, { type: ty });
    // 2026-11-11 问954：没填单位的领导得哨兵、不再算总公司领导，四类一律同一句拒；填「公司领导」的照常
    if (oid === 'o-bh') ok(id, denied(x), '没填单位 ' + ty + '：' + show(x) + '（问954 哨兵，拒）');
    else ok(id, full(x, ty), '公司领导 ' + ty + '：' + show(x) + (full(x, ty) ? '，Φ16、Φ18 都在' : '，表内容不对'));
  }

  console.log('\n③ 业务经理、物采调 ledger 照常（台账原就对内部各岗开放）；物采导入库单、到货通知单照常；库管、老结算岗四类照常');
  for (const [id, oid, ty] of [['c1', 'o-s', 'ledger'], ['c2', 'o-p', 'ledger'], ['c3', 'o-k', 'sfc'], ['c4', 'o-k', 'ledger'], ['c5', 'o-k', 'inbill'], ['c6', 'o-k', 'arrival'],
    ['c7', 'o-p', 'inbill'], ['c8', 'o-p', 'arrival'], ['c9', 'o-st', 'ledger']]) {
    const x = await call(oid, { type: ty });
    const nm = oid === 'o-k' || oid === 'o-st';
    ok(id, full(x, ty, nm), oid + ' ' + ty + '：' + show(x) + (nm && ty === 'ledger' ? '（不带进价、采购金额）' : ''));
  }

  console.log('\n④ 脏角色值（带单位）：\'boss \'、\'BOSS\'、[\'boss\'] 调台账一律拒；四类一份都不上传');
  for (const [id, oid, lbl] of [['e1', 'o-d1', "'boss '"], ['e2', 'o-d2', "'BOSS'"], ['e3', 'o-d3', "['boss']"]]) {
    const xs = [];
    for (const ty of ['sfc', 'ledger', 'inbill', 'arrival']) xs.push(await call(oid, { type: ty }));
    ok(id, xs.every(x => x.r && x.r.msg === '账号未启用，无权导出') && xs.every(x => x.r && x.r.ok === false && x.up.length === 0), lbl + '：' + xs.map(show).join(' / '));
  }

  console.log('\n⑤ 分公司领导其他已按单位隔开的导出不受这道闸影响');
  const xf = await call('o-be', { type: 'flow' });
  ok('d1', xf.r && xf.r.ok === false && xf.r.msg === '这段时间没有数据' && xf.up.length === 0, 'flow：' + show(xf) + '（电商本单位本期没有流水：不被「账号未启用」闸拦，问869-12 起空表不出文件）');
}

const rep = (a, b) => t => { if (t.indexOf(a) < 0) throw new Error('没找到：' + a.slice(0, 50)); return t.replace(a, b); };
const WL = "    if (['sfc', 'ledger', 'inbill', 'arrival'].indexOf(type) >= 0\n      && !(_r4 === 'admin'";
const OLD = "    if (_role === 'boss' && unitScopeOf(_u.data[0]) && ['sfc', 'ledger', 'inbill', 'arrival'].indexOf(type) >= 0) return { ok: false, msg: '无权限或不存在' };\n    if (false\n      && !(_r4 === 'admin'";
const DOOR = "    if (!(typeof _u.data[0].role === 'string' && ['keeper', 'purchase', 'sales', 'boss', 'admin', 'guest', 'wenxi', 'settle'].indexOf(_u.data[0].role) >= 0)) return { ok: false, msg: '账号未启用，无权导出' };\n";
const INU = "  if (o && o.mode === 'in') return false;\n";
const BKG = "if (oBk && (bookAllowOf(_role, _u.data[0], CSU).indexOf(oBk) < 0";
const CSK = "String(rCs.data.stockOwner || '') !== String(_u.data[0].orgUnit)";
const MUTS = {
  // 问1169①：a5b／a5c＝本部领导调集采账入库单号；去掉「按单位范围 inUnitExt」「逐单只认货主＝本单位」「inDocOwnerOk 货主钉死」三层，必须红
  G4: { want: ['a5b', 'a5c'], f: t => rep(BKG, 'if (false && oBk && (bookAllowOf(_role, _u.data[0], CSU).indexOf(oBk) < 0')(rep("if (csu) return so === csu;", "if (csu) return true;")(rep(CSK, 'false')(rep("if (!inUnitExt(unitScopeOf(_u.data[0]), rU.data))", 'if (false)')(t)))) },
  // 2026-10-02 待办 1.7 补丁乙第 3 条：inUnitOf 把入库单排除在本单位外，a5（带本单位入库单号）删了白名单仍被第二层拒，G1 只要 a1～a4 红；
  //   G3 白名单、inUnitOf 入库排除两层都去掉，a5 才红
  G1: { want: ['a1', 'a2', 'a3', 'a4'], f: rep(WL, "    if (false\n      && !(_r4 === 'admin'") },
  // 问1169①（审核 11-20）：原 G3 的 a5 夹具用的电商分公司已撤（得空范围哨兵、任何单都拒），删双层后 a5 不再能红；
  //   反证改由 G4 承担——活的单位里本部领导调集采账入库单（a5b／a5c），四层（含问1226 账本闸）都撤才红
  G2: { want: ['e1', 'e2', 'e3'], f: t => rep(WL, OLD)(rep(DOOR, '')(t)) }
};
function mutate(k) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd466-'));
  const EXD = path.join(ROOT, 'cloudfunctions/export');
  fs.readdirSync(EXD).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(EXD, f), path.join(tmp, f)));
  let found = 1, src = fs.readFileSync(EXP, 'utf8');
  try { src = MUTS[k].f(src); } catch (e) { found = 0; }
  fs.writeFileSync(path.join(tmp, 'index.js'), src);
  const r = found ? cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D466_CHILD: '1', D466_EXP: path.join(tmp, 'index.js') }), encoding: 'utf8', maxBuffer: 1 << 26 }) : { stdout: '' };
  fs.rmSync(tmp, { recursive: true, force: true });
  const out = r.stdout || '';
  return { found, red: MUTS[k].want.filter(id => out.indexOf('RESULT ' + id + '=0') >= 0), tail: (out + (r.stderr || '')).trim().split('\n').slice(-2).join(' | ') };
}

(async () => {
  console.log('\n【d466】export 分公司领导调收发存 / 库存台账 / 入库单 / 到货通知单一律拒');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：改坏后目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.found && x.red.length === MUTS[k].want.length, k + (x.found ? '' : '（没找到要改的行）') + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）' + (x.red.length === MUTS[k].want.length ? '' : ' 子进程末行：' + x.tail));
  });
  console.log(bad ? `\n❌ d466 有 ${bad} 处不对` : '\n✅ d466 全部通过');
  process.exit(bad ? 1 : 0);
})();
