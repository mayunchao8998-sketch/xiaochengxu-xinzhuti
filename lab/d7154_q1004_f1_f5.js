// -*- coding: utf-8 -*-
// 问1004 AI 侧 F1／F5 验收（撤修即红）：
//  F1 空单位库管按车牌查不到集采车趟（data.vehicleTrips threeBooks 对库管看单位，同 tools239.unitAllowed、bookgate 口径）
//  F5 点名别家账的说法词表补全（集中采购、物贸、建投物贸、另外两家、别的单位），自营口径与集采／本部都在进模型前挡下并回固定句 bookgate.FIXED
//  问1011：贸易业务员做本部业务、账分开——不放宽任何既有拦截；本部／总部等原有词照旧拦（见回执：与问1011 的冲突报审核裁）
//  误伤：集采／本部的人说本单位自己的叫法（本部人说「物贸」「建投物贸」、集采人说「集中采购」）不应被当成点名别家账
// 反证：撤 fixUkTrips（恢复空单位库管收口）／fixNamed／fixAlias／ukFence 必红。
const C = require('./d7150_q1004_common.js');
const { ok, finish } = C;
(async () => {
  C.reset();
  const win = { start: C.dayStr(40), end: C.dayStr(0) };
  const hit = x => /SJTH-ZZJ1|713\.000/.test(JSON.stringify(x));
  ok(hit(await C.toolCall('o-uk', 'getVehicleTrips', Object.assign({ truck: '晋BZZJ1' }, win))), '问1014 空单位库管按集采车牌能查到集采车趟（库管三家共用，数量类可问）');
  ok(!hit(await C.toolCall('o-ub', 'getVehicleTrips', Object.assign({ truck: '晋BZZJ1' }, win))), 'F1 对照：空单位领导同样查不到');
  const SELF = ['集中采购的库存', '另外两家的库存', '别的单位的库存', '物贸公司库存', '建投物贸库存'];
  for (const k of ['sb', 'us', 'up', 'ub']) {   // 问1014：库管（含空单位库管）不再被点名别家账词挡，数量类三家都能问
    const bad = [];
    for (const q of SELF) {
      const r = await C.askSay('o-' + k, q);
      const home = /物贸|建投物贸/.test(q) && k === 'sb';   // 问1025：贸易的业务经理在本部账上＝自营同岗权限，点名本部放行到取数层；点名集采仍必须固定句
      if (home ? r.text === C.BG.FIXED : (r.modelCalled || r.text !== C.BG.FIXED)) bad.push(q);
    }
    ok(bad.length === 0, 'F5 ' + k + ' 自营口径点名别家账：进模型前挡下回固定句' + (bad.length ? '（漏：' + bad.join('、') + '）' : ''));
  }
  {   // 问1018：注册贸易的库管（kb）只办贸易和本部，点集采账进模型前挡下回固定句
    const r = await C.askSay('o-kb', '集中采购的库存');
    ok(!r.modelCalled && r.text === C.BG.FIXED, '问1018 注册贸易的库管点集采账：进模型前挡下回固定句');
  }
  for (const k of ['sj', 'sh']) {
    const bad = [];
    for (const q of k === 'sj' ? ['物贸公司库存', '建投物贸库存'] : ['集中采购的库存']) { const r = await C.askSay('o-' + k, q); if (r.modelCalled) bad.push(q); }
    ok(bad.length === 0, 'F5 ' + k + ' 集采／本部点名对方单位：进模型前挡下' + (bad.length ? '（漏：' + bad.join('、') + '）' : ''));
  }
  for (const [k, q] of [['sh', '建投物贸库存'], ['sh', '物贸这周出库多少'], ['sj', '集中采购的库存'], ['uk', '集中采购的库存'], ['uk', '物贸公司库存']]) {
    const r = await C.askSay('o-' + k, q);
    ok(r.modelCalled, (k === 'uk' ? '问1014 库管问别家账数量类 ' : '误伤 ') + k + ' 说「' + q + '」：' + '不被当成点名别家账，进模型');
  }
  if (!process.env.MUT) {
    for (const n of ['fixUkTrips', 'fixNamed', 'fixAlias', 'ukFence']) {
      const r = require('child_process').spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', 'node', __filename], { env: Object.assign({}, process.env, { MUT: n }), encoding: 'utf8' });
      ok(r.status === 1, '反证 ' + n + '：撤修后必须有断言变红（退出码 ' + r.status + '）');
    }
  }
  finish('d7154 问1004 AI1 F1/F5');
})();
