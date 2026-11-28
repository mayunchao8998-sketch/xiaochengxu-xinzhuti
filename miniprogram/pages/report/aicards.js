// 2026-10-16 N17 经营报告「AI 建议」置顶：把页里已有的五类提醒按真实数据排成卡，不新算数、不编；某类没数据就不出那张。
// 入口 build(m)：m＝页面 data（ai / rk / sl / rt）。卡：{ id, kind, tag, title, cells:[{l,n,cls}], src, act, label, bar }
//   act：calc 看测算半屏｜spread 去 AI 助手｜ask 去 AI 助手｜ai 看研判｜rows 滚到亏损风险规格｜prio 去优先级页｜'' 无按钮
// 顺序：滞销、价差、研判（或待补）、亏损单、亏损风险、盈亏注意点、G22～G29 提醒。趋势卡本版没有可用数据源，不做。
// 2026-10-16 N22 三段式：研判／亏损单／滞销／待补四类带 opts（下一步胶囊，≤3）：{t 文案, a 动作, q 带去问 AI 的问题}；
//   a：calc 看测算｜prio 优先级页｜flow 流水页｜ai 看研判｜lossp 去待确认｜est 去补实际价｜ask 带问题去 AI 助手｜rows 滚到规格。只跳现有页，不新增动作。
const num = n => typeof n === 'number' && isFinite(n);
const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const wan = fen => (fen / 1000000).toFixed(3) + ' 万';   // 全站金额「万」三位小数
const yuan0 = fen => fmt(fen / 100);
const yuan2 = fen => (fen / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// 看测算半屏的数格：全部来自 remind_stock.g17 的 calc（占库存资金＝FIFO 剩余层成本之和）
function calcCells(c) {
  if (!c) return null;
  const NA = '暂不可用';
  // 2026-10-18 问085 乙 N17：单位写进标签（kl），格内只放数（n）；v 带单位的旧串保留给旧断言
  const cells = [
    { k: '占库存资金', kl: '占库存资金（万元）', n: num(c.costFen) ? (c.costFen / 1000000).toFixed(3) : NA, v: num(c.costFen) ? wan(c.costFen) : NA },
    { k: '每天占用', kl: '每天占用（元）', n: num(c.dayFen) ? yuan2(c.dayFen) : NA, v: num(c.dayFen) ? yuan0(c.dayFen) + ' 元' : NA },
    { k: '累计约', kl: '累计约（元）', n: num(c.accFen) ? yuan2(c.accFen) : NA, v: num(c.accFen) ? yuan0(c.accFen) + ' 元' : NA }
  ];
  const cells2 = [
    { k: '挂牌价', kl: '挂牌价（元/吨）', v: num(c.markFen) ? yuan2(c.markFen) : NA },
    { k: '在库成本（先进先出）', kl: '在库成本（先进先出，元/吨）', v: num(c.perFen) ? yuan2(c.perFen) : NA },
    { k: '挂牌高于成本', kl: '挂牌高于成本（元/吨）', v: num(c.diffFen) ? (c.diffFen >= 0 ? '+' : '-') + yuan2(Math.abs(c.diffFen)) : NA, c: num(c.diffFen) && c.diffFen < 0 ? 'dn' : '' }
  ];
  return { cells: cells, cells2: cells2, head: [c.idleDays + ' 天没出货', c.tons + ' 吨在库'] };
}

// 模型若按三行答（问题：／依据：／下一步：①…②…）就按行取；没按这个格式（线上还是旧提示词）返回 null，卡退回原来的一句
function parse3(full) {
  const t = String(full || '');
  const g = k => { const m = t.match(new RegExp('(?:^|\\n)\\s*' + k + '[：:]\\s*([^\\n]+)')); return m ? m[1].trim() : ''; };
  const q = g('问题');
  if (!q) return null;
  const nx = g('下一步').split(/[①②③]/).map(x => x.trim().replace(/[；;。]+$/, '')).filter(Boolean).slice(0, 3);
  return { q: q, b: g('依据'), n: nx };
}
// 依据一行按「标签＋数＋单位」拆成数格（≤3）：只用行里原有的数，吨、万元补到 3 位、元补到 2 位，百分比照原样；任何一段拆不出或超过 3 段就返回 null（退回一句话）
function basisCells(b) {
  const segs = String(b || '').replace(/[。.]+$/, '').split(/[，,；;、]/).map(x => x.trim()).filter(Boolean);
  if (!segs.length || segs.length > 3) return null;
  const cells = [];
  for (let i = 0; i < segs.length; i++) {
    const m = segs[i].match(/^(\S.*?)\s*([-\u2212]?\d[\d,]*(?:\.\d+)?)\s*(元\/吨|万元|吨|元|%|％)\s*$/);
    if (!m) return null;
    const label = m[1].trim(), unit = m[3] === '％' ? '%' : (m[3] === '元' && /^每吨/.test(label) ? '元/吨' : m[3]);   // 标签写了「每吨」，元就是元/吨
    const raw = m[2].replace(/,/g, '').replace('\u2212', '-'), val = Number(raw);
    if (!label || !isFinite(val)) return null;
    let n = m[2];
    if (unit === '吨' || unit === '万元') n = val.toFixed(3);
    else if (unit === '元' || unit === '元/吨') n = val.toFixed(2);
    if (unit === '元' || unit === '元/吨') n = n.replace(/^(-?)(\d+)/, (s, g, ip) => g + ip.replace(/\B(?=(\d{3})+(?!\d))/g, ','));   // 元加千分位
    cells.push({ l: label + (unit && label.indexOf('（') < 0 ? '（' + unit + '）' : ''), n: n.replace('-', '\u2212'), u: '', cls: /低|亏/.test(label) ? 'dn' : '' });
  }
  return cells;
}
const stripSign = s => String(s || '').replace(/^[-\u2212]/, '');

function build(m) {
  m = m || {};
  const out = [], sl = m.sl, rk = m.rk, ai = m.ai, rt = m.rt;
  if (sl && sl.hit) {
    const h = sl.hit, k = h.calc, hasCalc = !!k;
    const card = { id: 'slow', kind: 'slow', tag: '滞销', title: h.title, src: h.src,
      cells: (h.cells || []).filter(c => !/门槛/.test(String(c.label))).map((c, i) => ({ l: c.label, n: c.v, cls: i === 0 ? 'am' : '' })),
      act: hasCalc ? 'calc' : 'prio', label: h.btn || '看测算', calc: k || null, spec: h.spec || '' };
    // N22 三段式：问题里已说了天数，数格去掉重复的「超门槛」，只留在库／占库存资金／每天占用；缺哪个不编
    if (k && num(k.costFen)) {
      card.cells = [{ l: '在库（吨）', n: String(k.tons) }, { l: '占库存资金（万元）', n: (k.costFen / 1000000).toFixed(3) }];
      if (num(k.dayFen)) card.cells.push({ l: '每天占用（元）', n: yuan2(k.dayFen) });
    }
    card.opts = [{ t: '看卖还是压', a: hasCalc ? 'calc' : 'prio' }, { t: '看这个规格的出库', a: 'flow' }];
    out.push(card);
  }
  if (rk && rk.sp && rk.sp.strip && rk.sp.strip[0]) {
    const s = rk.sp.strip[0];
    out.push({ id: 'spread', kind: 'spread', tag: '价差', title: s.title, cells: s.cells || [], src: s.label || '', act: 'spread', label: s.act || '看测算' });
  }
  if (ai && ai.line) {   // 不可用时照出卡，卡内就是原有那句「数据不全，暂不研判」，没有按钮
    const p3 = ai.can ? parse3(ai.full) : null;
    const est = !ai.can && m.v && Array.isArray(m.v.stuck) ? m.v.stuck.filter(x => x && x.k === 'est')[0] : null;
    if (est) {   // 数据不全：写缺什么，只有一颗「去补实际价」
      // 缺价入库单张数＝周报 ESTIMATE_NOT_SETTLED 的 ref.total（页里 stuck[].n）；没有这个数（旧封存无 ref）就保持原样只写吨数，不编
      const nDoc = Number(est.n) > 0 ? Math.floor(Number(est.n)) : 0;
      out.push({ id: 'ai', kind: 'ai', tone: 'wait', tag: '待补', title: nDoc ? '缺 ' + nDoc + ' 张入库单的实际价，暂不判断' : '缺 ' + est.v + ' 吨入库的实际价，暂不判断',
        cells: nDoc ? [{ l: '缺价入库单（张）', n: String(nDoc), u: '' }, { l: '涉及（吨）', n: est.v, u: '' }] : [{ l: '涉及（吨）', n: est.v, u: '' }], src: '入库单、价格库', act: '', label: '', opts: est.tap ? [{ t: '去补实际价', a: 'est' }] : [] });
    } else if (p3) {
      const bc = basisCells(p3.b);   // 依据拆得出就是 ≤3 个数格＋出处一行；拆不出才退回一句话
      out.push({ id: 'ai', kind: 'ai', tag: '研判', title: p3.q + (ai.stale ? '（非今日）' : ''), sub: p3.b, tri: !!bc, cells: bc || [], src: '周报结论、出库单', act: 'ai', label: '看研判',
        opts: p3.n.length ? p3.n.map(x => ({ t: x.length > 14 ? x.slice(0, 14) + '…' : x, a: 'ask', q: x })) : [{ t: '看研判', a: 'ai' }] });
    } else {
      out.push({ id: 'ai', kind: 'ai', tag: '研判', title: ai.line + (ai.can && ai.stale ? '（非今日）' : ''), cells: [], src: '', act: ai.can ? 'ai' : '', label: ai.can ? '看研判' : '',
        opts: ai.can ? [{ t: '看研判', a: 'ai' }, { t: '问 AI 为什么', a: 'ask', q: '把这期研判里的结论逐条说清楚，每条配上数' }] : [] });
    }
  }
  // N22 亏损单卡：所选期间最亏的一单（N21 逐单清单第一行）；不标推荐，拍板留给领导
  if (m.lossAll && m.lossAll.rows && m.lossAll.rows[0]) {
    const r = m.lossAll.rows[0], amt = stripSign(r.sum);
    out.push({ id: 'lossord', kind: 'loss', tag: '亏损', title: (r.cust ? r.cust + ' 的 ' : '') + r.code + ' 亏 ' + amt + ' 元',
      cells: [{ l: '出库（吨）', n: r.tons }, { l: '每吨（元）', n: r.per, cls: 'dn' }, { l: '合计（元）', n: r.sum, cls: 'dn' }],
      src: '出库单、先进先出成本', act: '', label: '',
      opts: [{ t: '去待确认', a: 'lossp' }, { t: '问 AI 为什么亏', a: 'ask', q: (r.cust ? r.cust + ' 的 ' : '') + r.code + ' 这单为什么亏，亏在价格还是成本' }] });
  }
  if (rk && rk.nRows && rk.rows && rk.rows[0]) {
    const r = rk.rows[0];
    out.push({ id: 'loss', kind: 'loss', tag: '亏损', title: r.spec,
      cells: [{ l: '在库 吨', n: r.tons }, { l: '库龄档', n: r.band }, { l: '浮亏 元', n: r.floatYuan, cls: 'dn' }],
      src: rk.asOf || '', act: 'rows', label: '看规格' });
  }
  if (rk && rk.nItems && rk.items) {
    rk.items.forEach(x => {
      out.push({ id: 'it' + x.k, kind: 'item', tag: '盈亏', title: x.title, sub: x.sub, how: x.how,
        cells: (x.cells || []).map(c => ({ l: c.k, n: c.v, cls: c.c || '' })), src: x.source || '',
        act: x.cells ? 'ask' : '', label: '看测算' });
    });
  }
  if (rt && rt.secs) {
    rt.secs.forEach(s => {
      const a = s.alert;
      if (!a) return;
      out.push({ id: 'rt' + s.id, kind: 'alert', tag: s.title, title: a.title,
        cells: (a.cells || []).map(c => ({ l: c.k, n: c.v, cls: c.hot ? 'hot' : '', tag: c.tag })), src: a.source || '',
        act: a.action ? 'ask' : '', label: a.action || '' });
    });
  }
  // 问1194：恰好 3 格且标签都不长，排成一行（G24／G29／两账打架）；标签宽按汉字 1、半角 0.5 估，超 9 的（如 G22「低于平均成交价（元/吨）」）仍两行
  const lw = t => String(t || '').split('').reduce((a, ch) => a + (ch.charCodeAt(0) > 255 ? 1 : 0.5), 0);
  out.forEach(c => { c.c3 = !!(c.cells && c.cells.length === 3 && c.cells.every(x => lw(x.l) <= 9)); });
  // 问136：标题里「数＋单位」不拆行（避免「吨」单独甩到第二行），数据不变，另给分段 titleSegs 供页面渲染
  out.forEach(c => { if (typeof c.title === 'string') c.titleSegs = c.title.split(/(\d[\d,.]*\s?(?:元\/吨|万元|吨|元|%))/).filter(t => t !== '').map(t => ({ t, nw: /^\d[\d,.]*\s?(?:元\/吨|万元|吨|元|%)$/.test(t) })); });
  return out;
}
module.exports = { build: build, calcCells: calcCells, basisCells: basisCells };
