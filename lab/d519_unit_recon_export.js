// d519 · 2026-10-03 V1-3 甲④（Codex 定 B）：export 新增白名单表 type='unitrecon'「本单位销售收款对账」，只给分公司 / 科室领导
//   a 放行：电商领导导出 → 一份表，只含本单位（电商）的 out / direct 单，合计金额到分
//   b 越权：公司领导 / 运维（不带单位；问163 起带合法单位可导，见 d3873）/ 业务 / 库管 / 采购 / 客户 / 脏角色 / 无单位范围 → 同一句拒，一份不上传
//   c 白名单：表头与单元格里没有 采购价、成本、毛利、资金成本、批次、供应商、入库时间、车牌；无公式、无隐藏列 / 隐藏表；别单位的客户和单号不出现
//   d 异常整次失败：一单金额认不出 → 整次拒、一份不上传；本单位无单 → 不出空表
//   e 原 finrecon 对分公司领导仍拒（A 不松）；dailyExportMail 不含 unitrecon（不对分公司领导发这张表）
//   反证（内存改一刀重跑）：M1 去掉角色门 → b 红；M2 不筛本单位 → a 红；M3 金额认不出不失败 → d 红；M4 夹带成本列 → c 红
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module'), cp = require('child_process');
const { stub, ROOT, S } = require('./load');
const MUT = process.env.D519_MUT ? JSON.parse(process.env.D519_MUT) : null;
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
const E = '贸易分公司', T = '天津分公司';   // 问1081-45-22：电商是撤销单位，其领导服务端不出数；本演练「按本单位收口的活单位领导」换成贸易分公司领导（无 bookAll），其余一字不动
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
    { _id: 'ED', mode: 'direct', code: 'ZF-ED', date: '2026-09-15', orgUnit: E, party: '电商客户ED', customerName: '电商客户ED', payStatus: 'unpaid', saleSettleStatus: 'none', saleInvoiceStatus: 'none',
      items: [{ spec: 'Φ18×9000', weight: 1, pieces: 1, salePrice: 4100, saleAmount: 4100.1, costPrice: 3500, costAmount: 3500 }] },
    so('T1', T, '2026-09-11', 99999.99, 24.9),
    { _id: 'IN1', mode: 'in', code: 'RK-1', date: '2026-09-09', orgUnit: E, party: '建龙供应商X', items: [{ spec: 'Φ16×9000', weight: 50, pieces: 5, costPrice: 3000, costAmount: 150000, settled: true }] }
  ];
}
const RANGE = { start: '2026-09-01', end: '2026-09-30' };
const DENY = '无权限或不存在';
async function main() {
  const ex = loadEx(EXP);
  const XLSX = require(path.join(__dirname, 'node_modules', 'xlsx'));
  const call = async (oid, ev, mut) => { seed(); if (mut) mut(); S.__uploads = []; stub.__setOpenid(oid); let r; try { r = await ex.main(Object.assign({}, RANGE, ev)); } catch (e) { r = { ok: false, msg: '抛错：' + e.message }; } return { r, up: (S.__uploads || []).slice() }; };
  const sheets = x => x.up.map(u => XLSX.read(u.content, { cellFormula: true }));
  const text = x => sheets(x).map(wb => wb.SheetNames.map(n => XLSX.utils.sheet_to_csv(wb.Sheets[n])).join('\n')).join('\n');
  const denied = x => x.r && x.r.ok === false && x.r.msg === DENY && x.up.length === 0;

  console.log('a 放行：本单位');
  const a = await call('o-be', { type: 'unitrecon' });
  const t = text(a);
  ok('a1', a.r.ok === true && a.up.length === 1, '电商领导导出一份（' + JSON.stringify(a.r).slice(0, 80) + '）');
  ok('a2', /XS-E1/.test(t) && /XS-E2/.test(t) && /ZF-ED/.test(t) && !/XS-T1|天津|99999\.99/.test(t), '含本单位两张出库单和一张直发单，不含天津那张');
  // 2026-10-17 审核：22d829ea 导出 D 组「金额两位加千分位」——12345.67 写成 "12,345.67"、0 写成 0.00；比数前先去千分位
  const un = l => l.replace(/"(-?[\d,]+\.\d{2})"/g, (m0, x) => x.replace(/,/g, ''));
  ok('a3', /"12,345\.67"/.test(t) && /"8,000\.05"/.test(t) && /"4,100\.10"/.test(t) && /"24,445\.82"/.test(t), '金额两位加千分位，合计 12,345.67+8,000.05+4,100.10＝24,445.82');
  ok('a4', /已开票/.test(t) && /未开票/.test(t) && /已结算/.test(t) && /未结算/.test(t), '开票状态、结算状态都有');
  const rowE1 = t.split('\n').find(l => /XS-E1/.test(l)) || '', rowE2 = t.split('\n').find(l => /XS-E2/.test(l)) || '';
  ok('a5', /12345\.67,12345\.67,0\.00,/.test(un(rowE1).replace(/\s/g, '')) && /8000\.05,0\.00,8000\.05/.test(un(rowE2).replace(/\s/g, '')), '已收／未收：已回款的全收，未回款的全未收（' + rowE1 + ' | ' + rowE2 + '）');

  console.log('b 越权');
  for (const [id, oid, who] of [['b1', 'o-bt', '公司领导'], ['b2', 'o-ad', '运维'], ['b3', 'o-s', '业务经理'], ['b4', 'o-k', '库管'], ['b5', 'o-p', '采购'], ['b6', 'o-bn', '没填单位的 boss']]) {
    const x = await call(oid, { type: 'unitrecon' });
    ok(id, denied(x), who + '：' + JSON.stringify(x.r) + '、上传 ' + x.up.length);
  }
  for (const [id, oid, who] of [['b7', 'o-d1', "'boss '"], ['b8', 'o-d2', "'BOSS'"], ['b9', 'o-g', '客户']]) {
    const x = await call(oid, { type: 'unitrecon' });
    ok(id, x.r && x.r.ok === false && x.up.length === 0, who + '：' + JSON.stringify(x.r));
  }

  console.log('c 白名单');
  const wbs = sheets(a);
  const head = wbs.map(wb => wb.SheetNames.map(n => XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1 })[1].join('|')).join('/')).join('');
  ok('c1', !/采购|成本|毛利|资金|批次|供应商|入库|车牌|车号|进价/.test(t + head), '表里没有采购价、成本、毛利、资金成本、批次、供应商、入库时间、车牌');
  ok('c2', !/99999\.99|3000|3500|建龙|PC-9|晋A/.test(t), '种子里的成本价 / 成本额 / 供应商 / 批次号 / 车牌都没漏进去');
  const cells = wbs.map(wb => wb.SheetNames.map(n => Object.keys(wb.Sheets[n]).filter(k => k[0] !== '!').map(k => wb.Sheets[n][k]))).flat(2);
  ok('c3', cells.every(c => !c.f) && wbs.every(wb => !(wb.Workbook && wb.Workbook.Sheets && wb.Workbook.Sheets.some(s => s.Hidden))) && wbs.every(wb => wb.SheetNames.length === 1) && wbs.every(wb => !(wb.Sheets[wb.SheetNames[0]]['!cols'] || []).some(c => c && c.hidden)), '无公式、无隐藏表、无隐藏列、只有一张表');
  ok('c4', !JSON.stringify(wbs.map(wb => wb.Props || {})).match(/建龙|成本|毛利/), '文件属性里没有敏感字');

  console.log('d 异常整次失败');
  const d1 = await call('o-be', { type: 'unitrecon' }, () => { S.orders.find(o => o._id === 'E2').items[0].saleAmount = 'abc'; });
  ok('d1', d1.r.ok === false && /认不出/.test(String(d1.r.msg)) && d1.up.length === 0, '一单金额认不出：整次拒、不上传（' + JSON.stringify(d1.r) + '）');
  const d2 = await call('o-be', { type: 'unitrecon' }, () => { S.orders = S.orders.filter(o => o.orgUnit !== E); });
  ok('d2', d2.r.ok === false && d2.up.length === 0, '本单位没单：不出空表（' + JSON.stringify(d2.r) + '）');
  const d3 = await call('o-be', { type: 'unitrecon' }, () => { S.orders.find(o => o._id === 'E1').saleInvoiceTotal = 'xx'; });
  ok('d3', d3.r.ok === false && d3.up.length === 0, '开票金额认不出：整次拒（' + JSON.stringify(d3.r) + '）');

  console.log('e 原表不松');
  const e1 = await call('o-be', { type: 'finrecon', orderId: 'E1' });
  ok('e1', denied(e1), '分公司领导 finrecon 仍拒');
  const dm = fs.readFileSync(path.join(ROOT, 'cloudfunctions/dailyExportMail/index.js'), 'utf8') + fs.readdirSync(path.join(ROOT, 'cloudfunctions/dailyExportMail')).filter(f => /\.js$/.test(f)).map(f => fs.readFileSync(path.join(ROOT, 'cloudfunctions/dailyExportMail', f), 'utf8')).join('');
  ok('e2', !/unitrecon|本单位销售收款对账/.test(dm), 'dailyExportMail 里没有这张表（不对分公司领导发）');
}
if (MUT) main().then(() => process.exit(bad ? 1 : 0)).catch(e => { console.error(e); process.exit(2); });
else main().then(() => {
  if (bad) process.exit(1);
  console.log('反证（子进程）');
  const muts = [
    // 角色门有两层（门口 + 分支内 scope 检查），M1 两层一起拆
    { id: 'M1', pairs: [["    if (type === 'unitrecon' && !((_role === 'boss' && unitScopeOf(_u.data[0]) && unitScopeOf(_u.data[0]) !== require('./orgdoc.js').EMPTY_SCOPE) ||   // 2026-11-11 问954：没填单位的领导得哨兵，不是单位领导，按无权限挡在门外（原来放进去再回「没有销售单」）\n       (_role === 'admin' && _adminUnit))) return { ok: false, msg: '无权限或不存在' };", ''], ["const scope = _role === 'admin' ? _adminUnit : unitScopeOf(_u.data[0]);\n      if (!scope) return { ok: false, msg: '无权限或不存在' };", "const scope = (_role === 'admin' ? _adminUnit : unitScopeOf(_u.data[0])) || '电商分公司';"]], expect: ['b1', 'b2'] },
    { id: 'M2', from: "String(o.orgUnit || '') === scope", to: 'true', expect: ['a2'] },
    { id: 'M3', from: "if (ar === null || cs.some(function (x) { return x === null; }) || !isFinite(wt))", to: 'if (false)', expect: ['d1'] },
    { id: 'M4', from: "'开票金额(元)', '结算状态'].concat(", to: "'开票金额(元)', '结算状态', '成本'].concat(", expect: ['c1'] }
  ];
  let mbad = 0;
  for (const m of muts) {
    const res = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D519_MUT: JSON.stringify(m) }), encoding: 'utf8', timeout: 120000 });
    const out = (res.stdout || '') + (res.stderr || '');
    const reds = (out.match(/❌ (\w+)/g) || []).map(x => x.slice(2));
    const good = res.status !== 3 && m.expect.every(x => reds.indexOf(x) >= 0);
    console.log((good ? '  ✅ ' : '  ❌ ') + m.id + ' 改坏后红了 ' + (reds.join(',') || '（没红）') + '，应含 ' + m.expect.join(','));
    if (!good) mbad++;
  }
  console.log(mbad ? '❌ d519 反证有 ' + mbad + ' 项没红' : '✅ d519 全部通过（含反证）');
  process.exit(mbad ? 1 : 0);
}).catch(e => { console.error(e); process.exit(2); });
