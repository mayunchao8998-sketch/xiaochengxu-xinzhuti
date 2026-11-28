// d4059 · 问205-17 问162-03 对账单逐行对（纯函数）：认列、合并单元格顺延、合计行跳过、五种状态、盘螺 ±1‰（问973 起；问936 为 ±1%，原 ±3‰）、单价列没认出、库管不看价、手算数格与程序句。
// 反证：Q162_UNDO=<k> 重跑，撤掉对应修复必须有断言变红（k：coil／price／skip／carry）。末行「结果：…」。
'use strict';
const fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', 'cloudfunctions/settle/stmtcheck.js');
const UNDO = process.env.Q162_UNDO || '';
const MUTS = {
  coil: [["const tol = isCoil(sg.spec) ? Math.round(og.weight * COIL_TOL * 1000) : 0;", "const tol = 0;"]],
  price: [["const pf = seePrice && !!o.priceFound;", "const pf = !!o.priceFound;"], ["const pf = seePrice && priceFound;", "const pf = priceFound;"]],
  skip: [["if (/合计|小计|总计/.test(t0) || /合计|小计|总计/.test(String(row[c.date] || '')) || /合计|小计|总计/.test(String(row[c.spec] || ''))) continue;", ""]],
  carry: [["if (t0) curT = t0;", "curT = t0;"]]
};
let code = fs.readFileSync(SRC, 'utf8');
if (UNDO) {
  if (!MUTS[UNDO]) { console.log('未知反证：' + UNDO); process.exit(2); }
  let hit = 0;
  MUTS[UNDO].forEach(a => { if (code.indexOf(a[0]) >= 0) { code = code.replace(a[0], a[1]); hit++; } });
  if (!hit) { console.log('撤修锚点没找到：' + UNDO); process.exit(2); }
}
code = code.replace("require('./speckey.js')", 'require(' + JSON.stringify(path.join(__dirname, '..', 'cloudfunctions/settle/speckey.js')) + ')');   // 问936：stmtcheck 引 speckey.COIL_TOL，临时文件在 lab 下要指回原目录
const tmp = path.join(__dirname, '.d4059_tmp_' + process.pid + '.js');
fs.writeFileSync(tmp, code);
process.on('exit', () => { try { fs.unlinkSync(tmp); } catch (e) { } });
const M = require(tmp);
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const deps = { toYMD: x => String(x), ledgerSpec: s => String(s), specKey: s => String(s).replace(/\s+/g, '') };
const HEAD = ['日期', '车号', '规格', '吨位', '单价'];

console.log('\n【d4059】问162-03 对账单逐行对（纯）');
// 一、认列
const R1 = [['某某对账单'], HEAD,
  ['2026-10-01', '晋A1', 'Φ25', 30, 3500],
  ['', '', 'Φ20', 20, 3500],            // 合并单元格：日期、车号顺延
  ['2026-10-01', '晋A2', 'Φ16', 10, 3500],
  ['', '合计', 'Φ25', 60, '']];
const p1 = M.parseStatement(R1, deps);
ok(p1.ok && p1.rows.length === 3, '三个有效行、合计行跳过：' + p1.rows.length);
ok(!!p1.rows[1] && p1.rows[1].truck === '晋A1' && p1.rows[1].date === '2026-10-01', '合并单元格的日期、车号顺延到下一行');
ok(p1.rows.length === 3 && p1.rows[0].line === 3 && p1.rows[2].line === 5, 'Excel 行号：' + p1.rows.map(x => x.line));
ok(p1.priceFound === true && p1.dateMin === '2026-10-01' && p1.dateMax === '2026-10-01', '认出单价列、起止日期');
ok(/某某对账单/.test(p1.head), '表头上方文字留作客户识别：' + p1.head);
const p0 = M.parseStatement([['a', 'b'], [1, 2]], deps);
ok(p0.ok === false && /四列/.test(p0.reason), '缺四列：' + p0.reason);
const pnp = M.parseStatement([['日期', '车号', '规格', '实发'], ['2026-10-01', '晋A1', 'Φ25', 30]], deps);
ok(pnp.ok && pnp.priceFound === false && pnp.rows[0].price === null, '没有单价列：priceFound=false、行单价空');
const pe = M.parseStatement([HEAD], deps);
ok(pe.ok === false && /有效/.test(pe.reason), '只有表头：' + pe.reason);

// 二、配对判行
const bill = (truck, date, rows) => ({ truck, shipDate: date, billNo: 'D' + truck, rows });
const O = (id, code, items, bills) => ({ _id: id, mode: 'out', showCode: code, date: '2026-10-01', items, warehouseBills: bills });
const orders = [
  O('o1', 'C001', [{ spec: 'Φ25', weight: 30, salePrice: 3500, truck: '晋A1' }, { spec: 'Φ20', weight: 20, salePrice: 3500, truck: '晋A1' }], [bill('晋A1', '2026-10-01', [{ spec: 'Φ25', weight: 30 }, { spec: 'Φ20', weight: 19.5 }])]),
  O('o2', 'C002', [{ spec: 'Φ16', weight: 10, salePrice: 3600, truck: '晋A2' }], [bill('晋A2', '2026-10-01', [{ spec: 'Φ16', weight: 10 }])]),
  O('o3', 'C003', [{ spec: 'Φ12', weight: 8, salePrice: 3500, truck: '晋A3' }], [bill('晋A3', '2026-10-01', [{ spec: 'Φ12', weight: 8 }])])
];
const r = M.compare(p1.rows, orders, { seePrice: true, priceFound: true, specKey: deps.specKey });
const by = {}; r.rows.forEach(x => { by[x.truck + '|' + x.spec] = x; });
ok(by['晋A1|Φ20'] && by['晋A1|Φ20'].status === 'ton' && by['晋A1|Φ20'].diffT === '+0.500', '吨差：对方 20 系统 19.5 → +0.500：' + (by['晋A1|Φ20'] || {}).diffT);
ok(by['晋A2|Φ16'] && by['晋A2|Φ16'].status === 'price' && by['晋A2|Φ16'].diffP === '−100.00', '价差：3500 对 3600 → −100.00：' + (by['晋A2|Φ16'] || {}).diffP);
ok(by['晋A3|Φ12'] && by['晋A3|Φ12'].status === 'less' && by['晋A3|Φ12'].stmtT === '—', '系统有对方没有 → 对方少');
ok(!by['晋A1|Φ25'], '一致的行不进差异表');
const c = r.cells;
ok(c.stmtN === 3 && c.sysN === 4 && c.ok === 1 && c.ton === 1 && c.price === 1 && c.less === 1 && c.more === 0 && c.diff === 3, '数格手算：' + JSON.stringify(c));
ok(Math.abs(c.tonSum - (0.5 - 8)) < 1e-9, '吨差合计 = +0.5 − 8 = −7.5：' + c.tonSum);
// 对方多
const moreRows = [{ line: 2, date: '2026-10-02', truck: '晋B9', spec: 'Φ25', weight: 12, price: null }];
const rm = M.compare(moreRows, [], { seePrice: true, priceFound: false, specKey: deps.specKey });
ok(rm.rows.length === 1 && rm.rows[0].status === 'more' && rm.rows[0].label === '无出库单' && rm.cells.more === 1, '对方有系统没有 → 对方多、标签「无出库单」');
// 作废／被顶替的凭证不算
const od = O('o9', 'C009', [], [Object.assign(bill('晋A1', '2026-10-01', [{ spec: 'Φ25', weight: 30 }]), { superseded: true })]);
const rs = M.sysGroups([od], '2026-10-01', '2026-10-01', { specKey: deps.specKey });
ok(Object.keys(rs).length === 0, '被顶替的闻喜库凭证不入系统侧');
// 三、盘螺
const cr = [{ line: 2, date: '2026-10-01', truck: '晋C1', spec: '盘螺Φ8', weight: 30.02, price: null }];
const co = [O('oc', 'C100', [], [bill('晋C1', '2026-10-01', [{ spec: '盘螺Φ8', weight: 30 }])])];
const rc = M.compare(cr, co, { seePrice: false, priceFound: false, specKey: deps.specKey });
ok(rc.rows.length === 0 && rc.cells.ok === 1, '盘螺差 0.02/30 = 0.67‰ 在 ±1‰ 内算一致（问973 前 0.05/30＝1.7‰ 在 ±1% 内）');
const cr2 = [{ line: 2, date: '2026-10-01', truck: '晋C1', spec: '盘螺Φ8', weight: 30.4, price: null }];
const rc2 = M.compare(cr2, co, { seePrice: false, priceFound: false, specKey: deps.specKey });
ok(rc2.rows.length === 1 && rc2.rows[0].status === 'ton', '盘螺差 0.4/30 = 13.3‰ 超过 ±1‰ → 吨差');
// 问973 边界：恰好 1‰（30.030 对 30.000，差 0.030＝30×1‰）算一致；超出 1‰ 一毫吨（30.031）为吨差（问936 旧值 30.300／30.301）
const cr3 = [{ line: 2, date: '2026-10-01', truck: '晋C1', spec: '盘螺Φ8', weight: 30.03, price: null }];
const rc3 = M.compare(cr3, co, { seePrice: false, priceFound: false, specKey: deps.specKey });
ok(rc3.rows.length === 0 && rc3.cells.ok === 1, '盘螺差恰好 1‰（0.030/30）→ 一致');
const cr4 = [{ line: 2, date: '2026-10-01', truck: '晋C1', spec: '盘螺Φ8', weight: 30.031, price: null }];
const rc4 = M.compare(cr4, co, { seePrice: false, priceFound: false, specKey: deps.specKey });
ok(rc4.rows.length === 1 && rc4.rows[0].status === 'ton', '盘螺差超出 1‰ 一毫吨（0.031/30）→ 吨差');
const nc = [{ line: 2, date: '2026-10-01', truck: '晋N1', spec: 'Φ25', weight: 30.05, price: null }];
const no = [O('on', 'C101', [], [bill('晋N1', '2026-10-01', [{ spec: 'Φ25', weight: 30 }])])];
const rn = M.compare(nc, no, { seePrice: false, priceFound: false, specKey: deps.specKey });
ok(rn.rows.length === 1 && rn.rows[0].status === 'ton', '非盘螺差 0.05 吨不放宽 → 吨差');
const tc = [{ line: 2, date: '2026-10-01', truck: '晋N1', spec: 'Φ25', weight: 30.0004, price: null }];
const rt = M.compare(tc, no, { seePrice: false, priceFound: false, specKey: deps.specKey });
ok(rt.rows.length === 0, '差不足 1 毫吨按一致（取整到毫吨）');
// 四、价格列
const rk = M.compare(p1.rows, orders, { seePrice: false, priceFound: true, specKey: deps.specKey });
ok(rk.priceCol === false && rk.cells.price === null && !rk.rows.some(x => x.status === 'price') && rk.rows.every(x => x.diffP === '—'), '不看价（库管）：无价差状态、价差列全「—」、不计数');
const rnp = M.compare(pnp.rows, orders, { seePrice: true, priceFound: false, specKey: deps.specKey });
ok(rnp.priceCol === false && rnp.cells.price === null, '单价列没认出：价差不计数（null）');
const vv = M.view(r, { seePrice: true }).map(x => x.k);
ok(vv.indexOf('价差（行）') >= 0 && M.view(rk, { seePrice: false }).every(x => x.k !== '价差（行）'), '数格：看价才有价差格');
ok(M.view(rnp, { seePrice: true }).filter(x => x.k === '价差（行）')[0].v === '—', '单价列没认出：价差格写「—」');
ok(M.view(r, { seePrice: true }).every(x => /[（(][^）)]+[）)]$/.test(x.k)), '每个数格标签带单位');
// 五、程序句
const s = M.sentence('某某公司', c, true);
ok(s === '某某公司：对方 3 行、系统出库 4 行，一致 1 行，对方少 1 行，吨差 1 行，价差 1 行，吨差合计 −7.500 吨。', '程序句：' + s);
ok(M.ton(1234.5) === '1,234.500' && M.yuan(1234.5) === '1,234.50' && M.yuan(-100, true) === '−100.00', '吨 3 位、元 2 位加千分位');
console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项失败' : '✅ 全部通过') + '（' + n + ' 条断言）');
process.exit(bad ? 1 : 0);
