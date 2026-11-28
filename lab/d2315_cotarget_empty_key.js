// d2315 · 2026-10-17 coTarget：公司主账号自己的公司 key 为空时一律拒（防两边 key 都空，空等于空放行）
// 正例：同公司主账号照常可批员工加入、可移除员工
// 反例：主账号和目标两边 key 都空（含 # 打头的假 key）拒、别家拒；被拒后目标账号状态不变
// 反证：撤掉 coTarget 里的「自己 key 为空」判断，双方 key 都空的反例（# 假 key 那两条）必须变红（锚点找不到算失败）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
if (!S.__newGate) S.__newGate = 'on';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const CO = '山西立昂钢铁有限公司', OTH = '山西别家有限公司';
const G = (id, x) => Object.assign({ _id: id, _openid: 'o-' + id, name: '人' + id, role: 'guest', status: 'active', phoneVerified: true, phone: '139000000' + String(id.length).padStart(2, '0') }, x);
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    G('own', { company: CO, companyKey: CO }),
    G('st-ok-p', { company: CO, companyKey: CO, companyRole: 'staff', status: 'pending' }),
    G('st-ok-a', { company: CO, companyKey: CO, companyRole: 'staff' }),
    G('st-oth-p', { company: OTH, companyKey: OTH, companyRole: 'staff', status: 'pending' }),
    G('st-oth-a', { company: OTH, companyKey: OTH, companyRole: 'staff' }),
    // 两边 key 都空：主账号没有公司，目标员工也没有
    G('own0', { company: '', companyKey: '' }),
    G('st0-p', { company: '', companyKey: '', companyRole: 'staff', status: 'pending' }),
    G('st0-a', { company: '', companyKey: '', companyRole: 'staff' }),
    // 两边都是 # 打头的假 key（coKeyOf 一律当没有）
    G('ownh', { company: '#内部甲', companyKey: '#内部甲' }),
    G('sth-p', { company: '#内部乙', companyKey: '#内部乙', companyRole: 'staff', status: 'pending' }),
    G('sth-a', { company: '#内部乙', companyKey: '#内部乙', companyRole: 'staff' })
  ];
  S.plans = []; S.orders = []; S.requests = []; S.counters = []; S.oplogs = []; S.prices = []; S.customer_stock_jobs = []; S.customer_stock_ledger = [];
}
const st = id => (S.users.find(u => u._id === id) || {}).status;
async function runAll(api) {
  const res = [], k = (c, m) => res.push({ c: !!c, m });
  const call = async (who, ev) => { as(who); return api.main(ev); };
  seed();
  let r = await call('o-own', { action: 'reviewCompanyJoin', id: 'st-ok-p', pass: true });
  k(r.ok && st('st-ok-p') === 'active', '1 正例：同公司主账号批员工加入照常（' + (r.msg || 'ok') + '）');
  r = await call('o-own', { action: 'removeCompanyStaff', id: 'st-ok-a' });
  k(r.ok && st('st-ok-a') === 'removed', '2 正例：同公司主账号移除员工照常（' + (r.msg || 'ok') + '）');
  r = await call('o-own', { action: 'reviewCompanyJoin', id: 'st-oth-p', pass: true });
  k(!r.ok && /不在本公司/.test(r.msg || '') && st('st-oth-p') === 'pending', '3 反例：别家的加入申请拒、状态不变（' + (r.msg || '') + '）');
  r = await call('o-own', { action: 'removeCompanyStaff', id: 'st-oth-a' });
  k(!r.ok && /不在本公司/.test(r.msg || '') && st('st-oth-a') === 'active', '4 反例：别家员工不能移除、状态不变（' + (r.msg || '') + '）');
  r = await call('o-own0', { action: 'reviewCompanyJoin', id: 'st0-p', pass: true });
  k(!r.ok && st('st0-p') === 'pending', '5 反例：双方 key 都空，批加入拒、状态不变（' + (r.msg || '') + '）');
  r = await call('o-own0', { action: 'removeCompanyStaff', id: 'st0-a' });
  k(!r.ok && st('st0-a') === 'active', '6 反例：双方 key 都空，移除拒、状态不变（' + (r.msg || '') + '）');
  r = await call('o-ownh', { action: 'reviewCompanyJoin', id: 'sth-p', pass: true });
  k(!r.ok && st('sth-p') === 'pending', '7 反例：双方都是 # 打头假 key，批加入拒（' + (r.msg || '') + '）');
  r = await call('o-ownh', { action: 'removeCompanyStaff', id: 'sth-a' });
  k(!r.ok && st('sth-a') === 'active', '8 反例：双方都是 # 打头假 key，移除拒（' + (r.msg || '') + '）');
  return res;
}
(async () => {
  console.log('\n【d2315】coTarget 自己公司 key 为空一律拒');
  const base = await runAll(load('cloudfunctions/api/index.js')); base.forEach(x => ok(x.c, x.m));
  const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  const a1 = "  if (!coKeyOf(me)) return { err: '这个人不在本公司' };";
  if (src.indexOf(a1) < 0) { console.log('  ❌ 反证：锚点没找到'); bad++; }
  else {
    const red = (await runAll(load('cloudfunctions/api/index.js', { replace: [{ from: a1, to: '' }] }))).filter(x => !x.c).map(x => x.m.slice(0, 2).trim());
    ok(red.indexOf('7') >= 0 && red.indexOf('8') >= 0, '反证 撤掉修复：' + red.length + ' 条变红（' + red.join(',') + '；7、8 必须在内。5、6 没有公司的主账号在更前面的「请先补全公司」闸就被拦，撤掉 coTarget 这行也不变红，是双保险）');
    ok(red.every(n => /^[5-8]$/.test(n)), '反证 只有双方 key 为空的反例变红，正例和别家反例不受影响');
  }
  console.log('\n' + (bad ? '❌ d2315 有 ' + bad + ' 处不对' : '✅ d2315 全部通过'));
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
