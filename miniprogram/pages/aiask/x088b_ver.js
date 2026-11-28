'use strict';
// 2026-10-25 问088补 L94：出处锁定单据版本（服务端给 data.vers，没有就一切照旧）
function norm(vers) {
  return (Array.isArray(vers) ? vers : []).filter(x => x && /^[A-Za-z0-9-]{3,24}$/.test(String(x.code || '')) && Number(x.v) >= 1)
    .slice(0, 3).map(x => ({ code: String(x.code), v: Math.floor(Number(x.v)), latest: Math.max(Math.floor(Number(x.v)), Math.floor(Number(x.latest) || Number(x.v))),
      kind: x.kind === 'plan' ? 'plan' : 'order', tag: String(x.tag || '').slice(0, 8), party: String(x.party || '').slice(0, 16),
      cells: (Array.isArray(x.cells) ? x.cells : []).slice(0, 4).map(c => ({ k: String(c && c.k || '').slice(0, 16), v: String(c && c.v || '') })) }));
}
const chip = x => '出处 ' + x.code;   // 问799：胶囊不再带版本号
const stale = vs => (vs || []).filter(x => x.latest > x.v)[0] || null;
// 视图：胶囊文字、「单据已更正为 vN」条、半屏四格（引用版本、最新版本、两版待出）
function view(vers) {
  const vs = norm(vers); if (!vs.length) return null;
  const s = stale(vs);
  return { items: vs.map(x => ({ code: x.code, chip: chip(x), tag: x.tag, party: x.party, kind: x.kind, cells: x.cells, newer: x.latest > x.v, latest: x.latest })),
    stale: s ? { code: s.code, latest: s.latest, text: '单据已更正' } : null };
}
// 「按 v2 重答」请求
const reReq = (question, st) => (question && st ? { question: String(question), docVer: { code: st.code, v: st.latest } } : null);
module.exports = { norm, chip, view, reReq };
