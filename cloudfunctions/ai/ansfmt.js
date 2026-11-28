// 问088 L017／L034／L041／L042／L043／L143／L164 的程序侧：回答卡 fm 字段的拼装（纯函数，不碰库、不调模型）。
// L034／L041／L042 纯展示，直接开；L017／L043／L143／L164 带开关（aiconfig/CONFIG：ambRead／sumDim／pickIntent／revLevel，默认关），
// 关时 index.js 里的接线整行不执行，回答与不接入时逐字节一致。
const isFull = me => !!me && me.role === 'boss' && require('./orgunits.js').isFullUnit(String(me.orgUnit || ''));
const dayCN = d => { const m = String(d || '').match(/^\d{4}-(\d{2})-(\d{2})$/); return m ? Number(m[1]) + '月' + Number(m[2]) + '日' : ''; };
const SCOPE_TOOLS = { getMargin: 1, getMarginCompare: 1, getMyProfit: 1, getBizSummary: 1, getStockValue: 1 };

// L034：期间、成本口径、在途三格。期间取不到就不出，不猜
function scope(me, outs, today) {
  if (!isFull(me)) return null;
  const o = (outs || []).filter(x => x && !x.denied && SCOPE_TOOLS[x.tool] && x.result && !x.result.refused && !x.result.error).pop();
  if (!o) return null;
  const a = o.args || {};
  let per = '';
  if (o.tool === 'getStockValue') per = '截至今日';
  else {
    const f = a.from || a.start, t = a.to || a.end;
    if (f && t) per = (f.slice(0, 7) === String(today || '').slice(0, 7) && t === today && f.slice(8) === '01') ? '本月' : dayCN(f) + '至' + dayCN(t);
    else if (o.tool === 'getMargin' || o.tool === 'getMyProfit') per = '本月';
    else if (o.tool === 'getBizSummary') per = a.period === 'month' ? '本月' : '本周';
  }
  if (!per) return null;
  return [{ k: '期间', v: per }, { k: '成本口径', v: 'FIFO' }, { k: '在途', v: '不含' }];
}

// L041：数格三档。已查到＝有值；估算＝工具标了 est 或值带「约」或行带「估」；没查到＝空或「—」
function tagOf(v, est) {
  const s = String(v == null ? '' : v).trim();
  if (!s || s === '—' || s === '-') return 'none';
  return est || /^约/.test(s) ? 'est' : 'ok';
}
function tags(outs) {
  const t = {};
  (outs || []).forEach(o => {
    if (!o || o.denied || !o.result) return;
    const d = o.result.data;
    if (d && Array.isArray(d.cells)) d.cells.forEach(c => { if (c && c.k) t[c.k] = tagOf(c.v, c.est === true); });
    const tb = o.result.table;
    if (Array.isArray(tb) && tb.length && tb.length <= 4 && Object.keys(tb[0])[0] === '项目') {
      const cols = Object.keys(tb[0]);
      tb.forEach(r => { t[String(r['项目'])] = tagOf(r[cols[cols.length - 1]], cols.some(c => /估/.test(String(r[c])) || /估/.test(c))); });
    }
  });
  return t;
}

// L042：结论、数、出处、局限四段。出处取单号小胶囊；缺出处、缺局限时服务端只下发最终态（补查已在取数环里做完），标「未取到」
const LIM_RE = /(未含|不含|未计|没取到|暂无|仅含|仅按|估算|不是实物)/;
function sections(text, csrc, sc) {
  const tx = String(text || '').replace(/（数据来源：[^）]*）/g, '').trim();
  if (!tx) return null;
  const sents = tx.split(/(?<=[。！？\n])/).map(s => s.trim()).filter(Boolean);
  const concl = (sents.find(s => !LIM_RE.test(s)) || sents[0] || '').replace(/[。]$/, '');
  const ids = [];
  Object.keys(csrc || {}).forEach(k => (Array.isArray(csrc[k]) ? csrc[k] : []).forEach(x => { const id = typeof x === 'string' ? x : x && (x.code || x.id || x.no); if (id && ids.indexOf(id) < 0) ids.push(String(id)); }));
  let lim = sents.filter(s => LIM_RE.test(s)).join('').replace(/[。]$/, '');
  // 问232-⑨：局限句只来自 limnote（真有寄存货／未来单／作废单才补），这里不再凭空补「未含在途」
  return { concl, srcs: ids.slice(0, 6), srcMiss: !ids.length, lim, limMiss: !lim };
}

// L043：往来摘要、合同摘要固定维度；缺项整项不出（审核裁定-3，原写「未提及」）
const SUM_KINDS = {
  往来: { kv1: ['对方', '期间'], cells: [['提货单数', '单'], ['提货', '吨'], ['回款', '万元']], kv2: ['最近回款', '合同到期', '结算方式'] },
  合同: { kv1: ['合同号', '规格'], cells: [['数量', '吨'], ['单价', '元/吨'], ['预付', '万元']], kv2: ['期限', '违约条款', '结算方式'] }
};
const SUM_RE = /(往来|合同)摘要/;
const sumKind = q => { const m = String(q || '').match(SUM_RE); return m ? m[1] : ''; };
const HINT_SUM = '\n摘要格式：往来摘要、合同摘要按「维度：值」一行一项写，不写别的段落；往来摘要维度＝对方、期间、提货单数、提货、回款、最近回款、合同到期、结算方式；合同摘要维度＝合同号、规格、数量、单价、预付、期限、违约条款、结算方式；没有的写未提及，不要猜。';
const NONE = '未提及';
function numFmt(v, unit) {
  const s = String(v == null ? '' : v).replace(/[,，\s]/g, '').replace(/(吨|万元|元\/吨|元|单)$/, '');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  if (unit === '吨' || unit === '万元') return n.toFixed(3);
  if (unit === '元/吨' || unit === '元') { const p = n.toFixed(2).split('.'); return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + p[1]; }
  return String(n);
}
function sumFill(text, q) {
  const kind = sumKind(q);
  if (!kind) return null;
  const spec = SUM_KINDS[kind], got = {};
  String(text || '').split(/\n/).forEach(l => { const m = l.match(/^\s*[-·•]?\s*([^:：\s]{1,8})\s*[:：]\s*(.+?)\s*$/); if (m) got[m[1]] = m[2]; });
  if (!Object.keys(got).length) return null;
  const val = k => { const v = got[k]; return v && !/^(无|没有|暂无|不详|未知|—|-)$/.test(v) ? v : NONE; };
  // 审核裁定-3：缺项整项不下发（不写「未提及」），缺了哪些记在 miss 里供日志
  const kv = ks => ks.map(k => ({ k, v: val(k) })).filter(x => x.v !== NONE);
  const cells = spec.cells.map(([k, u]) => { const v = val(k); const f = v === NONE ? NONE : numFmt(v, u); return { k: k + '（' + u + '）', v: f === null ? (v === NONE ? NONE : String(v).slice(0, 16)) : f }; }).filter(x => x.v !== NONE);   // 问205-59：写了但不是纯数字（如「约 120」）原样留下，不冒充「未提及」；缺项（NONE）仍整项不下发
  return { kind, kv1: kv(spec.kv1), cells, kv2: kv(spec.kv2), miss: [].concat(spec.kv1, spec.kv2).filter(k => val(k) === NONE).concat(spec.cells.filter(c => val(c[0]) === NONE).map(c => c[0])) };
}

// L017：含糊只读查询按最可能理解作答。只对只读查询工具；候选＝追问句里的「Φ25×9000」们，取第一个
const AMB_TOOLS = ['getStock', 'getPrices', 'getHolding', 'getRunout', 'getSales', 'getMargin', 'getOutbound', 'getInboundBatches', 'getMillStock'];
function ambOf(name, spec, askText, q0) {
  if (AMB_TOOLS.indexOf(name) < 0) return null;
  const c = String(askText || '').match(/Φ\d+×\d+/g) || [];
  const u = c.filter((x, i) => c.indexOf(x) === i);
  if (u.length < 2) return null;
  const q = String(q0 || '');
  return { pick: u[0], by: '规格 ' + u[0], chips: u.slice(1, 3).map(x => ({ t: '换成 ' + x, q: q.indexOf(spec) >= 0 ? q.split(spec).join(x) : q + ' ' + x })) };
}

// L143：意图不明（问句里没说「提」）的提货草稿，不生成草稿，改给库存信息卡
const PICK_RE = /提/;
const NOT_PICK_RE = /提醒|提示|提问|提供|提高|提升|提议|提成|提炼/g;   // 问205-60：这些词里的「提」不是提货
const pickExplicit = q => PICK_RE.test(String(q || '').replace(NOT_PICK_RE, ''));

// L164：三级可逆。改单、核减库存 AI 不做；导出、发给他人先确认
const NOEDIT_RE = /(改单|改一下.{0,6}单|修改.{0,6}(单|计划)|核减|扣减|减库存|库存(减|扣)|(把|将).{0,16}库存.{0,6}(减|扣|改))/;
const NOEDIT_TEXT = '改单、核减库存需你在库存页操作';
const READ_RE = /(多少|几吨|几车|几笔|查一下|有没有|是不是|吗[？?]?$)/;   // 只读问句不拦
const noEdit = q => NOEDIT_RE.test(String(q || '')) && !READ_RE.test(String(q || ''));
function cfmExport(file, asof, rows) {
  if (!file) return null;
  const f = String(file.name || file.fileName || file.title || file || '').slice(0, 60);
  const r = Number(file.rows != null ? file.rows : rows);
  return { title: '确认导出', ok: '确认导出', kv: [{ k: '文件', v: f }, { k: '行数', v: r >= 0 && isFinite(r) ? r + ' 行' : '以文件为准' }, { k: '数据截至', v: asof || '' }] };
}

module.exports = { scope, tags, tagOf, sections, sumFill, sumKind, HINT_SUM, NONE, ambOf, pickExplicit, noEdit, NOEDIT_TEXT, NOEDIT_RE, cfmExport, isFull };
