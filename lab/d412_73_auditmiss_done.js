// d412 · 2026-09-27 代码：第 73 条补（审核 09-27 ②）——运维「已补记」把 auditMiss 那条标 done
// ① 运维本人标 done：记谁、什么时候，oplogs 多一条「审计已补记」，待办条数跟着少；② as 成别的岗位、非运维拒，一字不改；
// ③ 已标过的再标拒；④ 读失败回系统忙、不说不存在；⑤ 不存在的同一句
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const say = r => r && (r.ok ? 'ok' : r.msg);
function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__addThrowOn = null; S.__newGate = 'on';
  S.users = [U('a', 'admin', { name: '运维甲' }), U('k', 'keeper', { name: '库管乙' })];
  ['orders', 'plans', 'requests', 'counters', 'oplogs', 'reqResults', 'reqVerify'].forEach(c => { S[c] = []; });
  S.auditMiss = [
    { _id: 'am1', act: '导入建龙发货表', note: '入账 1 车', by: '物采员', byRole: 'purchase', at: new Date(), ymd: '2026-09-27', src: 'settle' },
    { _id: 'am2', act: '核销', note: '核销 2 笔', by: '物采员', byRole: 'purchase', at: new Date(), ymd: '2026-09-27', src: 'settle' }
  ];
}
const miss = () => JSON.stringify(S.auditMiss);
const call = (oid, ev) => { as(oid); return api.main(Object.assign({ _fv: 2 }, ev)); };
const todoN = async () => { const t = await call('o-a', { action: 'qTodo' }); const row = ((t.data && t.data.mine) || []).filter(x => x.label === '审计没写上')[0]; return row ? row.n : 0; };
(async () => {
  console.log('\n【d412】73 补：运维「已补记」');

  base();
  const n0 = await todoN();
  let r = await call('o-a', { action: 'auditMissDone', id: 'am1' });
  const a1 = S.auditMiss.find(x => x._id === 'am1'), a2 = S.auditMiss.find(x => x._id === 'am2');
  ok(r.ok && a1.done === true && a1.doneBy === '运维甲' && a1.doneByOpenid === 'o-a' && !isNaN(Date.parse(String(a1.doneAt))) && !a2.done, '★ 412-1 运维本人标 done：记姓名、openid、时刻，另一条不动（' + say(r) + '）');
  const lg = (S.oplogs || []).filter(x => x.action === 'auditMissDone');
  ok(lg.length === 1 && lg[0].result === 'ok' && lg[0].act === '审计已补记' && /导入建龙发货表/.test(lg[0].note || '') && lg[0].by === '运维甲', '★ 412-2 oplogs 恰好一条「审计已补记」（动作、谁）');
  const n1 = await todoN();
  ok(n0 === 2 && n1 === 1, '★ 412-3 待办「审计没写上」2 → 1（' + n0 + ' → ' + n1 + '）');

  base(); let s0 = miss();
  r = await call('o-a', { action: 'auditMissDone', id: 'am1', as: 'keeper' });
  ok(!r.ok && r.msg === '无权限或不存在' && miss() === s0, '★ 412-4 运维 as 成库管：拒，auditMiss 一字不改（' + say(r) + '）');
  r = await call('o-a', { action: 'auditMissDone', id: 'am1', as: 'boss' });
  ok(!r.ok && miss() === s0, '★ 412-4b as 成公司领导：同样拒（' + say(r) + '）');

  base(); s0 = miss();
  r = await call('o-k', { action: 'auditMissDone', id: 'am1' });
  ok(!r.ok && miss() === s0, '★ 412-5 库管调：拒，一字不改（' + say(r) + '）');

  base();
  await call('o-a', { action: 'auditMissDone', id: 'am1' }); s0 = miss();
  r = await call('o-a', { action: 'auditMissDone', id: 'am1' });
  ok(!r.ok && r.msg === '这一件刚处理过' && miss() === s0, '★ 412-6 已标过再标：拒「这一件刚处理过」，谁、时刻不被改写（' + say(r) + '）');

  base(); s0 = miss();
  S.__throwOn = { auditMiss: 'database request timeout' };
  r = await call('o-a', { action: 'auditMissDone', id: 'am1' });
  S.__throwOn = null;
  ok(!r.ok && r.msg === '暂时办不了，请稍后再试' && miss() === s0, '★ 412-7 读 auditMiss 失败：回系统忙、不说不存在、不写（' + say(r) + '）');

  base(); s0 = miss();
  r = await call('o-a', { action: 'auditMissDone', id: 'am9' });
  ok(!r.ok && r.msg === '无权限或不存在' && miss() === s0, '★ 412-8 不存在的：同一句（' + say(r) + '）');

  console.log(bad ? '❌ d412 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d412 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
