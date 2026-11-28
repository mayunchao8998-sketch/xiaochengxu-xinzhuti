// d3250 · 问088 CD 组云端：L322 剩余次数、L338 额度重置、L323 混元限流不扣次数、L324 @ 引用候选、L340 下一问、L357 直查
// 反证：撤掉任一处改动，对应断言变红。
const L = require('./lib_d313x');
const XF = 'cloudfunctions/ai/x088_cd.js', IF = 'cloudfunctions/ai/index.js';
L.mutate({
  rate429: [XF, "balance/i.test(tx)) return false;", "balance/i.test(tx)) return true;"],
  ratezero: [XF, "deducted: 0", "deducted: 1"],
  cap: [XF, "used: Math.min(Number(usedN) || 0, cap)", "used: Number(usedN) || 0"],
  reset: [XF, "const RESET_TEXT = '明早 0:00';", "const RESET_TEXT = '';"],
  left: [XF, "Number(lim.calls) - usedN + (refunded ? 1 : 0)", "Number(lim.calls) - usedN"],
  guestnq: [XF, "return { t: '帮我提个计划', go: 'plan' };", "return null;"],
  directoff: [XF, "if (!e || e.direct !== true) return null;", "if (!e) return null;"],
  guestcust: [XF, "if (me && me.role === 'guest') return [];", ""],
  hookrate: [IF, "if (require('./x088_cd.js').isHyRate(err) && !spentModel(ctx))", "if (false)"],
  hookmiss: [IF, "if (!res && e.direct === true) { ctx.noModel = true;", "if (false) { ctx.noModel = true;"],
  hookquota: [IF, "require('./x088_cd.js').quotaInfo(lim, usedN)", "{}"],
  hookdeco: [IF, "require('./x088_cd.js').decorate(r.data,", "(function(){})(r.data,"],
  hookguest: [IF, "'histCust', 'refList', 'markBad'", "'histCust', 'markBad'"]   // 2026-10-23 合并后修红：客户岗白名单里 histMark 后已并入 histCust，撤修锚点改指新位置（撤掉 refList 仍须变红）
});
require('./load');
const X = require('../cloudfunctions/ai/x088_cd.js');
const asst = require('../cloudfunctions/ai/assistant.js');
(async () => {
  // L323 限流
  const e429 = Object.assign(new Error('AIDOWN'), { cause: { status: 429, message: 'x' } });
  const eq = Object.assign(new Error('AIDOWN'), { cause: { status: 429, message: '账户欠费 insufficient balance' } });
  L.ok(X.isHyRate(e429) === true, '1 状态 429 判为混元限流');
  L.ok(X.isHyRate(eq) === false, '1b 429 但是欠费额度类：不算限流');
  L.ok(X.isHyRate(new Error('AIDOWN')) === false, '2 普通断线不算限流');
  const ri = X.rateInfo(7);
  L.ok(ri.hyRate === true && ri.deducted === 0 && ri.leftCalls === 7, '3 限流载荷：不扣次数、剩余 7');
  // L338
  const q = X.quotaInfo({ calls: 20 }, 25);
  L.ok(q.quota.cap === 20 && q.quota.used === 20 && q.quota.resetText === '明早 0:00', '4 额度载荷：已用封顶、带恢复时刻');
  // L322
  L.ok(X.leftOf({ calls: 20 }, 5, false) === 15 && X.leftOf({ calls: 20 }, 5, true) === 16 && X.leftOf({ calls: 20 }, 25, false) === 0, '5 剩余次数：含退还、不为负');
  L.ok(X.leftOf(null, 5) === null, '6 无额度信息不给剩余');
  // L340
  L.ok(JSON.stringify(X.nextQ({ role: 'guest' }, { fups: [{ q: '别的', t: '别的' }] })) === JSON.stringify({ t: '帮我提个计划', go: 'plan' }), '7 客户岗只出「帮我提个计划」');
  L.ok(X.nextQ({ role: 'boss' }, { fups: [{ t: '看库存', q: '看库存' }] }).q === '看库存', '8 其他岗取第一个可问的追问');
  L.ok(X.nextQ({ role: 'boss' }, { draft: {}, fups: [{ q: 'a' }] }) === null && X.nextQ({ role: 'boss' }, { refused: true, fups: [{ q: 'a' }] }) === null, '9 草稿、拒答不出下一问');
  const d = X.decorate({ fups: [{ q: 'x', t: 'x' }] }, { me: { role: 'boss' }, lim: { calls: 20 }, usedN: 3, refunded: false, direct: true, noModel: true });
  L.ok(d.leftCalls === 17 && d.nextQ.q === 'x' && d.direct === true, '10 统一补字段：剩余、下一问、直查标');
  const d2 = X.decorate({}, { me: { role: 'boss' }, lim: { calls: 20 }, usedN: 3, direct: true, noModel: false });
  L.ok(d2.direct !== true, '11 走了模型就不标直查');
  // L357
  const calls = [];
  const fake = { routeFor: (...a) => { calls.push(a); return { id: 'x' }; } };
  L.ok(X.directRoute({}, '问', [], fake, '2026-10-19') === null && calls.length === 0, '12 没开直查不走程序路由');
  L.ok(X.directRoute({ direct: true }, '问', [], fake, '2026-10-19').id === 'x', '13 开直查走程序路由');
  L.ok(/直查/.test(X.DIRECT_MISS) && !/混元|模型/.test(X.DIRECT_MISS), '14 直查没认出：给固定提示');
  // L324
  const plans = [{ schemeCode: 'P1', customerName: '甲', totalWeight: 12.5, rows: [{ spec: 'Φ25×9m' }] }, { schemeCode: 'P2', customerName: '甲', totalWeight: 1 }];
  const pl = X.refCands('plan', plans, [], { role: 'sales' });
  L.ok(pl.length === 2 && pl[0].id === 'P1' && pl[0].sub === 'Φ25×9m', '15 单号候选');
  const cu = X.refCands('cust', plans, [], { role: 'sales' });
  L.ok(cu.length === 1 && cu[0].sub === '13.500 吨在途', '16 客户候选：吨三位');
  L.ok(X.refCands('cust', plans, [], { role: 'guest' }).length === 0, '17 客户岗不给客户页');
  // 挂钩
  const s = L.src(IF);
  L.ok(/isHyRate\(err\) && !spentModel\(ctx\)\) return fail\('这会儿问的人多，请稍后再问'/.test(s), '18 限流出口在「没花模型」时直接返回、不记扣减');
  L.ok(/e\.direct === true\) \{ ctx\.noModel = true/.test(s), '19 直查没认出：标 noModel（走退还）');
  L.ok(/X?.*quotaInfo\(lim, usedN\)/.test(s) && /\.decorate\(r\.data,/.test(s), '20 额度用完带载荷；回答出口补字段');
  const gl = (s.match(/me\.role === 'guest' && \[([^\]]*)\]\.indexOf\(action\) < 0/) || [])[1] || '';
  L.ok(gl.indexOf("'refList'") >= 0 && /\n  refList: async/.test(s) && /refList:\s+INTERNAL\.concat\(\['guest'\]\)/.test(s), '21 refList 登记，客户岗放行');
  L.ok(/NO_QUOTA = \[[^\]]*'refList'/.test(s), '22 refList 不占额度');
  L.ok(/asst\.minePlans\(await envLazy\(me\)\.plans\(\), me\)/.test(s), '23 候选只取本人名下计划');
  L.done(__filename, { rate429: 1, ratezero: 1, cap: 1, reset: 1, left: 1, guestnq: 1, directoff: 1, guestcust: 1, hookrate: 1, hookmiss: 1, hookquota: 1, hookdeco: 1, hookguest: 1 });
})();
