// 2026-10-19 问088 L361／L360／L364：带回问 AI（今天先办勾选）、让 AI 看看（失败条带详情，不含密钥）、发消息后恢复提醒
// 纯函数＋对页面实例的薄操作，index.* 里只挂最小钩子。
const CODE_RE = /^[A-Za-z]{1,6}-[A-Za-z0-9-]{2,24}$/;
const KEY = 'x088_carry';

// 一张待办卡里能勾选的单：只收形如 JH-1012-05 的单号（req:／user: 之类内部引用不收），最多 8 条
function rowsOf(src) {
  const out = [], seen = {};
  ((src && src.items) || []).forEach(function (it) {
    const c = String((it && it.code) || '');
    if (!CODE_RE.test(c) || seen[c] || out.length >= 8) return;
    seen[c] = 1; out.push({ code: c, party: String((it && it.party) || '') });
  });
  return out;
}
function decorate(tv) {
  if (!tv || !Array.isArray(tv.cards)) return tv;
  const ps = [];
  tv.cards.forEach(function (c) { c.rows = rowsOf(c.src); ((c.src && c.src.items) || []).forEach(function (it) { const n = String((it && it.party) || '').trim(); if (n && n.length <= 20 && ps.indexOf(n) < 0 && ps.length < 20) ps.push(n); }); });
  if (ps.length) { try { wx.setStorageSync('x088_parties', ps); } catch (e) {} }   // L346「归到客户」的候选：今天先办里见过的客户
  return tv;
}
// 勾选：再点一次取消；序号按勾选先后重排
function toggle(sel, code) {
  const a = (sel || []).slice(), i = a.indexOf(code);
  if (i >= 0) a.splice(i, 1); else if (CODE_RE.test(String(code || ''))) a.push(code);
  return a;
}
function noMap(sel) { const m = {}; (sel || []).forEach(function (c, i) { m[c] = i + 1; }); return m; }
function pick(page, e) {
  const code = String(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.c || '');
  page._sel = toggle(page._sel, code);
  page.setData({ selNo: noMap(page._sel), selN: page._sel.length });
}
// 带回问 AI：切到问 AI 段，输入栏填上按勾选顺序排的单号，不自动发送
function carry(page) {
  const sel = page._sel || [];
  if (!sel.length) return;
  page._sel = [];
  page.setData({ seg: 'ask', input: sel.join('、'), selNo: {}, selN: 0 });
}

// 详情里不许出现密钥：长串字母数字、key／token／secret／密码／Bearer 之后的内容一律抹掉
function scrub(s) {
  return String(s === undefined || s === null ? '' : s)
    .replace(/(bearer|authorization)\s*[:=]?\s*\S+/ig, '$1 ***')
    .replace(/(key|token|secret|password|passwd|pwd|密钥|密码|令牌)\s*[:=：]\s*\S+/ig, '$1 ***')
    .replace(/[A-Za-z0-9_\-]{32,}/g, '***')
    .slice(0, 200);
}
// 失败条详情：只带页面名、失败原因（已抹）、几个数；对应预览里的数格
function detailOf(kind, o) {
  o = o || {};
  const lines = kind === 'import'
    ? [['文件', scrub(o.file)], ['失败行（行）', String(Number(o.rows) >= 0 ? Number(o.rows) : 0)], ['缺少列', scrub(o.missing)]]
    : [['计划', scrub(o.plan)], ['步骤', scrub(o.step)], ['错误', scrub(o.error)]];
  return { kind: kind, text: (kind === 'import' ? '导入失败，帮我看看原因' : '导出失败，帮我看看原因') + '：' + scrub(o.msg), cells: lines.map(function (x) { return { k: x[0], v: x[1] }; }) };
}
function stash(kind, o) { try { wx.setStorageSync(KEY, detailOf(kind, o)); } catch (e) {} }
function goAsk(kind, o) {
  stash(kind, o);
  try { require('../../utils/go.js').go('navigateTo', '/pages/aiask/index?carry=1', { what: '问 AI' }); } catch (e) {}
}
// 进页：取走暂存的失败详情，自动发出一条（用户气泡只显示标题句，数格卡摆在其后；取完即清）
function intake(page, options) {
  if (!options || String(options.carry) !== '1') return;
  let d = null;
  try { d = wx.getStorageSync(KEY); wx.removeStorageSync(KEY); } catch (e) {}
  if (!d || !d.text) return;
  const cells = (d.cells || []).slice(0, 6).map(function (c) { return { k: scrub(c.k).slice(0, 12), v: scrub(c.v).slice(0, 40) }; });
  const head = scrub(d.text), body = head + '\n' + cells.map(function (c) { return c.k + '：' + c.v; }).join('；');
  const title = d.kind === 'import' ? '导入报错详情' : '导出报错详情';
  page.setData({ seg: 'ask' });
  page._pre = { req: { question: body.slice(0, 400) }, q: head.split('：')[0], card: { who: 'ai', kind: 'carry', scope: '带入：错误详情', title: title, cells: cells, blocks: [] } };   // 复用 J08b 的「进页发一次」，发完即清
}
// 暂停提醒后，用户下一次发消息就恢复（只把 paused 改回 false）
function afterSend() {
  let f = 0;
  try { f = Number(wx.getStorageSync('x088_remindPaused')) || 0; } catch (e) {}
  if (!f) return;
  try { wx.setStorageSync('x088_remindPaused', 0); } catch (e) {}
  try { require('../../utils/api.js').call('setAiRemindPref', { resume: true }).catch(function () {}); } catch (e) {}
}
module.exports = { rowsOf, decorate, toggle, noMap, pick, carry, scrub, detailOf, goAsk, intake, afterSend, CODE_RE };
