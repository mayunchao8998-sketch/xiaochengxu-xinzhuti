'use strict';
// 2026-10-31 问088补 L094：出处锁定单据版本（纯函数，不碰库、不碰模型）。
//  回答里每条出处单据带「引用版本 v」；单据后来重传／更正（单据自带的版本记录递增），重读时 latest 大于 v，前端出「单据已更正为 vN」。
//  版本号取单据自身的 docVer／ver 字段，没有该字段的单据一律 v1。给前端的 vers 最多 3 条，形状见 miniprogram/pages/aiask/x088b_ver.js。
const MAX = 3;
function verOf(doc) {
  const v = Math.floor(Number(doc && (doc.docVer || doc.ver)) || 1);
  return v > 1 ? v : 1;
}
// 单据索引：按 _id 和单号都能找
function indexOf(docs) {
  const m = new Map();
  (Array.isArray(docs) ? docs : []).forEach(d => { if (!d) return; if (d._id) m.set('id:' + String(d._id), d); if (d.code) m.set('code:' + String(d.code), d); });
  return m;
}
// 从 csrc（srcmeta.decorate 之后的出处）生成 vers；只认销售单／出入库单这类真有单据的，提货计划没有版本
function versOf(csrc, docs) {
  const ix = indexOf(docs), seen = new Set(), out = [];
  Object.keys(csrc || {}).forEach(k => (csrc[k] || []).forEach(s => {
    if (!s || !s.code || s.kind === 'plan' || seen.has(s.code) || out.length >= MAX) return;
    const d = ix.get('id:' + String(s.id)) || ix.get('code:' + String(s.code));
    if (!d) return;
    seen.add(s.code);
    const v = verOf(d);
    out.push({ code: String(s.code), v, latest: v, tag: 'v' + v });
  }));
  return out;
}
// 旧回答重读：按单据当前版本刷新 latest，引用版本 v 不动（旧回答的出处不会被后改悄悄改掉）
function refresh(vers, docs) {
  const ix = indexOf(docs);
  return (Array.isArray(vers) ? vers : []).map(x => {
    const d = x && ix.get('code:' + String(x.code));
    const v = Math.floor(Number(x && x.v) || 1);
    return Object.assign({}, x, { v, latest: Math.max(v, d ? verOf(d) : Number(x && x.latest) || v) });
  });
}
module.exports = { verOf, indexOf, versOf, refresh, MAX };
