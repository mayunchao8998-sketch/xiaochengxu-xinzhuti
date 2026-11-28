// d731 · 2026-10-04 文件类（任务书 §3.4）：api 收凭证文件——车辆照片/轨迹 carMedia（业务经理、库管在出库单详情页传；闻喜库不在 WENXI_ALLOW、调不到）
// ① 只认本页上传目录（carphoto/、track/）：别人的 fileID（payproof/、export/、wenxi/）、乱串、带 .. 的拒，单子一个字不改
// ② 重试幂等：同一批轨迹弱网重交不叠加；一次里重复的同一张只算一张
// ③ 越权：别人的单、客户、闻喜库、领导碰不了；读单失败不假成功
// ④（R1～R3 返修）action 只认字符串；只认本环境（S.__env 注入）；带 % 的（%2e%2e）、非字符串 fileID 一律拒
// 10-04 审核令：闻喜库保持原状——uploadWarehouseBill 的断言已撤（该动作恢复原样），d733 整份删；wxFilesOk 也恢复 c8907b1 原样，R4 断言已撤
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'FAKE_o-' + id, name: 'FAKE_人' + id, role, status: 'active', phoneVerified: true }, x || {});
const Y = 'FAKE_运城分公司';
const O = (id, x) => Object.assign({ _id: id, code: 'FAKE-' + id, date: '2026-10-04', mode: 'out', truck: 'FAKE_车1', voided: false, salesOpenid: 'FAKE_o-sB', salesManager: 'FAKE_人sB', orgUnit: Y, rev: 1,
  items: [{ spec: 'Φ16×9000', weight: 10, pieces: 5, salePrice: 3600 }], logs: [] }, x || {});
S.__env = 'FAKE-env1';
const H = 'cloud://FAKE-env1.FAKE-bkt/';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('k', 'keeper'), U('sB', 'sales', { orgUnit: Y }), U('sA', 'sales', { orgUnit: 'FAKE_晋中分公司' }), U('pu', 'purchase'), U('b', 'boss'), U('wx', 'wenxi'),
    U('g', 'guest', { company: 'FAKE_甲客户', companyKey: 'FAKE_甲客户', companyRole: 'staff' })];
  S.orders = [O('o1')];
  ['requests', 'counters', 'oplogs', 'reqResults', 'switches', 'stock', 'inventory'].forEach(c => { S[c] = []; });
}
const call = async (who, ev) => { as(who); return api.main(Object.assign({ _rawFiles: true }, ev.action === 'carMedia' ? { truck: 'FAKE_车1' } : {}, ev)); };
const snap = () => JSON.stringify(S.orders.find(x => x._id === 'o1'));
const F = (dir, n) => H + dir + 'FAKE_' + n + '.jpg';
(async () => {
  console.log('\n【d731】api 收凭证文件：目录、幂等、越权');
  const BADS = [F('payproof/', '流水'), 'cloud://FAKE_env/export/FAKE_成本.xlsx', F('wenxi/FAKE_单号/', 'bill'), 'FAKE_乱串', F('outbill/', '别目录'),
    H + 'track/../payproof/FAKE.jpg', 'https://FAKE.example/outbill/a.jpg',
    // R2：别的环境同目录、环境号加后缀；R3：%2e%2e 编码绕 ..
    'cloud://FAKE-env2.FAKE-bkt/track/FAKE.jpg', 'cloud://FAKE-env2.FAKE-bkt/carphoto/FAKE.jpg', 'cloud://FAKE-env1x.FAKE-bkt/track/FAKE.jpg',
    H + 'track/%2E%2E/payproof/FAKE.jpg', H + 'carphoto/%2e%2e/payproof/FAKE.jpg', H + 'track/FAKE%20a.jpg',
    // R1：文件项不是字符串
    [H + 'track/FAKE.jpg'], [H + 'carphoto/FAKE.jpg']];

  // ① 车辆照片 / 轨迹
  const m2 = [];
  for (const f of BADS.concat([F('track/', '错位')])) {
    seed(); const s0 = snap();
    const r = await call('FAKE_o-sB', { action: 'carMedia', id: 'o1', op: 'set', field: 'head', files: [f] });
    if (r.ok || snap() !== s0) m2.push('set ' + JSON.stringify(f).slice(0, 40) + '：' + (r.ok ? 'ok' : r.msg));
  }
  for (const f of BADS.concat([F('carphoto/', '错位'), [F('track/', 'ok'), F('payproof/', '流水')]])) {
    seed(); const s0 = snap();
    const r = await call('FAKE_o-sB', { action: 'carMedia', id: 'o1', op: 'addTracks', files: Array.isArray(f) && typeof f[1] === 'string' ? f : [f] });
    if (r.ok || snap() !== s0) m2.push('addTracks ' + JSON.stringify(f).slice(0, 40) + '：' + (r.ok ? 'ok' : r.msg));
  }
  ok(!m2.length, '★ 车辆照片只认 carphoto/、轨迹只认 track/：别人的客户流水、导出表、闻喜库单据、乱串、串目录、好坏混一批都拒，单子不改' + (m2.length ? '｜' + m2.join('｜') : ''));
  seed(); const h1 = await call('FAKE_o-sB', { action: 'carMedia', id: 'o1', op: 'set', field: 'head', files: [F('carphoto/', 'h')] });
  ok(h1.ok && S.orders[0].carMedia['FAKE_车1'].head === F('carphoto/', 'h'), '本页目录的车头照照常存');

  // ② 幂等
  seed();
  const T = [F('track/', '1'), F('track/', '2')];
  const t1 = await call('FAKE_o-sB', { action: 'carMedia', id: 'o1', op: 'addTracks', files: T });
  const t2 = await call('FAKE_o-sB', { action: 'carMedia', id: 'o1', op: 'addTracks', files: T });   // 弱网没收到回话，同一批再交
  const tr = S.orders[0].carMedia['FAKE_车1'].tracks;
  ok(t1.ok && t2.ok && tr.length === 2, '★ 同一批轨迹截图重交一次：单上仍是 2 张，不叠成 4 张（' + tr.length + '）');
  seed(); await call('FAKE_o-sB', { action: 'carMedia', id: 'o1', op: 'addTracks', files: [F('track/', '1'), F('track/', '1'), F('track/', '3')] });
  ok(S.orders[0].carMedia['FAKE_车1'].tracks.length === 2, '★ 一次里同一张交两遍只算一张');
  seed(); await call('FAKE_o-sB', { action: 'carMedia', id: 'o1', op: 'addTracks', files: T });
  await call('FAKE_o-sB', { action: 'carMedia', id: 'o1', op: 'removeTrack', files: [F('track/', '1')] });
  ok(JSON.stringify(S.orders[0].carMedia['FAKE_车1'].tracks) === JSON.stringify([F('track/', '2')]), '删一张轨迹照常删');

  // ③ 越权
  const m3 = {};
  for (const [who, ev] of [['FAKE_o-sA', { action: 'carMedia', id: 'o1', op: 'addTracks', files: T }], ['FAKE_o-sA', { action: 'carMedia', id: 'nope', op: 'addTracks', files: T }],
    ['FAKE_o-pu', { action: 'carMedia', id: 'o1', op: 'set', field: 'head', files: [F('carphoto/', 'x')] }]]) {
    seed(); const s0 = snap(); const r = await call(who, ev); m3[who + ' ' + ev.id] = r.ok ? 'ok' : r.msg; if (snap() !== s0) m3.changed = 1;
  }
  ok(Object.values(m3).every(x => x === '无权限或不存在'), '★ 别的分公司业务经理、物采碰出库单：和不存在同一句、单子不改（' + JSON.stringify(m3) + '）');
  const m4 = [];
  for (const who of ['FAKE_o-g', 'FAKE_o-wx', 'FAKE_o-b']) {
    seed(); const s0 = snap(); const r = await call(who, { action: 'carMedia', id: 'o1', op: 'addTracks', files: T });
    if (r.ok || snap() !== s0) m4.push(who + ' 轨迹：' + r.msg);
  }
  ok(!m4.length, '客户、闻喜库、领导传轨迹拒' + (m4.length ? '｜' + m4.join('｜') : ''));

  // ④ R1：数组 / 对象型 action 一律「不认识的操作」，单子不改
  const m5 = [];
  for (const [who, ev] of [['FAKE_o-sB', { action: ['carMedia'], id: 'o1', op: 'addTracks', files: T, truck: 'FAKE_车1' }], ['FAKE_o-sA', { action: ['qOrder'], id: 'o1' }],
    ['FAKE_o-g', { action: { toString: () => 'qOrder' }, id: 'o1' }], ['FAKE_o-wx', { action: ['qWenxiTasks'] }]]) {
    seed(); const s0 = snap(); const r = await call(who, ev);
    if (r.ok || r.msg !== '不认识的操作' || snap() !== s0) m5.push(who + ' ' + JSON.stringify(ev.action) + '：' + (r.ok ? 'ok' : r.msg));
  }
  ok(!m5.length, '★ R1 api 数组 / 对象型 action：一律「不认识的操作」、单子不改' + (m5.length ? '｜' + m5.join('｜') : ''));

  // 读单失败
  seed(); S.__throwOn = { orders: 'database request timeout' };
  const f1 = await call('FAKE_o-sB', { action: 'carMedia', id: 'o1', op: 'addTracks', files: T });
  S.__throwOn = null;
  ok(!f1.ok && !/无权限或不存在/.test(f1.msg), '读单超时：回失败，不说成「不存在」、不假成功（' + f1.msg + '）');

  console.log(bad ? '\n❌ d731 有 ' + bad + ' 条没过' : '\n✅ d731 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
