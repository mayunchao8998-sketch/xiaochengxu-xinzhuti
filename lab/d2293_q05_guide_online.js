// d2293 · 2026-10-17 Q05：盈利与价格精简守则＋2 条示范进线上（index.js 首答、重答传 guide: guideOf(me, q)，llm.js 拼在 system 之后）；答后格式 postfix.online 在核数之前
// 正例：boss/admin/sales/purchase 问价格亏损额度压货毛利才加；keeper/guest 不加；别的问题不加；首答、重答都带；
//       示范截掉「下一步」；岗位名照映射（非 FULL 单位领导＝内部单位）；lab 评测与线上是同一份函数；postfix 在 check 之前
// 反证：用 D2293_MUT=<k> 重跑本文件（child），撤掉对应修复，必须有断言变红
process.env.AI_PREROUTE = '0';   // 问321：预取改默认开后，本演练的假模型按「选工具→取数→成文」两轮编排，钉在原流程；预取流程另由 d4551 专测
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2293_MUT || '';
const root = path.join(__dirname, '..');
const SRV = 'cloudfunctions/ai/index.js', GD = 'cloudfunctions/ai/guide.js', LLM = 'cloudfunctions/ai/llm.js';
const MUTS = {
  no_q_first: [SRV, 'guide: guideOf(me, q, ctx.m23, history), skill:', 'skill:'],
  no_q_retry: [SRV, "guide: guideOf(me, q, ctx.m23, history), skill: require('./policy.js').text(me, q),", "skill: require('./policy.js').text(me, q),"],   // 10-18 审核：重答调用现带 policy 口径槽，锚点跟进（只撤重答那几处的守则）
  no_block: [LLM, "const extra = [p.guide ? p.guide : '', ", "const extra = ["],
  topic_all: [GD, "TOPIC.test(String(q || ''))", 'true'],
  keeper_in: [GD, "const ROLES = { sales: '业务经理', purchase: '物采', admin: '运维' };", "const ROLES = { sales: '业务经理', purchase: '物采', admin: '运维', keeper: '库管' };"],
  keep_next: [GD, "String(s || '').replace(/\\n?下一步[:：][\\s\\S]*$/, '').trim()", "String(s || '')"],
  unit_role: [GD, "isFullUnit(me.orgUnit) ? '公司领导' : '内部单位'", "isFullUnit(me.orgUnit) ? '公司领导' : '公司领导'"],
  no_pf: [SRV, '  res.text = pf(res.text);\n', ''],
  // 问1081-38：原锚点要求 pf 与 claimcheck 紧邻，现行源码中间插了 pickclaim／basisgate 两行；改成函数式撤修：去掉 pf 原位置，挪到 let bad = check(res.text) 之后
  pf_after: [SRV, t => { const a = "  res.text = pf(res.text);\n  { const rc = require('./claimcheck.js').retract(res.text, outs, q);", b = "  let bad = check(res.text);\n"; if (t.indexOf(a) < 0 || t.indexOf(b, t.indexOf(a)) < 0) return t; const t1 = t.replace(a, "  { const rc = require('./claimcheck.js').retract(res.text, outs, q);"); return t1.replace(b, b + "  res.text = pf(res.text);\n"); }],
  no_pf2: [SRV, '      res2.text = pf(res2.text);\n', ''],
  pf_all: [SRV, "(require('./guide.js').wants(me, q) || (me && (me.role === 'boss' || me.role === 'admin') && /预付|还能动|已用多少|用了多少|占用了多少/.test(String(q || '')))) ? require('./postfix.js').online : (t => t)", "require('./postfix.js').online"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (typeof m[1] === 'function') { const t2 = m[1](t); if (t2 === t) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); } return t2; }
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
}
const { ai, S, as, seed, fake } = require('./d2050_common');
const G = require(path.join(root, GD));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const HEAD = '盈利与价格守则（';
(async () => {
  seed(s => {
    s.users.push({ _id: 'p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '公司领导' });
    s.users.push({ _id: 'ad', _openid: 'o-ad', name: '运维甲', role: 'admin', status: 'active', phoneVerified: true });
    s.users.push({ _id: 'bU', _openid: 'o-bU', name: '分公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '物流分公司' });
    s.users.push({ _id: 'g', _openid: 'o-g', name: '高超', role: 'guest', status: 'active', company: '立昂', phoneVerified: true });
    s.aiconfig[0].guestEnabled = true;
    s.aiconfig[0].roleLimits.admin = { calls: 500, tokens: 1500000 };
    s.aiconfig[0].roleLimits.guest = { calls: 50, tokens: 100000 };
  });
  // 问043：守则和示范挪到末尾 user 消息（system 对同岗位固定）——systems 里存的是「发给模型的最后一条 user 消息」，
  // 另记 sysLeak：任何一次调用的 system 里出现守则／示范就算泄漏（位置不对），最后单独断言为空
  const rec = {}; const systems = []; const users = []; const sysLeak = [];
  const say = t => ({ fn: p => { const lu = String(p.messages.filter(m => m.role === 'user').pop().content); users.push(lu); systems.push(lu); const sy = String(p.messages[0].content); if (sy.indexOf(HEAD) >= 0 || sy.indexOf('<示范>') >= 0) sysLeak.push(sy.slice(0, 30)); return { say: t }; } });
  const ask = async (oid, q, script) => { systems.length = 0; users.length = 0; fake(script || [say('好的。')], rec); as(oid); const r = await ai.main({ action: 'assistant', question: q }); return { r, sys: systems.slice(), usr: users.slice() }; };
  // ① 四个岗位问价格亏损类：带守则和示范
  const Q = '螺纹钢现在压货亏多少';
  for (const [oid, nm] of [['o-bT', '公司领导'], ['o-sA', '业务经理'], ['o-p', '物采'], ['o-ad', '运维']]) {
    const { sys } = await ask(oid, Q);
    const s = sys[0] || '';
    const shot = (s.match(/<示范>[\s\S]*<\/示范>/) || [''])[0];
    ok(s.indexOf(HEAD) >= 0 && /G1\. 指导价＝建龙价；采购价用工具结果给的成品/.test(s) && /G6\. 先款后货/.test(s) && /G9\. 毛利按先进先出/.test(s) && (shot.match(/^示范 \d/gm) || []).length === 2, '1 ' + nm + '问压货亏损：首答提示词带精简守则 G1～G9 和 2 条示范');
    ok(shot && !/下一步/.test(shot), '2 ' + nm + '：示范里没有「下一步」（预览 G15 无下一步列表）');
  }
  // 示范原本带「下一步」的确实被截掉（防 keep_next 撤了也绿）
  const raw = G.selectShots({ role: '公司领导', q: Q, data: {} }, { n: 2 });
  ok(raw.items.some(e => /下一步/.test(e['标准回答'])), '3 这道题选中的示范原文里有「下一步」（截断不是空转）');
  ok(G.roleName({ role: 'boss', orgUnit: '物流分公司' }) === '内部单位' && G.roleName({ role: 'boss', orgUnit: '贸易分公司' }) === '公司领导' && G.roleName({ role: 'admin' }) === '运维', '4 岗位名：非 FULL 单位领导＝内部单位，贸易分公司＝公司领导，admin＝运维');
  // ② 不该带的
  for (const [oid, nm] of [['o-k', '库管'], ['o-g', '客户']]) {
    const { sys } = await ask(oid, Q);
    ok(sys.length && sys.every(s => s.indexOf(HEAD) < 0 && s.indexOf('<示范>') < 0), '5 ' + nm + '问同一句：不带守则、不带示范');
  }
  const { sys: sysN } = await ask('o-bT', '今天出库几车');
  ok(sysN.length && sysN.every(s => s.indexOf(HEAD) < 0 && s.indexOf('<示范>') < 0), '6 领导问非价格类：不带守则、不带示范');
  ok(G.guideBlock({ role: 'boss', orgUnit: '公司领导' }, '今天出库几车') === '', '6b 非价格类 guideBlock 为空（llm 不多拼空行）');
  const { sys: sysU } = await ask('o-bU', '本月毛利多少');
  ok((sysU[0] || '').indexOf(HEAD) >= 0, '7 分公司领导问毛利：带守则');
  // ③ 重答也带（首答报一个没出处的数，被核数拦下触发重答）
  const { sys: sysR, usr: usrR } = await ask('o-bT', '螺纹钢本月毛利多少', [say('毛利 8888 元。'), say('毛利 8888 元。'), say('毛利 8888 元。')]);
  // 路由补查上线后：首答没调工具 → 程序补查 getMargin 再让模型重答（第 2 轮）→ 答里的数仍无出处，被拦、再重答（第 3 轮）
  ok(sysR.length === 3 && sysR.every(s => s.indexOf(HEAD) >= 0), '8 首答被拦、重答的提示词也带守则（共 ' + sysR.length + ' 轮）');
  ok(usrR.length === 3 && /请先调用 getMargin/.test(usrR[1]) && /只改这些重写一次[\s\S]*8888\.00 没有成本出处/.test(usrR[2]) && sysR[1].indexOf(HEAD) >= 0, '8b 补查那一轮要求先调 getMargin 且带守则；末轮重答带「没出处的数 8888」');
  // ④ postfix.online：在核数之前、首答重答都过
  const C = { call: 'getPriceHistory', args: { spec: 'Φ16×9000', from: '2026-09-16', to: '2026-09-20' } };
  const { r: rF } = await ask('o-bT', '螺纹钢 16 最新价格多少', [C, say('最新挂牌 3320 元。')]);
  ok(rF.data && rF.data.text === '最新挂牌 3,320.00 元。\n下一步：报价前先对一下当天的指导价和采购价。' && rF.data.verified === true, '9 带守则的问答首答过 postfix.online：3320 元 → 3,320.00 元，核数照过（现在：' + (rF.data && rF.data.text) + '）');
  const { r: rN } = await ask('o-bT', '螺纹钢 16 最新挂牌是多少，有 7% 的变化吗', [C, say('最新挂牌 3320 元，变化约 7%。')]);   // 问234-⑥ 起出口统一收口金额，3320 元在两种路径下都写成 3,320.00；改用百分比（postfix.online 补 2 位、出口收口不补）区分是否过了 postfix
  const { r: rK } = await ask('o-k', '螺纹钢 16 最新价格多少', [C, say('最新挂牌 3320 元。')]);
  ok(rN.data && rN.data.text === '最新挂牌 3,320.00 元，变化约 7%。' && !/下一步/.test(rN.data.text) && rK.data && !/3,320/.test(rK.data.text) , '9b 不带守则的（非价格类、库管）不过 postfix：无「下一步」，金额只有出口统一收口的千分位 2 位（问234-⑥ e9401ef3；现在：' + (rN.data && rN.data.text) + '｜' + (rK.data && rK.data.text) + '）');
  const srv = fs.readFileSync(path.join(root, SRV), 'utf8');
  const iPf = srv.indexOf('res.text = pf(res.text);'), iCk = srv.indexOf('let bad = check(res.text);');
  ok(iPf > 0 && iCk > iPf, '10 postfix 在首答核数之前');
  const iPf2 = srv.indexOf('res2.text = pf(res2.text);'), iCk2 = srv.indexOf('const bad2 = check(res2.text);');
  ok(iPf2 > 0 && iCk2 > iPf2, '11 postfix 在重答核数之前');
  const { r: rR } = await ask('o-bT', '螺纹钢 16 最新价格多少', [C, say('最新 9999 元。'), C, say('最新挂牌 3320 元。')]);
  ok(rR.data && rR.data.text === '最新挂牌 3,320.00 元。\n下一步：报价前先对一下当天的指导价和采购价。' && rR.data.verified === true, '12 采用的重答也过 postfix.online（3320 元 → 3,320.00 元，核数照过）');
  const PF = require(path.join(root, 'cloudfunctions/ai/postfix.js'));
  ok(PF.online('①看卖还是压 ②先不出') === '①看卖还是压 ②先不出' && PF.online('毛利 1.5 万元，7%') === '毛利 1.500 万元，7.00%', '13 online 不动圈码、不补「下一步」；小数位、百分比照补');
  // ⑤ 评测与线上同一份
  const L = require(path.join(root, 'lab/aieval/surfaces/_lib/shots.js')), LP = require(path.join(root, 'lab/aieval/surfaces/_lib/postfix.js'));
  ok(L.selectShots === G.selectShots && L.renderShots === G.renderShots && LP.postfix === PF.postfix && LP.fixDecimals === PF.fixDecimals, '14 lab 评测的示范选择、postfix 与线上是同一个函数');
  ok(L.loadLib() === G.loadLib() && G.loadLib().length >= 51, '15 示范库同一份（guide_shots.json，' + G.loadLib().length + ' 条）');
  // ⑥ 长度：所有评测用例的问题拼出来的块都不超过 2500 字
  let mx = 0;
  for (const sp of ['dev', 'heldout', 'heldout2']) for (const c of JSON.parse(fs.readFileSync(path.join(root, 'lab/aieval/surfaces/profit_price/cases.' + sp + '.json'), 'utf8'))) mx = Math.max(mx, G.guideBlock({ role: 'boss', orgUnit: '公司领导' }, c.input.q).length);
  ok(mx > 0 && mx <= 2500, '16 守则＋示范最长 ' + mx + ' 字（≤2500）');
  ok(sysLeak.length === 0, '17 所有调用的 system 里都没有守则和示范（只在末尾 user 消息，system 前缀保持固定）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证（撤掉各自的修复，必须有断言变红）---');
  const names = Object.keys(MUTS); let red = 0;
  for (const k of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2293_MUT: k }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++; console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + k + (isRed ? ' → 变红：' + (r.stdout.split('\n').filter(l => /❌/.test(l)).map(l => l.replace(/^\s*❌\s*/, '')).join('；')) : ' → 没变红（status ' + r.status + '）' + (r.stdout || '').split('\n').slice(-3).join(' ')));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2293 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
