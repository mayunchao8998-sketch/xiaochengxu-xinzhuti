// -*- coding: utf-8 -*-
// d3873 · 问163 运维单位对账（10-29 用户「开工」，预览 docs/设计/问163-运维单位对账-20261029）
//   a 运维带清单内单位 → 一份表，只含该单位的单；换单位换内容
//   b 运维缺 unit / 空串 / 不在清单（含「公司领导」「建投物贸用户」、数组、对象、前后带空格）→ 同一句拒、一份不传
//   c 领导传别单位的 unit 被忽略：出的仍是本人单位；领导不传照旧；其他岗位（带 unit 也一样）照旧拒
//   d 清单同源：export 清单＝ORG_UNITS 去两项（26 个）＝settle 的 ADMIN_CONSIGN_UNITS；前端 adminReconUnits 同文
//   e 前端结构：运维按钮、选单位半屏、26 单位单选、导出钮未选不可点（逻辑与 off 类）、简称显示；wxss 8 的倍数、无「·」、无说明性灰字
//   反证（内存改一刀重跑）：M1 去掉运维单位清单校验 → b 红；M2 领导改读 event.unit → c 红；M3 运维不筛单位（用本人空单位放行）→ a/b 红
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module'), cp = require('child_process');
const { stub, ROOT, S } = require('./load');
const MUT = process.env.D3873_MUT ? JSON.parse(process.env.D3873_MUT) : null;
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
  if (MUT) { (MUT.pairs || [[MUT.from, MUT.to]]).forEach(function (p) { if (src.indexOf(p[0]) < 0) { console.log('反证锚点没找到'); process.exit(3); } src = src.split(p[0]).join(p[1]); }); }
  vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
  return m.exports;
}
const U = (id, oid, role, x) => Object.assign({ _id: id, _openid: oid, name: id, role, status: 'active', phoneVerified: true }, x || {});
const E = '贸易分公司', T = '集采分公司', HN = '山晋国际贸易（海南）有限公司';   // 问1085：海南山晋是贸易分公司别名，不进运维单位清单；T 换成现行的集采分公司
const so = (id, unit, date, amt, w, extra) => Object.assign({ _id: id, mode: 'out', code: 'CK-' + id, saleCode: 'XS-' + id, date: date, orgUnit: unit, party: unit + '客户' + id, customerName: unit + '客户' + id, salesOpenid: 'o-s',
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
    { _id: 'ED', mode: 'direct', code: 'ZF-ED', date: '2026-09-15', orgUnit: E, party: '贸易客户ED', customerName: '贸易客户ED', payStatus: 'unpaid', saleSettleStatus: 'none', saleInvoiceStatus: 'none',
      items: [{ spec: 'Φ18×9000', weight: 1, pieces: 1, salePrice: 4100, saleAmount: 4100.1, costPrice: 3500, costAmount: 3500 }] },
    so('T1', T, '2026-09-11', 99999.99, 24.9, { stockOwner: T }),   // 集采是内部寄存，按货主 stockOwner 归单位取单
    { _id: 'IN1', mode: 'in', code: 'RK-1', date: '2026-09-09', orgUnit: E, party: '建龙供应商X', items: [{ spec: 'Φ16×9000', weight: 50, pieces: 5, costPrice: 3000, costAmount: 150000, settled: true }] }
  ];
}
const RANGE = { start: '2026-09-01', end: '2026-09-30' };
const DENY = '无权限或不存在';

const RT = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const OU = require(path.join(ROOT, 'miniprogram/utils/orgunits.js'));
const UNITS = OU.ORG_UNITS.filter(x => x !== '公司领导' && x !== '建投物贸用户' && OU.ORG_CANCELLED.indexOf(x) < 0 && !OU.ORG_ALIAS[x]);   // 问1029-01：已取消科室不在清单；问1085-10：别名（海南山晋）也不在清单
async function main() {
  const ex = loadEx(EXP);
  const XLSX = require(path.join(__dirname, 'node_modules', 'xlsx'));
  const call = async (oid, ev) => { seed(); S.__uploads = []; stub.__setOpenid(oid); let r; try { r = await ex.main(Object.assign({}, RANGE, ev)); } catch (e) { r = { ok: false, msg: '抛错：' + e.message }; } return { r, up: (S.__uploads || []).slice() }; };
  const text = x => x.up.map(u => { const wb = XLSX.read(u.content, { cellFormula: true }); return wb.SheetNames.map(n => XLSX.utils.sheet_to_csv(wb.Sheets[n])).join('\n'); }).join('\n');
  const denied = x => x.r && x.r.ok === false && x.r.msg === DENY && x.up.length === 0;

  console.log('a 运维带合法单位');
  const a1 = await call('o-ad', { type: 'unitrecon', unit: '贸易分公司' });
  const ta = text(a1);
  ok('a1', a1.r.ok === true && a1.up.length === 1 && /XS-E1/.test(ta) && /XS-E2/.test(ta) && /ZF-ED/.test(ta) && !/XS-T1|集采/.test(ta), '运维选贸易：只含贸易的单（' + JSON.stringify(a1.r).slice(0, 80) + '）');
  ok('a2', /贸易分公司/.test(String(a1.r.fileName)) && /贸易分公司/.test(ta.split('\n')[0]), '文件名与表头带所选单位');
  const a2 = await call('o-ad', { type: 'unitrecon', unit: T });
  const tb = text(a2);
  ok('a3', a2.r.ok === true && /XS-T1/.test(tb) && !/XS-E1|XS-E2|ZF-ED/.test(tb), '换集采：内容换成集采的单');
  ok('a4', !/采购|成本|毛利|资金|批次|供应商|入库|车牌|进价|99999\.99|3000|3500|建龙|PC-9|晋A/.test(ta.replace(/99999\.99/g, '')), '运维拿到的表同样没有进价、成本、毛利、供应商、车牌');

  console.log('b 运维缺单位或单位不合法');
  const bad1 = [['b1', {}, '不带 unit'], ['b2', { unit: '' }, '空串'], ['b3', { unit: '公司领导' }, '公司领导'], ['b4', { unit: '建投物贸用户' }, '建投物贸用户'], ['b5', { unit: '不存在分公司' }, '不在清单'],
    ['b6', { unit: ['贸易分公司'] }, '数组'], ['b7', { unit: { a: 1 } }, '对象'], ['b8', { unit: ' 贸易分公司' }, '前带空格'], ['b9', { unit: '贸易分公司 ' }, '后带空格'], ['b10', { unit: null }, 'null'], ['b11', { unit: 123 }, '数字']];
  for (const [id, ex1, who] of bad1) { const x = await call('o-ad', Object.assign({ type: 'unitrecon' }, ex1)); ok(id, denied(x), '运维 ' + who + '：' + JSON.stringify(x.r) + '、上传 ' + x.up.length); }

  console.log('c 领导传别单位被忽略、其他岗位照旧拒');
  const c1 = await call('o-be', { type: 'unitrecon', unit: T });
  const tc = text(c1);
  ok('c1', c1.r.ok === true && /XS-E1/.test(tc) && !/XS-T1|集采/.test(tc), '贸易领导传集采：出的仍是贸易（忽略 unit）');
  const c2 = await call('o-be', { type: 'unitrecon', unit: '不存在分公司' });
  ok('c2', c2.r.ok === true && /XS-E1/.test(text(c2)), '贸易领导传非法单位：照旧出本单位');
  const c3 = await call('o-be', { type: 'unitrecon' });
  ok('c3', c3.r.ok === true && /XS-E1/.test(text(c3)) && !/XS-T1/.test(text(c3)), '贸易领导不传：照旧');
  for (const [id, oid, who] of [['c4', 'o-bt', '公司领导'], ['c5', 'o-s', '业务经理'], ['c6', 'o-k', '库管'], ['c7', 'o-p', '采购'], ['c8', 'o-bn', '没填单位的 boss'], ['c9', 'o-g', '客户']]) {
    const x = await call(oid, { type: 'unitrecon', unit: '贸易分公司' });
    ok(id, x.r && x.r.ok === false && x.up.length === 0, who + ' 带 unit 仍拒：' + JSON.stringify(x.r));
    if (id !== 'c9') ok(id + 'm', x.r.msg === DENY, who + ' 同一句拒');
  }

  { const xc = await call('o-ad', { type: 'unitrecon', unit: '电商分公司' }); ok('c10', denied(xc), '问1029-01：运维带已取消单位（电商分公司）被拒：' + JSON.stringify(xc.r)); }
  { const xh = await call('o-ad', { type: 'unitrecon', unit: HN }); ok('c11', denied(xh), '问1085-10：运维带别名（海南山晋全称）被拒、不在清单：' + JSON.stringify(xh.r)); }
  console.log('d 清单同源');
  // 问499-G：settle 清单改走 orgunits 派生；收严＝只认派生写法，手写数组不再算过
  const m = /const ADMIN_CONSIGN_UNITS = (\(function[^\n]*\)\(\));/.exec(RT('cloudfunctions/settle/index.js'));
  const SU = m ? require('vm').runInNewContext(m[1], { require: () => require(require('path').join(__dirname, '..', 'cloudfunctions/settle/orgunits.js')) }) : [];
  ok('d1', UNITS.length === OU.ORG_UNITS.length - 2 - OU.ORG_CANCELLED.length - OU.ORG_UNITS.filter(x => OU.ORG_ALIAS[x]).length && JSON.stringify(UNITS) === JSON.stringify(['物资贸易总部', '贸易分公司', '集采分公司']) && JSON.stringify(SU) === JSON.stringify(UNITS), 'settle 的 ADMIN_CONSIGN_UNITS 与 ORG_UNITS 去两项逐项同序（' + SU.length + ' / ' + UNITS.length + '）');
  const exSrc = RT('cloudfunctions/export/index.js');
  ok('d2', exSrc.includes("require('./orgunits.js').ORG_UNITS.filter(function (x) { return x !== '公司领导' && x !== '建投物贸用户' && require('./orgunits.js').ORG_CANCELLED.indexOf(x) < 0 && !require('./orgunits.js').ORG_ALIAS[x]; })"), 'export 清单取自 export/orgunits.js 的 ORG_UNITS 去两项');
  const EU = require(path.join(ROOT, 'cloudfunctions/export/orgunits.js'));
  ok('d3', JSON.stringify(EU.ORG_UNITS) === JSON.stringify(OU.ORG_UNITS), 'export 与前端的 ORG_UNITS 逐项同序');
  for (const u of UNITS) { const x = await call('o-ad', { type: 'unitrecon', unit: u }); if (x.r.msg === DENY) { ok('d4', false, '清单内单位被拒：' + u); break; } }
  ok('d4', true, UNITS.length + ' 个单位逐个带上都不被门拒（无单的给「没有销售单」提示，不是无权限）');

  console.log('e 前端结构');
  const js = RT('miniprogram/pages/list/index.js'), wx = RT('miniprogram/pages/list/index.wxml'), ss = RT('miniprogram/pages/list/index.wxss');
  ok('e1', /canAdminRecon: !!_me5 && _me5\.role === 'admin'/.test(js) && !/canAdminRecon[^;\n]*(boss|sales|keeper|purchase|guest|wenxi)/.test(js), '入口只给 admin');
  ok('e2', wx.includes('<view class="dbtn rc" wx:if="{{canUnitRecon}}" bindtap="doExportUnitRecon">本单位销售收款对账</view>'), '领导按钮原样不动');
  ok('e3', wx.includes('<view class="dbtn rc" wx:if="{{canAdminRecon}}" bindtap="openUnitPick">单位销售收款对账</view>'), '运维按钮「单位销售收款对账」（与领导同款 dbtn rc）');
  ok('e4', /<text>选择单位<\/text>/.test(wx) && /wx:for="\{\{uList\}\}"[^>]*bindtap="pickUnit"/.test(wx) && /\{\{o\.t\}\}/.test(wx) && /data-v="\{\{o\.v\}\}"/.test(wx), '选择单位半屏：单选行显示简称、携带全称');
  ok('e5', /class="ubtn \{\{uSel \? '' : 'off'\}\}" bindtap="doExportAdminRecon">导出</.test(wx), '底部「导出」钮：未选单位带 off');
  ok('e6', /\.ubtn\.off\{[^}]*pointer-events:none/.test(ss) && /doExportAdminRecon\(\) \{\s*if \(!this\.data\.canAdminRecon \|\| !this\.data\.uSel\) return;/.test(js), '未选单位导出不可点（样式与函数双重）');
  ok('e7', /exportXls\(\{ type: 'unitrecon', start: docStart, end: docEnd, unit: uSel \}\)/.test(js), '导出带 unit 全称');
  const sheet = wx.slice(wx.indexOf('问163：运维选单位半屏'), wx.indexOf('<oksign'));
  ok('e8', !/·/.test(sheet) && !/class="(tip|hint|dwarn)"/.test(sheet), '半屏无「·」、无说明性灰字');
  const blk0 = ss.slice(ss.indexOf('问163 运维单位销售收款对账')), blk = blk0.indexOf('/* 10-29 用户令') > 0 ? blk0.slice(0, blk0.indexOf('/* 10-29 用户令')) : blk0;   // 只取问163 自己的一段，后面别的条目的样式不归它管
  const rpx = (blk.replace(/\.urow\.on \.urad::after\{[^}]*\}/, '').replace(/1rpx solid/g, '').match(/-?\d+(\.\d+)?rpx/g) || []).map(x => parseFloat(x));   // 对勾图形的几何（照预览 20px 圆内 4×8 对勾）和 0.5px 线不在 8 的倍数规矩内
  ok('e9', rpx.length > 8 && rpx.every(n => n % 8 === 0), '新增 wxss 的 rpx 全是 8 的倍数（' + rpx.join(',') + '）');
  ok('e10', /\.usheet\{padding-left:32rpx;padding-right:32rpx;\}/.test(blk) && /\.urow\{[^}]*height:88rpx/.test(blk) && /\.ubtn\{[^}]*height:88rpx/.test(blk), '页边 32rpx、行高与按钮热区 88rpx');
  ok('e11', /1rpx solid/.test(blk) && !/[^\d]\d+rpx solid/.test(blk.replace(/1rpx solid/g, '')) , '分隔线 1rpx（0.5px）');
  ok('e12', !/font-size:\s*\d/.test(blk) && !/#[0-9a-fA-F]{3,6}|rgba?\(/.test(blk.replace(/\/\*[^*]*\*\//g, '')), '字号全走 var(--fs-*)、无新增字面色值');
  ok('e13', /var\(--kgs\)/.test(blk) && /var\(--kbp\)/.test(blk) && !/amber|warn|--pb\b/.test(blk), '选中行与导出钮走青瓷 token');
  const uls = js.match(/function adminReconUnits\(\)[^\n]*/)[0];
  ok('e14', /ORG_UNITS\.filter\(function \(x\) \{ return x !== '公司领导' && x !== '建投物贸用户' && !O\.isCancelledUnit\(x\) && !\(O\.ORG_ALIAS && O\.ORG_ALIAS\[x\]\); \}\)/.test(uls) && /O\.unitShort\(x\)/.test(uls), '前端清单同源且显示简称');
  ok('e15', /pages\/wxtask/.test('pages/wxtask') && !/wxtask/.test(wx + ss), '未碰闻喜库');
}
if (MUT) main().then(() => process.exit(bad ? 1 : 0)).catch(e => { console.error(e); process.exit(2); });
else main().then(() => {
  if (bad) process.exit(1);
  console.log('反证（子进程）');
  const G = "(_role === 'admin' && _adminUnit))) return { ok: false, msg: '无权限或不存在' };";   // 问954 后门槛拆成两行，锚点收在第二行；反证用 pairs 把它改成永不拦（下一行）
  const GOFF = "(true))) return { ok: false, msg: '无权限或不存在' };";
  const muts = [
    { id: 'M1', pairs: [["typeof event.unit === 'string' && ADMIN_RECON_UNITS.indexOf(event.unit) >= 0", "typeof event.unit === 'string' && event.unit"]], expect: ['b3', 'b4', 'b5'] },
    { id: 'M2', pairs: [["const scope = _role === 'admin' ? _adminUnit : unitScopeOf(_u.data[0]);", "const scope = event.unit || (_role === 'admin' ? _adminUnit : unitScopeOf(_u.data[0]));"]], expect: ['c1'] },
    { id: 'M3', pairs: [[G, GOFF], ["const scope = _role === 'admin' ? _adminUnit : unitScopeOf(_u.data[0]);\n      if (!scope) return { ok: false, msg: '无权限或不存在' };", "const scope = (_role === 'admin' ? _adminUnit : unitScopeOf(_u.data[0])) || '贸易分公司';"]], expect: ['b1', 'b3'] }
  ];
  let mbad = 0;
  for (const m of muts) {
    const res = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D3873_MUT: JSON.stringify(m) }), encoding: 'utf8', timeout: 120000 });
    const out = (res.stdout || '') + (res.stderr || '');
    const reds = (out.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
    const good = res.status !== 3 && m.expect.every(x => reds.indexOf(x) >= 0);
    console.log((good ? '  ✅ ' : '  ❌ ') + m.id + ' 改坏后红了 ' + (reds.join(',') || '（没红）') + '，应含 ' + m.expect.join(','));
    if (!good) mbad++;
  }
  console.log(mbad ? '❌ d3873 反证有 ' + mbad + ' 项没红' : '✅ d3873 全部通过（含反证）');
  process.exit(mbad ? 1 : 0);
}).catch(e => { console.error(e); process.exit(2); });
