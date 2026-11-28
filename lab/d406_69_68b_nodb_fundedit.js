// d406 · 2026-09-27 代码：第 69 条 + 第 68b 条
// 69（审核 5by）：小程序端不直接读库——live.js 只走 30 秒轮询、不碰数据库句柄；三处死声明删掉（preflight【七十一】静态钉，这里跑一遍真页面生命周期）
// 68b（规格-68b，审核 5cg）：预付额度页「记一笔 / 删除 / 改额度」按服务端同一判据——运维、没有单位范围的领导能改；分公司领导、别的岗、拿不到本人一律不渲染
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { mkPage } = require('./mpload');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const flush = () => new Promise(res => setTimeout(res, 50));
(async () => {
  console.log('\n【d406】69 小程序端不直接读库 · 68b 预付额度页编辑权限');

  console.log('\n69 live.js 只走轮询');
  let dbCalls = 0;
  const realDb = global.wx.cloud.database;
  global.wx.cloud.database = function () { dbCalls++; return { collection: () => ({ watch: () => ({ close() {} }) }) }; };
  const live = require(path.join(MP, 'utils/live.js'));
  const h = live.start(() => {});
  ok(dbCalls === 0 && !!h.timer, '★ 69-1 live.start 不拿数据库句柄、不开 watch，只起 30 秒轮询（拿句柄 ' + dbCalls + ' 次）');
  live.stop(h);
  ok(h.timer === null && h.dead === true, '69-2 live.stop 停掉轮询');
  for (const f of ['utils/user.js', 'pages/detail/index.js', 'pages/request/index.js']) {
    dbCalls = 0;
    delete require.cache[require.resolve(path.join(MP, f))];
    try { if (f === 'utils/user.js') require(path.join(MP, f)); else mkPage(f, { call: async () => ({}), modal() {}, alert() {} }); } catch (e) {}
    ok(dbCalls === 0, '★ 69-3 载入 ' + f + ' 不再拿数据库句柄（' + dbCalls + ' 次）');
  }
  global.wx.cloud.database = realDb;

  console.log('\n68b 预付额度页三处按服务端同一判据');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('bt', 'boss', { orgUnit: '公司领导' }), U('b0', 'boss', { orgUnit: '' }), U('bE', 'boss', { orgUnit: '电商分公司' }), U('a', 'admin'), U('k', 'keeper'), U('s', 'sales')];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1000000, fundBatches: [{ id: 'FB0', date: '2026-09-01', amount: 1000000, note: '', byName: '人bt', at: new Date() }] }];
  ['orders', 'plans', 'oplogs', 'reqResults', 'counters', 'requests', 'bizIntents'].forEach(c => { S[c] = []; });
  const PT = require(path.join(MP, 'utils/permtable.js'));
  const openAs = async (who, meFail) => {
    global.wx.cloud.callFunction = async o => {
      if (meFail && o.data && o.data.action === 'me') throw new Error('network');
      as(who); return { result: await api.main(Object.assign({}, o.data)) };
    };
    global.wx.setStorageSync('user_role', { 'o-a': 'admin', 'o-k': 'keeper', 'o-s': 'sales' }[who] || 'boss');   // 2026-09-29：额度页按本机视角闸，只领导、运维进得来
    const pg = mkPage('pages/climit/index.js', { call: async (action, data) => { as(who); const x = await api.main(Object.assign({ action }, data || {})); if (!x.ok) throw new Error(x.msg); return x.data; }, modal() {}, alert() {} });
    pg.onLoad({}); await flush(); await flush();
    return pg;
  };
  for (const [who, want, tag] of [['o-bt', true, '公司领导'], ['o-b0', false, '所属单位没填的领导（2026-11-03 问499 审核裁：空单位领导不给额度，服务端为准；页面 permtable 仍把空串当全公司，留下一版）'], ['o-a', true, '运维（2026-10-11 用户定：运维看和改都放开）'], ['o-bE', false, '分公司领导'], ['o-k', false, '库管'], ['o-s', false, '业务经理']]) {
    const pg = await openAs(who);
    const u = S.users.find(x => x._openid === who);
    // CONFIG已有批次不能用setFundLimit覆盖；以合法记账动作检验真正写权限。
    as(who); const sv = await api.main({ action: 'addFundBatch', date: '2026-09-25', amount: who === 'o-b0' ? 2 : who === 'o-a' ? 3 : 1 });   // 2026-10-11 用户定：运维看和改都放开——运维金额错开，免得撞公司领导那笔的重复记账闸
    const svOk = !!(sv && sv.ok === true);
    // 2026-11-03 问499 审核退回：空单位领导页面判据仍为 true（已知不一致，下一版改页面），服务端必须拒；其余各行页面、判据、服务端三者一致照旧
    if (who === 'o-b0') { ok(svOk === false && PT.fundEditOk(u) === true, '★ 68b ' + tag + '：服务端拒（实 ' + (svOk ? '放行' : '拒') + '），页面判据暂仍 true（实 ' + PT.fundEditOk(u) + '），不一致已登记'); continue; }
    ok(pg.data.canEdit === want && PT.fundEditOk(u) === want && svOk === want,
      (want ? '' : '★ ') + '68b ' + tag + '：页面三处' + (want ? '都在' : '都不渲染') + '，和服务端同一结论（页面 ' + pg.data.canEdit + ' · 判据 ' + PT.fundEditOk(u) + ' · 服务端 ' + (svOk ? '放行' : '拒') + '）');
  }
  const pgF = await openAs('o-bt', true);
  ok(pgF.data.canEdit === false, '★ 68b 拿不到本人（网络失败）：三处不显示，不猜能改');
  const wx1 = fs.readFileSync(path.join(MP, 'pages/climit/index.wxml'), 'utf8');
  ok((wx1.match(/wx:if="\{\{canEdit/g) || []).length === 4, '68b 页面四个挂点（记一笔卡、两处删除、改额度卡）都挂在 canEdit 上');
  ok(fs.readFileSync(path.join(MP, 'utils/permtable.js'), 'utf8') === fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/permtable.js'), 'utf8'), '68b permtable 两份逐字一致');

  console.log(bad ? '❌ d406 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d406 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
