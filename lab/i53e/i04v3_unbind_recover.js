// i04 绑错撤回：解除 / 换绑后旧微信还能不能用（api + ai + export + settle）；退役 openid 复用；移除记录绕 I8
const path0 = require('path');
process.env.NODE_PATH = [path0.join(__dirname, '..', 'node_modules'), path0.join(__dirname, '..', 'vendor/node_modules')].join(path0.delimiter);
require('module').Module._initPaths();
const H = require('./_h');
const { S, ok, call, oid, J, U, base, MIG, ADM, BOSS, KP, SA, GA, GB, load, as } = H;
const ai = load('cloudfunctions/ai/index.js'), ex = load('cloudfunctions/export/index.js'), st = load('cloudfunctions/settle/index.js');
const X = oid('wrongX'), P = oid('ownerP'), P2 = oid('ownerP2'), Q = oid('succQ');
const revFrom = (u, o) => { const x = (u.revokedOpenids || []).find(y => y === o || (y && y.oid === o)); return x === undefined ? null : (typeof x === 'string' ? 'wrong(老格式)' : x.from); };
const tk = async o => (await call(o, { action: 'bindTicket' })).data.code;
async function probeAll(o) {
  const out = {};
  out.me = await call(o, { action: 'me' });
  out.qTodo = await call(o, { action: 'qTodo' });
  as(o); out.ai = await ai.main({ action: 'assistant', question: '今天出库多少' }).catch(e => ({ ok: false, msg: e.message }));
  as(o); out.export = await ex.main({ type: 'flow' }).catch(e => ({ ok: false, msg: e.message }));
  as(o); out.settle = await st.main({ action: 'x' }).catch(e => ({ ok: false, msg: e.message }));
  return out;
}
const denied = p => !(p.me.ok && p.me.data.user) && !p.qTodo.ok && !p.ai.ok && !/未启用|无权|未知/.test('') | (!/账号未启用/.test(p.export.msg || '') ? false : true) && /未启用|无权/.test(p.settle.msg || '');
(async () => {
  console.log('\n== 绑错 → 解除：错绑那台在四个云函数里都失去身份 ==');
  base([MIG('m1', { name: '韩会计', role: 'keeper', phone: '13911112222', phoneVerified: true })]);
  await call(ADM, { action: 'adminBindUser', id: 'm1', code: await tk(X), basis: '当面核对' });
  let p = await probeAll(X);
  ok(p.me.data.user && p.me.data.user.name === '韩会计' && p.qTodo.ok, '（前提）错绑后 X 是韩会计');
  let r = await call(ADM, { action: 'adminUnbindUser', unbindKind: 'unbind', id: 'm1', basis: '绑错人' });
  ok(r.ok, '解除成功');
  p = await probeAll(X);
  ok(!(p.me.data && p.me.data.user) && !p.qTodo.ok && !p.ai.ok && !p.export.ok && !p.settle.ok,
    '解除后 X：me=' + J(p.me.data && p.me.data.user) + ' qTodo=' + p.qTodo.msg + ' ai=' + p.ai.msg + ' export=' + p.export.msg + ' settle=' + p.settle.msg);
  r = await call(X, { action: 'register', name: '韩会计', role: 'keeper', orgUnit: '仓储物流分公司', phone: '13911112222' });
  ok(!r.ok || !(r.data && r.data.user && r.data.user.status === 'active'), '解除后 X 自己 register 不会直接回到在职：' + (r.msg || J(r.data).slice(0, 80)));
  r = await call(X, { action: 'bindTicket' });
  // 【v3 改期望】5dp ③：解除的仍算占用、能要码，但只能绑回原账号 m1——拿码去绑别的账号必须拒
  ok(r.ok, '【v3 改期望】X 解除后能要码：' + (r.msg || 'ok'));
  S.users.push(MIG('m9', { name: '别的待认领', role: 'keeper', phone: '13911119999' }));
  const bx = r.ok ? await call(ADM, { action: 'adminBindUser', id: 'm9', code: r.data.code, basis: '当面核对' }) : { ok: false, msg: '无码' };
  ok(!bx.ok && bx.msg === '这个微信已被解除，只能绑回原账号' && !U('m9')._openid, 'X 拿码绑到别的账号被拒：' + (bx.msg || 'ok 绑上了'));
  ok(!(U('m1').retiredOpenids || []).includes(X) && revFrom(U('m1'), X) === 'unbind', '【v3 改期望：对象格式】错绑 openid 进 revokedOpenids（from=unbind），不进 retiredOpenids');

  console.log('\n== 换绑错（本人 P → 冒名 X）→ 运维纠正的两种办法 ==');
  base([{ _id: 'k1', _openid: P, name: '钱库管', role: 'keeper', status: 'active', phone: '13900000051' }]);
  r = await call(ADM, { action: 'adminBindUser', id: 'k1', code: await tk(X), basis: '电话核对', rebind: true, rebindKind: 'self' });   // 【53c④改：补原因】运维误当本人换手机
  ok(r.ok, '（前提）误换绑 P→X（self）：' + (r.msg || 'ok'));
  p = await probeAll(P);
  ok(!p.qTodo.ok && !p.ai.ok && !p.export.ok && !p.settle.ok, '换绑后本人旧微信 P 全拒：' + [p.qTodo.msg, p.ai.msg, p.export.msg, p.settle.msg].join(' / '));
  // 办法 A：直接换绑回 P（纠正错绑 wrong）
  const tP = await call(P, { action: 'bindTicket' });
  console.log('    P 要码：' + (tP.ok ? 'ok' : tP.msg));
  r = tP.ok ? await call(ADM, { action: 'adminBindUser', id: 'k1', code: tP.data.code, basis: '当面核对', rebind: true, rebindKind: 'wrong' }) : { ok: false, msg: '要不到码：' + tP.msg };
  ok(r.ok && U('k1')._openid === P, '【存疑】办法 A：本人 P 能被换绑回来', '实际 ' + (r.msg || 'ok') + '；k1._openid=' + (U('k1')._openid === X ? 'X' : U('k1')._openid === P ? 'P' : '?'));
  p = await probeAll(X);
  ok(!p.qTodo.ok && !p.ai.ok && !p.export.ok && !p.settle.ok, '办法 A（直接换绑回 P）：X 全拒');
  ok(!(U('k1').retiredOpenids || []).includes(X), '办法 A：冒名 X 不应进 retiredOpenids（仍算本人）', 'retiredOpenids=' + J((U('k1').retiredOpenids || []).map(s => s.slice(0, 8))) + '（X 的单、X 以后的单都会算钱库管的）');
  // 看 X 以后提的单会不会算进钱库管「我的」
  S.users.push({ _id: 'xnew', _openid: X, name: '冒名人', role: 'sales', status: 'active', phone: '13900000099' });
  S.requests = [{ _id: 'rq1', kind: 'profile', _openid: X, status: 'pending', name: '冒名人新申请', createTime: new Date() }];
  const mine = await call(P, { action: 'listRequests', mine: true });
  ok(!/冒名人新申请/.test(J(mine)), '办法 A 后：X 另开账号提的申请不出现在钱库管的「我的申请」里', 'listRequests 回包含 X 的申请：' + (mine.msg || '见 data'));

  console.log('\n== 退役 openid 被转手：本人换绑 P→P2 后，P 这个微信被运维绑给另一个人 Q 的账号 ==');
  base([{ _id: 's1', _openid: P, name: '李业务', role: 'sales', status: 'active', phone: '13900000061' },
        MIG('s2', { name: '新业务', role: 'sales', phone: '13900000062' })]);
  await call(ADM, { action: 'adminBindUser', id: 's1', code: await tk(P2), basis: '当面核对', rebind: true, rebindKind: 'self' });   // 【53c④改：补原因】
  const tP2 = await call(P, { action: 'bindTicket' });
  r = tP2.ok ? await call(ADM, { action: 'adminBindUser', id: 's2', code: tP2.data.code, basis: '当面核对' }) : { ok: false, msg: '要码即拒：' + tP2.msg };
  ok(!r.ok, '已在别人 retiredOpenids 里的微信不许再绑到另一账号：' + (r.msg || 'ok（放行了）'));
  if (r.ok) {
    S.requests = [{ _id: 'rq2', kind: 'profile', _openid: P, status: 'pending', name: '新业务的申请', createTime: new Date() }];
    const m2 = await call(P2, { action: 'listRequests', mine: true });
    ok(!/新业务的申请/.test(J(m2)), '李业务「我的申请」看不到新业务的单', '李业务看到了新业务的申请');
  }

  console.log('\n== 带「已移除客户员工」记录的微信被绑到别家客户账号：绕开注册时的换公司闸（I8） ==');
  const R = oid('removedStaff');
  base([{ _id: 'rs', _openid: R, name: '前员工', role: 'guest', company: '甲钢铁有限公司', companyKey: '甲钢铁', companyRole: 'staff', status: 'removed', phone: '13900000071' },
        MIG('mg', { name: '乙待认领', role: 'guest', company: '乙钢铁有限公司', companyKey: '乙钢铁', companyRole: 'owner', phone: '13900000072' })]);
  S.plans = [{ _id: 'pk', schemeCode: 'JH0A02', companyKey: '甲钢铁', status: 'pending', customerName: '甲钢铁有限公司', _openid: R, rows: [{ spec: 'Φ20×12000', weight: 30, price: 3999 }], totalWeight: 30, createTime: new Date() }, { _id: 'pa', schemeCode: 'JH0A01', status: 'pending', customerName: '甲钢铁有限公司', _openid: R, rows: [{ spec: 'Φ20×12000', weight: 30, price: 3999 }], totalWeight: 30, createTime: new Date() }];
  r = await call(R, { action: 'register', name: '前员工', role: 'guest', company: '乙钢铁有限公司', phone: '13900000071' });
  ok(!r.ok, '（对照）R 自己注册成乙公司：被拒 ' + (r.msg || 'ok'));
  const tR = await call(R, { action: 'bindTicket' });
  r = tR.ok ? await call(ADM, { action: 'adminBindUser', id: 'mg', code: tR.data.code, basis: '当面核对' }) : { ok: false, msg: '要码即拒：' + tR.msg };
  ok(!r.ok, '运维把带甲公司历史记录的微信 R 绑到乙公司账号：应拒', '实际：' + (r.msg || 'ok 绑上了'));
  if (r.ok) {
    const lst = await call(R, { action: 'myPlans' });
    const lst2 = await call(R, { action: 'qPlanDoc', id: 'pa' });
    const lst3 = await call(R, { action: 'qPlanDoc', id: 'pk' });
    ok(!lst3.ok, '带 companyKey=甲 的计划乙身份拿不到：' + (lst3.msg || 'ok'));
    console.log('    myPlans 回包：' + J(lst).slice(0, 300));
    ok(!/JH0A01/.test(J(lst)) && !lst2.ok, '乙公司身份看不到甲公司老计划', 'myPlans 含 JH0A01=' + /JH0A01/.test(J(lst)) + '；qPlanDoc pa=' + (lst2.ok ? 'ok 字段 ' + Object.keys(lst2.data.plan || lst2.data || {}).slice(0, 12).join(',') : lst2.msg));
  }
  H.end('i04v3');
})().catch(e => { console.error(e); process.exit(2); });
