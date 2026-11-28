// 2026-11-04 问561：客户需求表（批量起草提计划）的列名别名——运维可改。九列固定，解析程序按这九个字段取数，不开放新增列。
// 存 aiconfig/CONFIG.planCols（api 写、ai 只读，读不到回退 ai/planbatch.js 里的代码默认 COLS）；这里的默认值与那份保持一致（lab/d5933 比对）。
const DEFAULT = {
  customer: ['客户名称', '客户', '收货单位', '购货单位', '单位名称', '所属公司', '分公司名称'],
  spec: ['规格型号', '规格', '品种', '品名', '钢种'],
  tons: ['提货吨数', '需求吨数', '计划吨数', '吨数', '数量', '重量', '提货量'],
  price: ['单价', '销售单价', '报价', '价格'],
  pay: ['付款方式', '付款', '结算方式', '回款方式', '账期周期'],
  date: ['提货日期', '提货日', '要货日期', '到货日期', '日期', '提货时间'],
  project: ['项目名称', '项目', '工程名称', '工程'],
  address: ['项目地点', '送货地址', '收货地址', '地点', '地址'],
  manager: ['业务经理', '业务员']
};
const COLS = [
  { key: 'customer', name: '客户', need: true }, { key: 'spec', name: '规格', need: true }, { key: 'tons', name: '吨数', need: true },
  { key: 'price', name: '单价', need: false }, { key: 'pay', name: '付款方式', need: false }, { key: 'date', name: '提货日期', need: false },
  { key: 'project', name: '项目名称', need: false }, { key: 'address', name: '项目地点', need: false }, { key: 'manager', name: '业务经理', need: false }
];
const MAX_ALIAS = 12, MAX_LEN = 20;
function one(v) { return String(v === null || v === undefined ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, MAX_LEN); }
// 当前生效的列名：云配置合法就用，否则回默认（读不到、缺列、必需列空都回默认，不拦业务）
function effective(raw) {
  if (!raw || typeof raw !== 'object') return clone(DEFAULT);
  const out = {};
  for (let i = 0; i < COLS.length; i++) {
    const c = COLS[i], a = raw[c.key];
    if (!Array.isArray(a)) return clone(DEFAULT);
    const list = a.map(one).filter(Boolean);
    if (c.need && !list.length) return clone(DEFAULT);
    out[c.key] = list;
  }
  return out;
}
function clone(o) { const r = {}; Object.keys(o).forEach(function (k) { r[k] = o[k].slice(); }); return r; }
// 校验一次保存：input 必须是九列齐全的对象；返回 { ok, cols } 或 { ok:false, msg }
function check(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, msg: '列名内容不对' };
  const out = {}, seen = {};
  for (let i = 0; i < COLS.length; i++) {
    const c = COLS[i], a = input[c.key];
    if (!Array.isArray(a)) return { ok: false, msg: '缺少「' + c.name + '」列' };
    const list = [];
    for (let j = 0; j < a.length; j++) {
      const s = one(a[j]);
      if (!s) continue;
      if (list.indexOf(s) >= 0) continue;
      if (seen[s]) return { ok: false, msg: '与「' + seen[s] + '」列的别名「' + s + '」重复，不能再加' };
      seen[s] = c.name; list.push(s);
    }
    if (list.length > MAX_ALIAS) return { ok: false, msg: '「' + c.name + '」最多 ' + MAX_ALIAS + ' 个别名' };
    if (c.need && !list.length) return { ok: false, msg: '「' + c.name + '」是必需列，至少留一个别名' };
    out[c.key] = list;
  }
  Object.keys(input).forEach(function (k) { if (!DEFAULT[k]) out.__extra = 1; });
  if (out.__extra) return { ok: false, msg: '列是固定的九项，不能新增' };
  return { ok: true, cols: out };
}
// 改动记录：每个有变化的列一条 { col, before, after }
function diff(before, after) {
  const r = [];
  COLS.forEach(function (c) {
    const b = (before[c.key] || []).join('、'), a = (after[c.key] || []).join('、');
    if (b !== a) r.push({ col: c.name, before: b, after: a });
  });
  return r;
}
module.exports = { DEFAULT: DEFAULT, COLS: COLS, MAX_ALIAS: MAX_ALIAS, effective: effective, check: check, diff: diff };
