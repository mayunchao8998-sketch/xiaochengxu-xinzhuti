// d1653 · 2026-10-10 领导问：台账显示进货日期（F4）
//   c1 A 单日／B 三日顿号／C 区间共N天／D 空（只有期初）／E 未来单不算；c2 跨年一律 YYYY-MM-DD
//   c3 权限：公司领导、运维、库管、物采、公司领导单位业务经理有列；分公司业务经理整列不出，其余列与改前逐格一致
//   c4 列对齐：与改前代码同数据比对，去掉进货日期列后逐格一致（合计行、在库均价、本期采购金额），库管钱列仍空
//   c5 反证：D1653_MUT=perm（去权限判断）、=future（不排除未来单）必须红；本脚本自己起子进程验
// 用法：node lab/d1653_ledger_in_dates.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D1653_MUT || '';
const EXD = path.join(__dirname, '../cloudfunctions/export');
const SRC = fs.readFileSync(path.join(EXD, 'index.js'), 'utf8');
const tmp = [];
function variant(name, text) { const f = path.join(EXD, name); fs.writeFileSync(f, text); tmp.push(f); return 'cloudfunctions/export/' + name; }
process.on('exit', () => tmp.forEach(f => { try { fs.unlinkSync(f); } catch (e) {} }));
let newPath = 'cloudfunctions/export/index.js';
if (MUT === 'perm') {
  const a = "const showDates = _role === 'admin'";
  if (SRC.indexOf(a) < 0) { console.log('锚点没找到'); process.exit(3); }
  newPath = variant('_d1653_mut.js', SRC.replace(a, "const showDates = true || _role === 'admin'"));
} else if (MUT === 'future') {
  // 2026-10-17 审核：2439db83 自营口径剔除寄存单后 buyWhere 包了一层 _.and（stockOwner 空），锚点改到日期那一段
  // 2026-11-02 问452：自营口径的 stockOwner 条件收进 ledOwnQ(owner)（按导出人单位出账），锚点跟着改，反证原样
  const a = "mode: 'in', date: _.gte(start).and(_.lte(endQ)) }, ledOwnQ(owner)";
  if (SRC.indexOf(a) < 0) { console.log('锚点没找到'); process.exit(3); }
  newPath = variant('_d1653_mut.js', SRC.replace(a, "mode: 'in', date: _.gte(start).and(_.lte(end)) }, ledOwnQ(owner)"));
}
process.env.D1500_REVERT = '';
const C = require('./d1500_common'); const { seed, ok, S, U, as, today, sh } = C;
const L = require('./load');
const XLSX = require('xlsx-js-style');
const files = {};
L.stub.uploadFile = async o => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const mk = p => L.load(p, { drop: [L.FORMAL_OFF] });
const exNew = mk(newPath);
let exOld = null;
try {
  const oldSrc = cp.execSync('git show c0400557:cloudfunctions/export/index.js', { cwd: path.join(__dirname, '..'), maxBuffer: 1 << 26 }).toString();
  // 2026-10-16：c0400557 时「正式报告暂停导出」还是无条件那一行（后来 E02 改成 !formalOpen），改前代码用它自己那一行摘掉
  exOld = L.load(variant('_d1653_old.js', oldSrc), { drop: ["    if (type === 'report' || type === 'batchpnl') return { ok: false, msg: '正式报告暂停导出' };\n"] });
} catch (e) { console.log('取改前代码失败：' + e.message); process.exit(3); }
U.a = { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true };
U.j = { _id: 'j', _openid: 'o-j', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' };   // 2026-11-14 问1081-26：业务经理已放开进货日期列，权限反证改靠「分公司领导（单位范围非全）仍没有这一列」
async function grid(ex, who, ev) {
  as(U[who]._openid);
  const r = await ex.main(ev);
  if (!r || !r.ok) return { err: (r && r.msg) || '失败' };
  const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer', cellStyles: true });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return { g: XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }), ws };
}
const Y = today.slice(0, 4);
const inn = (id, d, spec, w) => ({ _id: id, code: id, mode: 'in', voided: false, date: d, party: '供应商', createTime: new Date(), totalWeight: w, totalPieces: 1, settleStatus: 'settled', items: [{ spec, weight: w, pieces: 1, settled: true, costPrice: 3000, costAmount: w * 3000 }] });
const out = (id, d, spec, w) => ({ _id: id, code: id, mode: 'out', voided: false, date: d, party: '客户甲', customerName: '客户甲', createTime: new Date(), totalWeight: w, totalPieces: 1, items: [{ spec, weight: w, pieces: 1, salePrice: 3500, saleAmount: w * 3500 }], wenxiBills: [], logs: [] });
const A = 'Φ16×9000', B = 'Φ16×12000', Cc = 'Φ14×9000', D = 'Φ12×9000', E = 'Φ18×9000', F = 'Φ20×9000';
function data() {
  seed(); S.users.push(Object.assign({}, U.a));
  S.orders = [
    inn('a1', Y + '-03-05', A, 10), out('oa', Y + '-03-20', A, 3),
    inn('b1', Y + '-03-08', B, 5), inn('b2', Y + '-03-08', B, 1), inn('b3', Y + '-03-15', B, 5), inn('b4', Y + '-03-02', B, 5),
    inn('c1', Y + '-03-02', Cc, 5), inn('c2', Y + '-03-09', Cc, 5), inn('c3', Y + '-03-12', Cc, 5), inn('c4', Y + '-03-20', Cc, 5), inn('c5', Y + '-03-28', Cc, 5),
    inn('d0', Y + '-02-01', D, 8),
    inn('e1', Y + '-03-10', E, 4), inn('e2', sh(20), E, 9)
  ];
}
const EV = { type: 'ledger', start: Y + '-03-01', end: '2099-12-31' };
const col = (g, h) => g[3].indexOf(h);
(async () => {
  data();
  let r = await grid(exNew, 'b', EV);
  const hi = r.err ? -1 : col(r.g, '进货日期');
  const row = s => (r.g || []).find(x => x[1] === s) || [];
  ok('c1', hi === 4 && r.g[3][3] === '本期入库（吨）', '公司领导：「进货日期」紧跟「本期入库」之后（列 ' + hi + '）' + (r.err || ''));
  ok('c1', row(A)[hi] === '03-05', 'A 单日：' + row(A)[hi]);
  ok('c1', row(B)[hi] === '03-02、03-08、03-15', 'B 三日顿号升序去重：' + row(B)[hi]);
  ok('c1', row(Cc)[hi] === '03-02～03-28 共5天', 'C 区间共N天：' + row(Cc)[hi]);
  ok('c1', row(D)[hi] === '' && row(D)[2] === 8, 'D 只有期初：留空：「' + row(D)[hi] + '」');
  ok('c1', row(E)[hi] === '03-10' && row(E)[3] === 4, 'E 未来单不算：' + row(E)[hi]);
  const tot = (r.g || []).find(x => x[0] === '合计') || [];
  ok('c1', tot[hi] === '' && tot.length === r.g[3].length, '合计行该列留空、长度对齐');
  ok('c1', r.ws['!merges'].every(m => m.e.c === r.g[3].length - 1) && r.ws['!cols'].length === r.g[3].length, '合并单元格、列宽数随表头顺延');
  // c2 跨年
  data(); const Y0 = String(Number(Y) - 1);
  S.orders = [inn('x0', Y0 + '-12-28', A, 5), inn('x1', Y + '-01-05', A, 5), inn('x2', Y0 + '-12-29', B, 5)];
  r = await grid(exNew, 'b', { type: 'ledger', start: Y0 + '-12-20', end: Y + '-01-10' });
  ok('c2', row(A)[4] === Y0 + '-12-28、' + Y + '-01-05' && row(B)[4] === Y0 + '-12-29', '跨年：' + row(A)[4] + ' ／ ' + row(B)[4]);
  S.orders = [1, 2, 3, 4].map(i => inn('y' + i, Y0 + '-12-2' + i, A, 1)).concat([inn('y5', Y + '-01-02', A, 1)]);
  r = await grid(exNew, 'b', { type: 'ledger', start: Y0 + '-12-20', end: Y + '-01-10' });
  ok('c2', row(A)[4] === Y0 + '-12-21～' + Y + '-01-02 共5天', '跨年区间：' + row(A)[4]);
  // c3 权限
  for (const [w, nm] of [['b', '公司领导'], ['a', '运维'], ['k', '库管'], ['p', '物采'], ['s', '公司领导单位业务经理']]) {
    data(); r = await grid(exNew, w, EV);
    ok('c3', !r.err && col(r.g, '进货日期') === 4, nm + '：有「进货日期」列' + (r.err || ''));
  }
  data(); r = await grid(exNew, 'e', EV);
  // 2026-11-14 问1081-26：问736（业务经理全部金额放开）、问448／449（各单位 noMoney 一律 false）起，业务经理同其他有钱角色——有「进货日期」列（第 5 列、下标 4）。手算：前 10 列 ＋ 进货日期 1 列 ＋ 有价在库吨／在库成本 2 列 ＝ 13 列（与公司领导单位业务经理 s 同）
  ok('c3', !r.err && col(r.g, '进货日期') === 4 && r.g[3].length === 15, '分公司业务经理（问736 金额放开）：有「进货日期」列在第 5 列，表头 15 列（问1093-06 末尾多「入库单号」「库龄(天)」）' + (r.err || r.g[3].length + ' 列'));
  data(); S.orders.forEach(o => { o.stockOwner = '集采分公司'; }); r = await grid(exNew, 'j', EV);   // 问1184 新口径：集采分公司的人只出集采账本，样本单挂 stockOwner＝集采分公司才有数（断言不变：无进货日期列、14 列）
  // 手算：分公司领导（集采分公司，单位范围非全）不是公司级领导 → 不出进货日期列；前 10 列 ＋ 有价在库吨／在库成本 2 列（有钱角色）＝ 12 列
  ok('c3', !r.err && col(r.g, '进货日期') < 0 && r.g[3].length === 14, '分公司领导（单位范围非全）：没有「进货日期」列，表头 ' + (r.err || r.g[3].length + ' 列'));
  // c4 对齐／与改前逐格
  // 2026-10-24 d1653 改严：问088 L420 起台账表尾多「有价在库吨」「在库成本(元)」两列，有钱角色印、noMoney（库管、分公司业务经理）不印。
  //   这里去掉进货日期列后只比前 10 列与改前逐格一致；另断言有钱角色多这两列、noMoney 不多。
  const MONEY2 = ['有价在库（吨）', '在库成本（元）'];
  const strip = g => g.map(x => (x.length === 12 || x.length === 13 || x.length === 15) ? x.filter((_, j) => j !== 4) : x);
  const cut10 = g => g.map(x => x.length > 10 ? x.slice(0, 10) : x);
  // 问869-14：台账第 2～4 行（统计期间、FIFO 口径行、带单位的列标题）是声明过的改动，由 d8033 钉死；这里只比其余数据行逐格一致
  const skipHead = g => g.filter((_, i) => i < 1 || i > 3);
  for (const w of ['b', 'a', 'k', 'p', 's', 'e']) {
    data(); const o = await grid(exOld, w, EV); data(); const n = await grid(exNew, w, EV);
    // 问448：均价列改成「该批进价」，批次行（规格列以「　第N批」开头）另行断言，逐格比时剔掉；改前的均价格清空再比
    let ng = cut10(strip(n.g)).filter(x => !/^　第\d+批/.test(String(x[1])));
    // 问448：台账不再有均价，合计行「该批进价」格留空
    if (w !== 'k') {
      const ti = ng.findIndex(x => x[0] === '合计');
      ok('c4', ti > 0 && ng[ti][6] === '', w + '：合计行没有均价（' + (ti > 0 ? ng[ti][6] : '无合计行') + '）');
    }
    // 2026-10-10 审核代定 56：分公司业务经理导台账钱格留空（同库管），改前那份把在库均价、本期采购金额两列置空再比
    const og = o.g ? o.g.map((x, i) => i === 3 ? x.map(v => v === '在库均价(元/吨)' ? '该批进价（元/吨）' : v) : i > 3 && x.length >= 10 ? x.map((v, j) => j === 6 && v !== '' ? '' : v) : x) : o.g;
    // 2026-10-17 审核：抬头主体改名（3452efec X11）、统计期间行末加导出时间（22d829ea X7、14db4041），前两行按这两处改法还原后再逐格比
    // 问869-14：改前表头旧名、单位行「　单位：吨」、第三行空行 → 都按新版式还原后再逐格比（新版：吨／元进表头，第三行印 FIFO 口径＋数据截至）
    const NM = { '期初结存': '期初结存（吨）', '本期入库': '本期入库（吨）', '本期出库': '本期出库（吨）', '期末结存': '期末结存（吨）', '该批进价(元/吨)': '该批进价（元/吨）', '本期采购金额(元)': '本期采购金额（元）', '无价在库吨': '无价在库（吨）', '超卖吨': '超卖（吨）', '有价在库吨': '有价在库（吨）', '在库成本(元)': '在库成本（元）' };
    const hd = g => (g || []).map((x, i) => i === 0 ? x.map(v => String(v).replace('山晋国际贸易（海南）有限公司', '山西建投物资贸易有限公司')) : i === 1 ? x.map(v => String(v).replace(/　导出时间：\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/, '').replace('　单位：吨', '').replace('至 2099-12-31', '至 ' + new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10))) : i === 2 ? [] : i === 3 ? x.map(v => NM[v] || v) : x);
    const hdr = (n.g || [[], [], [], []])[3], extra = hdr.slice(hdr.length - 4, hdr.length - 2), tail2 = hdr.slice(hdr.length - 2);   // 问1093-06：台账末尾再多「入库单号」「库龄(天)」两列
    // 2026-11-14 问1081-26：业务经理 e 不再 noMoney（问736／448／449），只剩库管 k 不印钱两列；e 与 b、a、p、s 同为 13 列
    if (w === 'k') ok('c4', !n.err && hdr.length === 12 && JSON.stringify(tail2) === JSON.stringify(['入库单号', '库龄（天）']) && MONEY2.every(h => hdr.indexOf(h) < 0), w + '：noMoney 不印「有价在库吨」「在库成本」两列，表头 ' + hdr.length + ' 列');
    else ok('c4', !n.err && JSON.stringify(extra) === JSON.stringify(MONEY2) && JSON.stringify(tail2) === JSON.stringify(['入库单号', '库龄（天）']) && hdr.length === 15, w + '：有钱角色比前 10 列多这两列（外加末尾两列），表头 ' + hdr.length + ' 列');
    ok('c4', !o.err && !n.err && JSON.stringify(skipHead(hd(og))) === JSON.stringify(skipHead(hd(ng))), w + '：去掉进货日期列后与改前逐格一致（' + (n.g || []).length + ' 行）');
    if (w === 'b') { const ar = n.g.find(x => x[1] === A); ok('c4', n.g[3][7] === '该批进价（元/吨）' && n.g[3][8] === '本期采购金额（元）' && typeof ar[8] === 'number' && ar[8] > 0 && n.g.every(x => String(x.join('|')).indexOf('均价') < 0), '公司领导：该批进价在第 8 列、本期采购金额在第 9 列，数值 ' + ar[7] + ' / ' + ar[8]); }
    if (w === 'k') { const ar = n.g.find(x => x[1] === A); ok('c4', ar[7] === '' && ar[8] === '' && ar[4] === '03-05', '库管：日期给，钱两列留空'); }
  }
  if (!MUT) {
    for (const m of ['perm', 'future']) {
      const q = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D1653_MUT: m }), encoding: 'utf8' });
      ok('c5', q.status !== 0 && /❌/.test(q.stdout), '反证 ' + (m === 'perm' ? '去掉权限判断' : '不排除未来单') + '：变红（退出码 ' + q.status + '，红 ' + (q.stdout.match(/❌/g) || []).length + ' 处）');
    }
  }
  C.done('d1653' + (MUT ? '（反证 ' + MUT + '，应红）' : ''));
})();
