// -*- coding: utf-8 -*-
// 问650 全过程留痕（ai_traces）：每次助手问答一行、_id＝同一次 ailogs 的 logId（一问一行，幂等）。
// 用途：攒微调料（问156/157）、问649 考卷从真实问题抽。**只写不读给人看**：没有任何面向用户的读口，只有运维离线导出（lab/aieval/trace_export.js）。
// 审核裁定（11-07）：①保留 365 天，dailyJob 清；②不跨账合料，导出按 book 分文件；③客户岗的行不导出、不进考卷；④用户在「历史」里删会话不删 ai_traces（删了仍留，见部署清单）。
// 开关 aiconfig.traceOn 默认关：关时一行都不写、不读、不更新。写 trace 限 1.5 秒，失败只 warn，不影响回答。
// 脱敏：写入时整行过 aimask.maskText（同 ailogs）；出云端必须再过 desens（导出脚本做）。
// 不存：openid 明文、姓名、_openid、calls[].prompt（太长且含守则）。人的稳定假名 uk＝sha256(盐＋openid) 前 12 位，盐是 aiconfig 里随机生成的一条，不是任何密钥。
'use strict';
const crypto = require('crypto');
const MASK = require('./aimask.js');

const COLLS = ['ai_traces'];
const COLL = COLLS[0];
const RETAIN_DAYS = 365;
const WRITE_MS = 1500;
const V = 1;
// 有 AI 入口的岗位才写（其余岗位压根到不了助手问答；这里再挡一道，白名单而不是黑名单）
const ROLES = ['boss', 'admin', 'keeper', 'sales', 'purchase', 'guest'];
const SHORT = { '集采分公司': '集采', '物资贸易总部': '本部' };   // 同 ledgerview.SHORT；自营账一律记「山晋」

const sha = (s, n) => crypto.createHash('sha256').update(String(s)).digest('hex').slice(0, n);
const maskDeep = v => {
  if (typeof v === 'string') return MASK.maskText(v);
  if (Array.isArray(v)) return v.map(maskDeep);
  if (v && typeof v === 'object' && !(v instanceof Date) && Object.getPrototypeOf(v) === Object.prototype) { const o = {}; Object.keys(v).forEach(k => { if (v[k] !== undefined) o[k] = maskDeep(v[k]); }); return o; }
  return v;
};
const clean = v => JSON.parse(JSON.stringify(v));   // 去掉 undefined（云库拒绝 undefined 字段）

// 哪一本账：客户＝guest；点名问集采／本部账的（lvUnit）或本人就在寄存单位的按该账；其余是自营账＝山晋
function bookOf(me, lvUnit, ledgerUnit) {
  if (me && me.role === 'guest') return 'guest';
  const u = String(lvUnit || ledgerUnit || '');
  if (SHORT[u]) return SHORT[u];
  return '山晋';
}
const roleOk = me => !!me && ROLES.indexOf(me.role) >= 0;
// 要不要写：纯函数，写之前先判（任何一条不满足＝一行都不写）
function shouldWrite(o) {
  const cfg = o && o.cfg, me = o && o.me, r = o && o.r;
  if (!cfg || cfg.traceOn !== true) return false;           // 默认关
  if (!o.assistant) return false;                           // 只有助手问答
  if (o.incog) return false;                                // 无痕（客户岗永远不会无痕，见 incogOn）：整行不写，不写空壳
  if (!roleOk(me) || !me._openid) return false;
  if (o.stepOnly) return false;                             // 只出步骤卡／歧义选项、没调模型的轮
  if (!r) return false;
  return true;
}
// 工具调用与取到的数：来自本轮实际生效的 outs
const lastSeg = s => String(s || '').split('/').pop().replace(/[^A-Za-z0-9_]/g, '').slice(0, 40);
function numsOf(t) {
  const o = {}; let n = 0;
  String(t || '').replace(/(-?\d[\d,]*(?:\.\d+)?)\s*(元\/吨|万元|吨|元|批|单|件)/g, (m, v, u) => { const x = Number(v.replace(/,/g, '')); if (Number.isFinite(x) && o[u] === undefined && n < 8) { o[u] = x; n++; } return m; });
  return o;
}
const argClip = a => (a ? JSON.parse(JSON.stringify(a, (k, v) => (typeof v === 'string' ? v.slice(0, 60) : v))) : {});
function collect(outs) {
  const tools = [], facts = [];
  (Array.isArray(outs) ? outs : []).slice(0, 12).forEach((o, i) => {
    if (!o) return;
    const id = 't' + (i + 1), txt = o.result && typeof o.result.text === 'string' ? o.result.text : '';
    tools.push({ id, name: lastSeg(o.tool), args: argClip(o.args), via: o.pre ? 'prefetch' : o.prog ? 'program' : 'model' });   // 问1053-03：程序取的数（预取、兜底补调）标出来源，出处不断链
    facts.push({ id, ok: !o.denied && !!o.result && !o.result.error, denied: !!o.denied, text: txt.slice(0, 2000), nums: numsOf(txt) });
  });
  return { tools, facts };
}
function finalSrc(ctx, rec, r) {
  if (rec && rec.refused) return 'refused';
  const last = ((ctx && ctx.calls) || []).filter(c => c && c.model).pop() || {};
  if (last.model === 'data-fallback' || (ctx && /^data:/.test(String(ctx.routed || ''))) || (ctx && ctx.noModel === true)) return 'program';
  return 'model';
}
function priorOf(e) {
  const h = Array.isArray(e && e.history) ? e.history : [];
  return h.filter(m => m && m.role === 'user' && typeof m.content === 'string').slice(-3).map(m => ({ q: String(m.content).slice(0, 200) }));
}
// 一行（还没脱敏）；salt 必须给
function build(o) {
  const me = o.me, e = o.e || {}, ctx = o.ctx || {}, rec = o.rec || {}, r = o.r, salt = o.salt, now = o.now || Date.now();
  const tr = ctx.trace || { tools: [], facts: [] };
  const data = r && r.ok && r.data && typeof r.data === 'object' ? r.data : {};
  const guest = me.role === 'guest';
  const hist = Array.isArray(e.history) ? e.history.filter(m => m && m.role === 'user').length : 0;
  const row = {
    day: o.day || new Date(now + 8 * 3600000).toISOString().slice(0, 10), ts: now,
    uk: sha(salt + '|' + me._openid, 12), role: me.role, book: o.book || bookOf(me, ctx.lvUnit),
    co: guest ? sha(salt + '|co|' + String(me.companyKey || me.company || me._openid), 8) : '',
    sid: e.sid ? sha(salt + '|sid|' + e.sid, 12) : '', turn: hist + 1,
    q: String(e.question || '').slice(0, 1000), prior: priorOf(e),
    tools: tr.tools, facts: tr.facts,
    final: String(data.text || '').slice(0, 4000), final_src: finalSrc(ctx, rec, r), err: r && !r.ok ? String(r.msg || rec.err || '').slice(0, 200) : '',
    fups: (Array.isArray(data.fups) ? data.fups : []).slice(0, 3).reduce((a, x) => a.concat([x && x.q, x && x.t, typeof x === 'string' ? x : '']), []).filter(x => typeof x === 'string' && x).map(x => x.slice(0, 60)),
    ms: Number(rec.ms) || 0, tokens: Number(rec.tokens) || 0, model: String(rec.model || ''), guardVer: String(rec.gv || ctx.gv || ''),
    intent: String(rec.intent || ''), routed: String(rec.routed || ''), guard: String(rec.guard || ''),
    flags: { refused: !!rec.refused, unverified: (rec.unverified || []).slice(0, 8).map(x => String(x).slice(0, 24)), unanswered: !!rec.unanswered, unansLayer: String(rec.unansLayer || ''), evalCand: !!rec.evalCand, quick: !!rec.quick, fallback: !!rec.fallback },
    act: [], v: V
  };
  return clean(maskDeep(row));
}
// 取盐：aiconfig/CONFIG.traceSalt；没有就随机生成一条写回（只 update 这一个字段）；写不回去＝不写 trace（宁缺毋乱，免得同一个人换了假名）
let SALT = '';
async function ensureSalt(coll, cfg) {
  if (cfg && typeof cfg.traceSalt === 'string' && cfg.traceSalt.length >= 16) { SALT = cfg.traceSalt; return SALT; }
  const s = crypto.randomBytes(16).toString('hex');
  try {
    await coll('aiconfig').doc('CONFIG').update({ data: { traceSalt: s } });
    const g = await coll('aiconfig').doc('CONFIG').get();   // 并发时以库里最终存的为准
    const got = g && g.data && g.data.traceSalt;
    SALT = typeof got === 'string' && got.length >= 16 ? got : '';
  } catch (err) { SALT = ''; }
  return SALT;
}
// 用户后续动作：只对上一行追加。fup＝本问正好等于上一轮给的追问胶囊；corr／rephrase 来自本轮已判的记号；其余同一会话的下一问记 next
function actsFor(prevRow, o) {
  const acts = [], at = o.now || Date.now(), q = String((o.e && o.e.question) || '').trim();
  if (!prevRow) return acts;
  if (o.ctx && o.ctx.corr) acts.push({ k: 'corr', at });
  if (o.rec && o.rec.rephrase === true) acts.push({ k: 'rephrase', at });
  if (q && Array.isArray(prevRow.fups) && prevRow.fups.indexOf(q.slice(0, 60)) >= 0) acts.push({ k: 'fup', at });
  if (!acts.length && o.e && o.e.sid && prevRow.sid && prevRow.sid === sha((SALT || '') + '|sid|' + o.e.sid, 12)) acts.push({ k: 'next', at, gapSec: Math.max(0, Math.round((at - (Number(prevRow.ts) || at)) / 1000)) });
  return acts;
}
const withTimeout = (p, ms) => new Promise(resolve => {
  const t = setTimeout(() => resolve({ timeout: true }), ms);
  if (t && t.unref) t.unref();
  p.then(v => { clearTimeout(t); resolve(v); }, x => { clearTimeout(t); resolve({ error: x }); });
});
// 落库：永不抛错、永不超过 WRITE_MS。o: { coll(name), cmd, cfg, me, e, ctx, r, rec, id, prev, assistant, incog, stepOnly, book }
async function save(o) {
  if (!shouldWrite(o) || !o.id) return { wrote: false };
  const res = await withTimeout((async () => {
    const salt = await ensureSalt(o.coll, o.cfg);
    if (!salt) { console.warn('[ai] trace 盐取不到，本轮不留'); return { wrote: false }; }
    const row = build(Object.assign({}, o, { salt }));
    await o.coll(COLL).add({ data: Object.assign({ _id: String(o.id) }, row) });
    if (o.prev && o.prev._id) {
      try {
        const pg = await o.coll(COLL).doc(String(o.prev._id)).get();
        const acts = actsFor(pg && pg.data, o).map(maskDeep);
        for (const a of acts) await o.coll(COLL).doc(String(o.prev._id)).update({ data: { act: o.cmd.push(a) } });
      } catch (ae) { /* 上一行不在（当时没开／无痕）就不回写 */ }
    }
    return { wrote: true };
  })(), o.ms || WRITE_MS);
  if (res && (res.timeout || res.error)) { console.warn('[ai] trace 没写上', res.timeout ? '超时' : (res.error && res.error.message)); return { wrote: false, failed: true }; }
  return res || { wrote: false };
}
// 点踩等单点回写（按 logId 追加一条动作；开关关着、行不在都静默）
async function act(o) {
  if (!o || !o.cfg || o.cfg.traceOn !== true || !o.id || !o.a) return { wrote: false };
  const res = await withTimeout(o.coll(COLL).doc(String(o.id)).update({ data: { act: o.cmd.push(maskDeep(clean(o.a))) } }), o.ms || WRITE_MS);
  if (res && (res.timeout || res.error)) return { wrote: false, failed: true };
  return { wrote: true };
}
// dailyJob：清 365 天前的行（ts 毫秒）；集合不存在等错误吞掉
async function retire(coll, cmd, now) {
  try { await coll(COLL).where({ ts: cmd.lt((now || Date.now()) - RETAIN_DAYS * 86400000) }).remove(); } catch (err) { /* 没建集合就算了 */ }
}
module.exports = { COLLS, COLL, RETAIN_DAYS, WRITE_MS, ROLES, V, bookOf, roleOk, shouldWrite, collect, build, actsFor, ensureSalt, save, act, retire, numsOf, finalSrc };
