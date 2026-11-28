// 2026-10-23 问088 L431：客户需求表批量起草提计划——程序解析，不调模型、不占额度、不提交。
// 只做一件事：把表里的行按客户分组成草稿的原始材料（带来源行号）；规格对照、缺项判定、核对、提交都在小程序页内。
// 问1093-15（问990）四列拼规格：产品名称／材质／规格／米数 → 「螺纹钢 HRB400E Φ20 9米」，仍交页内 resolveSpec 对照（米数缺时照现有定尺规则给候选，不替人猜）。
// 这三列固定，不进运维可改的九列别名（plancols 只管九列）
const SPEC4 = { breed: ['产品名称'], material: ['材质'], lengthM: ['米数', '定尺'] };
const MAX_ROWS = 300, MAX_DRAFTS = 60;
const COLS = {
  customer: ['客户名称', '客户', '收货单位', '购货单位', '单位名称', '所属公司', '分公司名称'],   // 问1093-15（问990）：物资需用周计划表的客户列叫「所属公司」「分公司名称」
  spec: ['规格型号', '规格', '品种', '品名', '钢种'],
  tons: ['提货吨数', '需求吨数', '计划吨数', '吨数', '数量', '重量', '提货量'],
  price: ['单价', '销售单价', '报价', '价格'],
  pay: ['付款方式', '付款', '结算方式', '回款方式', '账期周期'],
  date: ['提货日期', '提货日', '要货日期', '到货日期', '日期', '提货时间'],
  project: ['项目名称', '项目', '工程名称', '工程'],
  address: ['项目地点', '送货地址', '收货地址', '地点', '地址'],
  manager: ['业务经理', '业务员']
};
function cell(v) { return v === null || v === undefined ? '' : String(v).replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 60); }
function colOf(head, names) {   // 先按名字顺序精确匹配，再按包含匹配；每列只归一个字段（由调用方去重）
  for (let k = 0; k < names.length; k++) { const i = head.indexOf(names[k]); if (i >= 0) return i; }
  for (let k = 0; k < names.length; k++) { const i = head.findIndex(h => h && h.indexOf(names[k]) >= 0); if (i >= 0) return i; }
  return -1;
}
// 2026-11-04 问561：列名别名运维可改，存 aiconfig/CONFIG.planCols；传入的合法才用（九列齐全、必需三列非空），否则回上面的代码默认 COLS
function colsOf(raw) {
  if (!raw || typeof raw !== 'object') return COLS;
  const out = {};
  for (const k of Object.keys(COLS)) {
    const a = raw[k];
    if (!Array.isArray(a)) return COLS;
    out[k] = a.map(cell).filter(Boolean);
    if ((k === 'customer' || k === 'spec' || k === 'tons') && !out[k].length) return COLS;
  }
  return out;
}
// 四列拼规格：有「产品名称」列才拼；规格只有数字补 Φ，米数 9／12 记「9米」、9000 记「9米」，文字原样；没有产品名称列＝老表，只取规格列
function specOf(spec, breed, material, len) {
  const sp = cell(spec), b = cell(breed);
  if (!b) return sp;
  const m = cell(material), l = cell(len), n = Number(l);
  const lt = l && n > 0 ? (n >= 100 ? n / 1000 : n) + '米' : l;
  return [b, m, /^\d+(\.\d+)?$/.test(sp) ? 'Φ' + sp : sp, lt].filter(Boolean).join(' ');
}
function findHeader(rows, cols) {
  cols = cols || COLS;
  for (let r = 0; r < Math.min(rows.length, 10); r++) {
    const head = (rows[r] || []).map(cell), map = {}, used = {};
    Object.keys(cols).forEach(k => { const i = colOf(head, cols[k]); if (i >= 0 && !used[i]) { map[k] = i; used[i] = 1; } });
    Object.keys(SPEC4).forEach(k => { const i = colOf(head, SPEC4[k]); if (i >= 0 && !used[i]) { map[k] = i; used[i] = 1; } });
    if (map.customer !== undefined && map.spec !== undefined && map.tons !== undefined) return { row: r, map };
  }
  return null;
}
function dateOf(v) {   // 只认 YYYY-MM-DD／YYYY/M/D／M-D 文本、Excel 序号；认不出原样留给页面当缺项处理
  const s = cell(v);
  if (/^\d{5}$/.test(s)) { const d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 86400000); return d.toISOString().slice(0, 10); }
  const m = s.match(/^(\d{4})[-\/.年](\d{1,2})[-\/.月](\d{1,2})日?$/);
  if (m) return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  return s;
}
// rows：sheet_to_json(header:1) 的二维数组；返回 { ok, drafts, rowsRead, truncated } 或 { ok:false, msg }
function parse(rows, cols) {
  rows = Array.isArray(rows) ? rows : [];
  const h = findHeader(rows, colsOf(cols));
  if (!h) return { ok: false, msg: '没认出表头：需要有 客户、规格、吨数 三列' };
  const drafts = [], byKey = {}; let n = 0, truncated = rows.length - h.row - 1 > MAX_ROWS;
  for (let r = h.row + 1; r < rows.length && n < MAX_ROWS; r++) {
    const row = rows[r] || [], g = k => (h.map[k] === undefined ? '' : row[h.map[k]]);
    if (!row.some(c => cell(c) !== '')) continue;
    n++;
    const customer = cell(g('customer')), date = h.map.date === undefined ? '' : dateOf(g('date')), project = cell(g('project')), address = cell(g('address'));
    const key = [customer, date, project, address].join('|');
    let d = byKey[key];
    if (!d) {
      if (drafts.length >= MAX_DRAFTS) { truncated = true; continue; }
      d = byKey[key] = { customer, date, project, address, payRaw: '', manager: '', items: [], srcRows: [] };
      drafts.push(d);
    }
    const pay = cell(g('pay')), mg = cell(g('manager'));
    if (pay && !d.payRaw) d.payRaw = pay;
    if (mg && !d.manager) d.manager = mg;
    d.items.push({ specRaw: specOf(g('spec'), g('breed'), g('material'), g('lengthM')), tonsRaw: cell(g('tons')), priceRaw: cell(g('price')), row: r + 1 });
    d.srcRows.push(r + 1);
  }
  if (!drafts.length) return { ok: false, msg: n === 0 && rows.slice(h.row + 1).every(r => !(r || []).some(c => cell(c) !== '')) ? '表里只有表头、没有数据行' : '表里没有可起草的行' };
  return { ok: true, drafts, rowsRead: n, truncated };
}
module.exports = { parse, findHeader, colsOf, COLS, SPEC4, MAX_ROWS, MAX_DRAFTS };
