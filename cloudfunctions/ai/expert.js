// 问981（接问908／问979）：专家观点（外部参考）。数据由 Muse 推到 expertIngest，hy4 提炼、程序校验后自动进 expert_views，这里只读与下架。
// 不进 AI 问答、不影响方向判断；7 天过期（读时按发布时间判，不靠定时任务）。
// 读：公司领导、运维、业务经理、采购（同看板价格走势页）；运维列表与下架：只运维。没有新增、编辑入口。
'use strict';
const COLL = 'expert_views';
const READ_ROLES = ['boss', 'admin', 'purchase', 'sales'];
const OFF_ROLES = ['admin'];
const TTL_MS = 7 * 24 * 3600 * 1000, DAY_MS = 24 * 3600 * 1000;
const TEXT_MAX = 40, NAME_MAX = 20, TITLE_MAX = 60, EXCERPT_MAX = 500, URL_MAX = 500, KEEP_MAX = 30, SCAN_MAX = 200;
const clean = (s, n) => String(s === undefined || s === null ? '' : s).replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
const p2 = n => ('0' + n).slice(-2);
const mdOf = ms => { const d = new Date(ms + 8 * 3600000); return p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()); };
// 链接：只收 https；公众号必须是 mp.weixin.qq.com；不合格回空（该条按「没有链接」处理，外部参考不可点）
function urlOf(url, kind) {
  const u = String(url || '').trim();
  if (!u || u.length > URL_MAX || !/^https:\/\/[^\s/]+/i.test(u) || /[\s<>"']/.test(u)) return '';
  if (kind === '公众号' && !/^https:\/\/mp\.weixin\.qq\.com\//i.test(u)) return '';
  return u;
}
function viewRow(x, now) {
  const kind = x.kind === '公众号' || x.kind === '网页' ? x.kind : '';
  const url = kind ? urlOf(x.url, kind) : '';
  const pubAt = Number(x.publishedAt) || 0;
  const left = Math.max(0, Math.ceil((pubAt + TTL_MS - now) / DAY_MS));
  return { id: String(x._id || ''), text: clean(x.summary, TEXT_MAX), title: clean(x.title, TITLE_MAX), excerpt: clean(x.excerpt, EXCERPT_MAX), source: clean(x.source, NAME_MAX), org: clean(x.org, NAME_MAX), pubAt: pubAt, pubText: mdOf(pubAt), url: url, kind: url ? kind : '', left: left };
}
// 在架：状态是「在架」且发布时间在 7 天内、不在明天以后、摘要非空
const live = (x, now) => x && x.status === '在架' && Number(x.publishedAt) > 0 && now - Number(x.publishedAt) < TTL_MS && Number(x.publishedAt) <= now + DAY_MS && clean(x.summary, TEXT_MAX).length > 0;
const expired = (x, now) => x && (x.status === '已过期' || (x.status === '在架' && Number(x.publishedAt) > 0 && now - Number(x.publishedAt) >= TTL_MS));
async function rowsOf(d) {
  // 问984：先按发布时间倒序再取，免得一周后新条被 limit 挤掉
  try { return ((await d.db.collection(COLL).orderBy('publishedAt', 'desc').limit(SCAN_MAX).get()).data || []); } catch (err) { return []; }
}
async function list(me, e, deps) {
  const d = deps || {}, now = typeof d.now === 'number' ? d.now : Date.now();
  if (!me || READ_ROLES.indexOf(me.role) < 0) return { refused: true };
  const items = (await rowsOf(d)).filter(x => live(x, now)).sort((a, b) => Number(b.publishedAt) - Number(a.publishedAt)).slice(0, KEEP_MAX).map(x => viewRow(x, now));
  return { items: items, canOff: OFF_ROLES.indexOf(me.role) >= 0, now: now };
}
// 运维列表：在架、已过期两组（已下架不列）；每条带还剩 N 天
async function adminList(me, e, deps) {
  const d = deps || {}, now = typeof d.now === 'number' ? d.now : Date.now();
  if (!me || OFF_ROLES.indexOf(me.role) < 0) return { refused: true };
  const rows = await rowsOf(d), byNew = (a, b) => Number(b.publishedAt) - Number(a.publishedAt);
  return {
    live: rows.filter(x => live(x, now)).sort(byNew).map(x => viewRow(x, now)),
    expired: rows.filter(x => expired(x, now)).sort(byNew).slice(0, KEEP_MAX).map(x => viewRow(x, now)),
    now: now
  };
}
// 下架：只认运维；只改状态，不删（留给审核查）
async function off(me, e, deps) {
  const d = deps || {}, now = typeof d.now === 'number' ? d.now : Date.now();
  if (!me || OFF_ROLES.indexOf(me.role) < 0) return { refused: true };
  const id = String((e && e.id) || '');
  if (!/^[0-9a-f]{24}$/.test(id)) return { bad: '没找到这条' };
  let cur = null;
  try { cur = (await d.db.collection(COLL).doc(id).get()).data; } catch (err) { cur = null; }
  if (!cur) return { bad: '没找到这条' };
  if (cur.status === '已下架') return { ok: true, id: id, already: true };
  await d.db.collection(COLL).doc(id).update({ data: { status: '已下架', offBy: String(me._id || me.openid || '').slice(0, 40), offAt: now } });
  return { ok: true, id: id };
}
module.exports = { COLL, TTL_MS, TEXT_MAX, READ_ROLES, OFF_ROLES, urlOf, viewRow, live, expired, list, adminList, off };
