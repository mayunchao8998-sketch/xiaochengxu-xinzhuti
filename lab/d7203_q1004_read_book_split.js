// -*- coding: utf-8 -*-
// d7203 · 问1004 D3 读口分账：qPublicStock／qGuestQuotes／qGuestStock 只回调用者那本账的有货规格（不含 qWenxiStock 冻结、周报归 AI 系）
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const C = require('./d7124_q1004_w3_common.js');
const { L, S, FAM, NAME, TOK, SPEC, SUBJ, reset, ok, finish, call } = C;
const api = L.load('cloudfunctions/api/index.js', {});
const q = async (w, ev) => { const lg = console.log; console.log = () => {}; console.error = () => {}; try { reset(); return await call(api, w, ev); } finally { console.log = lg; } };
const foreignSpecs = own => FAM.filter(f => f !== own).map(f => SPEC[f]);
(async () => {
  console.log('\n【d7203】问1004 读口分账');
  // ① 有货规格
  for (const w of ['o-sb', 'o-pb', 'o-bb', 'o-sj', 'o-bj', 'o-sh', 'o-bh', 'o-e0', 'o-gs', 'o-jt']) for (const a of ['qPublicStock', 'qGuestQuotes']) {
    const own = SUBJ[w].fam; const r = await q(w, { action: a }); const s = JSON.stringify(r);
    const bad = foreignSpecs(own).filter(sp => s.indexOf(sp) >= 0);
    ok(bad.length === 0, SUBJ[w].n + ' ' + a + ' 不得带别账库存规格（实带 ' + (bad.join(',') || '无') + '）');
  }
  { const r = await q('o-nobody', { action: 'qPublicStock' }); const s = JSON.stringify(r);
    ok(r && r.ok === true && s.indexOf(SPEC['']) >= 0, '正向：未登录 qPublicStock 能看到自营有货规格 ' + SPEC['']);
    ok(s.indexOf(SPEC[C.J]) < 0 && s.indexOf(SPEC[C.H]) < 0, '未登录 qPublicStock 不得带集采、本部库存规格（实带 ' + [C.J, C.H].filter(f => s.indexOf(SPEC[f]) >= 0).map(f => NAME[f]).join(',') + '）'); }
  // ④ qGuestStock 对非客户
  for (const w of ['o-sj', 'o-kj', 'o-bj', 'o-sh', 'o-kh', 'o-bh']) {
    const own = SUBJ[w].fam; const r = await q(w, { action: 'qGuestStock' }); const s = JSON.stringify(r);
    ok(s.indexOf(SPEC['']) < 0, SUBJ[w].n + '（非客户）qGuestStock 不得带自营库存规格（疑似；实带 ' + (s.indexOf(SPEC['']) >= 0 ? '自营' : '无') + '）');
  }
  finish('d7203');
})();
