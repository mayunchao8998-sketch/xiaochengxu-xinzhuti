// J09 长任务断点：周报研判分五步（取数、核对、研判、成文、交付），每做完一步就在服务端记一笔；
// 中途退出、断网、超时，再进问 AI 页顶部有「接着做」，做完后消失，并作为一条已完成事项进任务中心（api qTaskIndex 读 aijobs）。
// 只给公司领导和运维（周报研判本就只有这两类）；无痕提问不记；记录失败不拖累回答。
'use strict';
const cloud = require('wx-server-sdk');
const STEPS = ['取数', '核对', '研判', '成文', '交付'];
const COL = 'aijobs';
const KEEP_MS = 3 * 86400000;   // 超过三天的未完成断点不再提示
const ROLES = ['boss', 'admin'];
const OUT_MAX = 2000;
const clip = (t, n) => String(t === undefined ? '' : t).slice(0, n);
// 2026-10-19 问088 L160：大块中间产物走云存储，只传引用；put 可被演练替换
let _store = { put: async (path, text) => { const r = await cloud.uploadFile({ cloudPath: path, fileContent: Buffer.from(String(text), 'utf8') }); return r && r.fileID; } };
function _setStore(o) { _store = o; }
// L158：失败办法（步骤＋办法名＋原因），同步骤同办法只留一条，总数封顶 20
function addFail(doc, step, method, why) {
  doc.fails = doc.fails || [];
  if (doc.fails.some(f => f.step === step && f.method === method)) return;
  doc.fails.push({ step: step, method: clip(method, 40), why: clip(why, 80), at: Date.now() });
  if (doc.fails.length > 20) doc.fails = doc.fails.slice(-20);
}
function planOf(doc) {
  const next = Math.min(doc.done + 1, STEPS.length);
  return { read: ['读断点', '读清单', '续做'],
    checkpoint: { done: doc.done, state: doc.state, updatedAt: doc.updatedAt },
    checklist: STEPS.map((n, k) => ({ n: n, s: k < doc.done ? 'done' : k === doc.done ? 'doing' : 'todo' })),
    next: next, outs: Object.keys(doc.outs || {}).map(k => ({ step: Number(k), ref: doc.outs[k].ref || null, small: doc.outs[k].ref ? undefined : doc.outs[k].small, len: doc.outs[k].len })),
    fails: (doc.fails || []).map(f => ({ step: f.step, method: f.method, why: f.why })) };
}
const db = () => cloud.database();
const idOf = me => String(me._openid) + '_weekly';
const fresh = (me, ask) => ({ ownerOpenid: me._openid, kind: 'weekly', title: '周报研判', steps: STEPS.length, done: 0, state: 'running', ask: ask || null, createdAt: Date.now(), updatedAt: Date.now() });
const ok = me => !!me && !!me._openid && ROLES.indexOf(me.role) >= 0;
// 开始一次（或接着上次）：返回 { cp(i), finish() }；i＝刚做完的第几步（1～4）。没权限／无痕／没身份＝空操作
function track(me, ask, opt) {
  const noop = { cp: async () => {}, finish: async () => {} };
  if (!ok(me) || (opt && opt.incognito)) return noop;
  const C = () => db().collection(COL), id = idOf(me);
  let doc = null, ready = null;
  const save = async patch => { try { doc.updatedAt = Date.now(); await C().doc(id).update({ data: Object.assign({ updatedAt: doc.updatedAt }, patch) }); } catch (e) { /* 记不上不拖累回答 */ } };
  const init = async () => {
    try {
      const g = await C().doc(id).get().catch(() => null);
      const old = g && g.data;
      doc = old && old.state === 'running' && Date.now() - old.updatedAt < KEEP_MS && opt && opt.resume ? old : Object.assign(fresh(me, ask), { _id: id });
      if (!(old && doc === old)) await C().doc(id).set({ data: doc });
    } catch (e) { doc = null; }
  };
  const go = () => ready || (ready = init());
  return {
    // 2026-10-19 问088 L126／L144／L145／L160：cp(i, o) 可带 o.out（这步的小结果，≤2000 字，续做直接复用不重算）、
    //  o.check（返回 true／{ok:true} 才标完成，没过记一笔失败不推进＝一次只做一件、做完核对）、o.big（大块内容写云存储只存引用，下一步拿引用不拿原文）
    cp: async (i, o) => {
      await go(); if (!doc || doc.state === 'done') return;
      o = o || {};
      if (i <= doc.done && o.out === undefined && o.big === undefined) return;
      if (typeof o.check === 'function') {
        let pass = false, why = '';
        try { const r = await o.check(); pass = r === true || !!(r && r.ok === true); why = (r && r.why) || ''; } catch (e) { why = String((e && e.message) || '核对出错').slice(0, 80); }
        if (!pass) { addFail(doc, i, o.method || '核对', why || '核对未过'); await save({ fails: doc.fails }); return false; }
      }
      doc.outs = doc.outs || {};
      if (o.out !== undefined) doc.outs[i] = { small: clip(JSON.stringify(o.out), OUT_MAX) };
      if (o.big !== undefined) {
        const text = typeof o.big === 'string' ? o.big : JSON.stringify(o.big);
        let ref = null; try { ref = await _store.put('aijobs/' + me._openid + '/' + i + '_' + Date.now() + '.json', text); } catch (e) { ref = null; }
        doc.outs[i] = ref ? { ref: ref, len: text.length } : { small: clip(text, OUT_MAX), len: text.length };   // 存不上就留截短的小结果，不拖累回答
      }
      const patch = { outs: doc.outs };
      if (i > doc.done) { doc.done = i; patch.done = i; }
      await save(patch);
      return true;
    },
    // L158：这一步用某办法失败了，记下来；续做时 tried(i) 取回，不再试同一办法
    fail: async (i, method, why) => { await go(); if (!doc || doc.state === 'done') return; addFail(doc, i, method, why); await save({ fails: doc.fails }); },
    tried: async i => { await go(); return doc ? (doc.fails || []).filter(f => f.step === i).map(f => f.method) : []; },
    // L157：长任务开头固定三步——①读断点 ②读清单 ③从第几步续做；还带上已存的每步产出（引用）和失败办法
    plan: async () => { await go(); return doc ? planOf(doc) : null; },
    finish: async () => { if (!ready) return; await go(); if (!doc) return; try { doc.state = 'done'; doc.done = STEPS.length; doc.updatedAt = Date.now(); await C().doc(id).update({ data: { state: 'done', done: STEPS.length, updatedAt: doc.updatedAt, doneAt: doc.updatedAt } }); } catch (e) { /* 同上 */ } }
  };
}
// 本人当前未做完的断点（没有、过期、已完成都回 null）
async function get(me) {
  if (!ok(me)) return null;
  try {
    const g = await db().collection(COL).doc(idOf(me)).get().catch(() => null), d = g && g.data;
    if (!d || d.state !== 'running' || Date.now() - d.updatedAt >= KEEP_MS || d.ownerOpenid !== me._openid) return null;
    return { title: d.title, step: Math.min(d.done + 1, STEPS.length), steps: STEPS.map((n, k) => ({ n: n, s: k < d.done ? 'done' : k === d.done ? 'doing' : 'todo' })), ask: d.ask || null };
  } catch (e) { return null; }
}
// 重新开始＝把断点作废（下一次提问从头记）
async function drop(me) {
  if (!ok(me)) return false;
  try { const g = await db().collection(COL).doc(idOf(me)).get().catch(() => null); if (g && g.data && g.data.state === 'running') await db().collection(COL).doc(idOf(me)).remove(); return true; } catch (e) { return false; }
}
module.exports = { _setStore: _setStore, planOf: planOf, track: track, get: get, drop: drop, STEPS: STEPS, COL: COL };
