// -*- coding: utf-8 -*-
// 问1332 演示网关（含问1343-10 隔离）：网页 → HTTP 访问服务 → 本函数 → ai（问答，只读）。
//  认人：网页带演示口令。口令来源二选一、环境变量优先（DEMO_KEY_LEADER／DEMO_KEY_MANAGER／DEMO_KEY_KEEPER／DEMO_KEY_ADMIN 有值就用它）；
//        没配环境变量的岗，本函数第一次被调时用 crypto.randomBytes 自生成，库里（demo_keys，仅云函数读写）只存 sha256，
//        明文只写进在职运维（非演示号）的站内通知各一条，此后不进日志、不进回包、不再生成（问1332 口令不经人手）；
//        只有运维在小程序里调 { action:'resetKeys' } 能重置（重置只发给本人一条，旧通知的口令行改成已作废）。代码和文件里不写任何口令。
//        比对用 sha256 后定长比较；对上哪一个就取 users 里 demo:true、demoRole 为该岗、在职的那一个固定演示账号（多于一个或没有都拒）。
//  调 ai：用互调凭条（ITK，问876）以演示账号身份调 ai { action:'assistant', question }——不带历史、会话号、账本选择；ai 认 demo 标记走只读分支（问1332 第三节）。
//  限次：按来源 IP（只存摘要，不存原 IP）每分钟、每天各数一次，全部演示账号每天总数再数一次；口令不对的请求也数（防猜口令）。
//  打码：回答里的客户／供应商／员工名换成「客户甲／乙…」「员工甲…」（名单由审核导进 demo_mask），金额换成「××」，吨数照出。
//  有平台 OPENID 的调用（小程序端直调）一律拒：本函数只给 HTTP 访问服务用，不让真人账号借道换成演示身份。
'use strict';
const cloud = require('wx-server-sdk');
const crypto = require('crypto');
const ITK = require('./itk.js');
const MASK = require('./mask.js');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });
const db = () => cloud.database();

const ROLES = { leader: 'DEMO_KEY_LEADER', manager: 'DEMO_KEY_MANAGER', keeper: 'DEMO_KEY_KEEPER', admin: 'DEMO_KEY_ADMIN' };
const Q_MAX = 200, KEY_MAX = 128;
// 限次：环境变量可调，读不到或不是正整数用默认
const num = (k, d) => { const v = Number(process.env[k]); return Number.isInteger(v) && v > 0 ? v : d; };
const LIMIT = () => ({ ipMin: num('DEMO_IP_PER_MIN', 6), ipDay: num('DEMO_IP_PER_DAY', 60), allDay: num('DEMO_ALL_PER_DAY', 300), allMin: num('DEMO_ALL_PER_MIN', 30) });   // allMin：全部来源合计每分钟（含口令错的），换 IP 头也绕不过
const HITS = 'demo_hits', MASKC = 'demo_mask', KEYC = 'demo_keys', KEY_DOC = 'keys', NOTICES = 'notices';
const ROLE_CN = { leader: '领导', manager: '业务经理', keeper: '库管', admin: '运维' };
// 口令字符：去掉易混的 0／O／1／l／I（拼起来，免得源码里出现长串）
const ALPHA = 'abcdefghjkmn' + 'pqrstuvwxyz' + '23456789', KEY_LEN = 10;

const sha = s => crypto.createHash('sha256').update(String(s)).digest();
// 环境变量配了（≥8 字）的岗用环境变量，其余岗用库里自生成的
const envOn = r => { const v = process.env[ROLES[r]]; return typeof v === 'string' && v.length >= 8; };
// 口令 → demoRole；stored＝demo_keys 里各岗的 sha256（hex）；环境变量优先；都没有的岗不开；比较用定长摘要，逐个都比完（不早退）
function roleOfKey(key, stored) {
  if (typeof key !== 'string' || !key || key.length > KEY_MAX) return null;
  const h = sha(key), st = (stored && stored.h) || {};
  let hit = null;
  Object.keys(ROLES).forEach(r => {
    let ref = null;
    if (envOn(r)) ref = sha(process.env[ROLES[r]]);
    else if (typeof st[r] === 'string' && /^[0-9a-f]{64}$/.test(st[r])) ref = Buffer.from(st[r], 'hex');
    if (!ref) return;   // 没配、库里也没有的岗不开
    if (crypto.timingSafeEqual(h, ref) && !hit) hit = r;
  });
  return hit;
}
// 造一把口令：randomBytes 取字节，拒绝采样（不偏）
function newKey() {
  let out = '';
  while (out.length < KEY_LEN) {
    const b = crypto.randomBytes(32);
    for (let i = 0; i < b.length && out.length < KEY_LEN; i++) { if (b[i] < 248) out += ALPHA.charAt(b[i] % ALPHA.length); }
  }
  return out;
}
// 给没配环境变量的岗造新口令：回 { plain: {岗:明文}, h: {岗:sha256 hex} }；明文只在本次调用的内存里
function makeKeys() {
  const plain = {}, h = {};
  Object.keys(ROLES).forEach(r => { if (envOn(r)) return; const k = newKey(); plain[r] = k; h[r] = sha(k).toString('hex'); });
  return { plain, h };
}
const isMissing = e => Number(e && e.errCode) === -502005 || /not exist|NOT_EXIST|-502005/i.test(String(e && (e.errMsg || e.message)));
// 集合不在就建一次再做（同 bump 的做法）
async function withColl(name, fn) {
  try { return await fn(); } catch (e) { if (!isMissing(e)) throw e; await ensureColl(name); return fn(); }
}
async function ensureColl(name) {
  try { await db().createCollection(name); } catch (e2) { if (!/already exist|ALREADY_EXIST|-502002/i.test(String(e2 && e2.errCode) + ' ' + String(e2 && (e2.errMsg || e2.message)))) throw e2; }
}
async function readKeys() {
  try { const r = await db().collection(KEYC).doc(KEY_DOC).get(); return (r && r.data) || null; }
  catch (e) { if (isMissing(e) || /does not exist|cannot find|not found/i.test(String(e && (e.errMsg || e.message)))) return null; throw e; }
}
// 在职运维（演示号除外）
async function realAdmins() {
  const r = await db().collection('users').where({ role: 'admin', status: 'active', demo: db().command.neq(true) }).limit(100).get();
  return ((r && r.data) || []).filter(u => u && u.demo !== true && (u.uid || u._openid));
}
// 站内通知（同 api notices 行格式；不挂单据，点开即已读）；口令明文只在这一行的副行
async function noticeKeys(toList, plain, now, why) {
  const sub = Object.keys(ROLES).filter(r => plain[r]).map(r => ROLE_CN[r] + ' ' + plain[r]).join('　');
  let n = 0;
  for (const u of toList) {
    await db().collection(NOTICES).add({ data: { to: String(u.uid || u._openid), bizType: '', bizId: '', event: 'demoKeys', round: 0, title: why, sub, aiKind: 'demoKeys', aiRef: KEY_DOC,
      page: '', createdAt: now, pushState: 'none', readAt: 0, stateAtSend: '', coKey: '', unit: '' } });
    n++;
  }
  return n;
}
// 取口令摘要：环境变量全配了就不碰库；库里有就用（不重生成）；没有就造一次——add 固定 _id，并发只有一个赢，赢的发通知，通知发不出就撤回、下次再造
async function ensureKeys(now) {
  if (Object.keys(ROLES).every(envOn)) return { h: {} };
  const have = await readKeys();
  if (have) return have;
  const mk = makeKeys(), doc = { _id: KEY_DOC, h: mk.h, gen: 1, at: now };
  try { await withColl(KEYC, () => db().collection(KEYC).add({ data: doc })); }
  catch (e) { const again = await readKeys(); if (again) return again; throw e; }   // 别人先建了：用别人的
  let sent = 0;
  try { const ad = await realAdmins(); if (ad.length) sent = await noticeKeys(ad, mk.plain, now, '演示口令已生成'); }
  catch (e) { sent = 0; }
  if (!sent) {   // 没人收到：撤回，免得口令谁也不知道
    await db().collection(KEYC).doc(KEY_DOC).remove().catch(() => null);
    console.error('[demoGate] 口令通知没发出，已撤回');
    throw new Error('KEYS_NOT_SENT');
  }
  return doc;
}
// 运维在小程序里重置：只认在职、非演示的运维本人；新口令只发给本人一条；旧通知里的口令改成已作废
async function resetKeys(oid, now) {
  let me = null;
  try {
    for (const k of ['_openid', 'uid']) {
      const r = await db().collection('users').where({ [k]: oid, status: 'active' }).limit(2).get();
      const d = (r && r.data) || [];
      if (d.length === 1) { me = d[0]; break; }
      if (d.length > 1) break;
    }
  } catch (e) { return { ok: false, msg: '系统忙，请稍后再试。' }; }
  if (!me || me.role !== 'admin' || me.demo === true) return { ok: false, msg: '只有运维能重置演示口令。' };
  if (Object.keys(ROLES).every(envOn)) return { ok: false, msg: '演示口令都在环境变量里，请在云开发控制台改。' };
  try {
    const old = await readKeys();
    const mk = makeKeys();
    await withColl(KEYC, () => db().collection(KEYC).doc(KEY_DOC).set({ data: { h: mk.h, gen: ((old && Number(old.gen)) || 0) + 1, at: now } }));
    await db().collection(NOTICES).where({ aiKind: 'demoKeys' }).update({ data: { sub: '（已作废）' } }).catch(() => null);
    await noticeKeys([me], mk.plain, now, '演示口令已重置');
  } catch (e) { console.error('[demoGate] 重置失败', e && e.errCode); return { ok: false, msg: '重置没成功，请再点一次。' }; }
  return { ok: true, msg: '已重置，新口令在站内通知里。' };
}
// 北京日、分钟（限次键）
function bj(now) { const d = new Date(now + 8 * 3600 * 1000).toISOString(); return { day: d.slice(0, 10).replace(/-/g, ''), min: d.slice(0, 16).replace(/[-T:]/g, '') }; }
function ipOf(ev) {
  const h = (ev && ev.headers) || {};
  const get = k => { const f = Object.keys(h).find(x => x.toLowerCase() === k); return f ? String(h[f] || '') : ''; };
  const rc = (ev && ev.requestContext) || {};
  const ip = String(rc.sourceIp || rc.clientIp || (rc.identity && rc.identity.sourceIp) || '') || get('x-forwarded-for').split(',').map(x => x.trim()).filter(Boolean).pop() || get('x-real-ip').trim();
  return ip || 'unknown';
}
const ipKey = ip => crypto.createHash('sha256').update('demoGate|' + ip).digest('hex').slice(0, 24);   // 只存摘要
// 计数一次并返回计数后的值；集合没建就建一次
async function bump(id, exp) {
  const c = db().collection(HITS), _ = db().command;
  const once = async () => {
    const u = await c.doc(id).update({ data: { n: _.inc(1) } }).catch(e => { if (Number(e && e.errCode) === -502005) throw e; return null; });
    if (u && u.stats && Number(u.stats.updated) === 1) return;
    try { await c.add({ data: { _id: id, n: 1, exp } }); } catch (e) {
      if (Number(e && e.errCode) === -502005) throw e;
      await c.doc(id).update({ data: { n: _.inc(1) } });   // 并发时别人先建了：再加一次
    }
  };
  try { await once(); } catch (e) {
    if (Number(e && e.errCode) !== -502005) throw e;
    try { await db().createCollection(HITS); } catch (e2) { if (!/already exist|ALREADY_EXIST|-502002/i.test(String(e2 && e2.errCode) + ' ' + String(e2 && (e2.errMsg || e2.message)))) throw e2; }
    await once();
  }
  const r = await c.doc(id).get();
  return Number(r && r.data && r.data.n) || 0;
}
function reply(code, obj) {
  const headers = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
  const o = process.env.DEMO_ORIGIN;
  if (typeof o === 'string' && /^https:\/\/[^\s/]+$/.test(o)) { headers['access-control-allow-origin'] = o; headers['access-control-allow-headers'] = 'content-type'; headers['access-control-allow-methods'] = 'POST, OPTIONS'; headers.vary = 'Origin'; }
  return { statusCode: code, isBase64Encoded: false, headers, body: JSON.stringify(obj) };
}
const NO = (code, msg) => reply(code, { ok: false, msg, readonly: true });
function bodyOf(ev) {
  let b = ev && ev.body;
  if (typeof b !== 'string') return b && typeof b === 'object' ? b : null;
  if (b.length > 4096) return null;
  if (ev.isBase64Encoded) { try { b = Buffer.from(b, 'base64').toString('utf8'); } catch (e) { return null; } }
  try { const o = JSON.parse(b); return o && typeof o === 'object' ? o : null; } catch (e) { return null; }
}
// 打码名单（问1332 隔离审查后改）：人工补的 demo_mask/names ＋ 运行时自动取的员工姓名、公司名、计划和单据上的客户名。
//   任何一处读不出、或合起来一个名字也没有，回 null（调用处按停，不出没打码的回答）。同一实例 5 分钟内复用。
let MASK_CACHE = null;
async function pageNames(coll, fields, maxPages) {
  const _ = db().command, out = []; let after = null;
  for (let i = 0; i < maxPages; i++) {
    const w = after ? { _id: _.gt(after) } : {};
    const f = { _id: true }; fields.forEach(k => { f[k] = true; });
    const r = await db().collection(coll).where(w).field(f).orderBy('_id', 'asc').limit(100).get();
    const pg = (r && r.data) || [];
    pg.forEach(x => fields.forEach(k => { if (typeof x[k] === 'string' && x[k].trim().length >= 2) out.push(x[k].trim()); }));
    if (pg.length < 100) return out;
    after = pg[pg.length - 1]._id;
  }
  return out;   // 翻到上限：已取的照用（名单只会多不会少于这些）
}
async function maskList(now) {
  if (MASK_CACHE && now - MASK_CACHE.at < 5 * 60e3) return MASK_CACHE.v;
  try {
    let man = {};
    try { const r = await db().collection(MASKC).doc('names').get(); man = (r && r.data) || {}; } catch (e) { if (!isMissing(e) && !/does not exist|cannot find|not found|不存在/i.test(String(e && (e.errMsg || e.message)))) throw e; }
    const staff = await pageNames('users', ['name', 'nickName'], 30);
    const parties = (await pageNames('users', ['company', 'customerName'], 30))
      .concat(await pageNames('plans', ['customerName'], 30), await pageNames('orders', ['customerName', 'customer', 'supplier'], 30));
    const uniq = a => a.filter((x, i) => a.indexOf(x) === i);
    const v = { parties: uniq((Array.isArray(man.parties) ? man.parties : []).concat(parties)), staff: uniq((Array.isArray(man.staff) ? man.staff : []).concat(staff)) };
    if (!v.parties.length && !v.staff.length) return null;
    MASK_CACHE = { at: now, v }; return v;
  } catch (e) { return null; }
}

async function main(ev, now) {
  now = now || Date.now();
  const oid = cloud.getWXContext().OPENID;
  if (oid && ev && ev.action === 'resetKeys') return resetKeys(oid, now);   // 唯一放行的小程序端动作：运维重置口令（函数里再核运维本人）
  if (cloud.getWXContext().OPENID) return NO(403, '演示入口只给网页用。');   // 小程序端直调一律拒（不让真人身份借道）
  const method = String((ev && ev.httpMethod) || '').toUpperCase();
  if (method === 'OPTIONS') return reply(204, {});
  if (method !== 'POST') return NO(405, '只收 POST。');
  // 限次先于认口令：猜口令的请求也数
  const t = bj(now), ik = ipKey(ipOf(ev)), L = LIMIT();
  let nm, nd, ng;
  try { [nm, nd, ng] = await Promise.all([bump('m_' + t.min + '_' + ik, now + 120e3), bump('d_' + t.day + '_' + ik, now + 2 * 86400e3), bump('g_' + t.min, now + 120e3)]); }
  catch (e) { console.error('[demoGate] 计数失败', e && e.errCode); return NO(503, '演示暂时用不了，请稍后再试。'); }   // 数不出来按停，不放行
  if (ng === 1) db().collection(HITS).where({ exp: db().command.lt(now) }).remove().catch(() => null);   // 每分钟头一次顺手清过期计数
  if (ng > L.allMin) return NO(429, '问的人有点多，请过一分钟再问。');
  if (nm > L.ipMin) return NO(429, '问得有点快，请过一分钟再问。');
  if (nd > L.ipDay) return NO(429, '今天这台设备的演示次数用完了。');
  const b = bodyOf(ev);
  if (!b) return NO(400, '请求格式不对。');
  let stored;
  try { stored = await ensureKeys(now); } catch (e) { return NO(503, '演示暂时用不了，请稍后再试。'); }
  const role = roleOfKey(b.key, stored);
  if (!role) return NO(401, '演示口令不对。');
  const q = typeof b.question === 'string' ? b.question.trim() : '';
  if (!q) return NO(400, '请输入问题。');
  if (q.length > Q_MAX) return NO(400, '问题太长了，请控制在 ' + Q_MAX + ' 字以内。');
  // 固定演示账号：只认库里 demo:true、demoRole 对得上、在职的那一个
  let acc;
  try { acc = ((await db().collection('users').where({ demo: true, demoRole: role, status: 'active' }).limit(2).get()).data) || []; }
  catch (e) { return NO(503, '演示暂时用不了，请稍后再试。'); }
  if (acc.length !== 1 || typeof acc[0]._openid !== 'string' || !acc[0]._openid) { console.error('[demoGate] 演示账号数不对 role=' + role + ' n=' + acc.length); return NO(503, '演示账号没配好，请联系运维。'); }
  let na;
  try { na = await bump('a_' + t.day, now + 2 * 86400e3); } catch (e) { return NO(503, '演示暂时用不了，请稍后再试。'); }
  if (na > L.allDay) return NO(429, '今天的演示次数用完了，明天再来。');
  const ml = await maskList(now);
  if (!ml) return NO(503, '演示暂时用不了，请稍后再试。');   // 打码名单读不到按停，不出没打码的回答
  let res;
  try { res = await ITK.callAs(cloud, db(), 'ai', { action: 'assistant', question: q }, acc[0]._openid); }
  catch (e) { console.error('[demoGate] 调 ai 失败', e && e.message); return NO(502, 'AI 这会儿连不上，请稍后再试。'); }
  const r = (res && res.result) || {};
  if (!r.ok) return reply(200, { ok: false, msg: MASK.text(String(r.msg || '这会儿答不了，请稍后再试。'), ml), readonly: true });
  const d = r.data || {};
  return reply(200, { ok: true, text: MASK.text(String(d.text || ''), ml), table: MASK.table(d.table, ml), readonly: true });
}
exports.main = async (ev) => main(ev);
exports._t = { clearMaskCache: () => { MASK_CACHE = null; }, maskList, roleOfKey, ipOf, ipKey, bj, bodyOf, main, LIMIT, newKey, makeKeys, ensureKeys, resetKeys, KEY_LEN };
