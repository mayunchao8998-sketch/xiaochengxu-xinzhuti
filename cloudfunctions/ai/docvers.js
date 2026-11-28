'use strict';
// 问205-47 L094：单据更正存新版本，回答引用锁定版本号
//   同一张单据（提货计划／销售单）内容变了就存一个新版本（v1、v2……），回答带 vers：引用的是回答当时的最新版本；
//   版本只存内容指纹、日期、吨数，不存单据全文；每张单据最多留最近 20 个版本
//   「按 v2 重答」：请求带 docVer { code, v }，形状对才认；按当前数据重新回答，回答里引用的版本就是最新版
const VOLATILE = /^(_id|_openid|openid|at|createdAt|updatedAt|doneAt|ts|rev|sync\w*|_.*|.*At|.*Time)$/;
const MAX_VERS = 20, MAX_ITEMS = 3;
const KIND_TAG = { plan: '提货计划', order: '销售单' };
const CODE_OK = /^[A-Za-z0-9-]{3,24}$/;
const stable = v => {
  if (v === null || v === undefined) return 'n';
  if (Array.isArray(v)) return '[' + v.map(stable).join(',') + ']';
  if (typeof v === 'object') return '{' + Object.keys(v).filter(k => !VOLATILE.test(k)).sort().map(k => k + ':' + stable(v[k])).join(',') + '}';
  return typeof v + ':' + String(v);
};
const hashOf = rec => require('crypto').createHash('sha1').update(stable(rec || {})).digest('hex').slice(0, 16);
const tonOf = rec => { const n = Number(rec && (rec.totalWeight !== undefined ? rec.totalWeight : rec.weight)); return isFinite(n) && n >= 0 ? n.toFixed(3) : ''; };
const keyOf = (kind, id) => 'DV_' + (kind === 'plan' ? 'plan' : 'order') + '_' + String(id || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 60);
// 记一张单：库里没有＝v1；指纹变了＝新版本；没变＝原版本。返回 { v, prev, cur:{ton}, prevTon }
async function touch(coll, kind, id, rec, now) {
  const key = keyOf(kind, id), h = hashOf(rec), ton = tonOf(rec);
  const r = await coll.doc(key).get().catch(() => null);
  const d = r && r.data;
  let vers = d && Array.isArray(d.vers) ? d.vers.slice() : [];
  const last = vers[vers.length - 1];
  if (!last) { vers = [{ v: 1, h: h, ton: ton, at: now }]; await coll.doc(key).set({ data: { kind: 'docver', docKind: kind, docId: String(id), vers: vers } }); return { v: 1, prevTon: '', ton: ton }; }
  if (last.h === h) return { v: last.v, prevTon: vers.length > 1 ? vers[vers.length - 2].ton : '', ton: ton };
  vers.push({ v: last.v + 1, h: h, ton: ton, at: now });
  if (vers.length > MAX_VERS) vers = vers.slice(vers.length - MAX_VERS);
  await coll.doc(key).set({ data: { kind: 'docver', docKind: kind, docId: String(id), vers: vers } });
  return { v: last.v + 1, prevTon: last.ton, prevV: last.v, ton: ton };
}
// items：[{ code, kind, id, party }]，recOf(kind,id)→单据记录（只给提问人看得见的，调用方负责范围）
async function build(coll, items, recOf, now) {
  const out = [], seen = {};
  for (const it of (Array.isArray(items) ? items : [])) {
    if (out.length >= MAX_ITEMS) break;
    if (!it || !CODE_OK.test(String(it.code || '')) || seen[it.code] || !KIND_TAG[it.kind]) continue;
    const rec = recOf(it.kind, it.id);
    if (!rec) continue;
    seen[it.code] = 1;
    let t;
    try { t = await touch(coll, it.kind, it.id, rec, now); } catch (e) { continue; }   // 读写不了就不挂，不影响回答
    const cells = [];
    if (t.v > 1 && t.prevTon && t.ton) { cells.push({ k: '待出 v' + (t.prevV || t.v - 1) + '（吨）', v: t.prevTon }); cells.push({ k: '待出 v' + t.v + '（吨）', v: t.ton }); }
    out.push({ code: String(it.code), v: t.v, latest: t.v, tag: KIND_TAG[it.kind], party: String(it.party || rec.party || '').slice(0, 16), cells: cells });
  }
  return out;
}
// 请求里的 docVer：{ code, v } 形状对才认，其余当没带
function docVerOf(x) {
  if (!x || typeof x !== 'object' || !CODE_OK.test(String(x.code || ''))) return null;
  const v = Number(x.v);
  return Number.isInteger(v) && v >= 1 && v <= 9999 ? { code: String(x.code), v: v } : null;
}
module.exports = { hashOf, keyOf, touch, build, docVerOf, MAX_VERS, MAX_ITEMS, KIND_TAG };
