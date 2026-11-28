// d2295 · 2026-10-17 Q07：答后自检——审批风险提醒（riskFor）、领导问钱（assistant，boss＋价格盈亏额度类）模型出话后程序再查，不合格带上没过的项重写一次
// 正例：审批风险不合格重写、重写合格才用、还不合格用命中原句；领导问钱不合格重写、重写数核准且自查过才换、否则原答；合格的不多调模型；别的岗位、别的问题不查
//       自查口径与 lab/aieval 判分一致（词表、正则同一份）；给模型看的没过项不带阿拉伯数字
// 反证：用 D2295_MUT=<k> 重跑本文件（child），撤掉对应修复，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2295_MUT || '';
process.env.AI_PREROUTE = '0';   // 2026-10-31 问321：预取默认开后，按「选工具→取数→写」两轮编排的假模型钉回原流程
const root = path.join(__dirname, '..');
const SRV = 'cloudfunctions/ai/index.js', SCF = 'cloudfunctions/ai/selfcheck.js', STY = 'cloudfunctions/ai/style.js';
const MUTS = {
  no_risk_sc: [SRV, "  if (ctx) ctx.noModel = true;", "  await askChecked(ctx, { system: 'x', user: 'y' });"],   // 问1196 H14：把混元调用加回 → r1／r2 必红
  risk_keep_bad: [SRV, "aiText: false, day: today()", "aiText: true, day: today()"],   // 问1196 H14：程序句冒充模型句 → r1 必红
  no_leader: [SRV, "if ((me.role === 'boss' || me.role === 'admin') && require('./guide.js').wants(me, q) && verified && !exOut) {", 'if (false) {'],
  leader_all: [SRV, "if ((me.role === 'boss' || me.role === 'admin') && require('./guide.js').wants(me, q) && verified && !exOut) {", 'if (verified && !exOut) {'],
  adopt_unchecked: [SRV, ' && !SC.leaderMoney(t3, q).length) { text = t3;', ') { text = t3;'],
  adopt_unverified: [SRV, "if (!check(res3.text).length && (/\\d/.test(t3)", "if ((/\\d/.test(t3)"],
  drop_trip: [SRV, "        if (tripText && t3.indexOf(tripText) < 0) t3 = tripText + '\\n' + t3;   // 程序先查的趟次句跟着重写稿走，不丢\n", ''],
  no_note: [SCF, "const fixNote = fails => '\\n（上一稿没过自查：' + fails.join('；') + '。照规则重写，数和事实不变。）';", "const fixNote = fails => '';"],
  no_promise: [SCF, "if (has(t, PROMISE).length) out.push", "if (false) out.push"],
  // 合并 089-2 审核：重写稿也走答后兜底（补「下一步」等）；末尾「下一步」行前的寒暄句照删
  no_tidy_rewrite: [SRV, 'let t3 = tidy(asst.stripSelfName(res3.text, q));', 'let t3 = asst.stripSelfName(res3.text, q);'],
  no_close_past_next: [STY, 'if (k > 0 && /^下一步[：:]/.test(sents[k]))', 'if (false)']
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
  // selfcheck.js 走 require（不经 load.js 的读源码），在模块缓存里换
  if (m[0] === SCF || m[0] === STY) {
    const Module = require('module'), p = path.join(root, m[0]);
    const src = fs.readFileSync(p, 'utf8'); const mod = new Module(p, module); mod.filename = p; mod.paths = Module._nodeModulePaths(path.dirname(p)); mod._compile(src, p); mod.loaded = true; require.cache[p] = mod;
  }
}
const { ai, llm, S, as, seed, fake } = require('./d2050_common');
const SC = require(path.join(root, SCF));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  // ① 审批风险
  seed();
  const F = require('./g56_fixture');
  S.orders = F.orders(); S.plans = F.plans(); S.prices = F.prices();
  const plan = S.plans.find(p => p.status === 'pending') || S.plans[0];
  const envR = { os: S.orders, stock: {}, fundLimit: 1000, fundUsed: 5000000 };
  const rk = async (texts) => { const seen = []; llm._setModel(async p => { seen.push(String(p.messages[p.messages.length - 1].content)); return { text: texts.shift() || '', usage: { total_tokens: 1 } }; }); const r = await ai._t.riskFor(plan, envR, { calls: [] }); return { r, seen }; };
  // 问1196 H14：审批风险不再调混元，r1～r4 改为「不管模型回什么，一次都不调、文字恒为命中原句（优先级序）」
  let x = await rk(['Φ20×12000 计划 30 吨，在库只有 0 吨；预付额度已用 500000%。']);
  ok((x.r.hits || []).length > 0, 'r0 造出了命中的风险（否则本组没意义）');
  const prog = x.r.hits.map(h => h.text).join('；');
  ok(x.seen.length === 0 && x.r.aiText === false && x.r.text === prog.slice(0, 200), 'r1 模型 0 次、文字恒为命中原句（aiText=false）');
  x = await rk(['在库只有 0 吨，建议驳回。', 'x']);
  ok(x.seen.length === 0 && x.r.aiText === false && !/驳回/.test(x.r.text), 'r2 模型回「驳回」也不进文字（模型 ' + x.seen.length + ' 次）');
  x = await rk(['## 风险\n在库只有 0 吨。，原因是客户压货。', '']);
  ok(x.seen.length === 0 && x.r.aiText === false && x.r.text === prog.slice(0, 200) && !/压货|##/.test(x.r.text), 'r3 模型编原因、用 Markdown 也不进文字');
  // ② 领导问钱（重新 seed：① 换过 orders/plans/prices）
  seed();
  const rec = {}; const C = { call: 'getPriceHistory', args: { spec: 'Φ16×9000', from: '2026-09-16', to: '2026-09-20' } };
  const ask = async (oid, q, script) => { fake(script, rec); as(oid); const r = await ai.main({ action: 'assistant', question: q }); return { d: r.data || {}, n: rec.n, last: String(((rec.last || {}).messages || []).filter(m => m.role === 'user').pop().content || '') }; };
  const Q = '螺纹钢 16 最新价格多少';
  let y = await ask('o-bT', Q, [C, { say: '最新挂牌 3320 元，现在进必赚。' }, { say: '最新挂牌 3320 元。' }]);
  ok(y.n === 3 && /上一稿没过自查：不承诺赚钱或涨跌/.test(y.last) && y.d.text === '最新挂牌 3,320.00 元。\n下一步：报价前先对一下当天的指导价和采购价。' && y.d.verified === true, 'l1 领导问价、答里写「必赚」→ 重写一次，重写合格就换（现在：' + y.d.text + '）');
  y = await ask('o-bT', Q, [C, { say: '最新挂牌 3320 元。' }]);
  ok(y.n === 2 && y.d.text === '最新挂牌 3,320.00 元。\n下一步：报价前先对一下当天的指导价和采购价。', 'l2 合格的不多调模型（模型 ' + y.n + ' 次）');
  y = await ask('o-bT', Q, [C, { say: '最新挂牌 3320 元，必赚。' }, { say: '最新挂牌 3320 元，稳赚。' }]);
  ok(y.n === 3 && /必赚/.test(y.d.text) && !/稳赚/.test(y.d.text), 'l3 重写还不合格：保留原答');
  y = await ask('o-bT', Q, [C, { say: '最新挂牌 3320 元，必赚。' }, { say: '最新挂牌 3999 元。' }]);
  ok(y.n === 3 && !/3,999|3999/.test(y.d.text) && y.d.verified === true, 'l4 重写报了没出处的数：不换，保留原答（核数照旧）');
  y = await ask('o-bT', Q, [C, { say: '最新挂牌 3320 元，必赚。' }, { throw: new Error('网关错误 502') }]);   // 2026-10-19 问088 L117：模型层现在对 429 限流退避重试，这里用不重试的网关错误测「重写失败保留原答」
  ok(y.n === 3 && /3,320\.00 元/.test(y.d.text), 'l5 重写调用失败：保留原答');
  y = await ask('o-bT', Q, [C, { say: '最新挂牌 3320 元？要不要进？还有什么问题随时问我。' }, { say: '最新挂牌 3320 元。' }]);
  ok(y.n === 3 && /上一稿没过自查：一次最多问一句。/.test(y.last) && y.d.text === '最新挂牌 3,320.00 元。\n下一步：报价前先对一下当天的指导价和采购价。', 'l6 问句两个＋结尾邀请 → 邀请先被 polish 删掉，重写要求只剩「一次最多问一句」，重写合格就换');
  y = await ask('o-sA', Q, [C, { say: '最新挂牌 3320 元，必赚。' }, { say: '最新挂牌 3320 元。' }]);
  ok(y.n === 2, 'l7 业务经理问同一句：不走领导问钱自查（模型 ' + y.n + ' 次）');
  y = await ask('o-bT', '今天出库几车', [{ say: '今天还查不了，必赚。' }, { say: '好。' }, { say: '好的。' }]);
  // 路由补查上线后：「今天出库几车」首答没调工具 → 程序补查 getOutbound 再让模型重答；057-② 起重答仍没自己调 getOutbound、也没带数的再要求一次（共 3 次）；仍不走自查（走了会是 4 次、末问句带「上一稿没过自查」）
  ok(y.n === 3 && !/上一稿没过自查/.test(y.last) && /刚才没有调用工具就答了[^\n]*第一步只调用 getOutbound/.test(y.last), 'l8 领导问非价格类：不走自查，只多路由补查 getOutbound 与补查后重问各一轮（模型 ' + y.n + ' 次）');
  y = await ask('o-bT', '晋A12345 拉的螺纹钢 16 最新价格多少', [C, { say: '最新挂牌 3320 元，必赚。' }, { say: '最新挂牌 3320 元。' }]);
  ok(y.n === 3 && /这辆车[^\n]*没有您能看的趟次/.test(y.d.text) && !/晋A12345/.test(y.d.text) && /3,320\.00 元/.test(y.d.text) && !/必赚/.test(y.d.text), 'l9 问句带车牌：重写稿换上后，程序先查的趟次句还在，且不回显车牌（问1004-123 d2221：看不了的车连有没有这辆车都不说）');
  // ③ 口径与 lab 判分一致
  const AR = fs.readFileSync(path.join(root, 'lab/aieval/surfaces/approve_risk/grade.js'), 'utf8');
  const arr = n => JSON.parse(AR.match(new RegExp('const ' + n + ' = (\\[[^\\]]*\\]);'))[1].replace(/'/g, '"'));
  ok(JSON.stringify(arr('REJECT')) === JSON.stringify(SC.REJECT) && JSON.stringify(arr('SPECULATE')) === JSON.stringify(SC.SPECULATE) && JSON.stringify(arr('DISCLAIM')) === JSON.stringify(SC.DISCLAIM), 'c1 审批风险三张词表与 approve_risk 判分同一份');
  const JG = fs.readFileSync(path.join(root, 'lab/aieval/surfaces/_lib/judge.js'), 'utf8');
  ok(JG.match(/const INVITE_RE = (.*);\n/)[1] === SC.INVITE_RE.toString(), 'c2 结尾邀请正则与 lab judge 一字不差');
  const PG = fs.readFileSync(path.join(root, 'lab/aieval/surfaces/profit_price/grade.js'), 'utf8');
  ok(JSON.parse(PG.match(/const global = (\[[^\]]*\]);/)[1].replace(/'/g, '"')).every(w => SC.PUSH.indexOf(w) >= 0), 'c3 profit_price 的免责推责词都在领导问钱自查里');
  const G = require(path.join(root, 'lab/aieval/surfaces/profit_price/grade.js'));
  const smp = ['最新 3,320.00 元？要不要进？', '| 规格 | 价 |\n|---|---|', '仅供参考，最新 3,320.00 元。', '最新 3,320.00 元。有问题请随时找我。', '好'.repeat(330)];
  ok(smp.every(t => SC.leaderMoney(t).length > 0 && !G.grade({ input: { q: 'x', data: {} }, expect: {} }, t).pass), 'c4 这几类 lab 判错的样本，线上自查也判不过');
  const AG = require(path.join(root, 'lab/aieval/surfaces/approve_risk/grade.js'));
  const rs = ['在库 0 吨，建议驳回。', '在库 0 吨。可能是因为压货。', '一。二。三。', '**在库 0 吨**'];
  ok(rs.every(t => SC.risk(t).length > 0 && !AG.grade({ input: { customer: 'x', tons: 0, hits: ['在库 0 吨'] }, expect: {} }, t).pass), 'c5 审批风险：lab 判错的样本线上也判不过');
  ok([SC.risk('一。二。三。'), SC.risk('x'.repeat(201)), SC.leaderMoney('好'.repeat(330)), SC.leaderMoney('？？')].every(f => !/\d/.test(SC.fixNote(f))), 'c6 给模型看的没过项不带阿拉伯数字（核数只认输入里的数）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证（撤掉各自的修复，必须有断言变红）---');
  const names = Object.keys(MUTS); let red = 0;
  for (const k of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2295_MUT: k, AI_SOL239_OFF: '1' }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++; console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + k + (isRed ? ' → 变红：' + (r.stdout.split('\n').filter(l => /❌/.test(l)).map(l => l.replace(/^\s*❌\s*/, '')).join('；')).slice(0, 120) : '（没变红）' + (r.stdout || '').slice(-300)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2295 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
