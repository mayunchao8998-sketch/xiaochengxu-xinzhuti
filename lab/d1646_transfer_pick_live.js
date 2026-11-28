// d1646 · F1 路 6a（P121 帧 4）：「离职业务经理」候选里能选在职的人（页面口径错，不是新功能）；选了在职的，服务端回「原业务经理还在职，走人员交接」，页面红字照实显示
const F = require('./_f1x');
const { S, as } = require('./load');
const FILE = 'miniprogram/pages/opsfix/transfer.js';
const GONE = [{ uid: 'G1', who: '一分公司 · 张三' }], LIVE = [{ uid: 'L1', who: '一分公司 · 王五', name: '王五' }, { uid: 'L2', who: '一分公司 · 李四' }];
async function run(text, msg) {
  const calls = [];
  const cfg = F.loadPage('pages/opsfix/transfer.js', {
    'utils/api.js': { call: (a, d) => { calls.push([a, d]); return a === 'qGoneSales' ? Promise.resolve(GONE) : a === 'qSalesNames' ? Promise.resolve({ people: LIVE.map(x => ({ uid: x.uid, name: x.who, unit: '' })) }) : Promise.reject({ message: msg }); }, alert() {} },
    'utils/submitFlow.js': { submitFlow() {} }, 'utils/role.js': { guardPage: () => true }, 'unitStock.js': { lite: () => false }, 'utils/custname.js': { whoLabel: (n) => n } }, text);
  const p = F.inst(cfg); p.onLoad(); await F.tick(); await F.tick(); await F.tick();
  const froms = (p.data.froms || p.data.gone || []).map(x => x.uid);
  const idx = froms.indexOf('L1');
  if (idx >= 0) { p.onFrom({ detail: { value: idx } }); p.onTo({ detail: { value: 1 } }); p.preview(); await F.tick(); await F.tick(); }
  return { froms, err: p.data.err, picked: idx >= 0 };
}
(async function () {
  console.log('【d1646】转交归属：离职候选能选在职人员');
  // 服务端原文
  const api = F.loadApi();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.__sent = [];
  S.users = [{ _id: 'a', _openid: 'o-FAKEadmin', name: 'FAKE_运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'A', _openid: 'o-FAKEa', name: 'FAKE_王五', role: 'sales', status: 'active', orgUnit: '贸易分公司' }, { _id: 'B', _openid: 'o-FAKEb', name: 'FAKE_李四', role: 'sales', status: 'active', orgUnit: '贸易分公司' }];
  S.orders = []; S.plans = [];
  as('o-FAKEadmin'); const sv = await api.main({ action: 'qTransferOwner', from: 'A', to: 'B' });
  F.ok(!sv.ok && sv.msg === '原业务经理还在职，走人员交接', '服务端原文：' + sv.msg);
  const cur = F.rd(FILE);
  const good = r => r.picked && r.err === sv.msg && r.froms.indexOf('G1') >= 0;
  const r1 = await run(cur, sv.msg);
  F.ok(good(r1), '修后：候选 ' + r1.froms.join('/') + ' 含在职的 L1，选中预览→红字「' + r1.err + '」');
  const und = cur.replace('const d = this.data, a = d.froms[d.fi], b = d.live[d.ti];', 'const d = this.data, a = d.gone[d.fi], b = d.live[d.ti];').replace(/d\.gone\.concat\(d\.live\)/, 'd.gone.concat([])');
  F.ok(und !== cur, '撤修改动到了');
  const r2 = await run(und, sv.msg);
  F.ok(!good(r2), '撤修红：候选只剩离职的 ' + r2.froms.join('/') + '，选不到在职的');
  const r3 = await run(F.baseText(FILE), sv.msg);
  F.ok(!good(r3), '修前红（c0400557）：候选 ' + r3.froms.join('/'));
  F.done('d1646');
})().catch(e => { console.error(e); process.exit(2); });
