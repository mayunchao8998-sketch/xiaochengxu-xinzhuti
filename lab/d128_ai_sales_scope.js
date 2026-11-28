// 演练一二八 · AI 数据层按业务经理隔离，不能靠提问拿到别人名下信息。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S } = require('./load');
const data = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'data.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

(async function () {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.orders = [
    { _id: 'mine', mode: 'out', salesOpenid: 'o-s1', salesManager: '王甲' },
    { _id: 'old', mode: 'out', salesOpenid: 'o-old', salesManager: '王甲' },
    { _id: 'other', mode: 'out', salesOpenid: 'o-s2', salesManager: '李乙' },
    { _id: 'legacy-mine', mode: 'out', salesManager: '王甲' },
    { _id: 'unowned', mode: 'in' }
  ];
  S.plans = [
    { _id: 'my-submit', _openid: 'o-s1', status: 'pending' },
    { _id: 'my-sale', salesOpenid: 'o-s1', status: 'pending' },
    { _id: 'other-plan', salesOpenid: 'o-s2', status: 'pending' },
    { _id: 'pool', status: 'customer_submitted' }
  ];
  const me = { role: 'sales', _openid: 'o-s1', oldOpenid: 'o-old', name: '王甲' };
  const os = await data.scopedOrders(me);
  const ids = os.map(x => x._id).sort();
  // 2026-09-23 待办 0.9（用户定 D3）：不再按名字认，只有名字没有 salesOpenid 的不算本人的
  ok(ids.join(',') === 'mine,old', 'AI 只取得本人新旧 openid 的数据：' + ids.join(','));
  ok(!ids.includes('legacy-mine'), '只有名字对上的老单不进 AI 上下文（等运维迁移补归属）');
  ok(!ids.includes('other') && !ids.includes('unowned'), '其他业务经理和无归属数据均不进入 AI 上下文');
  const ps = await data.scopedPlans(me);
  const pids = ps.map(x => x._id).sort();
  // 2026-09-24 第 3-4 批 3-9（审核定）：只认 salesOpenid，不认本人提交——my-submit 没挂 salesOpenid，不算（交接转走的原人也凭它问不到）
  ok(pids.join(',') === 'my-sale', 'AI 计划数据也只取本人名下（只认 salesOpenid）：' + pids.join(','));
  // 2026-11-03 问499 全量新红：原夹具领导没填单位，新口径下空单位领导空范围；本条测公司领导全量，夹具改填公司领导单位
  const boss = await data.scopedOrders({ role: 'boss', _openid: 'o-b', name: '领导', orgUnit: '公司领导' });
  ok(boss.length === 5, '领导保留现有全量权限');
  console.log(bad ? ('\n❌ d128 有 ' + bad + ' 处不对') : '\n✅ d128 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
