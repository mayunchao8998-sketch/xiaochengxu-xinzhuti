'use strict';
// -*- coding: utf-8 -*-
// 问1081-06：老单货主为空仍算自营（数据不动）；写口新加闸——集采账号批准计划时，计划货主为空不生成单（空会落进自营账）
const D = require('./d7535_q1082_book8');
const { F, live, world, call, api, WHO, msg } = D;
const { S } = F;
(async () => {
  const rec = F.makeRec('d7577');
  world();
  await live('jc', null);
  const done = S.plans.slice(-1)[0];
  const mk = (id, owner) => { const p = JSON.parse(JSON.stringify(done)); Object.assign(p, { _id: id, status: 'pending', stockOwner: owner }); ['orderId', 'orderIds', 'code', 'reviewBy', 'reviewTime'].forEach(k => delete p[k]); S.plans.push(p); return p; };
  const n0 = S.orders.length;
  mk('p-empty', '');
  const r = await call(api, WHO.jc.b, { action: 'reviewPlan', id: 'p-empty', pass: true });
  rec.chk('G1', '集采领导批货主为空的计划：被拒、提示选集采账本', '拒／集采账号建单必须选集采账本', msg(r), !!r && r.ok === false && /集采账本/.test(msg(r)));
  rec.chk('G2', '被拒后没有新增任何单据', String(n0), String(S.orders.length), S.orders.length === n0);
  rec.chk('G3', '被拒的计划仍是待批', 'pending', S.plans.find(p => p._id === 'p-empty').status, S.plans.find(p => p._id === 'p-empty').status === 'pending');
  mk('p-ok', '集采分公司');
  const r2 = await call(api, WHO.jc.b, { action: 'reviewPlan', id: 'p-ok', pass: true });
  rec.chk('G4', '货主是集采的计划不被这道闸拦（对照）', '不含「必须选集采账本」', msg(r2), !/集采账本/.test(msg(r2)));
  rec.finish();
})();
