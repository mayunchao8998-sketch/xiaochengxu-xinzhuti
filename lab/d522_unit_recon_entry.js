// d522 · 2026-10-03 V1-3 甲④ 入口（用户 10-03「甲 4 通过」，审核派）：流水页「按日导单」浮层的「本单位销售收款对账」钮
//   a 入口显隐：分公司 / 科室领导出；公司领导、贸易分公司领导、没填单位的老领导、业务经理、库管、客户不出
//   b wxml 在「导出 Excel」与「取消」之间、字样照规格、不带提示语；点它走 runDocExport('unitrecon')
//   c 服务端坏日期整次拒（格式不对、结束早于开始），一份不上传；好日期照出
//   反证：M1 canUnitRecon 不看单位范围 → a 红；M2 去掉结束日期校验 → c2 红；M3 去掉真实日期判定 → c7 c8 红（数组由 realDay 的严格相等与前置 typeof 双重拒，c5 c6 钉结果）
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module'), cp = require('child_process');
const MUT = process.env.D522_MUT ? JSON.parse(process.env.D522_MUT) : null;
if (MUT && MUT.file && /^miniprogram\//.test(MUT.file)) {   // 页面文件也要能被改坏（mpload 走 fs.readFileSync）
  const rf = fs.readFileSync;
  fs.readFileSync = function (f, ...a) {
    let t = rf.call(this, f, ...a);
    if (typeof f === 'string' && typeof t === 'string' && f.replace(/\\/g, '/').endsWith(MUT.file.replace(/^miniprogram\//, ''))) { if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); } t = t.split(MUT.from).join(MUT.to); }
    return t;
  };
}
const { stub, ROOT, S } = require('./load');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const EXP = path.join(ROOT, 'cloudfunctions/export/index.js');
function loadEx(file) {
  const m = new Module(file, null);
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file)).concat([path.join(__dirname, 'node_modules')]);
  const STUBS = { 'adm-zip': function () {}, jszip: {}, 'iconv-lite': { decode: x => String(x) } };
  const req = id => (id === 'wx-server-sdk' ? stub : Object.prototype.hasOwnProperty.call(STUBS, id) ? STUBS[id] : m.require(id));
  let src = fs.readFileSync(file, 'utf8');
  if (MUT && !MUT.file || MUT && /export\/index/.test(MUT.file)) { (MUT.pairs || [[MUT.from, MUT.to]]).forEach(function (p) { if (src.indexOf(p[0]) < 0) { console.log('反证锚点没找到'); process.exit(3); } src = src.split(p[0]).join(p[1]); }); }
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const U = (id, oid, role, x) => Object.assign({ _id: id, _openid: oid, name: id, role, status: 'active', phoneVerified: true }, x || {});
const E = '集采分公司', T = '物资贸易总部';
const so = (id, unit, date, amt, w, extra) => Object.assign({ _id: id, mode: 'out', code: 'CK-' + id, saleCode: 'XS-' + id, date: date, orgUnit: unit, party: unit + '客户' + id, customerName: unit + '客户' + id, salesOpenid: 'o-s', wxStatus: 'done', stockOwner: unit,
  payStatus: 'unpaid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none', supplier: '建龙供应商X', batchNo: 'PC-9', truck: '晋A' + id,
  items: [{ spec: 'Φ16×9000', weight: w, pieces: 3, salePrice: 4000, saleAmount: amt, costPrice: 3000, costAmount: 99999.99, truck: '晋A' + id }] }, extra || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('be', 'o-be', 'boss', { orgUnit: E }), U('bt', 'o-bt', 'boss', { orgUnit: '公司领导' }), U('ad', 'o-ad', 'admin'), U('s1', 'o-s', 'sales', { orgUnit: E }), U('k1', 'o-k', 'keeper'),
    U('p1', 'o-p', 'purchase'), U('g1', 'o-g', 'guest'), U('bn', 'o-bn', 'boss'), U('d1', 'o-d1', 'boss ', { orgUnit: E }), U('d2', 'o-d2', 'BOSS', { orgUnit: E })];
  S.prices = [];
  S.orders = [
    so('E1', E, '2026-09-10', 12345.67, 3.087, { payStatus: 'paid', saleInvoiceStatus: 'invoiced', saleInvoiceTotal: 12345.67 }),
    so('E2', E, '2026-09-12', 8000.05, 2),
    { _id: 'ED', mode: 'direct', code: 'ZF-ED', date: '2026-09-15', orgUnit: E, stockOwner: E, party: '集采客户ED', customerName: '集采客户ED', payStatus: 'unpaid', saleSettleStatus: 'none', saleInvoiceStatus: 'none',
      items: [{ spec: 'Φ18×9000', weight: 1, pieces: 1, salePrice: 4100, saleAmount: 4100.1, costPrice: 3500, costAmount: 3500 }] },
    so('T1', T, '2026-09-11', 99999.99, 24.9),
    { _id: 'IN1', mode: 'in', code: 'RK-1', date: '2026-09-09', orgUnit: E, party: '建龙供应商X', items: [{ spec: 'Φ16×9000', weight: 50, pieces: 5, costPrice: 3000, costAmount: 150000, settled: true }] }
  ];
}

const { mkPage } = require('./mpload');
async function main() {
  console.log('\n【d522】甲④ 入口');
  console.log('\na 入口显隐');
  const show = async (me) => {
    const pg = mkPage('pages/list/index.js', { call: async () => ({}), alert: () => {}, me: me });
    try { try { await pg.onLoad({}); } catch (e) { /* 只为让槽位壳记下 _mod */ } await pg.onShow(); } catch (e) { /* onShow 其余逻辑与本件无关，只看 canUnitRecon */ }
    return pg.data.canUnitRecon;
  };
  const B = (u) => ({ _id: 'x', role: 'boss', orgUnit: u });
  ok('a1', (await show(B(E))) === true, '集采分公司领导：出');
  ok('a2', (await show(B('财务科'))) === true, '科室领导：出');
  ok('a3', !(await show(B('公司领导'))), '公司领导：不出');
  ok('a4', !(await show(B('贸易分公司'))), '贸易分公司领导：不出');
  ok('a5', !(await show(B(''))), '没填单位的老领导：不出');
  for (const r of ['sales', 'keeper', 'guest', 'purchase', 'admin']) ok('a6-' + r, !(await show({ _id: 'x', role: r, orgUnit: E })), r + '（哪怕带单位）：不出');
  ok('a7', !(await show(null)), '没有账号：不出');
  console.log('\nb 页面源码');
  const wx = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/list/index.wxml'), 'utf8'), js = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/list/index.js'), 'utf8');
  const iX = wx.indexOf('doExportSheet'), iU = wx.indexOf('doExportUnitRecon'), iC = wx.indexOf('closeDocRange">取消');
  ok('b1', iX > 0 && iU > iX && iU < iC && /<view class="dbtn rc" wx:if="\{\{canUnitRecon\}\}" bindtap="doExportUnitRecon">本单位销售收款对账<\/view>/.test(wx) && !/noMoney[^"]*"[^>]*doExportUnitRecon/.test(wx), 'wxml：在「导出 Excel」之后、「取消」之前，字样照规格');   // 10-05 修件 依据：派活二「list 对账键改次级」，加 rc 类走白色次级胶囊；位置、条件、字样不变
  ok('b2', /doExportUnitRecon\(\) \{ if \(!this\.data\.canUnitRecon\) return; this\.runDocExport\('unitrecon'\); \}/.test(js), 'js：doExportUnitRecon 经岗位闸走 runDocExport(unitrecon)');
  console.log('\nc 坏日期');
  const ex = loadEx(EXP);
  const XLSX = require(path.join(__dirname, 'node_modules', 'xlsx'));
  const call = async (ev) => { seed(); S.__uploads = []; stub.__setOpenid('o-be'); let r; try { r = await ex.main(Object.assign({ type: 'unitrecon' }, ev)); } catch (e) { r = { ok: false, msg: '抛错：' + e.message }; } return { r, n: (S.__uploads || []).length }; };
  let x = await call({ start: '2026-09-01', end: '2026-09-30' });
  ok('c0', x.r.ok === true && x.n === 1, '好日期照出');
  for (const [id, ev, w] of [['c1', { start: '2026/09/01', end: '2026-09-30' }, '开始日期斜杠'], ['c2', { start: '2026-09-01', end: '2026-09-30x' }, '结束日期带多余尾巴（没校验时会照样查出单）'], ['c3', { start: '2026-09-30', end: '2026-09-01' }, '结束早于开始'], ['c4', { start: { $gt: '' }, end: '2026-09-30' }, '开始日期是对象'], ['c5', { start: ['2026-09-01'], end: '2026-09-30' }, '开始日期是数组（O6：过得了正则、原值下传）'], ['c6', { start: '2026-09-01', end: ['2026-09-30'] }, '结束日期是数组（O6）'], ['c7', { start: '2026-09-01', end: '2026-13-45' }, '结束日期 13 月 45 日不存在（O7；排序上晚于开始，没真实日期判定会照样去查出单）'], ['c8', { start: '2026-09-01', end: '2026-09-31' }, '9 月 31 日不存在（O7）']]) {
    x = await call(ev);
    ok(id, x.r.ok === false && x.n === 0, w + '：整次拒、一份不上传（' + x.r.msg + '）');
  }
}

if (MUT) main().then(() => process.exit(bad ? 1 : 0)).catch(e => { console.error(e); process.exit(2); });
else main().then(() => {
  if (bad) process.exit(1);
  console.log('反证（子进程）');
  const muts = [
    { id: 'M1', file: 'miniprogram/pages/list/index.js', from: "_me4.role === 'boss' && require('../../utils/orgunits.js').scopeTag(_me4) !== ''", to: "_me4.role === 'boss'", expect: ['a3'] },
    { id: 'M2', file: 'cloudfunctions/export/index.js', from: "!realDay(ucE)", to: "false", expect: ['c2'] },
    { id: 'M3', file: 'cloudfunctions/export/index.js', from: "!isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t", to: "true", expect: ['c7', 'c8'] }
  ];
  let mbad = 0;
  for (const m of muts) {
    const res = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D522_MUT: JSON.stringify(m) }), encoding: 'utf8', timeout: 120000 });
    const out = (res.stdout || '') + (res.stderr || '');
    const reds = (out.match(/❌ (\S+)/g) || []).map(x => x.slice(2));
    const good = res.status !== 3 && m.expect.every(x => reds.indexOf(x) >= 0);
    console.log((good ? '  ✅ ' : '  ❌ ') + m.id + ' 改坏后红了 ' + (reds.join(',') || '（没红）') + '，应含 ' + m.expect.join(','));
    if (!good) mbad++;
  }
  console.log(mbad ? '❌ d522 反证有 ' + mbad + ' 项没红' : '✅ d522 全部通过（含反证）');
  process.exit(mbad ? 1 : 0);
}).catch(e => { console.error(e); process.exit(2); });
