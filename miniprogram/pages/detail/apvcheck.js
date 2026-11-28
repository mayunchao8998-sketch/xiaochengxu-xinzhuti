// 问088 L432（预览 L432-审批清单核对.png）：审批清单核对——逐条给「符合 / 不符 / 无法判断」，写明依据第几条。
// 清单在这份数据里，由程序对本单数据判，不进 AI 守则；只给结论不替人批（批准 / 退回照旧）。数据只用 qPlanDoc 已给审批人的 review / short，不另取。
// 放在详情页分包里（不占主包）；演练 d3277 逐条钉着。
const RULES = [
  { n: 1, t: '先款后货', src: '先款后货，不做应收' },
  { n: 2, t: '库存够出', src: '出库数量不超过在库可用数，未来单不算在库' },
  { n: 3, t: '不低于保本价', src: '成交价低于保本价的单，须领导确认' },
  { n: 4, t: '数量不超计划', src: '各车吨数合计不超过计划合计' },
  { n: 5, t: '合同条款一致', src: '价格、付款方式与合同一致' }
];
const ST = { ok: { t: '符合', c: '' }, bad: { t: '不符', c: 'er' }, na: { t: '无法判断', c: 'wn' } };

function num(s) { const v = Number(String(s == null ? '' : s).replace(/,/g, '')); return isFinite(v) && String(s).trim() !== '' ? v : null; }
function yuan(v) { const a = Math.abs(v); return (v < 0 ? '−' : '') + a.toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ','); }
function rowsOf(p) {
  const ts = Array.isArray(p.trucks) && p.trucks.length ? p.trucks : [{ rows: p.rows }];
  return [].concat.apply([], ts.map(function (t) { return (t && t.rows) || []; }));
}

// p：qPlanDoc 原样的 plan（含 review / short / mode / trucks / totalWeight）。没有 review（不是能批的人）就不出
function build(p) {
  const rv = p && p.review;
  if (!rv) return null;
  const items = [];
  const add = function (n, s, data, sub) {
    const r = RULES.filter(function (x) { return x.n === n; })[0];
    items.push({ n: n, t: r.t, src: r.src, s: s, st: ST[s].t, c: ST[s].c, sub: sub || '', data: data || [] });
  };
  // 第 1 条：付款方式（先货后款＝赊着出，不符）
  // 问1297-05（B4）：开付款方式的单位（集采、本部，服务端给 p.arPay）以 arPay.payTerm 为准——预付、赊销都是该单位的正常付款方式，不按山晋「先货后款＝不符」判；没有 arPay 的（自营）照旧
  const ap = p.arPay && (p.arPay.payTerm === 'cash' || p.arPay.payTerm === 'credit') ? p.arPay : null;
  if (ap) add(1, 'ok', [{ k: '付款方式', v: ap.payTerm === 'credit' ? '赊销' : '预付' }]);
  else add(1, rv.credit === true ? 'bad' : 'ok', [{ k: '付款方式', v: rv.payText || (rv.credit ? '先货后款' : '先款后货') }]);
  // 第 2 条：直发不走库存，本条不适用、不列；其余看服务端 short（与「库存不够」横幅同一份）
  if (p.mode !== 'direct') add(2, p.short ? 'bad' : 'ok', p.short ? [{ k: '缺口', v: String(p.short) }] : []);
  // 第 3 条：成本线算得出才判；有规格售价低于成本＝不符（成本线数字不下发）。半屏数格取售价最低的规格
  const g = rv.g01 || {};
  if (g.ok && g.beOk) {
    const ss = (g.specs || []).map(function (x) { return num(x.saleText); }).filter(function (v) { return v !== null; });
    const sale = ss.length ? Math.min.apply(null, ss) : null;
    const data = sale !== null ? [{ k: '售价（元/吨）', v: yuan(sale), c: g.low ? 've' : '' }] : [];
    add(3, g.low ? 'bad' : (sale === null ? 'na' : 'ok'), data, sale === null ? '售价未录入' : '');
  } else add(3, 'na', [], '保本价暂不可算');
  // 第 4 条：各车各行吨数合计 vs 计划合计（吨 3 位）；有行没填吨数也算不符
  const rows = rowsOf(p), plan = Number(p.totalWeight) || 0;
  const sum = rows.reduce(function (a, r) { return a + (Number(r && r.weight) || 0); }, 0);
  const noW = rows.some(function (r) { return !((Number(r && r.weight) || 0) > 0); });
  if (plan > 0 && rows.length) add(4, noW || Math.round(sum * 1000) > Math.round(plan * 1000) ? 'bad' : 'ok', [{ k: '计划合计（吨）', v: plan.toFixed(3) }, { k: '车上合计（吨）', v: sum.toFixed(3), c: sum > plan ? 've' : '' }]);
  else add(4, 'na', [], '计划没有吨数');
  // 第 5 条：合同不在系统里，一律无法判断
  add(5, 'na', [], '合同未上传');
  const cnt = function (s) { return items.filter(function (x) { return x.s === s; }).length; };
  return { items: items, n: items.length, ok: cnt('ok'), bad: cnt('bad'), na: cnt('na') };
}

module.exports = { build: build, RULES: RULES };
