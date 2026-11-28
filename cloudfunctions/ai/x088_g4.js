// 2026-10-19 问088 L346／L347／L371：会话星标与归类、用量明细（纯函数＋读写会话那一条，不碰回答路径）
const HIST = require('./history.js');
const TAG_KINDS = ['cust', 'spec'];
const clip = (s, n) => String(s === undefined || s === null ? '' : s).trim().slice(0, n);

// 星标：所有能进历史的岗位都可；归类标签：kind 只认 cust／spec，文本最多 20 字，空串＝取消归类。只改本人、本身份的那一条
async function mark(coll, me, e) {
  if (!me || !me._openid || !HIST.sidOk(e && e.sid)) return { ok: false };
  const r = await coll.where({ openid: me._openid, sid: e.sid }).limit(1).get();
  const x = ((r && r.data) || [])[0];
  if (!x || x.openid !== me._openid || x.scope !== HIST.scopeOf(me)) return { ok: false };
  const patch = {};
  if (e.star !== undefined) patch.star = !!e.star;
  if (e.tag !== undefined) {
    const t = e.tag || {};
    const txt = clip(t.text, 20);
    patch.tag = txt && TAG_KINDS.indexOf(t.kind) >= 0 ? { kind: t.kind, text: txt } : null;
  }
  if (!Object.keys(patch).length) return { ok: false };
  await coll.doc(x._id).update({ data: patch });
  return { ok: true };
}

// 用量明细：只数次数、成功次数、token，不含任何内容。页面归属按动作名归并（留痕里没有页面字段）
const PAGE_OF = {
  assistant: '问 AI 页', quickList: '问 AI 页', histList: '问 AI 页', histGet: '问 AI 页',
  qTodo: '今天先办', qMine: '今天先办', qPriority: '今天先办',
  readFile: '导入页', docShadow: '导入页', docConfirm: '导入页', upTicket: '导入页', plateCheck: '导入页',
  exportDo: '导出页', exportTable: '导出页'
};
const PAGE_ORDER = ['问 AI 页', '今天先办', '导入页', '导出页', '其他'];
function usageOf(logs, roleOf, roleName, roleOrder) {
  const mkRow = name => ({ name, calls: 0, ok: 0, tokens: 0 });
  const byRole = {}, byPage = {};
  (logs || []).forEach(l => {
    const rk = roleOf[String(l.openid || '')] || String(l.role || '') || 'other';
    const pg = PAGE_OF[l.action] || '其他';
    [[byRole, rk, roleName[rk] || '其他'], [byPage, pg, pg]].forEach(a => {
      const row = a[0][a[1]] || (a[0][a[1]] = mkRow(a[2]));
      row.calls++; if (l.ok) row.ok++; row.tokens += Number(l.tokens || 0);
    });
  });
  const fin = (m, order) => {
    const keys = order.filter(k => m[k]).concat(Object.keys(m).filter(k => order.indexOf(k) < 0));
    const rows = keys.map(k => m[k]);
    const tot = rows.reduce((s, r) => ({ name: '合计', calls: s.calls + r.calls, ok: s.ok + r.ok, tokens: s.tokens + r.tokens }), mkRow('合计'));
    return { rows: rows, total: tot };
  };
  return { byRole: fin(byRole, roleOrder || []), byPage: fin(byPage, PAGE_ORDER) };
}
module.exports = { mark, usageOf, PAGE_OF, PAGE_ORDER, TAG_KINDS };
