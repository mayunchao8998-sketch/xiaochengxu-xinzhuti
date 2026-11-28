'use strict';
process.env.V15_UNIT = process.env.V15_UNIT || '贸易分公司';
// -*- coding: utf-8 -*-
// d8105 · 问1305-04：改单（applyRequest edit）对带付款方式的单位（集采、本部）出库单与建单、计划同一把价闸——把销售单价清成 0 提交一律拒；
//   自营仍走原闸（不能没有销售单价）；外部寄存货主（无付款方式）单价仍可不填；有价照过。
//   反证 D8105_MUT=1 改回「有货主就免价」，必须红。
const path = require('path'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv'; process.env.UNITSTOCK_LEGACY_NEW = '1';
const C = require('./v15chain');
const { S, ok, seed, as, finish } = C;
const L = require('./load');
const MUT = process.env.D8105_MUT === '1';
const rep = MUT ? [{ from: 'const noPriceEdit = planPriceMsg(order.stockOwner, items, order.mode);', to: "const noPriceEdit = order.stockOwner ? '' : missingSalePrice(items, order.mode);" }] : [];
const api = L.load('cloudfunctions/api/index.js', { replace: rep });
const call = async (who, ev) => { as(who); return api.main(Object.assign({ _fv: 2 }, ev)); };
const SPEC = 'Φ16×12000', JC = '集采分公司', BB = '物资贸易总部', EXT = 'FAKE_外部货主';
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
let seq = 0;
(async () => {
  console.log('\n【d8105】问1305-04 改单价闸' + (MUT ? '（反证）' : ''));
  const owners = [['J', JC], ['B', BB], ['S', ''], ['E', EXT]];
  seed(X => {
    X.users.push({ _id: 'U_FAKE_ed', _openid: 'FAKE_ed', name: 'FAKE_人91', role: 'sales', status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: '贸易分公司' });
    C.ROLE_OF.FAKE_ed = 'sales'; C.NAME_OF.FAKE_ed = 'FAKE_人91';
    X.orders = owners.map(([k, o]) => ({ _id: 'O' + k, code: 'O' + k, mode: 'out', date: '2026-11-10', voided: false, verified: true, stockOwner: o, orgUnit: o || '贸易分公司', salesOpenid: 'FAKE_ed', createdBy: 'FAKE_ed', createdByName: 'FAKE_人91', party: 'FAKE_方', wxStatus: 'done', wbConfirmed: true, items: [{ spec: SPEC, grade: 'HRB400E', weight: 5, pieces: 3, salePrice: 3300 }], totalWeight: 5 }));
  });
  const edit = async (id, price) => { S.requests = (S.requests || []).filter(x => x.status !== 'pending'); return call('FAKE_ed', { action: 'applyRequest', type: 'edit', orderId: id, reqId: 'rq-d8105-' + String(++seq).padStart(8, '0'), reason: 'FAKE_改价', changes: { items: [{ spec: SPEC, grade: 'HRB400E', weight: 5, pieces: 3, salePrice: price }] } }); };
  let r = await edit('OJ', 3300);
  console.log('  控制：集采有价改单 → ' + JSON.stringify(r).slice(0, 120));
  for (const [k, name] of [['J', '集采'], ['B', '本部']]) {
    r = await edit('O' + k, 0);
    ok(r.ok === false && /没填单价|没有销售单价/.test(msg(r)), name + '出库单改单清价：拒　' + msg(r));
  }
  r = await edit('OS', 0);
  ok(r.ok === false && /不能没有销售单价/.test(msg(r)), '自营改单清价：仍拒原话术　' + msg(r));
  r = await edit('OE', 0);
  ok(!/没填单价|没有销售单价/.test(msg(r)), '外部寄存货主改单清价：价闸不拦（仍可不填）　' + msg(r));
  S.requests = (S.requests || []).filter(x => x.status !== 'pending');
  r = await edit('OB', 3300);
  ok(!/没填单价|没有销售单价/.test(msg(r)), '本部有价改单：价闸放行　' + msg(r));
  finish('d8105');
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
