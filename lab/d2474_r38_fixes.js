// -*- coding: utf-8 -*-
// d2474 · 2026-10-18 训练第 38 轮：rn17 出库逐车日期、核数拦下理由、抹数后的残句（不跑真模型，本地桩）
//  ① 出库结果文字：车数不多（明细 ≤10 行）逐车一行「M月D日 单号 客户 规格 吨数」，超过只给合计并写「另 N 车」——模型写发货日期有出处
//  ② 核数拦下时，没核准的数随回答一并交回（unverified），评测理由不再为空；客户岗不交回
//  ③ 数被抹成「—」后剩下的「—发」这类孤立小句整个去掉，不留残句
// 反证：D2474_MUT=<k> 重跑本文件（child），撤掉对应兜底，必须有断言变红
process.env.AI_PREROUTE = '0';   // 问197-3：本演练的假模型脚本按「选工具→取数→成文」两轮编排，钉在原流程；预取流程另由 d4551 专测
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2474_MUT || '';
const root = path.join(__dirname, '..');
const ASST = 'cloudfunctions/ai/assistant.js', TL = 'cloudfunctions/ai/tools2.js', SRV = 'cloudfunctions/ai/index.js';
const MUTS = {
  detail: [TL, "(nRows <= 10 ? '\\n逐车：\\n' + det.join('\\n')", "(false ? '\\n逐车：\\n' + det.join('\\n')"],
  more_n: [TL, "这里只给合计，另 ' + cars", "这里只给合计，共 ' + cars"],
  unv: [SRV, 'unverified: (!verified && !guest) ?', 'unverified: (false) ?'],
  orphan: [ASST, 'return dropOrphanDash(sen.replace(', 'return (sen.replace(']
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
}
const { ai, as, seed, fake, S, asst } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
// ③ 残句（纯函数）
const B = (t, b) => asst.blankNumbers(t, b, '');
ok(B('乙家 30吨，9月17日发，单号SJTH-202609-088。', ['9月17日']) === '乙家 30吨，单号SJTH-202609-088。', '3a 「—发」小句整个去掉：' + B('乙家 30吨，9月17日发，单号SJTH-202609-088。', ['9月17日']));
ok(!/—发/.test(B('9月17日发，30吨，单号SJTH-202609-088。', ['9月17日'])), '3b 句首的「—发」也去掉');
ok(B('9月17日发。\n共 5 车。', ['9月17日']).replace(/\s/g, '') === '共5车。', '3c 整句只剩孤立「—发」：整句不要');
ok(B('9月17日到货 30 吨，单号X。', ['9月17日']).indexOf('—') >= 0, '3d 后面还有内容的小句（—到货 30 吨）不动，仍显示「—」');
ok(B('价格 3000 元，另有 88 吨。', ['88']).indexOf('—') >= 0, '3e 不相干的句子照旧改「—」');
(async () => {
  const mk = (id, d, w) => ({ _id: id, code: 'SJTH-202609-' + id, mode: 'out', voided: false, date: d, party: '甲客户', customerName: '甲客户', truck: '晋A1' + id, salesOpenid: 'o-bX', totalWeight: w, exported: true, payStatus: 'paid', channel: 'external', saleSettleStatus: 'settled', saleInvoiceStatus: 'none', items: [{ spec: 'Φ18×9000', weight: w, salePrice: 2590, saleAmount: w * 2590, settled: true, costPrice: 2400, truck: '晋A1' + id }] });
  seed(s => {
    s.users.push({ _id: 'bX', _openid: 'o-bX', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true });
    s.orders.push(mk('088', '2026-09-17', 30), mk('099', '2026-09-18', 30));
    for (let i = 1; i <= 11; i++) s.orders.push(mk('2' + (i < 10 ? '0' + i : i), '2026-08-' + (i < 10 ? '0' + i : i), 10));
  });
  const rec = {};
  const run = async (q, script) => { fake(script, rec); as('o-bX'); const r = await ai.main({ action: 'assistant', question: q, history: [] }); return { d: r.data || {}, seen: rec.seen.join('\n'), text: String((r.data && r.data.text) || '') }; };
  const say = t => ({ say: t });
  const g = { call: 'getOutbound', args: { from: '2026-09-01', to: '2026-09-20' } };
  const r1 = await run('咱们这个月出了几车，各发给谁，哪天发的', [g, say('这个月出了 2 车、60 吨。\n9月17日 SJTH-202609-088 甲客户 30吨\n9月18日 SJTH-202609-099 甲客户 30吨')]);
  ok(/9月17日 SJTH-202609-088 甲客户 Φ18×9000 30\.000 吨/.test(r1.seen) && /9月18日 SJTH-202609-099 甲客户 Φ18×9000 30\.000 吨/.test(r1.seen), '1a 出库 2 车：逐车一行带日期、单号、客户、规格、吨数（3 位）');
  ok(r1.d.verified === true && /9月17日/.test(r1.text) && !/—/.test(r1.text), '1b 模型照抄逐车日期：核数通过，不出「—」（' + r1.text.replace(/\n/g, '|').slice(0, 90) + '）');
  const r2 = await run('八月出库明细', [{ call: 'getOutbound', args: { from: '2026-08-01', to: '2026-08-31' } }, say('八月出了 11 车。')]);
  ok(!/逐车：/.test(r2.seen) && /另 11 车/.test(r2.seen), '1c 超过 10 行：只给合计，写「另 11 车」');
  // ② 理由
  const r3 = await run('这个月出了几车，哪天发的', [g, say('这个月出了 2 车，共 1234 吨。'), say('这个月出了 2 车，共 1234 吨。')]);
  ok(r3.d.verified === false && Array.isArray(r3.d.unverified) && r3.d.unverified.indexOf('1234') >= 0, '2a 核数拦下：交回没核准的数（' + JSON.stringify(r3.d.unverified) + '）');
  const r4 = await run('这个月出了几车', [g, say('这个月出了 2 车。')]);
  ok(r4.d.verified === true && r4.d.unverified === undefined, '2b 没拦：不带 unverified');
  // ③ 端到端残句
  const r5 = await run('这个月出了几车，哪天发的', [g, say('这个月出了 2 车。\n甲客户 30吨，9月29日发，单号SJTH-202609-088。'), say('这个月出了 2 车。\n甲客户 30吨，9月29日发，单号SJTH-202609-088。')]);
  ok(!/—发|—\s*发/.test(r5.text), '3f 模型写了没出处的发货日期：回答里不留「—发」（' + r5.text.replace(/\n/g, '|').slice(0, 400) + '）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2474_MUT: kk }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2474 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
