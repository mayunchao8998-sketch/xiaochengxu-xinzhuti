// d1482 · 2026-10-10 E9（总清单九「授权撤销后全出口」，隔离专项）：本地缓存（storage 键）
// 服务端明确回了「不在职 / 没有这个人」（停用、移除、驳回、退役、查无此人）：看板三份快照、待办定位、问 AI 好回答、AI 计划草稿、报告下钻筛选全清；
// 在职但换了岗位 / 单位：同样清（原来只清看板三份）；在职同身份：一个不动（不能过清）；
// 网络不通取不到身份（callFunction 抛错）：不清（取不到不等于被撤销）
// 不清的键（本人的输入习惯，退出登录也留着）：recentParties、mruSalesManager、operator_name 等——列「待审核定」
const path = require('path');
require('./mpload');
const wx = globalThis.wx;
const U = require(path.join(__dirname, '../miniprogram/utils/user.js'));
const D = require(path.join(__dirname, '../miniprogram/utils/draft.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const WIPED = ['boardSnap', 'boardPrev', 'boardMPrev', 'todoLocate', 'aiGoodMsgs', 'aiPlanDraft', 'rpFilter'];
const KEPT = ['recentParties', 'mruSalesManager'];
const VAL = { boardSnap: { t: Date.now(), d: { fund: 1 } }, boardPrev: { a: 1 }, boardMPrev: { a: 1 }, todoLocate: { who: 'x' }, aiGoodMsgs: [{ at: 1, text: '领导看的数' }], aiPlanDraft: { draft: {} }, rpFilter: { ids: ['O1'] }, recentParties: ['某客户'], mruSalesManager: '李' };
async function run(reply) {
  wx._store = {}; Object.keys(VAL).forEach(k => wx.setStorageSync(k, VAL[k]));
  wx.setStorageSync('draft_owner', D.ownerOf({ _openid: 'o-v' }));
  wx.setStorageSync('sess_key', 'o-v||sales|电商分公司');
  wx.cloud.callFunction = async () => { if (reply === 'throw') throw new Error('network'); return { result: reply }; };
  U.clearCache(); await U.fetchMe(true);
  return k => Object.prototype.hasOwnProperty.call(wx._store, k);
}
const has = async (reply, keys) => { const h = await run(reply); return keys.filter(h); };
const me = (st, x) => ({ ok: true, data: { user: Object.assign({ _id: 'u', _openid: 'o-v', role: 'sales', orgUnit: '电商分公司', status: st }, x || {}) } });
(async () => {
  console.log('\n【d1482】E9 授权撤销后本地缓存');
  for (const [n, r] of [['停用 retired', me('retired')], ['被移除 removed', me('removed')], ['驳回 rejected', me('rejected')], ['停用 disabled', me('disabled')], ['查无此人', { ok: true, data: { user: null } }]]) {
    const left = await has(r, WIPED);
    ok(left.length === 0, n + '：身份相关缓存全清' + (left.length ? '——残留：' + left.join(',') : ''));
    ok((await has(r, KEPT)).length === KEPT.length, n + '：输入习惯（最近客户、常用业务经理）不动');
  }
  for (const [n, r] of [['换单位', me('active', { orgUnit: '天津分公司' })], ['换岗位', me('active', { role: 'keeper' })]]) {
    const left = await has(r, WIPED);
    ok(left.length === 0, n + '（仍在职）：身份相关缓存全清' + (left.length ? '——残留：' + left.join(',') : ''));
  }
  const same = await has(me('active'), WIPED);
  ok(same.length === WIPED.length, '对照：在职同身份一个不清（' + same.length + '/' + WIPED.length + '）');
  const net = await has('throw', WIPED);
  ok(net.length === WIPED.length, '对照：网络不通取不到身份，不清（' + net.length + '/' + WIPED.length + '）');
  const SNAP = ['boardSnap', 'boardPrev', 'boardMPrev', 'todoLocate', 'rpFilter'];   // aiGoodMsgs / aiPlanDraft 身份取空时由 draft.purgeOthers 老逻辑清，不在这条管
  const sv = await has({ ok: false, msg: '系统忙' }, SNAP);
  ok(sv.length === SNAP.length, '对照：服务端回系统忙（ok:false）不当成被撤销，看板快照等不清（' + sv.length + '/' + SNAP.length + '）');
  console.log(bad ? '\n❌ d1482 有 ' + bad + ' 处不对' : '\n✅ d1482 全部通过');
  process.exit(bad ? 1 : 0);
})();
