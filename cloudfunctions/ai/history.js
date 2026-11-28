// 2026-10-16 N15 历史会话：存、列、点开续看、删除。集合 ai_sessions（AI 自己的集合，进 AI_COLLS 写白名单）。
// 按账号隔离：每次读写都带 openid 条件，别人的 sid 查不到；删除也只删自己的。
// 无痕提问不存（调用处判）；客户照旧留痕（用户 10-16 选 B，客户无无痕）。闻喜库没有 AI 动作，到不了这里。
const MAX_TURNS = 40, MAX_SESS = 100, LIST_N = 60, TEXT_MAX = 4000;
// 落库前打码（同 ailogs：手机号、身份证、银行卡号、统一社会信用代码、邮箱、openid），读出来就是打码版
const PII = require('./aimask.js');
const mk = s => PII.maskText(String(s === undefined || s === null ? '' : s));
function scrubDeep(v) {
  if (typeof v === 'string') return mk(v);
  if (Array.isArray(v)) return v.map(scrubDeep);
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach(k => { o[k] = scrubDeep(v[k]); }); return o; }
  return v;
}
// 2026-10-24 问088 L175：历史页「寄存货」分区只认结构信号（审核退回：不按问答文字匹配，「不寄存」「寄存费多少」会误归）——
//   本轮 steps 里：工具名属寄存货类，或 exportFile 这一步记下的 kind 以 unit_ 开头（unit_bal 余额表、unit_flow 流水表）。都没有归「对话」。一旦归入不再变
const CONS_TOOL = /unit_?stock|unit_?bal|unit_?flow/i, CONS_KIND = /^unit_/;
const consOf = d => (Array.isArray(d && d.steps) ? d.steps : []).some(s => CONS_TOOL.test(String(s && s.tool || '')) || (s && s.tool === 'exportFile' && CONS_KIND.test(String(s.kind || ''))));
const sidOk = s => /^[A-Za-z0-9_-]{8,40}$/.test(String(s || ''));
const clip = (s, n) => String(s === undefined || s === null ? '' : s).slice(0, n);
const bjNow = () => new Date(Date.now() + 8 * 3600000);
const hhmm = d => d.toISOString().slice(11, 16);
const ymd = d => d.toISOString().slice(0, 10);
// 2026-10-17 隔离审查 A6：存入时的岗位、公司、单位记成指纹；身份变了（降级、换公司、换单位）旧会话就列不出、打不开、续不上
const scopeOf = me => require('crypto').createHash('sha256').update([me.role, me._coKey || me.companyKey || '', me.company || '', me.orgUnit || ''].map(x => String(x == null ? '' : x)).join('|')).digest('hex').slice(0, 24);

// 一个回合只留重放需要的：问句、回答文字、出处各来源行数、追问胶囊、数据截至
function turnOf(q, d, voice) {
  return Object.assign({
    q: mk(clip(q, 200)),
    text: mk(clip(d && d.text, TEXT_MAX)),
    steps: (Array.isArray(d && d.steps) ? d.steps : []).slice(0, 12).map(s => Object.assign({ tool: clip(s && s.tool, 40), denied: !!(s && s.denied) }, Number(s && s.n) > 0 ? { n: Number(s.n) } : {}, s && s.tool === 'exportFile' && /^[a-z_]{1,24}$/.test(String(s.kind || '')) ? { kind: String(s.kind) } : {})),   // 云库不收 undefined 字段
    fups: Array.isArray(d && d.fups) ? scrubDeep(JSON.parse(JSON.stringify(d.fups.slice(0, 3)))) : [],
    readAt: /^\d{2}:\d{2}$/.test(String((d && d.readAt) || '')) ? String(d.readAt) : '',
    at: hhmm(bjNow()),
    refs: refsOf(d && d.text),   // L177
    cells: (Array.isArray(d && d.cells) ? d.cells : []).slice(0, 6).map(c => ({ k: mk(clip(c && c.k, 16)), v: mk(clip(c && c.v, 24)) })).filter(c => c.k && c.v),   // 2026-10-19 问088 L381：回答下的数格跟着存，历史会话里照原样摆
    ts: Date.now()   // 2026-10-18 问085-z N15：每轮真时间（毫秒），旧存档没有就不显示、不编造
  }, voice === true ? { voice: true } : {});   // 2026-10-31 问088补-L332：语音提问的回合记 voice，历史页据此出话筒标
}
// 2026-10-19 问088 L177：对话里的单据只带单号简称，要内容再取。从回答文字里抠出单号（RK/TH/SJTH/JS 开头），最多 8 个
// 2026-11-07 问631：计划号 JH-YYYYMM-NNN（api nextPlanCode）也抠；单号后段（-007 这类流水）一并带上，不再截成 SJTH-202609
const CODE_RE = /\b(?:SJTH|TH|RK|JS|CK|PJ|JH)-[A-Za-z0-9]{1,12}(?:-\d{1,4})?\b/g;
function refsOf(text) { const seen = {}; const out = []; String(text || '').replace(CODE_RE, m => { if (!seen[m] && out.length < 8) { seen[m] = 1; out.push(m); } return m; }); return out; }
// 给模型看的轻量历史：每轮只留问句＋单号简称，不带回答原文；要内容请模型再调工具查
function liteHistory(turns) {
  const out = [];
  (Array.isArray(turns) ? turns : []).slice(-6).forEach(t => {
    out.push({ role: 'user', content: clip(t && t.q, 200) });
    const refs = (t && Array.isArray(t.refs)) ? t.refs : refsOf(t && t.text);
    out.push({ role: 'assistant', content: refs.length ? '（上一轮答过，涉及单号：' + refs.join('、') + '；要看内容请重新查）' : '（上一轮已答；要看内容请重新查）' });
  });
  return out;
}
// L180：会话存档重放——只用存下的字段重建展示序列和摘要指纹，同一份存档任何时候重放结果一致；演练用它核「存→取→重放」不走样
function replay(sess) {
  const items = [];
  ((sess && sess.turns) || []).forEach(t => {
    items.push({ role: 'user', text: t.q });
    items.push({ role: 'assistant', text: t.text, tools: (t.steps || []).map(s => s.tool), fups: (t.fups || []).length, readAt: t.readAt || '' });
  });
  const digest = require('crypto').createHash('sha256').update(JSON.stringify(items)).digest('hex').slice(0, 16);
  return { items: items, digest: digest };
}
// 只存纯文字回答；拒答／草稿／导出卡等带交互的不存
function savable(d) { return !!d && typeof d.text === 'string' && d.text.trim() && !d.refused && !d.draft && !d.file && !(d.pick && (d.intent === 'pickask' || d.intent === 'stepcard')) && !d.confirm; }   // 问904：普通回答带的「接着问」选项（问168 起每答都带 pick）不算交互卡，照存；只有追问澄清（pickask）和步骤卡（stepcard）不存

// 重点：去控制字符与尖括号、方括号，折空白、截 40 字、再打码；空串＝没写
function focusOf(v) { return mk(clip(String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>【】]/g, ' ').replace(/\s+/g, ' ').trim(), 40)); }
// 2026-10-19 问088 L176：早前对话摘要放到「回答返回之后」顺带写进会话存档，下一问直接读，不在提问路径上现算（save 只在回答成功后调）
function sumOf(turns, focus) {
  const hist = []; (turns || []).forEach(t => { hist.push({ role: 'user', content: t.q }); hist.push({ role: 'assistant', content: t.text }); });
  const f = focusOf(focus), fx = f ? { focus: f } : {};   // 2026-10-24 L343：压缩时补的「重点保留什么」跟摘要一起存
  try { const r = require('./compact.js').compact(hist); return Object.assign({ block: r.block, dropped: r.dropped, n: (turns || []).length }, fx); }
  catch (e) { return Object.assign({ block: '', dropped: 0, n: (turns || []).length }, fx); }   // 摘要写不出不影响存档
}
// 2026-11-07 问754：「当前对象」（单号／客户／规格／时间，curobj.js）另存一条墓碑式文档 { kind:'curobj', owner, sid, scope }——
//  用 owner 不用 openid（同 delx 墓碑），不进会话列表、不占 MAX_SESS 条数；不看 savable（带下一步选项的回答不存会话，但对象照记）；被拒、报错的回答不记
//  10 轮、30 分钟内不丢（每轮续写，超 30 分钟没动作废）；身份指纹（scopeOf）变了旧对象作废；读写都带 owner，别人的 sid 读不到
async function saveCur(coll, me, sid, q, d, now) {
  if (!me || !me._openid || !sidOk(sid) || !String(q || '').trim() || !d || typeof d.text !== 'string' || !d.text.trim() || d.refused || (Array.isArray(d.steps) && d.steps.some(x => x && x.denied))) return false;   // 被拒（整句拒答或某步工具被岗位／名下闸拦下）的一轮不采纳
  const CO = require('./curobj.js'), sc = scopeOf(me), ts = Number(now) || Date.now();
  const hit = await coll.where({ kind: 'curobj', owner: me._openid, sid }).limit(1).get();
  const cur = ((hit && hit.data) || [])[0];
  const prev = cur && cur.scope === sc ? cur.cur : null;
  const obj = scrubDeep(CO.step(prev, { q: String(q), text: d.text, ts: ts }) || {});
  const data = { kind: 'curobj', owner: me._openid, sid, scope: sc, cur: obj, upd: ts };
  if (cur) await coll.doc(cur._id).update({ data: { scope: sc, cur: obj, upd: ts } }); else await coll.add({ data: data });
  return true;
}
// 读本人本身份这条会话的当前对象；超 30 分钟或身份指纹不符返回 null
async function curGet(coll, me, sid, now) {
  if (!sidOk(sid) || !me || !me._openid) return null;
  const r = await coll.where({ kind: 'curobj', owner: me._openid, sid }).limit(1).get();
  const x = ((r && r.data) || [])[0];
  if (!x || x.owner !== me._openid || x.scope !== scopeOf(me)) return null;
  return require('./curobj.js').live(x.cur, now);
}
async function save(coll, me, sid, q, d, opts) {
  try { await saveCur(coll, me, sid, q, d); } catch (e) { /* 对象记不上不影响存档 */ }
  if (!me || !me._openid || !sidOk(sid) || !savable(d) || !String(q || '').trim()) return false;
  const t = turnOf(q, d, opts && opts.voice), now = bjNow();
  const vo = opts && opts.voice === true;   // 问205-51 L332：语音提问只存转写的文字，会话和这一轮带语音标（turnOf 已带 voice）；录音不存
  const hit = await coll.where({ openid: me._openid, sid }).limit(1).get();
  let cur = ((hit && hit.data) || [])[0];
  if (cur && cur.scope !== scopeOf(me)) { await coll.doc(cur._id).remove(); cur = null; }   // 旧身份留下的同号会话不续写，删掉重开
  if (cur) {
    const turns = (Array.isArray(cur.turns) ? cur.turns : []).concat([t]).slice(-MAX_TURNS);
    await coll.doc(cur._id).update({ data: Object.assign({ turns, sum: sumOf(turns, cur.sum && cur.sum.focus), concl: mk(clip(d.text.split(/\n/)[0], 80)), upd: now.getTime(), updDay: ymd(now) }, cur.cons === true || consOf(d) ? { cons: true } : {}, vo ? { voice: true } : {}) });
    return true;
  }
  await coll.add({ data: Object.assign({ openid: me._openid, role: me.role || '', scope: scopeOf(me), sid, title: mk(clip(q, 40)), concl: mk(clip(String(d.text).split(/\n/)[0], 80)), turns: [t], sum: sumOf([t]), upd: now.getTime(), updDay: ymd(now), updHm: hhmm(now) }, opts && opts.noMem === true ? { noMem: true } : {}, consOf(d) ? { cons: true } : {}, vo ? { voice: true } : {}) });
  try {   // 每个账号最多留 MAX_SESS 条，超了删最旧的（只删自己的）
    const all = await coll.where({ openid: me._openid }).orderBy('upd', 'desc').limit(MAX_SESS + 20).get();
    const rows = (all && all.data) || [];
    for (const r of rows.slice(MAX_SESS)) await coll.doc(r._id).remove();
  } catch (e) { /* 修剪失败不影响这次保存 */ }
  return true;
}
async function list(coll, me, opts) {
  const byArch = !!opts && typeof opts.arch === 'boolean';   // 2026-10-24 审查：按归档筛时整批取（每号至多 MAX_SESS 条）再截，免得未归档的被前 LIST_N 条挤掉
  const r = await coll.where({ openid: me._openid }).orderBy('upd', 'desc').limit(byArch ? MAX_SESS + 20 : LIST_N).get();
  const today = ymd(bjNow()), yest = ymd(new Date(bjNow().getTime() - 86400000));
  return ((r && r.data) || []).filter(x => x.openid === me._openid && x.scope === scopeOf(me)).filter(x => !opts || typeof opts.arch !== 'boolean' || (x.arch === true) === opts.arch).slice(0, LIST_N).map(x => {   // 2026-10-24 L314：按归档过滤，不给就全列
    const g = x.updDay === today ? 'today' : x.updDay === yest ? 'yest' : 'old';
    const b0 = Number(x.base) || 0, tb = (Array.isArray(x.turns) ? x.turns : [])[b0];   // 2026-10-19 问088 L385：另起的一支，标题取它自己的第一句新问题；还没问就用来源标题
    return Object.assign({ sid: x.sid, title: x.title || (x.from ? ((tb && tb.q) || x.from.title || '') : ''), concl: x.concl || '', star: !!x.star, arch: x.arch === true, cons: x.cons === true, tag: x.tag || null, g, t: g === 'old' ? String(x.updDay || '').slice(5) : String(x.updHm || ''), from: x.from && x.from.sid ? String(x.from.sid) : '' }, x.noMem === true ? { nm: true } : {}, x.voice === true ? { voice: true } : {});
  });
}
async function get(coll, me, sid) {
  if (!sidOk(sid)) return null;
  const r = await coll.where({ openid: me._openid, sid }).limit(1).get();
  const x = ((r && r.data) || [])[0];
  if (!x || x.openid !== me._openid || x.scope !== scopeOf(me)) return null;
  return { sid: x.sid, title: x.title || '', turns: Array.isArray(x.turns) ? x.turns : [] };   // 对外返回不变（摘要走 sumGet，不进 histGet 的返回）
}
async function sumGet(coll, me, sid) {
  if (!sidOk(sid)) return null;
  const r = await coll.where({ openid: me._openid, sid }).limit(1).get();
  const x = ((r && r.data) || [])[0];
  if (!x || x.openid !== me._openid || x.scope !== scopeOf(me)) return null;
  return x.sum || null;
}
async function del(coll, me, sid) {
  if (!sidOk(sid)) return false;
  const r = await coll.where({ openid: me._openid, sid }).limit(1).get();
  const x = ((r && r.data) || [])[0];
  if (!x || x.openid !== me._openid || x.scope !== scopeOf(me)) return false;
  await coll.doc(x._id).remove();
  try { await coll.where({ kind: 'curobj', owner: me._openid, sid }).remove(); } catch (e) { /* 对象清不掉不挡删除 */ }   // 问754：删会话连同当前对象
  return true;
}
// 2026-10-24 问088 L314：先归档再删除。归档只改本人、本身份那一条的 arch 标记（同 del 的隔离写法）；on=false 为取消归档
async function archive(coll, me, sid, on) {
  if (!sidOk(sid)) return false;
  const r = await coll.where({ openid: me._openid, sid }).limit(1).get();
  const x = ((r && r.data) || [])[0];
  if (!x || x.openid !== me._openid || x.scope !== scopeOf(me)) return false;
  await coll.doc(x._id).update({ data: { arch: on !== false } });
  return true;
}
module.exports = { focusOf, archive, sumGet, curGet, saveCur, refsOf, liteHistory, replay, sumOf, scopeOf, sidOk, turnOf, savable, save, list, get, del, MAX_SESS };
