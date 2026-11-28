// d1173 · 2026-10-10：权限同 sfc 现有可见岗位（库管/领导/运维，不扩）；没有出库的行对不上任何一本，留空不造数据；页面无新增入口
const C = require('./d117x_common'); const ok = C.mkOk();
(async () => {
  console.log('\n【d1173】权限、留空、页面');
  C.seed();
  C.S.users.push({ _id: 'a', _openid: 'o-a', name: 'FAKE_运维', role: 'admin', status: 'active', phoneVerified: true });
  for (const [who, role, good] of [['o-k', '库管', true], ['o-b', '公司领导', true], ['o-a', '运维', true], ['o-s', '业务经理', false]]) {
    const { r } = await C.gen(who, '2026-09-01', '2026-09-30');
    ok(!!r.ok === good, role + (good ? ' 能导' : ' 被拒：' + r.msg));
  }
  const { ws } = await C.gen('o-k', '2026-09-01', '2026-09-30');
  // 行：5=Φ16 有出库、6=Φ12 有出库、7=Φ20 无出库
  ok(ws.U5 && ws.U5.v && ws.U6 && ws.U6.v, '有出库的行有状态');
  ok(ws.U7 && ws.U7.v === '' && /Φ20/.test(ws.C7.v), '本期没出库的行（Φ20）装订状态留空，不造数据');
  const pj = C.fs.readFileSync(C.path.join(__dirname, '..', 'miniprogram/pages/sfc/index.js'), 'utf8');
  ok(!/装订状态|binder_marks|qBinder/.test(pj), '小程序 sfc 页没有表格，不新增取数入口（装订状态只在导出的 xlsx 里）');
  if (ok.bad()) { console.log('❌ d1173 失败 ' + ok.bad()); process.exit(1); } console.log('✅ d1173 通过');
})();
