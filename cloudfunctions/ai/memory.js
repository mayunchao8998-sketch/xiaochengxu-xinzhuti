// 2026-10-18 问085-z 乙：「AI 记住的」——只记用户明说要记的。
// 问句以「记住」开头，或含「帮我记住／记一下」：服务端用确定性规则抽出那一句，写 ai_memory，不调模型。
// 每人最多 50 条（问088 L194 由 10 改 50），满了先删最旧的；客户不开；读、写、删都只认本人 userId；别人记了什么一律不答。
// 每次提问把本人最近 ≤5 条拼成【记住的】数据块（≤200 字）追加在上下文里，不进守则。
const MAX_KEEP = 50, MAX_INJECT = 5, TEXT_MAX = 60, BLOCK_MAX = 200;
const ROLES = ['keeper', 'purchase', 'sales', 'boss', 'admin'];
const canUse = me => !!me && me.demo !== true && ROLES.indexOf(me.role) >= 0 && !!me._id;   // 问1332：演示号共用账号，不写也不读长期记忆
const START_RE = /^[\s，,、]*(?:请|麻烦)?(?:你)?(?:帮我)?记住[\s：:，,、]*([\s\S]+)$/;
const MID_RE = /(?:帮我记住|记一下)[\s：:，,、]*([\s\S]+)$/;
// 问别人记了什么：不答（本人记忆也只在页面里看，不在对话里列别人的）
const OTHER_RE1 = /(?:别人|他人|其他人|其它人|同事|大家|所有人|全部人|别的用户|其他用户)[^，。？?]{0,10}(?:记住|记的|记了|记忆|记下)|(?:记住|记的|记了|记忆|记下)[^，。？?]{0,10}(?:别人|他人|其他人|其它人|同事|大家|所有人|全部人|别的用户|其他用户)/;
// 2026-10-18 C035 补强：不只拦「别人记了什么」一种说法——「他们记了什么」「张三记住了什么」「老板让你记的是什么」这类也拦。
// 主语是「我／咱」的（问自己）不拦；整句必须以「什么／啥／哪些／内容」收尾，「记了什么价」这类业务问法不误拦
const OTHER_RE2 = /(?:^|[，,。！!？?\s])(?:(?![我咱])[\u4e00-\u9fa5]){1,8}?(?:让你|叫你|要你|教你|交代你|吩咐你)?(?:记住|记的|记了|记下|记着|记忆)(?:了|的)?(?:是)?(?:什么|啥|哪些|内容)[吗呢呀啊]?[？?。！!]*\s*$/;
const OTHER_RE = { test: s => OTHER_RE1.test(s) || OTHER_RE2.test(s) };
const OTHER_REFUSAL = '别人记了什么，这里不能查。';
const GUEST_REFUSAL = '这里不保存记忆，这句没有记。';
const INCOG_REFUSAL = '无痕模式下不保存，这句没有记。';
// 2026-10-18 问088 L174：价格底线、证件号、手机号、银行卡、密码这类敏感内容不写进记忆（程序判，不靠模型）；
//  「默认不写、用户单独打开才写」的开关要新界面，没做，当前一律不写
const SENSITIVE_RE = /底价|底线价|价格底线|价格红线|最低价|最低出价|最低能卖|最低卖|身份证|银行卡|银行账|卡号|密码|口令|验证码|手机号|电话号|openid/i;
const SENSITIVE_REFUSAL = '价格底线、证件号、手机号、银行卡、密码这类内容不保存到记忆，这句没有记。';
const sensitive = q => SENSITIVE_RE.test(String(q || '')) || /(?<!\d)1[3-9]\d{9}(?!\d)/.test(String(q || '')) || /(?<![0-9A-Za-z])\d{17}[\dXx](?![0-9A-Za-z])/.test(String(q || ''));
// 2026-10-18 问088 L178：写入前再过一遍打码（手机号、身份证、银行卡、统一社会信用代码、邮箱、openid），存下的和回给用户的都是打码版
const PII = require('./aimask.js');
const SAVED = t => '记住了：' + t;
function extract(q) {
  const s = String(q || '').trim();
  if (!s || OTHER_RE.test(s)) return null;
  const m = START_RE.exec(s) || MID_RE.exec(s);
  if (!m) return null;
  let t = String(m[1] || '').split(/[。！!？?\n\r]/)[0];   // 只取那一句
  t = t.replace(/[【】]/g, '').replace(/\s+/g, ' ').trim().replace(/^[，,、：:\s]+|[，,、：:\s]+$/g, '');
  if (!t) return null;
  return PII.maskText(t).slice(0, TEXT_MAX);
}
// coll(name) 由调用方给（ai 的 aiColl，带只写自己集合的闸）
async function save(coll, me, text) {
  const c = coll('ai_memory');
  const rows = ((await c.where({ kind: 'mem', userId: me._id }).orderBy('createdAt', 'asc').limit(100).get()).data) || [];
  if (rows.some(r => String(r.text || '') === text)) return { dup: true };
  const last = rows.length ? Number(new Date(rows[rows.length - 1].createdAt).getTime()) || 0 : 0;
  const now = Math.max(Date.now(), last + 1);   // 同一毫秒连记两条也分得出先后（最旧先删、最近先带都靠它）
  await c.add({ data: { kind: 'mem', userId: me._id, tag: 'dflt', text, ts: now, createdAt: now, lu: require('./data.js').ledgerUnit(me) } });   // 问200 漏G：记下时所在的账（两单位名或空＝自营）
  let over = rows.length + 1 - MAX_KEEP;
  for (let i = 0; i < rows.length && over > 0; i++, over--) { await c.where({ _id: rows[i]._id, kind: 'mem', userId: me._id }).remove(); }
  return { dup: false };
}
// 2026-10-18 问088 L172：记下超过 30 天的，带上记的日期（事实可能已变，不当现状用）；没有时间的旧数据不加
const STALE_MS = 30 * 86400000;
function stamp(r, now) {
  const at = Number(r && (r.createdAt || r.ts));
  if (!Number.isFinite(at) || at <= 0 || now - at <= STALE_MS) return '';
  const d = new Date(at + 8 * 3600000);
  return '（' + (d.getUTCMonth() + 1) + '月' + d.getUTCDate() + '日记）';
}
function blockOf(rows, now) {
  now = Number.isFinite(Number(now)) ? Number(now) : Date.now();
  const ts = (rows || []).slice(0, MAX_INJECT).map(r => String((r && r.text) || '').replace(/[【】]/g, '').trim() ? String(r.text).replace(/[【】]/g, '').trim() + stamp(r, now) : '').filter(Boolean);
  if (!ts.length) return '';
  let out = '【记住的】';
  for (let i = 0; i < ts.length; i++) {
    const seg = (i ? '；' : '') + ts[i];
    if (out.length + seg.length > BLOCK_MAX) { out += seg.slice(0, Math.max(0, BLOCK_MAX - out.length)); break; }
    out += seg;
  }
  return out.slice(0, BLOCK_MAX);
}
// 问088 L186：记得多（超过 3 条）而且这次问句有内容时，按问句相关度挑 3 条（二字词重合数，并列取较新的），按新到旧排好再拼块；
//  都不相关就退回旧行为（最近 ≤5 条）。记得不多、或没带问句，照旧取最近 ≤5 条（不改旧行为）
const SEL_N = 3;
const bg = s => { const t = String(s || '').replace(/[^一-龥A-Za-z0-9]/g, ''); const o = new Set(); for (let i = 0; i < t.length - 1; i++) o.add(t.slice(i, i + 2)); return o; };
function pickRelevant(rows, q) {
  const list = rows || [];
  if (list.length <= SEL_N || String(q || '').replace(/\s/g, '').length < 2) return list.slice(0, MAX_INJECT);
  const qb = bg(q);
  const sc = list.map((r, i) => { let n = 0; bg(r && r.text).forEach(x => qb.has(x) && n++); return { r, i, n }; });
  const top = sc.slice().sort((a, b) => b.n - a.n || a.i - b.i).slice(0, SEL_N);
  if (top.every(x => x.n === 0)) return list.slice(0, MAX_INJECT);
  return top.sort((a, b) => a.i - b.i).map(x => x.r);
}
async function blockFor(coll, me, q) {
  if (!canUse(me)) return '';
  try {
    const r = await coll('ai_memory').where({ kind: 'mem', userId: me._id }).orderBy('createdAt', 'desc').limit(MAX_KEEP).get();
    const lu = require('./data.js').ledgerUnit(me);   // 问200 漏G：换了单位（账变了）旧记忆不注入，换回来才再带上
    return blockOf(pickRelevant(((r && r.data) || []).filter(x => String((x && x.lu) || '') === lu), q));
  } catch (err) { return ''; }   // 读不到就当没有，不拦提问
}
// 问261-5：常看规格——只认本人记忆里「常看／常用／常查／常问 + 规格」那一句，取最新一条；读不到、没有、被清空＝空串
const FAV_RE = /常(?:看|用|查|问)/, FAV_SPEC = /[ΦφФ]\s*\d{2}(?:\s*[×xX*]\s*\d{4,5})?/;
function favSpecOf(rows) {
  for (const r of rows || []) { const t = String((r && r.text) || ''); if (!FAV_RE.test(t)) continue; const m = FAV_SPEC.exec(t); if (m) return m[0].replace(/\s+/g, '').replace(/[φФ]/g, 'Φ').replace(/[xX*]/g, '×'); }
  return '';
}
async function favSpec(coll, me) {
  if (!canUse(me)) return '';
  try {
    const r = await coll('ai_memory').where({ kind: 'mem', userId: me._id }).orderBy('createdAt', 'desc').limit(MAX_KEEP).get();
    const lu = require('./data.js').ledgerUnit(me);
    return favSpecOf(((r && r.data) || []).filter(x => String((x && x.lu) || '') === lu));
  } catch (err) { return ''; }
}
module.exports = { favSpecOf, favSpec, pickRelevant, SEL_N, canUse, extract, save, blockOf, blockFor, sensitive, SENSITIVE_REFUSAL, stamp, OTHER_RE, OTHER_REFUSAL, GUEST_REFUSAL, INCOG_REFUSAL, SAVED, MAX_KEEP, MAX_INJECT, TEXT_MAX, BLOCK_MAX };
