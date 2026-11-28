// d6942 · 问941 B/C：出库单识别盘螺规格、发货表导入服务端校验、体检缺单号、移交单「合计」字样、cnMoney 取整
// B  ai/doc.js 出库单／入库单识别：盘螺Φ8、高线Φ6 不再返回 spec=null，与 settle 规则路径 outBillRows 写法一致；非法直径仍 null
// C1 shipImport 不信前端回传行：字符串吨、负吨、超 100 吨、乱规格、非整数件数、空单号一律整批拒收且不落库（原来：字符串吨崩成「还没确认是否提交上」，负吨／乱规格／脏件数照落库）
// C2 导入体检：有规格或吨位但没有磅单号的行列进 miss（原来静默丢）
// C3 outBillRows 无重量行被丢——有合计校验兜底：合计大于明细和时 sumOk=false（保证不是静默放过）
// C4 parseHandover：备注／开票方名含「合计」但有发票号的行照常收（原来整行当合计丢）
// C5 cnMoney：1.005→壹元零壹分、8.325→叁分（原来浮点少一分）
// 反证：撤掉对应修复 → 对应用例必红。
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
process.env.NODE_PATH = [path.join(ROOT, 'lab/node_modules'), '/Volumes/尿袋/克隆/m1105-int/lab/node_modules'].join(path.delimiter);
require('module').Module._initPaths();
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const sdk = require('wx-server-sdk'); const S = sdk.__STORE;
const { load } = require(path.join(ROOT, 'lab/load'));
const settleFn = load('cloudfunctions/settle/index.js');
const D = require(path.join(ROOT, 'cloudfunctions/ai/doc.js'));
const CK = require(path.join(ROOT, 'cloudfunctions/settle/checkup.js'));
const exp = require(path.join(ROOT, 'cloudfunctions/export/index.js'))._t;
let fail = 0, pass = 0;
function ok(c, m) { if (c) { pass++; console.log('  ✅ ' + m); } else { fail++; console.log('  ❌ ' + m); } }
const eq = (m, g, w) => ok(JSON.stringify(g) === JSON.stringify(w), m + '  得 ' + JSON.stringify(g) + (JSON.stringify(g) === JSON.stringify(w) ? '' : ' 期 ' + JSON.stringify(w)));
const val = x => (x && typeof x === 'object' && 'value' in x) ? x.value : x;

console.log('B 识别规格');
const ob = rows => D.normalize('outBill', { billNo: 'SJTH-202609-012', shipDate: '2026-09-07', truck: '晋L05753D', rows: rows, total: 0 });
let o = ob([{ spec: '盘螺Φ8', pieces: 0, weight: 37.485 }, { spec: '高线Φ6', pieces: 0, weight: 5 }, { spec: 'Φ25×9000', pieces: 30, weight: 12.345 }, { spec: '盘螺Ф10', pieces: 0, weight: 3 }, { spec: 'Φ7×9000', pieces: 1, weight: 2 }]);
const sp = o.rows.map(r => val(r.spec));
eq('出库单 规格（盘螺Φ8／高线Φ6／螺纹／西里尔Ф归一／非法直径Φ7）', sp, ['盘螺Φ8', '高线Φ6', 'Φ25×9000', '盘螺Φ10', null]);
ok(val(o.rows[0].weight) === 37.485, '盘螺行吨数保留');
const ib = D.normalize('inBill', { truck: '晋A1', ticketNo: 'T1', party: '甲', rows: [{ spec: '盘螺Φ8', pieces: 0, weight: 20.1 }, { spec: 'Φ32×12000', pieces: 10, weight: 20 }] });
eq('入库单 规格', ib.rows.map(r => val(r.spec)), ['盘螺Φ8', 'Φ32×12000']);
// 与 settle 规则路径统一：同一行文字，规则路径给的规格写法，模型路径回同一个串
const src = fs.readFileSync(path.join(ROOT, 'cloudfunctions/settle/index.js'), 'utf8');
function grab(name) { const i = src.indexOf('function ' + name + '('); let d = 0; for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); } } }
eval(grab('normOutSpec') + '\n' + grab('halfWidth') + '\n' + grab('outBillRows'));
const rr = outBillRows(['盘螺 Φ8 0 37.485', '螺纹钢 Φ25*9000 30 12.345'].map(normOutSpec).map(halfWidth));
eq('规则路径规格', rr.map(r => r.spec), ['盘螺Φ8', 'Φ25×9000']);
eq('两条路径规格一致', sp.slice(0, 1).concat(sp.slice(2, 3)), rr.map(r => r.spec));

console.log('C3 出库单丢无重量行有合计兜底');
const L3 = ['螺纹钢 Φ32*12000 15 37.485', '螺纹钢 Φ25*9000 15', '合计 30 87.485'].map(normOutSpec).map(halfWidth);
const r3 = outBillRows(L3);
ok(r3.length === 1, '无重量行不收（宁可手填）');
const sum3 = r3.reduce((a, r) => a + r.weight, 0);
ok(Math.abs(87.485 - sum3) > 0.02, '合计 87.485 对明细和 37.485 差超 0.02 → 前端 sumOk=false 拦住，不是静默放过');

console.log('C1 shipImport 服务端校验');
['users', 'orders', 'counters', 'oplogs', 'plans', 'prices', 'requests'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });
S.users.push({ _id: 'u1', _openid: 'o-p', name: '李物采', role: 'purchase', status: 'active' }); sdk.__setOpenid('o-p');
const row = (t, over) => Object.assign({ srcRow: 7, ticketNo: t, contractNo: 'C1', category: '螺纹钢', grade: 'HRB400E', date: '2026-10-12', shipTime: '', spec: 'Φ25×9000', truck: '晋A1', handler: 'x', pieces: 10, weight: 20.5, recvAddr: 'a' }, over || {});
(async () => {
  const bads = { 字符串吨: { weight: '20' }, 负吨: { weight: -30 }, 零吨: { weight: 0 }, 超百吨: { weight: 99999 }, 乱规格: { spec: '乱写' }, 空规格: { spec: '' }, 件数字符串: { pieces: 'abc' }, 小数件数: { pieces: 1.5 }, 负件数: { pieces: -1 }, 空单号: { ticketNo: '  ' } };
  for (const k of Object.keys(bads)) {
    S.orders.length = 0;
    const r = await settleFn.main({ action: 'shipImport', rows: [row('T' + k, bads[k])], stockOwner: '' });
    ok(r.ok === false && /第 7 行数据不合规/.test(r.msg || '') && S.orders.length === 0, k + '：整批拒收、不落库（' + (r.msg || '') + '）');
  }
  S.orders.length = 0;
  let r = await settleFn.main({ action: 'shipImport', rows: [row('OK1'), row('OK2', { spec: '盘螺Φ8', pieces: 0, weight: 35.123 }), row('OK3', { spec: '高线Φ6', pieces: 0 })], stockOwner: '' });
  ok(r.ok === true && r.created === 3 && S.orders.length === 3, '正常行（螺纹、盘螺、高线）照常入账 3 车');
  S.orders.length = 0;
  r = await settleFn.main({ action: 'shipImport', rows: [row('OK4'), row('BAD', { weight: -1 })], stockOwner: '' });
  ok(r.ok === false && S.orders.length === 0, '好坏混合：整批拒收，好行也不单独落');

  console.log('C2 体检缺磅单号');
  const SH = { contract: 1, category: 2, grade: 3, date: 4, time: 5, spec: 8, truck: 9, handler: 10, pieces: 12, ticket: 13, weight: 14, recvAddr: 15 };
  const mk = (t, w) => { const x = new Array(16).fill(''); x[13] = t; x[8] = 'Φ25×9米'; x[14] = w; x[9] = '晋A1'; x[2] = '螺纹钢'; x[4] = '2026-10-12'; x[12] = 10; return x; };
  const c = CK.scan([['表头'], mk('JH01', 20), mk('', 33.3), ['合计', ...new Array(15).fill('')], new Array(16).fill('')], { SH: SH, shipSpec: settleFn.shipSpec || (() => 'Φ25×9000'), num: settleFn.num || Number });
  ok(c.miss.length === 1 && c.miss[0].row === 3 && /磅单号/.test(c.miss[0].why) && c.bad === 1, '33.3 吨无单号的行列出（第 3 行、缺磅单号），合计行与空行不误报');
  ok(c.total === 2, '总行数 2（有单号 1 ＋ 无单号有吨 1）');

  console.log('C4 移交单「合计」字样');
  const H = ['序号', '发票号码', '开票日期', '开票方名称', '不含税金额', '税额', '含税金额', '备注'];
  const hv = settleFn.parseHandover([H, [1, '12345678', '2026-08-10', '甲公司', 100, 13, 113, '正常'], [2, '87654321', '2026-08-11', '乙公司合计', 200, 26, 226, '含运费合计'], ['合计', '', '', '', 300, 39, 339, '']]);
  ok(hv.invoices.length === 2 && hv.invoices[1].no === '87654321' && hv.invoices[1].inc === 226, '备注／开票方含「合计」的发票照收，共 2 张');
  eq('合计行仍读为合计', hv.total, { noTax: 300, tax: 39, inc: 339 });

  console.log('C5 cnMoney 取整');
  eq('1.005', exp.cnMoney(1.005), '壹元零壹分');
  eq('8.325', exp.cnMoney(8.325), '捌元叁角叁分');
  eq('4280.35', exp.cnMoney(4280.35), '肆仟贰佰捌拾元叁角伍分');
  eq('负数', exp.cnMoney(-12.5), '负壹拾贰元伍角整');
  console.log('结果：通过 ' + pass + ' 失败 ' + fail);
  process.exit(fail ? 1 : 0);
})();
