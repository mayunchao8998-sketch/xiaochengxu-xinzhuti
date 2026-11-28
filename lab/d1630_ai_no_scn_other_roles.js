// d1630 · E13c 条1：物采、库管、单位领导（含客户、运维、业务经理）详情不出「方案」块——定稿 22-AI贸易详情-岗位 这几帧没有，主仓 docs 无出处；只有公司领导出。服务端回包不动。
const X = require('./e13c_h.js'); const { ok, detail, secs, done } = X;
(async () => {
  const b = await detail('boss');
  ok(secs(b.h).includes('方案') && /class="scn/.test(b.h), '公司领导：方案块在');
  for (const w of ['purchase', 'keeper', 'unitboss', 'sales']) {
    const x = await detail(w);
    ok(!secs(x.h).includes('方案') && !/class="scn/.test(x.h), w + '：页面无方案块（viewRole=' + x.i.data.d.viewRole + '，回包方案 ' + x.i.data.d.scenarios.length + ' 条，数据不动）');
  }
  done('d1630');
})().catch(e => { console.log('ERR', e && e.stack || e); process.exit(1); });
