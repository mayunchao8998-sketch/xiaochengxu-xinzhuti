// 2026-10-19 问088 L076：无据句撤回。审批风险与周报价格研判的回答里，状态词、客户名、单号、原因类的句子在工具结果里找不到依据，整句删，不改写；
// 删了几句交给前端画「已撤回一句」「已撤回 N 句」。纯程序校验，不调模型。
const SENT = /[^。！？!?；;\n]+[。！？!?；;]?/g;
const CODE = /[A-Z]{2}-\d{4}-\d{2,}/g;
const STATUS = ['已审批', '已出库', '已回款', '已开票', '已入库', '已发货', '已签收', '已对账', '待审批', '待核', '待出库', '待回款'];
const NAME = /[一-龥]{2,8}(?:钢铁|钢厂|贸易|物流|商贸|集团|公司|实业)/g;
const REASON = /(?:因为|由于|原因是|是因为|受.{1,6}影响)([^，。；,;]{4,})/;
const SCOPE = /审批|待批|周报|价格走势|走势|涨价|降价|行情|研判/;

const basisOf = outs => (outs || []).map(o => (o && o.result ? JSON.stringify(o.result) : '') + (o && o.args ? JSON.stringify(o.args) : '')).join('\n');
// 单句是否有据
const supported = (s, basis) => {
  if (/^\s*本次没取到：/.test(s)) return true;   // 长稿收尾由程序附的「本次没取到」清单句，不是模型的无据断言（含「待核」，不撤回）
  for (const c of (s.match(CODE) || [])) if (basis.indexOf(c) < 0) return false;
  for (const w of STATUS) if (s.indexOf(w) >= 0 && basis.indexOf(w) < 0) return false;
  for (const n of (s.match(NAME) || [])) if (basis.indexOf(n) < 0) return false;
  const m = REASON.exec(s);
  if (m) { const runs = m[1].match(/[一-龥]{4,}/g) || []; if (runs.some(r => basis.indexOf(r.slice(0, 4)) < 0)) return false; }
  return true;
};
const retract = (text, outs, q) => {
  const t = String(text || '');
  if (!SCOPE.test(String(q || '')) || !outs || !outs.length) return { text: t, n: 0 };
  const basis = basisOf(outs) + '\n' + String(q || '');
  let n = 0;
  const kept = (t.match(SENT) || []).filter(s => { if (supported(s, basis)) return true; n++; return false; });
  return n ? { text: kept.join('').trim(), n } : { text: t, n: 0 };
};
const marker = n => n > 0 ? (n === 1 ? '已撤回一句' : '已撤回 ' + n + ' 句') : '';
module.exports = { retract, supported, marker, SCOPE };
