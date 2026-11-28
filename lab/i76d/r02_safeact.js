// r02 5ei ②：safeAct 过滤——合法动作名带数字的被写成「(非法动作名)」；非法动作名审计里还剩什么
const H = require('./_h');
const { S, ok, call, oid, J, base, ADM, BOSS, SA, GA } = H;
const crypto = require('crypto');
const rid = () => 'r' + crypto.randomBytes(16).toString('hex');
(async () => {
  // 1 运维调合法动作 exportNoticeV2（不存在的计划 → 被拒），看 oplogs 的 action / act
  base();
  const r1 = await call(ADM, { action: 'exportNoticeV2', planId: 'nope', id: 'nope', reqId: rid(), _fv: 2 });
  console.log('运维 exportNoticeV2 回话', J(r1));
  S.oplogs.forEach(l => console.log('  oplog action=' + l.action + ' act=' + l.act + ' result=' + l.result + ' reason=' + l.reason + ' 键=' + Object.keys(l).sort().join(',')));
  ok(!S.oplogs.some(l => l.action === '(非法动作名)'), '合法动作 exportNoticeV2 审计里不写成非法动作名');
  // 2 同一 reqId 换参数重交 → reqAudit
  for (const [who, o] of [['业务甲', SA], ['运维甲', ADM]]) for (const act of ['exportNoticeV2', 'fixJH003', 'waiveWb']) {
    base(); const id = rid();
    await call(o, { action: act, reqId: id, _fv: 2, a: 1 }); await call(o, { action: act, reqId: id, _fv: 2, a: 2 });
    const l = S.oplogs.filter(x => x.kind === 'reqAudit');
    console.log('  ' + who + ' ' + act + ' 同号换参 → reqAudit 条数 ' + l.length + ' ' + l.map(x => 'action=' + x.action + ' note=' + x.note).join(' | '));
    if (l.length) ok(l.every(x => x.action === act), who + ' ' + act + ' reqAudit 动作名原样');
  }
  // 3 非法动作名：留下哪些字段
  base(); const id = rid(); const bad = 'x<script>' + oid('zz');
  const a1 = await call(GA, { action: bad, reqId: id, _fv: 2, a: 1 }); const a2 = await call(GA, { action: bad, reqId: id, _fv: 2, a: 2 });
  console.log('非法动作名 回话', J(a1), J(a2));
  S.oplogs.forEach(l => console.log('  字段：' + Object.keys(l).sort().join(',') + '  action=' + l.action + ' note=' + l.note + ' reqId有=' + !!l.reqId + ' by=' + l.by));
  // 4 audReason：运维调未知动作，回话「未知操作 xxx」，审计 reason
  base(); const ru = await call(ADM, { action: 'nope_' + oid('yy'), reqId: rid(), _fv: 2 });
  console.log('运维 未知动作 回话', J(ru)); S.oplogs.forEach(l => console.log('  action=' + l.action + ' reason=' + l.reason));
  base(); const ru2 = await call(ADM, { action: 'nope_x', _fv: 2 });
  console.log('运维 未知动作(无 reqId) 回话', J(ru2)); S.oplogs.forEach(l => console.log('  action=' + l.action + ' reason=' + l.reason));
  H.end('r02');
})().catch(e => { console.error(e); process.exit(2); });
