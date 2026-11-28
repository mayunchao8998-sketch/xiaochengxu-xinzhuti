// -*- coding: utf-8 -*-
// d6943 · 问941 E：磅单识别路径（合成样张，非真实单据）
// 合成样张：车牌晋A12345，毛重38.460、皮重14.200、净重24.260，时间2026-10-12 08:35（编造数据，仅供演练）
// ① ai/doc.js weighBill 识别结构化：车牌归一、三数核对、公斤印的原值置空
// ② settle parseOutBillImage：把合成磅单当出库单喂进去，必须拒收（notOutBill），不得把皮重当实发
// ③ 入口可达性：云端 docShadow 对 keeper/purchase/admin 开放，业务岗无权；前端没有页面往 weighbill/ 上传（静态核实）
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
process.env.NODE_PATH = [path.join(ROOT, 'lab/node_modules'), '/Volumes/尿袋/克隆/m1105-int/lab/node_modules'].join(path.delimiter);
require('module').Module._initPaths();
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load } = require(path.join(ROOT, 'lab/load'));
const settleFn = load('cloudfunctions/settle/index.js');
const D = require(path.join(ROOT, 'cloudfunctions/ai/doc.js'));
let fail = 0, pass = 0;
function ok(c, m) { if (c) { pass++; console.log('  ✅ ' + m); } else { fail++; console.log('  ❌ ' + m); } }
const eq = (m, g, w) => ok(JSON.stringify(g) === JSON.stringify(w), m + '  得 ' + JSON.stringify(g) + (JSON.stringify(g) === JSON.stringify(w) ? '' : ' 期 ' + JSON.stringify(w)));
const val = x => (x && typeof x === 'object' && 'value' in x) ? x.value : x;

console.log('① 合成磅单（吨）');
const syn = { truck: '晋a 12345', gross: 38.46, tare: 14.2, netWt: 24.26, time: '2026-10-12 08:35' };
let r = D.normalize('weighBill', syn);
eq('车牌', val(r.truck), '晋A12345'); eq('毛重', val(r.gross), 38.46); eq('皮重', val(r.tare), 14.2); eq('净重', val(r.netWt), 24.26);
eq('时间', val(r.time), '2026-10-12 08:35'); eq('核对通过', r.netOk, true); eq('低置信为空', r.low, []);
console.log('① 公斤印的原值（模型没换算）');
r = D.normalize('weighBill', { truck: '晋A12345', gross: 38460, tare: 14200, netWt: 24260, time: '2026-10-12 08:35' });
eq('超范围置空', [val(r.gross), val(r.tare), val(r.netWt)], [null, null, null]);
ok(r.noCheck === true && r.netOk === null, '置空后不算通过');
console.log('① 净重对不上');
r = D.normalize('weighBill', Object.assign({}, syn, { netWt: 24.25 }));
eq('差 10 公斤', r.diffKg, 10); ok(r.netOk === false && r.low.indexOf('netWt') >= 0, '三格标低置信');

console.log('② 出库单识别拒收磅单');
const mk = lines => { const cs = []; lines.forEach((ln, i) => ln.forEach((t, j) => cs.push({ text: t, cx: 40 + j * 120, cy: 30 + i * 30, h: 14 }))); return cs; };
const b = settleFn.__parseOutBillImage(mk([['过磅单'], ['车号', '晋A12345'], ['毛重', '38.46', '吨'], ['皮重', '14.2', '吨'], ['净重', '24.26', '吨'], ['发货单位', '山晋', '收货单位', '某某']]));
ok(!!b.notOutBill && b.rows.length === 0, '磅单被拒收：' + b.notOutBill);
eq('不产生单号', b.billNo, '');
const g = settleFn.__parseOutBillImage(mk([['库房出库单'], ['单据编号', 'SJTH-202610-001'], ['规格', '件数', '重量'], ['Φ25×9000', '30', '12.345']]));
ok(!g.notOutBill && g.rows.length === 1 && g.rows[0].weight === 12.345, '对照：真出库单照常识别');

console.log('③ 入口可达性（静态核实）');
const aiSrc = fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/index.js'), 'utf8');
ok(/weighBill: \['weighbill\/'\]/.test(aiSrc), '云端登记了 weighbill/ 上传目录');
eq('角色', D.KINDS.weighBill.roles, ['keeper', 'purchase', 'admin']);
ok(/docShadow:\s*\['purchase', 'sales', 'keeper', 'admin'\]/.test(aiSrc), 'docShadow 动作对四岗开放，业务岗在类型层被拒');
function walk(d, o) { fs.readdirSync(d).forEach(f => { const p = path.join(d, f), st = fs.statSync(p); if (st.isDirectory()) walk(p, o); else if (/\.(js|wxml)$/.test(f)) o.push(p); }); return o; }
const hits = walk(path.join(ROOT, 'miniprogram/pages'), []).filter(p => !/pages\/wxtask/.test(p) && /weighbill\/|kind:\s*['"]weighBill['"]/.test(fs.readFileSync(p, 'utf8')));
eq('前端页面中没有上传/识别磅单的入口', hits, []);
console.log('结果：通过 ' + pass + ' 失败 ' + fail);
process.exit(fail ? 1 : 0);
