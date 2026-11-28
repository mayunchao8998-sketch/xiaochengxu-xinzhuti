'use strict';
// -*- coding: utf-8 -*-
// d5040 配套子进程（问383-3 钉 6b，Fable 裁定 d4040 并入 d5040）：服务端按货主发钱。
//   问199-全去钱：服务端不返回，前端整块不渲染（两层）。本部留钱（带 FIFO 货值 worth），集采的行、规格、流水不带任何资金键。
//   调用人用运维（看得到全部货源，不是集采四岗），否则 consignNoMoney／csNoMoney 的深删会让「货主维度」的钉空绿。
//   反证：D5040_SRV_MUT=0 去掉 worth 只给本部的闸（集采也发）；=1 每行都加 worth:1。必须红，且只红集采（失败行里不许出现本部）。
//   本部那边另有：总览行 worth、详情每规格 worth、详情合计＝FIFO 剩余层货值（30 吨×3000 出 5 吨＝75000 元）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, sentReset, finish, as } = C;
const L = require('./load');
const MI = process.env.D5040_SRV_MUT === undefined ? -1 : Number(process.env.D5040_SRV_MUT);
const JC = '集采分公司', BB = '物资贸易总部', SPEC = 'Φ16×12000';
const api = L.load('cloudfunctions/api/index.js', { replace: MI === 0 ? [{ from: "if (String(owner || '') !== '物资贸易总部') return null;", to: '' }] : MI === 1 ? [{ from: 'list.push(row);', to: 'row.worth = 1; list.push(row);' }, { from: 'if (Number.isFinite(w)) o.worth = w; else if (wb && !(Number(x.left) > 0)) o.worth = 0;', to: 'o.worth = 1;' }] : [] });
const raw = async (who, a, d) => { as(who); const r = await api.main(Object.assign({ action: a }, d || {})); return r && r.ok && r.data ? Object.assign({ ok: true }, r.data) : r; };
const MONEY = /price|amount|cost|profit|fee|freight|quote|worth|value/i;
const moneyKeys = (v, p) => { p = p || ''; if (Array.isArray(v)) return [].concat.apply([], v.map((x, i) => moneyKeys(x, p + '[' + i + ']'))); if (v && typeof v === 'object') return [].concat.apply([], Object.keys(v).map(k => (MONEY.test(k) ? [p + '.' + k] : []).concat(moneyKeys(v[k], p + '.' + k)))); return []; };
const okk = (m, c, d) => ok(c, m + (c || !d ? '' : '　' + d));

seed(X => {
  let i = 0;
  const U = (oid, role, unit) => { X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (60 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit }); C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name; };
  U('FAKE_TOPboss', 'admin', C.IC); U('FAKE_BBboss', 'boss', BB);
  const mk = (id, mode, owner, w) => ({ _id: id, code: id, mode, date: '2026-10-20', voided: false, verified: true, settleStatus: 'settled', stockOwner: owner, orgUnit: owner, party: 'FAKE_方', wxStatus: 'done', wbConfirmed: true, items: [{ spec: SPEC, grade: 'HRB400E', weight: w, pieces: w, settled: true, costPrice: 3000, costAmount: w * 3000 }], totalWeight: w, totalCost: w * 3000 });
  X.orders = [mk('J1', 'in', JC, 40), mk('J2', 'out', JC, 4), mk('B1', 'in', BB, 30), mk('B2', 'out', BB, 5)];
});

(async () => {
  sentReset();
  const l = await raw('FAKE_TOPboss', 'qOwnerStock', {});
  okk('运维看得到货源总览', l.ok && Array.isArray(l.owners), JSON.stringify(l).slice(0, 160));
  const jr = ((l.owners || []).filter(x => x.name === JC)[0]), br = ((l.owners || []).filter(x => x.name === BB)[0]);
  okk('集采：总览有这一行', !!jr);
  okk('集采：总览行不带任何资金键', !!jr && moneyKeys(jr).length === 0, JSON.stringify(jr));
  const jd = await raw('FAKE_TOPboss', 'qOwnerStock', { owner: JC });
  okk('集采：详情读得到', jd.ok && Array.isArray(jd.specs) && jd.specs.length > 0, JSON.stringify(jd).slice(0, 160));
  okk('集采：详情规格、流水不带任何资金键', jd.ok && moneyKeys({ s: jd.specs, f: jd.flow }).length === 0, JSON.stringify(moneyKeys({ s: jd.specs, f: jd.flow })));
  okk('本部：总览行带 worth（FIFO 剩余层 25 吨×3000＝75000 元）', !!br && br.worth === 75000, JSON.stringify(br));
  const bd = await raw('FAKE_TOPboss', 'qOwnerStock', { owner: BB });
  okk('本部：详情每规格带 worth＝75000', bd.ok && bd.specs.length > 0 && bd.specs.every(s => s.worth === 75000), JSON.stringify(bd.specs));
  const bb = await raw('FAKE_BBboss', 'qOwnerStock', { owner: BB });
  okk('本部领导自己看也带 worth', bb.ok && bb.specs.every(s => s.worth === 75000), JSON.stringify(bb).slice(0, 160));
  finish('d5040-srv6b');
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
