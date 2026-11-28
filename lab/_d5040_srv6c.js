'use strict';
// -*- coding: utf-8 -*-
// d5040 配套子进程（问383-4 钉 6c：取不到价不补 0；承 问383-3 钉 6b，Fable 裁定 d4040 并入 d5040）：服务端按货主发钱。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, sentReset, finish, as } = C;
const L = require('./load');
//   本部有一个规格有剩余吨但价表和单上都没价（FIFO 层里没它）：该规格对象无 worth 键、总览行无 worth 键；有价的规格照发。
//   反证 D5040_SRV_MUT=0：把赋值改回「|| 0」→ 无价规格被发 0、总览行也出 worth，必红。
const MI = process.env.D5040_SRV_MUT === undefined ? -1 : Number(process.env.D5040_SRV_MUT);
const BB = '物资贸易总部', S1 = 'Φ16×12000', S2 = 'Φ25×9000';
const api = L.load('cloudfunctions/api/index.js', { replace: MI === 0 ? [{ from: 'const w = wb ? wb[SA.key(x._id)] : undefined; if (Number.isFinite(w)) o.worth = w; else if (wb && !(Number(x.left) > 0)) o.worth = 0; return o;', to: 'if (wb) o.worth = wb[SA.key(x._id)] || 0; return o;' }, { from: 'st.every(function (x) { return !(Number(x.left) > 0) || Number.isFinite(wb[SA.key(x._id)]); })', to: 'true' }] : [] });
const raw = async (who, a, d) => { as(who); const r = await api.main(Object.assign({ action: a }, d || {})); return r && r.ok && r.data ? Object.assign({ ok: true }, r.data) : r; };
const okk = (m, c, d) => ok(c, m + (c || !d ? '' : '　' + d));
seed(X => {
  X.users.push({ _id: 'U_TOP', _openid: 'FAKE_TOPboss', name: 'FAKE_人70', role: 'admin', status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: C.IC }); C.ROLE_OF.FAKE_TOPboss = 'admin'; C.NAME_OF.FAKE_TOPboss = 'FAKE_人70';
  const mk = (id, mode, spec, w, priced) => ({ _id: id, code: id, mode, date: '2026-10-20', voided: false, verified: true, settleStatus: 'settled', stockOwner: BB, orgUnit: BB, party: 'FAKE_方', wxStatus: 'done', wbConfirmed: true, items: [Object.assign({ spec, grade: 'HRB400E', weight: w, pieces: w, settled: true }, priced ? { costPrice: 3000, costAmount: w * 3000 } : {})], totalWeight: w });
  X.orders = [mk('B1', 'in', S1, 30, true), mk('B2', 'out', S1, 5, true), mk('B3', 'in', S2, 10, false)];
});
(async () => {
  sentReset();
  const d = await raw('FAKE_TOPboss', 'qOwnerStock', { owner: BB });
  const a = (d.specs || []).filter(x => x.spec === S1)[0], b = (d.specs || []).filter(x => x.spec === S2)[0];
  okk('有价规格照发 worth＝75000', !!a && a.worth === 75000, JSON.stringify(d.specs));
  okk('有剩余吨、取不到价的规格：有这一行且有结存', !!b && b.left > 0, JSON.stringify(d.specs));
  okk('无价规格：对象里没有 worth 键（不补 0）', !!b && !('worth' in b), JSON.stringify(b));
  const l = await raw('FAKE_TOPboss', 'qOwnerStock', {});
  const r = (l.owners || []).filter(x => x.name === BB)[0];
  okk('总览行：任一有剩余吨的规格缺值 → 整行不发 worth', !!r && !('worth' in r), JSON.stringify(r));
  finish('d5040-srv6c');
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
