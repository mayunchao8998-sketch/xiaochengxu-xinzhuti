// 生成文件，禁止手改：正本 cloudfunctions/ai/custcredit.js，由 tools/build_aitrade_runtime.py 生成。正本 sha256 b658d8cd1f5e559f51003fe313d18eb073b0472ed8d2db785c1193c7379f157f
'use strict';
// 2026-10-04 客户预付台账（审核派，排期-到10-07 服务端「客户预付台账和额度接口」；待用户定-擅自推后与增减 第 18 条）。
// 这是「客户在我们这儿的预付」，和 fundbatch.js / price.fundUsed 的「我们对建龙的预付额度」是两本账，互不读写。
// 口径与现状、待用户定：docs/客户预付台账-口径与现状-20261004.md。
//
// 集合 cust_credit_ledger，一条一笔流水，只追加、不改不删：
//   kind     deposit 存入预付 / occupy 占用 / release 释放 / reverse 冲回（指向原笔 reverseOf，反向抵掉原笔，原笔保留）
//   amountFen 正的安全整数（分），方向由 kind 定；不收元、不收小数
//   companyKey 本笔归哪家客户公司（I8：单据归公司，不跟人走）
//   idemKey  幂等键：同公司同键只记一次；同键不同内容拒（冲回另按原笔定 _id，一笔只能冲一次）
//   date     业务日 YYYY-MM-DD；refCode 关联单号（占用 / 释放必填，存入可空）；by / byRole / at 服务端审计，不下发
//
// 汇总：预付 prepaidFen ＝ 存入 − 冲回的存入；已占用 occupiedFen ＝ 占用 − 释放 − 冲回的占用 ＋ 冲回的释放；可用 availableFen ＝ 预付 − 已占用。
// 客户只读接口 qMyCredit 默认关（FLAGS.guestView=false，章程红线一）。
// 读失败、数据对不上一律 state:'unknown'、数都给 null，不当 0；这家没有一笔流水 state:'none'。
const crypto = require('crypto');

const COLL = 'cust_credit_ledger';
const KINDS = ['deposit', 'occupy', 'release', 'reverse'];
const LABEL = { deposit: '存入预付', occupy: '占用', release: '释放', reverse: '冲回' };

// ── 待用户定的开关（docs/客户预付台账-口径与现状-20261004.md 末节）：默认全关，现有流程一个都不接 ──
const FLAGS = Object.freeze({
  recorders: Object.freeze([]),   // 谁能录入（存入 / 占用 / 释放 / 冲回）：空＝谁都不能写；用户定了再填岗位
  staffView: false,               // 客户员工（companyRole staff）能不能看；关＝只有主账号能看
  guestView: false,               // 客户主账号能不能看本公司：客户可见性章程（docs/客户可见性章程-20260919.md:25-28）红线一「预付额度只能公司的看」，
                                  // 用户开例外之前必须是 false；关着时 qMyCredit 对任何岗位都回「无权限或不存在」
                                  // 2026-10-04 用户定：客户额度页不上线，guestView 永久关闭，本版不接任何流程
  autoOccupy: false,              // 计划 / 出库哪一步自动记占用：关＝不挂任何现有流程
  autoRelease: false,             // 撤单 / 结算哪一步自动释放：关＝不挂任何现有流程
  blockOverOccupy: false,         // 占用超过可用时拒不拒：关＝不拦（是否允许为负待定）
  blockPrepay: false,             // 问088 L416：领导审批前程序判预付到账、不足就拦（只管 reviewPlan；提交不拦，只记「预付不足」事实）。默认关：预付台账暂无写入口，开了会卡住全部审批；上线不开，列入部署清单「上线不开」
  showRefCode: false              // 流水给不给客户看关联单号（待用户定第 8 问）：关＝refCode 下发空串
});

function isFen(n) { return typeof n === 'number' && Number.isSafeInteger(n) && n > 0; }
function isDay(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }
// 先 NFKC 归一再 trim 再判：全角「＃x」、前面带空格的「 #x」都按 # 打头拒（与 index.js normCompanyKey / coKeyOf 的哨兵口径一致；10-04 两审）
function okKey(s) { if (typeof s !== 'string') return false; const n = s.normalize('NFKC').trim(); return n.length > 0 && s.length <= 128 && n.charAt(0) !== '#'; }
function okRef(s) { return typeof s === 'string' && s.length <= 40 && /^[A-Za-z0-9_-]*$/.test(s); }
function sha(x) { return crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex'); }
function idOf(companyKey, idemKey) { return 'cc_' + sha(['idem', companyKey, idemKey]).slice(0, 40); }
function revIdOf(companyKey, origId) { return 'cc_' + sha(['reverse', companyKey, origId]).slice(0, 40); }
function digestOf(e) { return sha([e.companyKey, e.kind, e.amountFen, e.date, e.refCode || '', e.reverseOf || ''].concat(e.stockOwner ? [e.stockOwner] : [])); }

// 一笔对「可用」的影响（带符号，分）；冲回取原笔的反向
function effect(kind, amt) { return kind === 'deposit' ? amt : kind === 'occupy' ? -amt : kind === 'release' ? amt : 0; }

// 纯函数：一家公司的全部流水 → 三个数和流水；任何一笔对不上回 { state:'unknown' }（不出部分数）
function tally(rows, companyKey) {
  if (!Array.isArray(rows)) return null;
  const byId = {}, reversed = {};
  for (const r of rows) {
    if (!r || typeof r._id !== 'string' || r.companyKey !== companyKey || KINDS.indexOf(r.kind) < 0 || !isFen(r.amountFen) || !isDay(r.date)) return null;
    if (byId[r._id]) return null;
    byId[r._id] = r;
  }
  let prepaid = 0, occupied = 0;
  const perRef = {}, out = [];
  for (const r of rows) {
    let k = r.kind, sign = 1, ref = r.refCode || '';
    if (k === 'reverse') {
      const o = byId[r.reverseOf];
      if (!o || o.kind === 'reverse' || o.amountFen !== r.amountFen || reversed[o._id]) return null;
      reversed[o._id] = 1; k = o.kind; sign = -1; ref = o.refCode || '';
    }
    if (k === 'deposit') prepaid += sign * r.amountFen;
    else {
      const d = (k === 'occupy' ? 1 : -1) * sign * r.amountFen;
      occupied += d; perRef[ref] = (perRef[ref] || 0) + d;
    }
    out.push({ r: r, e: { kind: r.kind, label: r.kind === 'reverse' ? LABEL.reverse + '·' + LABEL[k] : LABEL[k], amountFen: sign * effect(k, r.amountFen), date: r.date, refCode: ref } });
  }
  if (!Number.isSafeInteger(prepaid) || !Number.isSafeInteger(occupied) || prepaid < 0 || occupied < 0) return null;
  if (Object.keys(perRef).some(function (k) { return perRef[k] < 0; })) return null;   // 释放多于该单占用：账不平，不出数
  return { prepaid: prepaid, occupied: occupied, perRef: perRef, out: out };
}
function summarize(rows, companyKey, flags) {
  const f = flags || module.exports.FLAGS;   // 与 index.js 读 CCREDIT.FLAGS 同一份
  if (Array.isArray(rows) && !rows.length) return { state: 'none', prepaidFen: null, occupiedFen: null, availableFen: null, entries: null };
  const t = tally(rows, companyKey);
  if (!t) return { state: 'unknown', prepaidFen: null, occupiedFen: null, availableFen: null, entries: null };
  t.out.sort(function (a, b) { return a.r.date < b.r.date ? 1 : a.r.date > b.r.date ? -1 : (a.r._id < b.r._id ? 1 : a.r._id > b.r._id ? -1 : 0); });
  return { state: 'ok', prepaidFen: t.prepaid, occupiedFen: t.occupied, availableFen: t.prepaid - t.occupied, entries: t.out.map(function (x) { return f.showRefCode ? x.e : Object.assign({}, x.e, { refCode: '' }); }) };
}

// 集合还没建（云库 -502005）＝这家一笔都没有；别的错一律当读失败
function absent(err) { return !!err && (err.errCode === -502005 || /collection not exist/i.test(String(err.message || ''))); }

// 读一家公司的全部流水并汇总。readAll 由 api 注入（满页探下一页、读不全照抛，见 index.js readAll）
// 问1203-02：book 显式（自营＝空；集采、本部＝各自名）；流水按 stockOwner === book 取，不同账互不相加。没有 stockOwner 字段的老流水＝自营
function bookRows(rows, book) { const b = String(book || ''); return Array.isArray(rows) ? rows.filter(function (r) { return r && String(r.stockOwner || '') === b; }) : rows; }
async function read(readAll, companyKey, book) {
  if (!okKey(companyKey)) { console.error('[客户预付台账] 身份读不出公司'); return summarize(null, companyKey); }   // 身份读不出公司＝读失败，回 unknown，不当没有台账
  let rows;
  try { rows = (await readAll(COLL, { companyKey: companyKey })).data; }
  catch (err) {
    if (absent(err) && !err.tooMany) return summarize([], companyKey);
    console.error('[客户预付台账] 读失败');
    return summarize(null, companyKey);
  }
  return summarize(bookRows(rows, book), companyKey);
}

// 关联单号归属：按单号查计划（schemeCode）和出库单（code），回每张单的公司 key。读失败照抛；查不到回 []
// 将来接线时 keyOf 必须是「docCoKey(d) || legacyCoKey(d)」（index.js:2607-2613）：只传 docCoKey 的话，没有 companyKey 字段的老单
// 归属都是空串、对不上任何公司，一律被拒——这是失败闭合（不会泄漏、不会挂错公司），但老单就录不进占用 / 释放了。本次不接线。
function refOwnersFrom(readAll, keyOf) {
  return async function (refCode) {
    const a = (await readAll('plans', { schemeCode: refCode })).data || [];
    const b = (await readAll('orders', { code: refCode })).data || [];
    return a.concat(b).map(function (d) { return String(keyOf(d) || ''); });
  };
}

// 追加一笔（服务端内部用；没有对外 action，录入岗位待用户定，FLAGS.recorders 空＝谁都不能写）
// refOwners：async (refCode) => 该单号对应各张单的公司 key 数组（见 refOwnersFrom）；带单号时必传，查不到或有一张不是本公司就拒
// 返回 { ok, replay?, id } 或 { ok:false, code }
async function append(db, readAll, actor, entry, flags, refOwners) {
  const f = flags || FLAGS;
  if (!actor || f.recorders.indexOf(actor.role) < 0) return { ok: false, code: 'CREDIT_WRITE_OFF' };
  const e = entry || {};
  if (!okKey(e.companyKey) || KINDS.indexOf(e.kind) < 0 || !isFen(e.amountFen) || !isDay(e.date) || !okKey(e.idemKey) || !okRef(e.refCode || '')) return { ok: false, code: 'CREDIT_BAD_ENTRY' };
  if ((e.kind === 'occupy' || e.kind === 'release') && !e.refCode) return { ok: false, code: 'CREDIT_BAD_ENTRY' };
  if (e.kind !== 'reverse' && e.refCode) {   // 冲回沿用原笔单号（原笔录入时已核过归属）
    if (typeof refOwners !== 'function') return { ok: false, code: 'CREDIT_BAD_ENTRY' };
    let owners;
    try { owners = await refOwners(e.refCode); } catch (err) { return { ok: false, code: 'CREDIT_READ_FAILED' }; }
    if (!Array.isArray(owners) || !owners.length || owners.some(function (k) { return k !== e.companyKey; })) return { ok: false, code: 'CREDIT_BAD_ENTRY' };   // 甲的占用不许挂乙的单号
  }
  const col = db.collection(COLL);
  const get = async function (id) { try { return (await col.doc(id).get()).data || null; } catch (err) { if (err && (err.errCode === -1 || /not exist/i.test(String(err.message || '')))) return null; throw err; } };
  let id = idOf(e.companyKey, e.idemKey);
  const doc = { companyKey: e.companyKey, kind: e.kind, amountFen: e.amountFen, date: e.date, refCode: e.refCode || '', reverseOf: '', idemKey: e.idemKey };
  const bk = String(e.book || ''); if (bk) doc.stockOwner = bk;   // 问1203-02：带账本才写 stockOwner，自营不写（老数据同口径）
  if (e.kind === 'reverse') {
    const o = await get(String(e.reverseOf || ''));
    if (!o || o.companyKey !== e.companyKey || String(o.stockOwner || '') !== bk || o.kind === 'reverse' || o.amountFen !== e.amountFen) return { ok: false, code: 'CREDIT_BAD_REVERSE' };
    doc.reverseOf = o._id; doc.refCode = o.refCode || '';
    id = revIdOf(e.companyKey, o._id);   // 一笔原笔只能冲一次，与幂等键无关
  }
  doc.digest = digestOf(doc);
  const same = async function () {
    const had = await get(id);
    if (!had) return null;
    return had.digest === doc.digest && had.idemKey === e.idemKey ? { ok: true, replay: true, id: id } : { ok: false, code: e.kind === 'reverse' ? 'CREDIT_ALREADY_REVERSED' : 'CREDIT_IDEM_CONFLICT' };
  };
  const pre = await same();
  if (pre) return pre;
  if (e.kind === 'release' || f.blockOverOccupy) {
    let t;
    try { t = tally(bookRows((await readAll(COLL, { companyKey: e.companyKey })).data, bk), e.companyKey); }
    catch (err) { if (absent(err) && !err.tooMany) t = tally([], e.companyKey); else return { ok: false, code: 'CREDIT_READ_FAILED' }; }
    if (!t) return { ok: false, code: 'CREDIT_READ_FAILED' };
    if (e.kind === 'release' && e.amountFen > (t.perRef[e.refCode] || 0)) return { ok: false, code: 'CREDIT_OVER_RELEASE' };
    if (f.blockOverOccupy && e.kind === 'occupy' && e.amountFen > t.prepaid - t.occupied) return { ok: false, code: 'CREDIT_OVER_OCCUPY' };
  }
  doc._id = id; doc.by = String(actor._openid || ''); doc.byRole = actor.role; doc.at = new Date();
  try { await col.add({ data: doc }); }
  catch (err) { const again = await same(); if (again) return again; throw err; }   // 并发同键：库的唯一 _id 兜住，回原结果
  return { ok: true, id: id };
}
// 问088 L416：提计划／审批前的「预付到账」程序判，全站只这一份（API 提交、审批和 AI 草稿提交都走 submitPlan，AI 侧 secx.prepaidShort 也指向这里）。
//   prepaidFen 是可用分，needFen 是本单应付分；任一不是安全整数＝取不到，返回 null（不判）。
function shortFen(prepaidFen, needFen) {
  if (!Number.isSafeInteger(prepaidFen) || !Number.isSafeInteger(needFen)) return null;
  return needFen > prepaidFen ? { short: needFen - prepaidFen } : { short: 0 };
}
// 事前拦：先款后货，本单应付超过可用预付就拦。开关是 FLAGS.blockPrepay（默认关，上线不开；与 10-04 的 blockOverOccupy「超占用不拦」是两件事）；关着一律放行。
//   sum 是 summarize／read 的结果；读不出（unknown）或应付金额算不出，开着时按拦（失败关闭）。返回 { block, kind:'short'|'unknown', shortFen }
function planGate(sum, needFen, flags) {
  const f = flags || module.exports.FLAGS;
  if (!f || f.blockPrepay !== true) return { block: false };
  if (!sum || sum.state === 'unknown' || !Number.isSafeInteger(needFen) || needFen < 0) return { block: true, kind: 'unknown', shortFen: null };
  const r = shortFen(sum.state === 'none' ? 0 : sum.availableFen, needFen);
  if (!r) return { block: true, kind: 'unknown', shortFen: null };
  return r.short > 0 ? { block: true, kind: 'short', shortFen: r.short } : { block: false };
}
// 被拦时给人的话：只说事实，不带数；canSeeNum（公司领导、运维）才补差额。act 是动作词（提交／批准）
function planGateMsg(g, act, canSeeNum) {
  if (!g || !g.block) return '';
  if (g.kind === 'unknown') return '预付暂时核不了，请稍后再' + act;
  const yuan = canSeeNum && Number.isSafeInteger(g.shortFen) ? '，差 ' + (g.shortFen / 100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ',') + ' 元' : '';
  return '预付不足' + yuan + '，到账后再' + act;
}
module.exports = { shortFen: shortFen, planGate: planGate, planGateMsg: planGateMsg, COLL: COLL, KINDS: KINDS, LABEL: LABEL, FLAGS: FLAGS, summarize: summarize, read: read, append: append, refOwnersFrom: refOwnersFrom, idOf: idOf, revIdOf: revIdOf };
