// -*- coding: utf-8 -*-
// d8106 · 问1305-05：导出（非 unitrecon）event.unit 传了不认识的值（非三本账名、非空），一律拒，不静默忽略后出默认账。
//   空、不传、三本账名照旧；unitrecon 的 unit 是单位名，不在此判。反证 D8106_MUT=1 撤掉未知 unit 闸，必须红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
process.env.UNITSTOCK_LEGACY_NEW = '1';
const L = require('./load'); const { load, S, as } = L;
L.stub.uploadFile = async o => ({ fileID: 'cloud://lab/' + o.cloudPath });
const MUT = process.env.D8106_MUT === '1';
const GATE_FROM = "if (type !== 'unitrecon' && event && event.unit !== undefined && event.unit !== null && event.unit !== '' && event.unit !== '集采分公司' && event.unit !== '物资贸易总部' && event.unit !== SELF_BOOK) return { ok: false, msg: '没有权限导出这本账' };";
const U = (id, role, unit) => ({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true, orgUnit: unit });
let n = 0, bad = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d8106】问1305-05 未知 unit 拒' + (MUT ? '（反证）' : ''));
  const mod = load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF].filter(Boolean), replace: MUT ? [{ from: GATE_FROM, to: '' }] : [] });
  const Y = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 4);
  const run = async (oid, type, unit) => {
    Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
    S.users = [U('a', 'admin', ''), U('k0', 'keeper', ''), U('bm', 'boss', '贸易分公司')];
    S.orders = []; S.prices = []; S.plans = []; S.exports = []; S.oplogs = []; S.counters = []; S.switches = []; S.millstock = []; S.binder_marks = [];
    as(oid); const ev = { type, start: Y + '-01-01', end: Y + '-01-31' }; if (unit !== undefined) ev.unit = unit; return mod.main(ev);
  };
  for (const oid of ['o-a', 'o-k0', 'o-bm']) for (const type of ['ledger', 'sfc', 'flow']) {
    for (const bad1 of ['不存在的单位', '山晋国际', 123, {}]) {
      const r = await run(oid, type, bad1);
      ok(r && r.ok === false && /没有权限导出这本账/.test(r.msg || ''), oid + ' ' + type + ' unit=' + JSON.stringify(bad1) + ' 拒　' + ((r && r.msg) || 'ok').slice(0, 30));
    }
  }
  const r0 = await run('o-a', 'ledger'); ok(!/没有权限导出这本账/.test((r0 && r0.msg) || ''), '运维不传 unit 照出');
  const r1 = await run('o-a', 'ledger', ''); ok(!/没有权限导出这本账/.test((r1 && r1.msg) || ''), '运维 unit 空串照出');
  const r2 = await run('o-a', 'ledger', '集采分公司'); ok(!/没有权限导出这本账/.test((r2 && r2.msg) || ''), '运维点集采照出');
  console.log('\n' + (bad ? '❌ d8106 有 ' + bad + ' 处不对（共 ' + n + ' 项）' : '✅ d8106 全部通过（' + n + ' 项）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
