// 2026-10-19 问088 L381／L383／L384／L385／L387／L388：历史会话的分支、回退、压缩、另起一支、导出、站内分享。
// 都在 ai_sessions（AI 自己的集合）里读写；每次读写都带 openid 条件，并核存入时的身份指纹（history.js scopeOf），别人的 sid 查不到、改不了。
// 分享只在站内：只记「谁、给谁、仅看／可编辑」，接收人打开时按自己的岗位现场脱敏；「可编辑」＝接收人复制一份到自己名下接着问，不改原主人的会话。
// 导出、分享的文字只取存档里已有的问句和回答，不另查业务数据。
const HIST = require('./history.js');
const PII = require('./aimask.js');
const { isFullUnit } = require('./orgunits.js');
const MAX_BR = 5;          // 每个问句最多 5 个分支
const MAX_PACK = 10;       // 一段会话最多 10 处压缩
const SHARE_N = 60;
const clip = (s, n) => String(s === undefined || s === null ? '' : s).slice(0, n);
const bjNow = () => new Date(Date.now() + 8 * 3600000);
const hhmm = d => d.toISOString().slice(11, 16);
const ymd = d => d.toISOString().slice(0, 10);
const newSid = () => 'f' + require('crypto').randomBytes(12).toString('hex');
const cp = v => JSON.parse(JSON.stringify(v === undefined ? null : v));

// 本人、本身份的会话文档；拿不到一律 null（不区分「没有」和「不是你的」）
async function own(coll, me, sid) {
  if (!me || !me._openid || !HIST.sidOk(sid)) return null;
  const r = await coll.where({ openid: me._openid, sid: String(sid) }).limit(1).get();
  const x = ((r && r.data) || [])[0];
  if (!x || x.openid !== me._openid || x.scope !== HIST.scopeOf(me) || x.kind === 'share') return null;
  return x;
}
const touch = () => { const now = bjNow(); return { upd: now.getTime(), updDay: ymd(now), updHm: hhmm(now) }; };
const bare = t => { const o = Object.assign({}, t); delete o.br; return o; };
// 页面要的回合：问句、回答、出处、数格、时刻；分支只给「当前第几支／共几支」
function view(t) {
  const br = t && t.br && Array.isArray(t.br.alts) ? { c: Number(t.br.c) || 0, n: t.br.alts.length } : null;
  return { q: String(t.q || ''), text: String(t.text || ''), steps: Array.isArray(t.steps) ? t.steps : [], cells: Array.isArray(t.cells) ? t.cells : [], readAt: t.readAt || '', at: t.at || '', br };
}
function packsView(packs) {
  return (Array.isArray(packs) ? packs : []).map(p => ({ pos: Number(p.pos) || 0, n: (p.turns || []).length, at: p.at || '', qs: (p.turns || []).map(t => ({ q: String(t.q || ''), at: t.at || '' })), focus: String(p.focus || '') }));
}
// L386：这一句问话若正是上一回合追问胶囊里的某一条，就是追问（不开新一轮，不算检查点）
function followOf(prev, t) {
  const qs = prev && Array.isArray(prev.fups) ? prev.fups.map(f => String((f && f.q) || '').trim()).filter(Boolean) : [];
  return !!t && qs.indexOf(String(t.q || '').trim()) >= 0;
}
async function open(coll, me, sid, sign) {
  const x = await own(coll, me, sid);
  if (!x) return null;
  const raw = Array.isArray(x.turns) ? x.turns : [];
  const turns = raw.map((t, i) => Object.assign(view(t), { fu: followOf(raw[i - 1], t) }, sign ? { qs: sign(t.q), hs: sign(t.text) } : {}));   // 2026-10-24 L386：fu＝这句是点上一条回答的追问胶囊发的，不是一轮的开头
  return { sid: x.sid, title: x.title || '', from: x.from ? { sid: String(x.from.sid || ''), title: String(x.from.title || '') } : null, base: Number(x.base) || 0, turns, packs: packsView(x.packs) };
}

// L381 改问生成分支：idx 处的问句换成新问句，原来这一支（连同它后面的回合）整段收进 alts，切回来原样还在
// t 是 history.turnOf 现成的新回合（服务端自己调模型得到的，不收页面传来的回答）
async function branch(coll, me, sid, idx, t) {
  const x = await own(coll, me, sid);
  if (!x) return null;
  const turns = Array.isArray(x.turns) ? x.turns.slice() : [];
  const i = Number(idx);
  if (!(i >= 0 && i < turns.length) || Math.floor(i) !== i) return null;
  const cur = turns[i];
  const br = cur.br && Array.isArray(cur.br.alts) ? cp(cur.br) : { c: 0, alts: [null] };
  if (br.alts.length >= MAX_BR) return { full: true };
  br.alts[br.c] = { t: bare(cur), tail: turns.slice(i + 1).map(cp) };   // 当前这支收起来
  br.alts.push(null);
  br.c = br.alts.length - 1;
  const nt = Object.assign({}, t, { br });
  const out = turns.slice(0, i).concat([nt]);
  await coll.doc(x._id).update({ data: Object.assign({ turns: out }, touch()) });
  return { c: br.c, n: br.alts.length };
}
async function pick(coll, me, sid, idx, k) {
  const x = await own(coll, me, sid);
  if (!x) return null;
  const turns = Array.isArray(x.turns) ? x.turns.slice() : [];
  const i = Number(idx), kk = Number(k);
  const cur = turns[i];
  if (!cur || !cur.br || !Array.isArray(cur.br.alts)) return null;
  const br = cp(cur.br);
  if (!(kk >= 0 && kk < br.alts.length) || Math.floor(kk) !== kk || !br.alts[kk]) return kk === br.c ? { c: br.c, n: br.alts.length } : null;
  const nx = br.alts[kk];
  br.alts[br.c] = { t: bare(cur), tail: turns.slice(i + 1).map(cp) };
  br.alts[kk] = null;
  br.c = kk;
  const out = turns.slice(0, i).concat([Object.assign({}, nx.t, { br })], nx.tail || []);
  await coll.doc(x._id).update({ data: Object.assign({ turns: out }, touch()) });
  return { c: kk, n: br.alts.length };
}

// L383 回退：长按问句＝保留到这句之前的回合（这句本身页面仍显示，不再算进上下文）；长按回答＝保留到这一回合。回报移除了几条消息
async function rewind(coll, me, sid, idx, part) {
  const x = await own(coll, me, sid);
  if (!x) return null;
  const turns = Array.isArray(x.turns) ? x.turns : [];
  const i = Number(idx);
  if (!(i >= 0 && i < turns.length) || Math.floor(i) !== i) return null;
  const keep = part === 'q' ? i : i + 1;
  const removed = part === 'q' ? 1 + (turns.length - i - 1) * 2 : (turns.length - i - 1) * 2;
  const packs = (Array.isArray(x.packs) ? x.packs : []).filter(p => (Number(p.pos) || 0) <= keep);
  await coll.doc(x._id).update({ data: Object.assign({ turns: turns.slice(0, keep), packs, sum: HIST.sumOf(turns.slice(0, keep)) }, touch()) });
  return { removed, keep };
}
// L384 压缩：把这条之前（或之后）的回合收进底稿，原位置留一道分隔线；底稿只本人能看，不再进上下文
async function pack(coll, me, sid, idx, dir, focus) {   // focus：压缩前补的「重点保留什么」，可空；截 40 字、打码、去尖括号后随底稿和摘要一起存
  const x = await own(coll, me, sid);
  if (!x) return null;
  const turns = Array.isArray(x.turns) ? x.turns : [];
  const i = Number(idx);
  if (!(i >= 0 && i < turns.length) || Math.floor(i) !== i || (dir !== 'before' && dir !== 'after')) return null;
  const packs = (Array.isArray(x.packs) ? x.packs : []).slice();
  if (packs.length >= MAX_PACK) return { full: true };
  const gone = dir === 'before' ? turns.slice(0, i) : turns.slice(i + 1);
  if (!gone.length) return { n: 0 };
  const left = dir === 'before' ? turns.slice(i) : turns.slice(0, i + 1);
  const shift = dir === 'before' ? gone.length : 0;
  const all0 = packs.map(p => Object.assign({}, p, { pos: Math.max(0, (Number(p.pos) || 0) - shift) }));
  const moved = all0.filter(p => dir === 'before' ? p.pos > 0 : p.pos <= i);   // 落进这次压缩范围里的旧压缩并进新的一处，底稿不丢
  const inner = all0.filter(p => moved.indexOf(p) < 0).reduce((a, p) => a.concat(p.turns || []), []);
  const fc = HIST.focusOf(focus);
  moved.push(Object.assign({ pos: dir === 'before' ? 0 : left.length, at: hhmm(bjNow()), ts: Date.now() }, fc ? { focus: fc } : {}, { turns: (dir === 'before' ? inner.concat(gone.map(t => bare(t))) : gone.map(t => bare(t)).concat(inner)) }));
  moved.sort((a, b) => a.pos - b.pos);
  await coll.doc(x._id).update({ data: Object.assign({ turns: left, packs: moved, sum: HIST.sumOf(left, fc) }, touch()) });
  return { n: gone.length };
}
// L385 另起一支：复制成一条新会话，带上文（只复制当前这支），头部记「来自」；标题等第一句新问题落下后由列表取
async function fork(coll, me, src, maxSess, showAll) {   // showAll：共享来的「可编辑」复制件，上文照原样摆出来（base＝0）
  const now = bjNow(), sid = newSid();
  const turns = (Array.isArray(src.turns) ? src.turns : []).map(t => bare(t));
  await coll.add({ data: Object.assign({ openid: me._openid, role: me.role || '', scope: HIST.scopeOf(me), sid, title: '', concl: '', turns, base: showAll ? 0 : turns.length, from: { sid: String(src.sid || ''), title: clip(src.title || (turns[0] && turns[0].q) || '', 40) }, sum: HIST.sumOf(turns) }, touch(), { updHm: hhmm(now) }) });
  try {   // 同 history.save：每个账号最多留 maxSess 条，超了删最旧的（只删自己的会话，不动分享记录）
    const all = await coll.where({ openid: me._openid }).orderBy('upd', 'desc').limit(maxSess + 20).get();
    const rows = ((all && all.data) || []).filter(r => r.openid === me._openid && r.kind !== 'share');
    for (const r of rows.slice(maxSess)) await coll.doc(r._id).remove();
  } catch (e) { /* 修剪失败不影响这次另起 */ }
  return sid;
}
async function forkOwn(coll, me, sid) { const x = await own(coll, me, sid); return x ? fork(coll, me, x, HIST.MAX_SESS) : null; }

// L387 导出按岗位脱敏钱数：公司领导、运维原样；其他岗位把金额（元、万元、¥，和价、毛利、利润、金额、货款、成本、额度、余额、回款后面的数）换成 ***
const MONEY_KW = '(?:单价|价格|价|毛利|利润|金额|货款|成本|额度|余额|回款|货值|进价|盈亏|亏损|盈利|欠款|进货)';   // 2026-10-24 隔离审查：补盈亏、亏损、盈利、欠款、进货
function maskMoney(s) {
  return String(s == null ? '' : s)
    .replace(/[¥￥]\s*-?[\d,，]+(?:\.\d+)?/g, '¥***')
    .replace(/-?\d[\d,，]*(?:\.\d+)?\s*(?=万元|元|亿|万(?!吨))/g, '*** ')   // 2026-10-24 隔离审查：12.5 万、1.2亿 也遮（万吨是吨数不遮）
    .replace(new RegExp('(' + MONEY_KW + '[^\\d\\n，。；]{0,6}?)(-?\\d[\\d,，]*(?:\\.\\d+)?)', 'g'), '$1***');
}
const moneyKey = k => new RegExp(MONEY_KW + '|元').test(String(k || ''));
const fullMoney = me => !!me && (me.role === 'admin' || (me.role === 'boss' && isFullUnit(me.orgUnit)));
function scrubTurn(me, t) {
  if (fullMoney(me)) return t;
  return Object.assign({}, t, { q: maskMoney(t.q), text: maskMoney(t.text), cells: (t.cells || []).map(c => moneyKey(c.k) || /元|¥|￥/.test(String(c.v)) ? { k: c.k, v: '***' } : c) });
}
// 2026-10-24 隔离审查：分享给看不了全部金额的人，按关键词遮不全（「保本线 3965/吨」「预付 125000」「运费 93」）——改白名单：
//   问句、回答里的数，后面紧跟吨／件／天／车的照留（L388 吨数照留），其余一律 ***；数格键是吨／件／天／车且不沾金额词的照留，沾金额词的整格 ***，其余数格里的数也遮；追问胶囊不带过去
const MONEY_ANY = new RegExp(MONEY_KW + '|卖|元|万(?!吨)|亿|[¥￥]');
const KEEP_UNIT = /^\s*(?:万吨|吨|件|天|车)/, QTY_KEY = /吨|件|天|车/;
const AMT_KEY = /价|差|利|费|额|元|钱|款|成本|毛/;   // 2026-10-24 最终审：键名带这些字的是金额（「每吨差」「吨利」），不因含吨／件／天／车放行
const maskNums = v => String(v == null ? '' : v).replace(/[+\-]?\d[\d,，]*(?:\.\d+)?/g, (m, off, all) => KEEP_UNIT.test(all.slice(off + m.length)) ? m : '***');
const shareTitle = (me, v) => fullMoney(me) ? String(v == null ? '' : v) : maskNums(maskMoney(v));
function scrubShare(me, t) {
  if (fullMoney(me)) return t;
  const s = scrubTurn(me, t);
  const cells = (Array.isArray(t.cells) ? t.cells : []).map(c => { const k = String(c.k || ''); return MONEY_ANY.test(k) || AMT_KEY.test(k) ? { k: c.k, v: '***' } : QTY_KEY.test(k) ? c : { k: c.k, v: maskNums(c.v) }; });
  const o = Object.assign({}, s, { q: maskNums(s.q), text: maskNums(s.text), cells });
  if ('fups' in o) o.fups = [];
  return o;
}
// 问1226-03：导出头带账本名。账本只认 self 或两家单位名，别的一律当自营；只是标签，数据范围不由它定
function bookLabel(k) { const OU = require('./orgunits.js'), u = OU.CONSIGN_UNITS; return k === u[0] ? '集采' : k === u[1] ? '本部' : '自营'; }
function exportText(me, x, book) {
  const lines = [], ts = (Array.isArray(x.turns) ? x.turns : []).map(t => scrubTurn(me, view(t)));
  lines.push(clip(x.title || (x.from && x.from.title) || (ts[0] && ts[0].q) || '对话', 40) + '（' + bookLabel(book) + '）');
  ts.forEach(t => { lines.push(''); lines.push('我' + (t.at ? '　' + t.at : '') + '：' + t.q); lines.push('AI：' + t.text); (t.cells || []).forEach(c => lines.push('　' + c.k + '：' + c.v)); });
  lines.push(''); lines.push('内容由AI生成');
  const text = PII.maskText(lines.join('\n'));
  return { text, n: ts.length * 2, chars: text.replace(/\s/g, '').length };
}
// 2026-10-29 问187：对话里带数格或研判的回答，挑出来给正式报告用（钱数按岗位遮、个人信息打码，与 exportText 同一套）；纯聊天不收
function reportTurns(me, x) {
  const ts = (Array.isArray(x && x.turns) ? x.turns : []).map(t => scrubTurn(me, view(t)));
  const keep = ts.filter(t => (t.cells && t.cells.length) || (String(t.text || '').length >= 80 && /研判|建议|风险|毛利|库存|占压/.test(String(t.text || ''))));
  return { title: clip(x.title || (x.from && x.from.title) || (ts[0] && ts[0].q) || '对话', 40), turns: keep.map(t => ({ q: PII.maskText(String(t.q || '')), text: PII.maskText(String(t.text || '')), at: t.at || '', readAt: t.readAt || '', cells: (t.cells || []).map(c => ({ k: PII.maskText(String(c.k)), v: PII.maskText(String(c.v)) })) })) };
}
async function exportOwn(coll, me, sid) { const x = await own(coll, me, sid); return x ? exportText(me, x) : null; }

// L388 站内分享：业务经理、领导之间；同单位（公司领导看全公司）。名单只给名字和岗位标签，不给 openid
const roleTag = u => u.role === 'boss' ? (isFullUnit(u.orgUnit) ? '公司领导' : '领导') : '业务经理';
function canSee(me, u) {
  if (!u || u.status !== 'active' || u.loggedOut === true || u.phoneVerified !== true) return false;
  if (['boss', 'sales'].indexOf(u.role) < 0) return false;
  if (String(u._openid || '') === String(me._openid)) return false;
  if (String(u.company || '') !== String(me.company || '')) return false;
  { const lu = require('./data.js').ledgerUnit(u); if (lu && lu !== require('./data.js').ledgerUnit(me)) return false; }   // 2026-10-30 问200 漏D：收件人是两单位的人，发件人不是同一单位（会话里可能带自营数）——不给分享，名单里也不列
  if (u.role === 'boss' && isFullUnit(u.orgUnit)) return true;   // 公司领导本来就看全公司
  return String(u.orgUnit || '') === String(me.orgUnit || '');
}
function cands(me, users) { return (users || []).filter(u => canSee(me, u)).map(u => ({ id: String(u._id), name: clip(u.name || '', 12), tag: roleTag(u) })).slice(0, 40); }
async function share(coll, me, sid, toId, mode, users) {
  const x = await own(coll, me, sid);
  if (!x || (mode !== 'view' && mode !== 'edit')) return null;
  const u = (users || []).find(v => String(v._id) === String(toId));
  if (!canSee(me, u)) return null;
  const to = String(u._openid);
  const r = await coll.where({ kind: 'share', owner: me._openid, sid: x.sid, shareTo: to }).limit(1).get();
  const hit = ((r && r.data) || [])[0];
  const rec = Object.assign({ kind: 'share', owner: me._openid, ownerScope: x.scope, ownerName: clip(me.name || '', 12), sid: x.sid, shareTo: to, toScope: HIST.scopeOf(u), mode, title: clip(x.title || (x.from && x.from.title) || ((x.turns || [])[0] || {}).q || '', 40) }, touch());
  if (hit) await coll.doc(hit._id).update({ data: rec }); else await coll.add({ data: rec });
  return { ok: true };
}
// 收到的分享：只认发给本人、本身份的；原主人换了岗位或会话删了就不再列、打不开
async function sharedRows(coll, me) {
  const r = await coll.where({ kind: 'share', shareTo: me._openid }).orderBy('upd', 'desc').limit(SHARE_N).get();
  return ((r && r.data) || []).filter(s => s.kind === 'share' && s.shareTo === me._openid && s.toScope === HIST.scopeOf(me));
}
async function srcOf(coll, s, ownerNow) {
  if (!ownerNow || HIST.scopeOf(ownerNow) !== s.ownerScope) return null;
  const r = await coll.where({ openid: s.owner, sid: s.sid }).limit(1).get();
  const x = ((r && r.data) || [])[0];
  return x && x.openid === s.owner && x.scope === s.ownerScope && x.kind !== 'share' ? x : null;
}
async function sharedList(coll, me, findOwner) {
  const out = [], today = ymd(bjNow()), yest = ymd(new Date(bjNow().getTime() - 86400000));
  for (const s of await sharedRows(coll, me)) {
    const x = await srcOf(coll, s, await findOwner(s.owner));
    if (!x) continue;
    const g = s.updDay === today ? 'today' : s.updDay === yest ? 'yest' : 'old';
    out.push({ sid: s.sid, key: String(s._id), title: shareTitle(me, s.title), who: s.ownerName || '', mode: s.mode === 'edit' ? 'edit' : 'view', g, t: g === 'old' ? String(s.updDay || '').slice(5) : (g === 'yest' ? '昨天 ' : '今天 ') + String(s.updHm || '') });
  }
  return out;
}
async function sharedPick(coll, me, key, findOwner) {
  const s = (await sharedRows(coll, me)).find(v => String(v._id) === String(key || ''));
  if (!s) return null;
  const x = await srcOf(coll, s, await findOwner(s.owner));
  return x ? { s, x } : null;
}
async function sharedGet(coll, me, key, findOwner) {
  const p = await sharedPick(coll, me, key, findOwner);
  if (!p) return null;
  return { key: String(p.s._id), title: shareTitle(me, p.s.title), who: p.s.ownerName || '', mode: p.s.mode === 'edit' ? 'edit' : 'view', turns: (p.x.turns || []).map(t => scrubShare(me, view(t))), packs: [] };
}
// 「可编辑」：复制一份（按接收人岗位脱敏后）到接收人自己名下，之后在自己那份上接着问；原主人的会话不动
async function sharedFork(coll, me, key, findOwner) {
  const p = await sharedPick(coll, me, key, findOwner);
  if (!p || p.s.mode !== 'edit') return null;
  const src = { sid: p.x.sid, title: shareTitle(me, p.s.title), turns: (p.x.turns || []).map(t => scrubShare(me, bare(t))) };
  return fork(coll, me, src, HIST.MAX_SESS, true);
}
module.exports = { bookLabel, own, open, branch, pick, rewind, pack, forkOwn, exportOwn, exportText, reportTurns, maskMoney, scrubShare, shareTitle, cands, canSee, share, sharedList, sharedGet, sharedFork, MAX_BR };
