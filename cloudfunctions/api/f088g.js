'use strict';
// 2026-10-19 问088 L419／L424／L409：往来摘要、跟进话术草稿、合同偏离项标注——纯规则（不读库）。
// 原则：数一律由程序从原文／订单现算，摘要里的数要回查原文一致才标「一致」；话术草稿不带进价、过自检；合同只标不改。
function r3(x) { return Math.round((Number(x) + (x >= 0 ? 1e-9 : -1e-9)) * 1000) / 1000; }
function r2(x) { return Math.round((Number(x) + (x >= 0 ? 1e-9 : -1e-9)) * 100) / 100; }
function t3(x) { return r3(x).toFixed(3); }
function money(x) { return r2(x).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
// 从一段原文里抽出所有数
function nums(text) { return (String(text || '').replace(/(\d),(?=\d{3})/g, '$1').match(/\d+(?:\.\d+)?/g) || []).map(Number); }

// ---------- L419 往来摘要 ----------
function priceOf(rows) {
  const r = (rows || []).filter(function (x) { return Number(x.salePrice || x.quotePrice || x.price || 0) > 0; })[0];
  return r ? Number(r.salePrice || r.quotePrice || r.price) : 0;
}
// 原文行：计划本身的提交记录，一句话写明规格、吨数、单价、提货日
function srcLine(p) {
  const rows = p.rows || [], spec = String((rows[0] && rows[0].spec) || ''), w = Number(p.totalWeight || 0), pr = priceOf(rows), d = String(p.planDate || '');
  const day = d ? Number(d.slice(8, 10)) : 0;
  return spec + ' 要 ' + t3(w) + ' 吨' + (pr ? '，' + money(pr) + ' 元一吨' : '') + (day ? '，' + day + ' 号提。' : '。');
}
function stamp(t) { const d = t ? new Date(t) : null; if (!d || isNaN(d)) return ''; const b = new Date(d.getTime() + 8 * 3600000); const z = function (n) { return (n < 10 ? '0' : '') + n; }; return z(b.getUTCMonth() + 1) + '-' + z(b.getUTCDate()) + ' ' + z(b.getUTCHours()) + ':' + z(b.getUTCMinutes()); }
// 回查：摘要里的数在原文里找得到，且数值一致
function verify(kind, value, text) {
  const ns = nums(text); const v = Number(value);
  if (kind === 'qty') return ns.some(function (n) { return Math.abs(n - v) < 0.0005; });
  if (kind === 'price') return ns.some(function (n) { return Math.abs(n - v) < 0.005; });
  if (kind === 'date') return ns.some(function (n) { return n === v; });
  return false;
}
function digest(p) {
  const w = Number(p.totalWeight || 0), pr = priceOf(p.rows), pd = String(p.planDate || ''), day = pd ? Number(pd.slice(8, 10)) : 0;
  const text = srcLine(p), src = { no: String(p.schemeCode || ''), time: stamp(p.createTime || p.submitTime), who: String(p.customerName || ''), text: text };
  const facts = [];
  facts.push({ key: 'qty', label: '数量（吨）', value: t3(w), raw: w, src: src, ok: verify('qty', w, text) });
  if (pr) facts.push({ key: 'price', label: '单价（元/吨）', value: money(pr), raw: pr, src: src, ok: verify('price', pr, text) });
  if (day) facts.push({ key: 'date', label: '提货日期', value: pd.slice(5, 7) + '-' + pd.slice(8, 10), raw: day, src: src, ok: verify('date', day, text) });
  const todo = [];
  const st = String(p.status || '');
  if (st === 'pending_approval' || st === 'to_review') todo.push({ who: '领导', act: '审批' });
  if (st === 'approved' || st === 'keeper_export') { todo.push({ who: '财务', act: '确认回款' }); todo.push({ who: '库管', act: '排车' }); }
  return { facts: facts, todo: todo, allOk: facts.every(function (f) { return f.ok; }) };
}

// ---------- L424 跟进话术草稿 ----------
const COST_WORDS = /进价|采购价|成本|毛利|指导价|价差/;
function followFacts(orders, now) {
  const cut = new Date(now.getTime() - 92 * 86400000).toISOString().slice(0, 10);
  const rows = (orders || []).filter(function (o) { return o && o.voided !== true && (o.mode === 'out' || o.mode === 'direct'); })
    .sort(function (a, b) { return a.date < b.date ? 1 : a.date > b.date ? -1 : 0; });
  if (!rows.length) return null;
  const by = {}; let t3m = 0, n3m = 0;
  rows.forEach(function (o) {
    const recent = String(o.date || '') >= cut; if (recent) n3m++;
    (o.items || []).forEach(function (i) { const x = Number(i.weight) || 0; if (!(x > 0)) return; if (recent) t3m += x; const k = String(i.spec || '').trim(); by[k] = (by[k] || 0) + x; });
  });
  const specs = Object.keys(by).sort(function (a, b) { return by[b] - by[a] || (a < b ? -1 : 1); });
  const last = rows[0], li = (last.items || []).filter(function (i) { return Number(i.weight) > 0; });
  const li0 = li.filter(function (i) { return String(i.spec || '').trim() === specs[0]; })[0] || li[0] || {};
  const qty = li.filter(function (i) { return String(i.spec || '').trim() === String(li0.spec || '').trim(); }).reduce(function (s, i) { return s + Number(i.weight || 0); }, 0);
  return { spec: specs[0] || String(li0.spec || ''), lastSpec: String(li0.spec || '').trim(), price: Number(li0.salePrice) || 0, date: String(last.date || ''), qty: r3(qty), tons3m: r3(t3m), n3m: n3m };
}
function followDraft(party, f, variant) {
  const m = Number(f.date.slice(5, 7)), d = Number(f.date.slice(8, 10)), v = (Number(variant) || 0) % 2;
  const head = party + '您好，';
  const body = v === 0
    ? '您上次 ' + m + ' 月 ' + d + ' 日拿的' + f.lastSpec + '，按 ' + money(f.price) + ' 元/吨拿了 ' + t3(f.qty) + ' 吨。这周有货到，需要的话我帮您排。'
    : '想问问您' + f.lastSpec + ' 近期还要不要，上次 ' + m + ' 月 ' + d + ' 日是 ' + t3(f.qty) + ' 吨，' + money(f.price) + ' 元/吨。要的话我先帮您留着。';
  return head + body;
}
// 自检：不带进价类字眼；文中每个数都能在事实里找到（月、日、价、吨）
function selfCheck(text, f) {
  if (COST_WORDS.test(text)) return false;
  const ok = [Number(f.date.slice(5, 7)), Number(f.date.slice(8, 10)), r2(f.price), r3(f.qty)];
  const cleaned = String(text);
  // 规格里的数（如「三级螺纹 25」）不算话术里的数，先把规格从原文里挖掉
  const bare = cleaned.split(f.lastSpec).join('');
  return nums(bare).every(function (n) { return ok.some(function (o) { return Math.abs(o - n) < 0.0005; }); });
}
function follow(party, orders, now, variant) {
  const f = followFacts(orders, now); if (!f) return null;
  const text = followDraft(party, f, variant);
  return { text: text, checked: selfCheck(text, f), variant: (Number(variant) || 0) % 2,
    cells: { spec: f.spec, lastSpec: f.lastSpec, price: money(f.price), date: f.date.slice(5, 7) + '-' + f.date.slice(8, 10), qty: t3(f.qty) },
    head: { tons3m: t3(f.tons3m), n3m: f.n3m, date: f.date.slice(5, 7) + '-' + f.date.slice(8, 10), spec: f.spec, price: money(f.price), qty: t3(f.qty) } };
}

// ---------- 2026-10-25 问088补 L401 计划详情「客户话术 AI 起草」：先检索（历史沟通、历史成交），再出草稿 ----------
// 草稿只在站内复制，不外发；不带进价类字眼；文中每个数（月、日、吨、在库可用）都回查事实，对不上就不给复制。
// plans：这位客户在权限范围内的全部计划；orders：权限范围内的出库／直发单；availMilli：该规格在库可用（结存减占用，千分之一吨，未来单不算在库）
function talkFacts(p, plans, orders, availMilli) {
  const row = ((p && p.rows) || []).filter(function (r) { return Number(r.weight) > 0 && String(r.spec || '').trim(); })[0];
  if (!row) return null;
  const pd = String((p && p.planDate) || ''); if (!/^\d{4}-\d\d-\d\d$/.test(pd)) return null;
  const deals = (orders || []).filter(function (o) { return o && o.voided !== true && (o.mode === 'out' || o.mode === 'direct'); });
  let tons = 0; deals.forEach(function (o) { (o.items || []).forEach(function (i) { tons += Number(i.weight) || 0; }); });
  const avail = availMilli === null || availMilli === undefined || !isFinite(availMilli) ? null : Math.max(0, Number(availMilli)) / 1000;
  return { spec: String(row.spec).trim(), w: r3(row.weight), date: pd, ship: p.delivery === 'ship', avail: avail === null ? null : r3(avail),
    nChat: (plans || []).length, nDeal: deals.length, tons: r3(tons) };
}
function talkDraft(party, f, variant) {
  const m = Number(f.date.slice(5, 7)), d = Number(f.date.slice(8, 10)), v = (Number(variant) || 0) % 2, way = f.ship ? '送货' : '自提';
  const stock = f.avail === null ? '' : (f.avail >= f.w ? '在库可用 ' + t3(f.avail) + ' 吨，' : '目前在库可用 ' + t3(f.avail) + ' 吨，到货后第一时间告诉您，');
  return v === 0
    ? party + '您好，' + f.spec + ' 这批 ' + t3(f.w) + ' 吨 ' + m + ' 月 ' + d + ' 日可以提货，' + stock + '按' + way + '安排。'
    : party + '您好，您要的' + f.spec + ' ' + t3(f.w) + ' 吨，' + m + ' 月 ' + d + ' 日安排提货，' + stock + '提货方式按' + way + '。';
}
function talkCheck(text, f) {
  if (COST_WORDS.test(text)) return false;
  const ok = [Number(f.date.slice(5, 7)), Number(f.date.slice(8, 10)), r3(f.w)];
  if (f.avail !== null) ok.push(r3(f.avail));
  const bare = String(text).split(f.party || '\u0000').join('').split(f.spec).join('');   // 客户名、规格里的数不算话术里的数
  return nums(bare).every(function (n) { return ok.some(function (o) { return Math.abs(o - n) < 0.0005; }); });
}
function talk(party, p, plans, orders, availMilli, variant) {
  const f = talkFacts(p, plans, orders, availMilli); if (!f) return null;
  f.party = party;
  const text = talkDraft(party, f, variant);
  return { text: text, checked: talkCheck(text, f), variant: (Number(variant) || 0) % 2, spec: f.spec,
    found: ['历史沟通', '历史成交'],
    cells: { chat: String(f.nChat), deal: String(f.nDeal), tons: t3(f.tons) } };
}

// ---------- L409 合同偏离项 ----------
const TPL = [
  { key: 'pay', title: '付款条款', tpl: '先款后货', test: function (s) { return /先款后货|先款/.test(s); } },
  { key: 'penalty', title: '违约责任', tpl: '逾期按日计违约金', test: function (s) { return /违约金/.test(s) && /日|天/.test(s); } },
  { key: 'accept', title: '验收期限', tpl: '到货 3 日内书面异议', test: function (s) { return /3\s*日|三日|3\s*天/.test(s) && /书面/.test(s); } }
];
function contractCheck(c) {
  if (!c || !c.name) return null;
  const cl = c.clauses;
  if (!cl || typeof cl !== 'object') return { name: String(c.name), state: 'pending', dev: null, same: null, rows: [] };
  const rows = TPL.map(function (t) {
    const got = String(cl[t.key] || '').trim();
    return { key: t.key, title: t.title, tpl: t.tpl, got: got || '未约定', dev: !got || !t.test(got) };
  });
  const dev = rows.filter(function (r) { return r.dev; }).length;
  // 一致项：模板三条之外，合同里其余已核对条款数（clauses.others 为数组）；这里只数已读到的
  const others = Array.isArray(cl.others) ? cl.others.length : 0;
  return { name: String(c.name), state: 'done', dev: dev, same: rows.length - dev + others, rows: rows };
}
module.exports = { talk, talkFacts, talkDraft, talkCheck, digest, verify, srcLine, follow, followFacts, selfCheck, followDraft, contractCheck, TPL, COST_WORDS, t3, money };
