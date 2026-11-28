// -*- coding: utf-8 -*-
// 问1093-05：问AI 等待时的取数步骤，由服务端真实工具调用驱动（不再按问句关键词猜、不再定时推进）。
//   做法：前端发问带一个随机 rid；本轮每有一个工具真的跑完，服务端把「工具名＋结果行数＋已用毫秒」记进 ai_prog/lp_<rid>；
//   前端每秒用 aiProg 取一次，只读本人名下那一条。回答回来或失败，服务端删掉这条（只留几秒，集合常空）。
//   只记工具名、行数、用时，不记任何数据内容；被拒、未知、程序自己兜底查的（prog）不记（没有真的给用户查）。
const COLL = 'ai_prog';
const RID = /^[A-Za-z0-9]{8,32}$/;
const TOOL = /^[A-Za-z][A-Za-z0-9]{1,40}$/;
const id = rid => 'lp_' + rid;

function make(deps, openid, rid) {
  if (!deps || !deps.db || !RID.test(String(rid || '')) || !openid) return null;
  const t0 = Date.now(), steps = [];
  let chain = Promise.resolve(), created = false;
  const db = deps.db();
  const write = () => {
    const doc = { openid, steps: steps.slice(), at: Date.now(), done: false };
    return created
      ? db.collection(COLL).doc(id(rid)).update({ data: { steps: doc.steps, at: doc.at } })
      : db.collection(COLL).doc(id(rid)).set({ data: doc }).catch(async err => {
        if (!/NOT_EXIST|-502005/.test(String(err && (err.errMsg || err.message)) + String(err && err.errCode))) throw err;
        try { await db.createCollection(COLL); } catch (e2) { /* 已存在 */ }
        return db.collection(COLL).doc(id(rid)).set({ data: doc });
      }).then(r => { created = true; return r; });
  };
  return {
    // o：outs 里新落的一条；只认真查了的（有工具名、没被拒、不是程序兜底）
    step(o) {
      if (!o || typeof o !== 'object' || o.denied || o.prog || !TOOL.test(String(o.tool || ''))) return;
      const n = o.result && Array.isArray(o.result.table) ? o.result.table.length : 0;
      steps.push({ tool: o.tool, n, ms: Date.now() - t0 });
      chain = chain.then(write).catch(() => {});   // 写失败不影响回答
    },
    async finish() { try { await chain; await db.collection(COLL).doc(id(rid)).remove(); } catch (e) { /* 没建过或已删 */ } }
  };
}

// 前端取：只给本人名下那一条；别人的 rid、没有的一律回空步骤，不报错
async function read(deps, openid, rid) {
  if (!RID.test(String(rid || '')) || !openid) return { steps: [] };
  try {
    const r = await deps.db().collection(COLL).doc(id(rid)).get();
    const d = r && r.data;
    if (!d || d.openid !== openid) return { steps: [] };
    return { steps: (d.steps || []).slice(0, 12).map(x => ({ tool: String(x.tool), n: Number(x.n) || 0, ms: Number(x.ms) || 0 })) };
  } catch (e) { return { steps: [] }; }
}

module.exports = { COLL, RID, make, read };
