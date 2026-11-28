// d3803 · 问148 暂不可用不再被别人的超时锁住：别人超时→本人 tempDown 假；本人额度用完→真；全局熔断→真；
//   超时那条回答有重试入口（走现有 retry 重发），输入框不因超时被锁（前端 down 只来自 tempDown）。反证：把那一支加回应红。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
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
(async () => {
  console.log('\n【d3803】问148 暂不可用不被全公司超时锁住');
  // 反证用：把被去掉的那一支在内存里加回（load 的 drop/replace 不动盘）
  const OLD = "return st.code === 'budget' && !!st.head && st.head.err === '全局熔断';";
  for (const mode of ['正本', '反证']) {
    const ai = mode === '正本' ? load('cloudfunctions/ai/index.js') : load('cloudfunctions/ai/index.js', { replace: [{ from: OLD, to: "return st.code === 'timeout' || (st.code === 'budget' && !!st.head && st.head.err === '全局熔断');" }] });
    const down = async () => { as('o-s'); const r = await ai.main({ action: 'aiConfig' }); return r.data && r.data.tempDown; };
    const res = [];
    seed(); log({ action: 'assistant', ok: false, fallback: true, at: ago(60000) }); res.push(await down() === false);
    seed(); S.aiconfig[0].roleLimits = { sales: { calls: 1, tokens: 300000 } }; log({ action: 'assistant', openid: 'o-s', at: ago(3600000) }); res.push(await down() === true);
    seed(); S.aiconfig[0].dayTokenCap = 100; log({ action: 'assistant', openid: 'o-x', tokens: 500, at: ago(3600000) }); log({ action: 'assistant', ok: false, limited: true, err: '全局熔断', at: ago(30 * 60000) }); res.push(await down() === true);
    if (mode === '正本') { ok(res[0], '别人超时（1 分钟前）：本人 tempDown 假'); ok(res[1], '本人额度用完：真'); ok(res[2], '全局熔断：真'); }
    else ok(!res[0], '反证：把全公司超时那一支加回，别人超时应锁住本人（本条证明演练会红）');
  }
  const w = R('miniprogram/pages/aiask/index.wxml'), j = R('miniprogram/pages/aiask/index.js');
  // 10-29 用户报「三个重试」后，限流（cdre）与断网（g2rs）各有自己的重试，通用重试条件多了 !item.rate；钉点跟现行，入口仍是 bindtap=retry
  ok(/item\.kind === 'fail' && item\.canRetry && !item\.rate && !item\.net\}}" data-id="\{\{item\.id\}\}" bindtap="retry"/.test(w), '超时失败条有重试入口（bindtap=retry）');
  ok(/retry\(e\) \{[\s\S]*?this\.run\(m\.req, null\);/.test(j), 'retry 复用 run(m.req) 重发');
  ok(/canRetry: !\(r && \(r\.limit \|\| r\.off\)\)/.test(j), '失败条 canRetry 只在额度用完／关闭时为假，超时为真');
  ok(!/down: *true/.test(j.replace(/down: !!c\.tempDown/g, '')), '前端 down 只来自 tempDown，超时不置锁');
  console.log(bad ? 'd3803 ❌ ' + bad + ' 项不过' : 'd3803 ✅ 全过'); process.exit(bad ? 1 : 0);
})();
