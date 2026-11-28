// d313 · 2026-09-26 本机代码：审核 5aa 第 63 条（P0 涉钱）——预付额度读、改、整篇写回不带版本条件，两人同时记一笔，后写的盖掉先写的
// 改成带版本号（fundRev）的条件写，对不上就重读重算再写
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed(cfg) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('b2', 'boss', { orgUnit: '公司领导' }), U('a', 'admin')];
  S.millstock = cfg === null ? [] : [Object.assign({ _id: 'CONFIG', fundLimit: 1000000, keepMe: 'x',
    fundBatches: [{ id: 'FB0', date: '2026-09-01', amount: 1000000, note: '', byName: '人b', at: new Date() }] }, cfg || {})];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults'].forEach(c => { S[c] = []; });
}
const call = (who, ev) => { as(who); return api.main(ev); };
const cfg = () => S.millstock.find(x => x._id === 'CONFIG') || {};
const sum = () => Math.round((cfg().fundBatches || []).reduce((a, b) => a + Number(b.amount || 0), 0) * 100) / 100;
const RID = s => 'r' + require('crypto').createHash('sha1').update(String(s)).digest('hex').slice(0, 32);
(async () => {
  console.log('\n【d313】63 预付额度并发不丢笔');

  seed();
  const [r1, r2] = await Promise.all([
    call('o-b', { action: 'addFundBatch', date: '2026-09-25', amount: 100, reqId: RID('a1') }),
    call('o-b2', { action: 'addFundBatch', date: '2026-09-25', amount: 200, reqId: RID('a2') })]);
  ok(r1.ok && r2.ok && (cfg().fundBatches || []).length === 3 && sum() === 1000300 && cfg().fundLimit === 1000300,
    '★ 63-1 两位领导同时各记一笔：两笔都在、合计 1000300（实际 ' + (cfg().fundBatches || []).length + ' 笔、合计 ' + sum() + '、fundLimit ' + cfg().fundLimit + '）');
  ok(cfg().keepMe === 'x', '63-1b CONFIG 里别的配置原样留着');

  seed();
  const [d1, a1] = await Promise.all([
    call('o-b', { action: 'delFundBatch', id: 'FB0', reqId: RID('d1') }),
    call('o-b2', { action: 'addFundBatch', date: '2026-09-25', amount: 500, reqId: RID('a3') })]);
  const ids = (cfg().fundBatches || []).map(b => b.id);
  ok(a1.ok && ids.length >= 1 && ids.some(x => x !== 'FB0') && sum() === (ids.indexOf('FB0') >= 0 ? 1000500 : 500) && cfg().fundLimit === sum(),
    '★ 63-2 一人删、一人记同时：记的那笔不丢，fundLimit 等于逐笔合计（' + JSON.stringify(ids) + ' / ' + sum() + '）；删那边：' + (d1.ok ? '删成' : d1.msg));

  seed();
  const rs = await Promise.all([1, 2, 3, 4, 5].map(i => call(i % 2 ? 'o-b' : 'o-b2', { action: 'addFundBatch', date: '2026-09-25', amount: i, reqId: RID('m' + i) })));
  const okN = rs.filter(r => r.ok).length;
  ok(sum() === 1000000 + rs.reduce((a, r, i) => a + (r.ok ? i + 1 : 0), 0) && okN + rs.filter(r => !r.ok && /刚有人同时在改/.test(r.msg)).length === 5,
    '★ 63-3 五笔同时：回成功的都在账上，没成的明说「刚有人同时在改」（成 ' + okN + ' 笔、合计 ' + sum() + '）');

  seed(null);
  // 2026-10-11 用户令①（运维看和改都放开）：原 63-4a「运维不得借 CONFIG 缺失创建额度」(!f0.ok && 库里没建) 期望过期；
  // 原值：运维被拒、S.millstock 仍空；新值：运维能设（CONFIG 缺失时建出），所以 63-4a 翻成「运维能建」。
  // 原负例只有运维一个，补分公司领导（boss 且单位非全）作仍被拒的负例，库照样不建，反证不丢。
  S.users.push(U('br', 'boss', { orgUnit: '电商分公司' }));
  const f0b = await call('o-br', { action: 'setFundLimit', fundLimit: 4800000 });
  ok(!f0b.ok && S.millstock.length === 0, '63-4a 分公司领导不得借CONFIG缺失创建额度（原负例是运维，2026-10-11 用户令①起运维放开）');
  const f0 = await call('o-a', { action: 'setFundLimit', fundLimit: 4800000 });
  ok(f0.ok && cfg().fundLimit === 4800000, '63-4a\' 运维可借CONFIG缺失设额度（2026-10-11 用户令①）');
  seed(null);   // 运维上面已把 CONFIG 建出；63-4 要的是「CONFIG 还没建」，重来一遍
  const f1 = await call('o-b', { action: 'setFundLimit', fundLimit: 4800000 });
  ok(f1.ok && cfg().fundLimit === 4800000, '63-4 CONFIG 还没建时公司领导设额度照常（' + (f1.msg || 'ok') + '）');

  seed(); S.__throwOn = { millstock: 'database request timeout' };
  const t1 = await call('o-b', { action: 'addFundBatch', date: '2026-09-25', amount: 100, reqId: RID('t1') });
  S.__throwOn = null;
  ok(!t1.ok && t1.unknown === true && (cfg().fundBatches || []).length === 1, '63-5 读 CONFIG 超时：不按「还没有配置」从头写，带编号回结果未明（' + t1.msg + '）');   // 2026-09-26 5cr 63b：补 unknown

  // 2026-09-26 5cr 63b：批次数组显式 _.set 整条替换（本机桩传数组本来就整条替换，行为上测不出，只能按源码核）；撞主键只认 duplicate / E11000
  { const src = require('fs').readFileSync(require('path').join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
    const fn = src.slice(src.indexOf('async function saveFundConfig'), src.indexOf('async function fundWrite'));
    ok(/updU\.fundBatches = _\.set\(updU\.fundBatches\)/.test(fn) && /update\(\{ data: updU \}\)/.test(fn) && /duplicate\|E11000/.test(fn) && !/-502001/.test(fn.replace(/\/\/[^\n]*/g, '')), '63b 源码：批次数组 _.set 整条替换；撞主键只认 duplicate / E11000'); }
  console.log(bad ? '\n❌ d313 有 ' + bad + ' 处不对' : '\n✅ d313 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
