'use strict';
// -*- coding: utf-8 -*-
// d7321 · 问1004-123（B08「哪个规格还能撑几天」首句不是结论）：getRunout 没点规格时，工具逐规格算好、从短到长排，首句直接给「撑得最短的是 X，约 N 天」。
//   分诊：错在工具侧统一输出格式（旧版回「请说是哪个规格」＝首句无数无结论），不动守则、不动判分、不写特判。
//   反证 MUT_OLD=1：把新分支撤回旧句 → 首句必红。点了规格的老路径不变（对照）。
const D = require('./d7300_q1004_wu_common');
const { K, S, ok, note } = D;
const MUT = process.env.MUT_OLD === '1';
(async () => {
  D.seedAll();
  const ai = K.L.load('cloudfunctions/ai/index.js', { replace: [{ from: 'function envLazy(me) {', to: 'module.exports.__envLazy = envLazy;\nfunction envLazy(me) {' }] });
  const asst = require(K.L.ROOT + '/cloudfunctions/ai/assistant.js');
  const run = async (id, args) => { const me = Object.assign({}, S.users.find(u => u._openid === id)); return asst.answer(me, 'runout', args, '2026-09-20', ai.__envLazy(me)); };
  const run0 = await run('o-pt', {});
  ok(/^在库 1 个规格近 14 天都没有出库/.test(run0.text), '近 14 天没出库：首句直说算不出（' + run0.text.slice(0, 30) + '）');
  S.orders.push({ _id: 'oR1', code: 'CKR1', mode: 'out', date: '2026-09-18', createTime: new Date('2026-09-18T08:00:00+08:00'), orgUnit: '贸易分公司', verified: true, party: 'FAKE_客户S', items: [{ spec: 'Φ16×12000', grade: 'HRB400E', weight: 1.4, pieces: 1 }], totalWeight: 1.4 });
  const first = t => String(t || '').trim().split(/[。！？\n]/)[0] || '';
  for (const id of ['o-pt', 'o-bt', 'o-kt']) {
    let r = await run(id, {});
    if (MUT) r = { text: '请说是哪个规格，我才能算能撑几天。', table: [] };
    const f = first(r.text);
    ok(/\d/.test(f) && !/^请/.test(f), id + ' 没点规格：首句是结论且带数（' + f.slice(0, 40) + '）');
    ok(r.table && r.table.length >= 1 && r.table[0].规格, id + ' 没点规格：表里按规格逐行给数（' + (r.table || []).length + ' 行）');
    ok(!/集采|11\.000/.test(JSON.stringify(r)), id + ' 没点规格：不带集采账的数');
  }
  const rw = await run('o-pt', {});
  ok(/^撑得最短的是 Φ16×12000，约 \d+ 天/.test(rw.text), '有出库：首句「撑得最短的是 X，约 N 天」（' + rw.text.slice(0, 40) + '）');
  const r2 = await run('o-pt', { spec: 'Φ16×12000' });
  ok(/Φ16×12000 在库 \d+\.\d{3} 吨/.test(r2.text), '点了规格：老路径不变（' + r2.text.slice(0, 40) + '）');
  note('没点规格回包：' + JSON.stringify((await run('o-pt', {})).text).slice(0, 120));
  K.finish('d7321' + (MUT ? '（反证 MUT_OLD=1）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
