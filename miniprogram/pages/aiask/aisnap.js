// 2026-10-17 P84 拍单据：按岗位只出本岗的单据类型；识别结果行（AI 读法｜规则值，不一致标黄）；带入导入页的取舍。
// 不改识别判定口径：识别走 ai 云函数现有 docShadow／qDoc（doc.js），规则值来自各导入页原有识别。
const TYPES = {
  settle:      { k: 'settle', t: '结算单', sub: '结算页', url: '/pages/settle/index', what: '结算页' },
  saleInvoice: { k: 'saleInvoice', t: '销项发票', sub: '销项发票页', url: '/pages/saleinvoice/index', what: '销项发票页', photo: true, kind: 'saleInvoice' },
  ship:        { k: 'ship', t: '发货表', sub: '导入页', url: '/pages/import/index', what: '导入页' },
  inInvoice:   { k: 'inInvoice', t: '进项发票', sub: '发票页', url: '/pages/invoice/index', what: '发票页' },
  outBill:     { k: 'outBill', t: '出库资料', sub: '出库资料页', url: '/pages/planexport/index', what: '出库资料页' },
  // 问088 L102：入库单、到货单（云端同走 inBill，上传目录 inbill/；带进入库登记页）
  inBill:      { k: 'inBill', t: '入库单', sub: '', url: '/pages/add/index', what: '入库登记页', photo: true, kind: 'inBill', bill: true, dir: 'inbill/' },
  arrive:      { k: 'arrive', t: '到货单', sub: '', url: '/pages/add/index', what: '入库登记页', photo: true, kind: 'inBill', bill: true, dir: 'inbill/' }
};
const BY_ROLE = { sales: ['settle', 'saleInvoice'], purchase: ['ship', 'inInvoice', 'settle'], keeper: ['outBill', 'inBill', 'arrive'] };
// 销项发票的字段（doc.js saleInvoice 结构：no／date／inc／buyer），按设计图顺序
const FIELDS = { saleInvoice: [['no', '发票号'], ['buyer', '购买方'], ['inc', '金额'], ['taxRate', '税率'], ['date', '开票日']] };
function typesOf(role, csu) { return (BY_ROLE[role] || []).filter(k => !(csu && role === 'purchase' && (k === 'inInvoice' || k === 'settle'))).map(k => TYPES[k]); }   // 问358：集采、本部的物采只留发货表，不识进项发票和建龙结算单
function typeOf(k) { return TYPES[k] || null; }
const norm = v => String(v === undefined || v === null ? '' : v).replace(/\s/g, '');
function show(k, v) {
  if (v === undefined || v === null || v === '') return '—';
  if (k === 'taxRate') { const n = Number(v); return isFinite(n) ? (n * 100).toFixed(0) + '%' : String(v); }
  if (k === 'inc') { const n = Number(String(v).replace(/,/g, '')); return isFinite(n) ? require('../../utils/fmt.js').money(n) : String(v); }
  return String(v);
}
// rows：AI 读不出（空）的格也列出，标「不一致」让人看原图；两边一致的格才带入
function rows(kind, ai, rule) {
  const a = ai || {}, r = rule || {};
  return (FIELDS[kind] || []).map(f => {
    const same = norm(a[f[0]]) !== '' && (f[0] === 'inc' || f[0] === 'taxRate' ? Math.abs(Number(a[f[0]]) - Number(r[f[0]])) < 0.005 : norm(a[f[0]]) === norm(r[f[0]]));
    // 税率只供对照：导入页没有这一格，不标黄、不带入、不计入「带入 n 格」
    if (f[0] === 'taxRate') return { key: f[0], label: f[1], ai: show(f[0], a[f[0]]), rule: show(f[0], r[f[0]]), diff: false, info: true, val: '' };
    return { key: f[0], label: f[1], ai: show(f[0], a[f[0]]), rule: show(f[0], r[f[0]]), diff: !same, val: same ? r[f[0]] : '' };
  });
}
// 带入导入页的值：一致格带入，不一致格留空；n 与带入的格数一致
function carry(rs) {
  const vals = {}; let n = 0;
  rs.forEach(x => { if (x.info) return; if (!x.diff) { vals[x.key] = x.val; n++; } else vals[x.key] = ''; });
  return { vals, n };
}
// 问088 L102：入库单／到货单识别结果的展示（行数格＋合计数格；合计优先用单据上印的合计）
const { isCoil } = require('../../utils/speckey.js');
const t3 = n => Number(n || 0).toFixed(3);
function billView(typeT, ai) {
  const a = ai || {}, rs = Array.isArray(a.rows) ? a.rows : [];
  const sum = a.sum || {};
  const sp = Number(sum.pieces != null ? sum.pieces : rs.reduce((x, r) => x + (isCoil(r.spec) ? 0 : (Number(r.pieces) || 0)), 0));
  const noP = rs.length > 0 && rs.every(r => isCoil(r.spec));   // 问139：纯盘螺单不出件数
  const sw = Number(sum.weight != null ? sum.weight : rs.reduce((x, r) => x + (Number(r.weight) || 0), 0));
  const hasNo = a.sumOk !== undefined;
  return {
    title: typeT + (a.ticketNo ? '　' + a.ticketNo : ''),
    tag: a.sumOk === false ? '合计对不上' : (a.sumOk === true && a.noTotal !== true ? '合计一致' : ''),
    warn: a.sumOk === false,
    lines: rs.map((r, i) => ({ coil: isCoil(r.spec), k1: '行 ' + (i + 1) + ' 件数', v1: r.pieces == null ? '—' : String(r.pieces), k2: '行 ' + (i + 1) + ' 吨数（吨）', v2: r.weight == null ? '—' : t3(r.weight) })),
    totP: String(sum.totalPieces != null ? sum.totalPieces : sp),
    totW: t3(sum.totalWeight != null ? sum.totalWeight : sw),
    noP: noP,
    hasNo: hasNo
  };
}
module.exports = { billView, TYPES, BY_ROLE, FIELDS, typesOf, typeOf, rows, carry, show };
