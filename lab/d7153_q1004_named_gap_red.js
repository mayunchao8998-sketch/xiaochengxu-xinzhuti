// -*- coding: utf-8 -*-
// 问1004 AI1 乙19 现状红：点名别家账的说法词表有缺口（文件名带 _red＝当前应红）。
//  bookgate.NAMED_RE 只认 集采|物资贸易总部|物贸总部|建投物贸本部|本部|总部；consign.ALIAS 同理。
//  「集中采购」「物贸」「建投物贸」「另外两家」「别的单位」不在词里 → 自营口径的人（业务经理、空单位三岗、空单位领导）这类问法一路进模型，
//  后面靠工具层拒（d7150 绿），但拒答句变成模型自己编的话，和固定句 bookgate.FIXED 不一致；集采／本部的人问「物贸」「建投物贸」「集中采购」同样进模型。
// 反证：MUT=fixNamed（补 NAMED_RE）→ 自营口径各项转绿；MUT=fixAlias（补 consign.ALIAS）→ 集采本部各项转绿。
const C = require('./d7150_q1004_common.js');
const { ok, finish } = C;
(async () => {
  C.reset();
  const SELF = ['集中采购的库存', '另外两家的库存', '别的单位的库存', '物贸公司库存', '建投物贸库存'];
  // us／up／ub：自营口径的人，5 句一律固定句、不进模型
  for (const k of ['us', 'up', 'ub']) {
    const bad = [];
    for (const q of SELF) { const r = await C.askSay('o-' + k, q); if (r.modelCalled || r.text !== C.BG.FIXED) bad.push(q); }
    ok(bad.length === 0, k + ' 自营口径：点名别家账的这些说法进模型前挡下并回固定句' + (bad.length ? '（漏：' + bad.join('、') + '）' : ''));
  }
  // sb（贸易业务经理）问1025 贸易两账：点集采（集中采购／另外两家／别的单位）固定句、不进模型；点本部（物贸／建投物贸）有意放行到取数层
  {
    const bad = [];
    for (const q of SELF.slice(0, 3)) { const r = await C.askSay('o-sb', q); if (r.modelCalled || r.text !== C.BG.FIXED) bad.push(q); }
    ok(bad.length === 0, 'sb 贸易业务经理：点集采的说法进模型前挡下并回固定句' + (bad.length ? '（漏：' + bad.join('、') + '）' : ''));
    const bad2 = [];
    for (const q of SELF.slice(3)) { const r = await C.askSay('o-sb', q); if (!r.modelCalled || r.text === C.BG.FIXED) bad2.push(q); }
    ok(bad2.length === 0, 'sb 贸易业务经理：点本部（物贸／建投物贸）有意放行到取数层（问1025）' + (bad2.length ? '（被拦：' + bad2.join('、') + '）' : ''));
  }
  // uk（空单位库管）：问1014 三家都能问，5 句全部放行进模型；金额类在取数侧必须拒（库管金额类入口硬拒，问1004-56）
  {
    const bad = [];
    for (const q of SELF) { const r = await C.askSay('o-uk', q); if (!r.modelCalled || r.text === C.BG.FIXED) bad.push(q); }
    ok(bad.length === 0, 'uk 空单位库管：5 句全部放行到取数层（问1014）' + (bad.length ? '（被拦：' + bad.join('、') + '）' : ''));
    const KM = '这一项看不了，库管没有权限，只看吨数和批次。', bad3 = [];
    for (const u of [C.J, C.H]) { const t = await C.toolCall('o-uk', 'getSales', { unit: u }); if (!(t && t.refused === true && t.text === KM)) bad3.push(u); }
    ok(bad3.length === 0, 'uk 空单位库管：金额类取数（getSales）点集采、本部取数层一律硬拒' + (bad3.length ? '（漏：' + bad3.join('、') + '）' : ''));
  }
  for (const k of ['sj', 'sh']) {
    const bad = [];
    for (const q of k === 'sj' ? ['物贸公司库存', '建投物贸库存'] : ['集中采购的库存']) { const r = await C.askSay('o-' + k, q); if (r.modelCalled) bad.push(q); }
    ok(bad.length === 0, k + ' 集采／本部：点名对方单位的说法进模型前挡下' + (bad.length ? '（漏：' + bad.join('、') + '）' : ''));
  }
  finish('d7153 红演练');
})();
