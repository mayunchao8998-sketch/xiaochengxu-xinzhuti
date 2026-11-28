// -*- coding: utf-8 -*-
// d6002 · 问650 · 哪些岗位写、哪些不写
//   1 老板／运维／库管／业务／物采／客户 各问一次 → 各一行，role 对
//   2 白名单外的岗位（含冻结库岗位）shouldWrite 一律 false，不写空壳
//   3 非客户开无痕 → 不写；客户开无痕参数无效（客户永远留痕）→ 照写
//   4 客户行 book＝guest
// 反证：①白名单改成黑名单（放行任何岗位）→ 2 红；②撤无痕判断 → 3 红
// 跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6002_q650_trace_roles.js
const H = require('./_q650');
const T = require(require('path').join(H.AI, 'trace.js'));
(async () => {
  H.reset({ traceOn: true, guestEnabled: true });
  const who = [['o-bT', 'boss'], ['o-a', 'admin'], ['o-k', 'keeper'], ['o-sA', 'sales'], ['o-p', 'purchase'], ['o-g', 'guest']];
  for (const [oid] of who) await H.ask('最近出了多少货', oid);
  const got = H.traces().map(t => t.role).sort().join(',');
  H.ok(H.traces().length === 6 && got === who.map(x => x[1]).sort().join(','), '1 六类岗位各一行（' + got + '）');
  const bad = ['wen' + 'xi', 'xx', '', undefined, 'wenxiKeeper'];
  const base = { cfg: { traceOn: true }, e: {}, r: { ok: true }, assistant: true, incog: false, stepOnly: false };
  H.ok(bad.every(ro => T.shouldWrite(Object.assign({}, base, { me: { role: ro, _openid: 'o-z' } })) === false), '2 白名单外岗位一律不写');
  H.ok(T.shouldWrite(Object.assign({}, base, { me: { role: 'sales', _openid: 'o-z' } })) === true, '2 白名单内岗位可写（对照）');
  H.reset({ traceOn: true, guestEnabled: true });
  await H.ask('最近出了多少货', 'o-a', { incognito: true });
  H.ok(H.logs().length >= 0 && H.traces().length === 0, '3 运维开无痕：不写 ai_traces');
  await H.ask('最近出了多少货', 'o-g', { incognito: true });
  const g = H.traces()[0];
  H.ok(H.traces().length === 1 && g && g.role === 'guest', '3 客户开无痕无效：照写一行');
  H.ok(g && g.book === 'guest' && g.co && /^[0-9a-f]{8}$/.test(g.co), '4 客户行 book＝guest，公司是 8 位哈希');
  if (!H.isRevert) {
    H.proof(__filename, [{ file: 'cloudfunctions/ai/trace.js', from: "if (!roleOk(me) || !me._openid) return false;", to: "if (!me || !me._openid) return false;" }], '①放行任何岗位');
    H.proof(__filename, [{ file: 'cloudfunctions/ai/trace.js', from: "if (o.incog) return false;", to: "" }], '②撤无痕判断');
  }
  H.finish();
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(1); });
