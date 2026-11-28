// d1644 · F1 路 5a（P120 帧 5）：合并目标名是已注册公司名 → 服务端拒（mergeScan 加查 to），页面出定稿那行「「X」是注册过的客户公司名，不能合并掉」
const F = require('./_f1x');
const { S, as } = require('./load');
const OLD = 'FAKE_甲钢材', CO = 'FAKE_乙建设有限公司';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.__sent = [];
  S.users = [{ _id: 'a', _openid: 'o-FAKEadmin', name: 'FAKE_运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'g', _openid: 'o-FAKEguest', name: 'FAKE_客户', role: 'guest', status: 'active', phoneVerified: true, company: CO, companyKey: CO.toLowerCase() }];
  S.orders = [{ _id: 'O1', code: 'CK-FAKE-1', mode: 'out', party: OLD, companyKey: { internal: true } }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = []; S.reqResults = []; S.custStockJobs = [];
}
async function run(api) {
  seed(); as('o-FAKEadmin');
  const q = await api.main({ action: 'qMergeCustName', from: OLD, to: CO });
  const m = await api.main({ action: 'mergeCustName', from: OLD, to: CO, reason: '演练' });
  const free = await api.main({ action: 'qMergeCustName', from: OLD, to: 'FAKE_甲钢材有限公司' });
  return { q, m, free, party: S.orders[0].party };
}
const good = r => !r.q.ok && r.q.msg === '「' + CO + '」是注册过的客户公司名，不能合并掉' && !r.m.ok && r.party === OLD && r.free.ok;
(async function () {
  console.log('【d1644】客户名合并：目标名是注册公司名拒');
  const r1 = await run(F.loadApi());
  F.ok(good(r1), '修后：预览拒、合并拒、单上名字不动、普通新名照常放行　' + (r1.q.ok ? '预览放行了' : r1.q.msg));
  const r2 = await run(F.loadApi([["  if (await coKeyHistory(normCompanyKey(nm.to))) return { msg: '「' + nm.to + '」是注册过的客户公司名，不能合并掉' };", '']], 'u1644'));
  F.ok(!good(r2), '撤修红：去掉 mergeScan 查 to 那一行，目标是注册名预览直接放行　q.ok=' + r2.q.ok + ' m.ok=' + r2.m.ok + ' party=' + r2.party);
  // 修前红：同一段撤修就是 c0400557 的 mergeScan（只查 from）
  const base = F.baseText('cloudfunctions/api/index.js');
  F.ok(!/normCompanyKey\(nm\.to\)/.test(base) && /normCompanyKey\(nm\.to\)/.test(F.rd('cloudfunctions/api/index.js')), '修前红：c0400557 的 mergeScan 里没有对 nm.to 的注册名检查');
  // 页面：拒文案一律显示服务端原文
  const cfg = F.loadPage('pages/opsfix/merge.js', { 'utils/api.js': { call: () => Promise.reject({ message: r1.q.msg }), alert() {} }, 'utils/submitFlow.js': { submitFlow() {} }, 'utils/role.js': { guardPage: () => true }, 'unitStock.js': { lite: () => false } });
  const p = F.inst(cfg); p.setData({ from: OLD, to: CO }); p.preview(); await F.tick(); await F.tick();
  F.ok(p.data.err === '「' + CO + '」是注册过的客户公司名，不能合并掉' && p.data.pv === null, '页面：红字行显示服务端那句，不出影响数格');
  F.done('d1644');
})().catch(e => { console.error(e); process.exit(2); });
