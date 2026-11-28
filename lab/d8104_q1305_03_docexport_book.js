// -*- coding: utf-8 -*-
// d8104 · 问1305-03：list 页（及子包镜像 list-tool）「按日导单」runDocExport 带看板当前账 unit，与 exportNow 同口径；
//   改前三家档非运维领导在集采／本部点按日导流水、台账、提货、到货，请求不带 unit，服务端回落自营账，导出与屏上不一致。
//   unitrecon 的 unit 是内部单位名（另有口径），不带账本。反证 D8104_MUT=1 去掉带账本那行，必须红。
'use strict';
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
const MUT = process.env.D8104_MUT === '1';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const CALLS = [];
globalThis.wx = Object.assign(globalThis.wx || {}, {
  showLoading() {}, hideLoading() {}, showToast() {}, env: { USER_DATA_PATH: '/tmp' },
  getStorageSync() { return ''; }, setStorageSync() {}, removeStorageSync() {},
  cloud: Object.assign((globalThis.wx && globalThis.wx.cloud) || {}, { callFunction(o) { CALLS.push(o.data); return new Promise(() => {}); } })
});
const run = async (rel, book, selfMulti) => {
  const pg = mkPage(rel, { call: async () => [] });
  pg._tabHide = () => {};
  pg._bk = () => (book ? { book } : {});
  if (selfMulti) pg._multiBook = () => true;
  const out = {};
  for (const t of ['flow', 'ledger', 'pickup', 'arrival', 'unitrecon']) {
    CALLS.length = 0;
    pg.setData({ docStart: '2026-11-01', docEnd: '2026-11-20', fCust: '', fSpec: '' });
    pg.runDocExport(t);
    await new Promise(r => setTimeout(r, 5));
    out[t] = CALLS.filter(c => c && c.type === t)[0];
  }
  return out;
};
(async () => {
  console.log('\n【d8104】问1305-03 按日导单带账本' + (MUT ? '（反证）' : ''));
  for (const rel of ['pages/list/index.js', 'pages/list-tool/logic.js']) {
    if (rel === 'pages/list-tool/logic.js') {
      // 子包镜像：logic.js 不是 Page 入口，读源码核同一写法
      const s = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', rel), 'utf8');
      ok(/runDocExport\(type\) \{[\s\S]*?_exUnit\(\)[\s\S]*?exportXls\(ex\);/.test(s) && /_exUnit\(\) \{/.test(s), rel + '：runDocExport 带 _exUnit（镜像同写法）');
      continue;
    }
    let useRel = rel, tmp = '';
    if (MUT) {   // 反证：把 runDocExport 里带账本那行去掉（等于改前），写成同目录临时件跑完即删
      const f = path.join(__dirname, '..', 'miniprogram', rel), src = fs.readFileSync(f, 'utf8');
      const cut = src.replace("if (type !== 'unitrecon') { const u = this._exUnit(); if (u) ex.unit = u; }", '');
      if (cut === src) { console.log('锚点没找到'); process.exit(2); }
      tmp = path.join(path.dirname(f), '__d8104mut.js'); fs.writeFileSync(tmp, cut); useRel = 'pages/list/__d8104mut.js';
    }
    process.on('exit', () => { if (tmp) try { fs.unlinkSync(tmp); } catch (e) {} });
    const jc = await run(useRel, '集采分公司');
    for (const t of ['flow', 'ledger', 'pickup', 'arrival']) ok(jc[t] && jc[t].unit === '集采分公司', rel + ' 看板在集采：' + t + ' 导出带 unit=集采分公司（实 ' + JSON.stringify(jc[t] && jc[t].unit) + '）');
    ok(jc.unitrecon && jc.unitrecon.unit === undefined, rel + '：unitrecon 不带账本 unit');
    const hq = await run(useRel, '物资贸易总部');
    ok(hq.flow && hq.flow.unit === '物资贸易总部' && hq.pickup.unit === '物资贸易总部', rel + ' 看板在本部：带 unit=物资贸易总部');
    const sf = await run(useRel, '', false);
    ok(sf.flow && sf.flow.unit === undefined, rel + ' 单账本岗位在自营：不带 unit（同 exportNow）');
  }
  console.log(bad ? '❌ d8104 有 ' + bad + ' 处不对' : '✅ d8104 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
