// d3134 · 问088 L228：评测种子可换盐防背答案——只加不进合计的噪声（作废单、停用账号），冻结用例和桩不动；不设盐时与改前逐字节一致。
// 反证：MUT 撤修后必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const L = require('./lib_d313x');
L.mutate({
  noise_counts: ['lab/aieval/seed.js', "mode: 'out', voided: true, date: d(1 + Math.floor(r() * 20))", "mode: 'out', voided: false, date: d(1 + Math.floor(r() * 20))"],
  salt_always: ['lab/aieval/seed.js', 'if (!salt || !(Number(salt) > 0)) return 0;', 'if (!(Number(salt) >= 0)) return 0; salt = salt || 7;'],
  user_active: ['lab/aieval/seed.js', "status: 'disabled', phoneVerified: true, orgUnit: '噪声分公司'", "status: 'active', phoneVerified: true, orgUnit: '噪声分公司'"]
});
const SD = require('./aieval/seed');
const mk = (salt, extra) => { const S = {}; SD.seed(S); (extra || []).forEach(n => SD.seedExtra(S, n)); SD.seedSalt(S, salt); return S; };
const live = S => S.orders.filter(o => !o.voided);
const sum = S => live(S).reduce((a, o) => a + (Number(o.totalWeight) || 0) + (Number(o.totalSale) || 0), 0);
const base = JSON.stringify(mk(0)), j = x => JSON.stringify(x);
L.ok(j(mk(undefined)) === base && j(mk('')) === base && j(mk(0)) === base, '1 不设盐（空、0、未定义）时种子与改前逐字节一致');
const a = mk(11), b = mk(11), c = mk(12);
L.ok(j(a) === j(b), '2 同一个盐两次生成完全一致（可复现）');
L.ok(j(a) !== base && j(a) !== j(c), '3 换盐后种子不同，两个盐之间也不同');
L.ok(sum(a) === sum(mk(0)) && sum(c) === sum(mk(0)), '4 噪声单不进任何合计：有效单重量加金额与不加盐一致');
L.ok(live(a).length === live(mk(0)).length && a.orders.length > mk(0).orders.length, '5 加的全是作废单，有效单数不变');
const baseUsers = mk(0).users.filter(u => u.status === 'active').length;
L.ok(a.users.filter(u => u.status === 'active').length === baseUsers && a.users.length === mk(0).users.length + 1, '6 加的账号全是停用，在岗人数不变');
const ex = ['betweenBreakevens'];
L.ok(sum(mk(5, ex)) === sum(mk(0, ex)), '7 叠加用例附加种子后合计依旧不受盐影响');
const fr = L.src('lab/aieval/用例冻结指纹.json'), hs = L.src('lab/aieval/harness.js');
L.ok(/seedSalt\(S, process\.env\.AIEVAL_SEED\)/.test(hs) && fr.length > 10, '8 评测入口按 AIEVAL_SEED 取盐，冻结指纹文件未被改写');
L.ok(a.orders.filter(o => String(o._id).startsWith('zn')).every(o => o.voided === true && /噪声/.test(o.party)), '9 噪声单全部标作废且客户名带噪声字样，不会与真题客户重名');
L.done(__filename, { noise_counts: 1, salt_always: 1, user_active: 1 });
