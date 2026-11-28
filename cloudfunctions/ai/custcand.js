// 2026-10-16 J04：问到的客户查不到时，给 3 个相近的客户名做候选（点一下按这个名字重新查）。
// 名单只来自调用人自己看得到的单据（业务经理＝自己名下、分公司领导＝本单位），所以候选不会带出别人的客户。
const CN = require('./custname.js');

// 带 party 参数的意图：包含式匹配的（出库、销售、毛利）和整名相等的（档案、欠款、未开票）
const CONTAINS = { outbound: 1, sales: 1, margin: 1, custOverview: 1 };
const EXACT = { customer: 1, receivables: 1, unbilled: 1 };
const GENERIC = /(有限责任公司|股份有限公司|有限公司|集团|公司|分公司|客户)/g;

function core_(s) { return String(s || '').replace(GENERIC, '').replace(/[\s　（）()·]/g, ''); }

// 相似度：输入里的字有多少出现在候选名里（召回）；并列看候选名的精确度，再按名字排，结果稳定
function rank(party, names) {
  const q = core_(party);
  if (!q) return [];
  const qs = Array.from(new Set(q.split('')));
  const out = [];
  names.forEach(function (n) {
    const c = core_(n);
    if (!c) return;
    const hit = qs.filter(function (ch) { return c.indexOf(ch) >= 0; }).length;
    const recall = hit / qs.length;
    if (recall < 1 / 3) return;
    const cs = Array.from(new Set(c.split('')));
    out.push({ name: n, recall: recall, prec: hit / cs.length });
  });
  out.sort(function (a, b) { return b.recall - a.recall || b.prec - a.prec || (a.name < b.name ? -1 : 1); });
  return out.map(function (x) { return x.name; });
}

// 在已按人隔开的单据里找：找到了返回 null（走原来的查询）；没找到返回候选（可能为空数组＝没有相近的，走原来的回答）
function candidates(intent, party, orders) {
  if (!CONTAINS[intent] && !EXACT[intent]) return null;
  party = String(party || '').trim();
  if (!party) return null;
  const names = [];
  (orders || []).forEach(function (o) {
    if (!o || o.voided || (o.mode !== 'out' && o.mode !== 'direct')) return;
    const n = CN.custOf(o);
    if (!n || n.indexOf('｜') >= 0 || n.indexOf('|') >= 0) return;
    if (names.indexOf(n) < 0) names.push(n);
  });
  const hit = names.some(function (n) { return CONTAINS[intent] ? n.indexOf(party) >= 0 : n === party; });
  if (hit) return null;
  return rank(party, names).slice(0, 3);
}

function notFoundText(party) { return '没找到「' + String(party).trim() + '」，你是不是指：'; }

// 问168：候选改成统一选项（kind:'ask'）：每个候选一行，点后按这个名字重问；末行「其他，自己写」只回填输入条。待 pickstore.issue 签发
function toPick(party, cands, srcQ) {
  const a = (Array.isArray(cands) ? cands : []).map(String).filter(Boolean).slice(0, 3);
  if (!a.length) return null;
  const q = String(srcQ || '').trim();
  return { kind: 'ask', header: '客户', src: q, lead: notFoundText(party), opts: a.map((n, i) => ({ t: n, send: n, act: 'send', tone: i === 0 ? 'rec' : undefined }))
    .concat([{ t: '其他，自己写', send: q, act: 'fill', tone: 'mute' }]) };
}

module.exports = { candidates, rank, notFoundText, toPick, CONTAINS, EXACT };
