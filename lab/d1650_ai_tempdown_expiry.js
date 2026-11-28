// d1650 · F2（10-10，审核代定 10-10 第 50 条）：业务页「暂不可用」只认 10 分钟内的失败
//   ①刚失败→真 ②11 分钟前失败→假 ③额度用完→真 ④全局熔断→真；运维 aiRunStatus 仍看到失败次数和原因
// 用法：node lab/d1650_ai_tempdown_expiry.js     撤修：D1650_REVERT=1（内存里把问148 去掉的全公司超时锁加回，①②旁证必须变红）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const REVERT = process.env.D1650_REVERT === '1';
// 撤修（10-26 问148 改钉）：load 的 replace 把「全公司超时即锁」加回（内存里，盘上不动）
const ai = load('cloudfunctions/ai/index.js', REVERT ? { replace: [{ from: "return st.code === 'budget' && !!st.head && st.head.err === '全局熔断';", to: "return st.code === 'timeout' || (st.code === 'budget' && !!st.head && st.head.err === '全局熔断');" }] } : undefined);
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TODAY = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const ago = ms => new Date(Date.now() - ms).toISOString();
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const U = (id, role) => ({ _id: id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true });
  S.users = [U('a', 'admin'), U('s', 'sales')];
  S.orders = []; S.prices = []; S.config = []; S.ailogs = []; S.aidaily = []; S.aipredicts = []; S.aichecks = []; S.counters = []; S.requests = []; S.plans = [];
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
}
const log = o => S.ailogs.push(Object.assign({ _id: 'l' + S.ailogs.length, day: TODAY, at: ago(0), ok: true, pending: false, openid: 'o-x' }, o));
const down = async () => { as('o-s'); const r = await ai.main({ action: 'aiConfig' }); return r.data && r.data.tempDown; };
(async () => {
  console.log('\n【d1650】AI 暂不可用的 10 分钟时效' + (REVERT ? '（撤修模式）' : ''));
  seed(); log({ action: 'assistant', ok: false, fallback: true, at: ago(60000) });
  ok((await down()) === false, '① 1 分钟前别人失败：本人 tempDown 假（问148 去掉全公司超时锁）');
  seed(); log({ action: 'assistant', ok: false, fallback: true, at: ago(11 * 60000) });
  ok((await down()) === false, '② 11 分钟前失败：tempDown 假（不自锁）');
  as('o-a'); const rs = await ai.main({ action: 'aiRunStatus' }); const a = ((rs.data || {}).rows || []).find(x => x.key === 'assistant') || {};
  ok(a.code === 'timeout' && a.fails === 1, '② 运维仍看到 timeout、失败 1 次（actAiRunStatus 不受时效影响）');
  seed(); log({ action: 'assistant', ok: false, fallback: true, at: ago(9 * 60000) });
  ok((await down()) === false, '② 旁证 9 分钟前别人失败：同样假');
  seed(); S.aiconfig[0].roleLimits = { sales: { calls: 1, tokens: 300000 } }; log({ action: 'assistant', openid: 'o-s', at: ago(3600000) });
  ok((await down()) === true, '③ 额度用完（旧成功记录也一样）：真');
  seed(); S.aiconfig[0].dayTokenCap = 100; log({ action: 'assistant', openid: 'o-x', tokens: 500, at: ago(3600000) });
  log({ action: 'assistant', ok: false, limited: true, err: '全局熔断', at: ago(30 * 60000) });
  ok((await down()) === true, '④ 全局熔断（记录 30 分钟前也算，不受 10 分钟限）：真');
  console.log(bad ? 'd1650 ❌ ' + bad + ' 项不过' : 'd1650 ✅ 全过'); process.exit(bad ? 1 : 0);
})();
