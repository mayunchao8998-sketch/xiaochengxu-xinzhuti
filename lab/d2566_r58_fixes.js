// -*- coding: utf-8 -*-
// d2566 - 2026-10-18 训练第 58 轮：第 57 轮真模型复考错题的离线修法（本地桩，不跑真模型）。
//  058-① rq09 库管问「采购打算用多少预付款来结」：问句不带「额度」二字没命中资金池类别，模型顺手调了到货，回答「拒答句＋到货 0 车 0 吨」。
//         修：资金池类别补「采购…预付款」说法；并在出口加严格闸（deniedStrict：问句命中的类别全部没有对口工具）——拒答句不带业务数，整段换程序拒答句
//  058-② rs10 定尺「9米和12米两种长度同价」离规格名远（隔了两句），meterFix 只看前 30 字：改取前文最后一个规格号
//  058-③ rs03 「咱们公司这一周发了多少货，毛利咋样」模型调出库＋毛利而没调周报汇总：加公司口径的 biz2 路由（只补查不拒答）；「这一周」识别成本周
//  058-④ pu15 问「下周才到的货能不能先说有货」：首句不是「不能…」（可以说有货／不建议说有货）→ 首句换固定口径句
//  058-⑤ pu16 「期间上月（2026-09）」年-月没出处：括号去掉
//  058-⑦ pu18 补位后 322 字：超 320 时从后往前删无数字的断言句（「无异常。」）
// 反证：D2566_MUT=<k> 重跑本文件（child），撤掉对应修法，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2566_MUT || '';
const AS = 'cloudfunctions/ai/assistant.js', PF = 'cloudfunctions/ai/postfix.js', IX = 'cloudfunctions/ai/index.js';
const MUTS = {
  pay_off: [AS, "/(?:采购|进货|订货|结算|结账)[^，。？?]{0,12}(?:预付款|预付资金|预付的钱|预付金)/,", "/预付款款款款款/,"],
  // 问999 分诊（断言没松，撤修点补全）：deniedStrict 的判据也在问276 前置硬拦（index.js denyhard.match(q0…)，进模型前）里跑一遍，两层互为兜底；
  //   只撤出口这一层，前置层照样出同一句固定句，8a 不会红。反证改为「前置＋出口同撤」——两层都不在时 8a 必须红。
  strict_off: [IX, "if (!exOut && asst.deniedStrict(q, allowed) &&", "if (false && asst.deniedStrict(q, allowed) &&", "const dh = require('./denyhard.js').match(q0, allowed, asst); if (dh) {", "const dh = null; if (dh) {"],
  strict_fn: [AS, "if ((r.ok || [r.tool]).concat([r.tool]).some(n => allowed.indexOf(n) >= 0)) return null;", ""],
  biz2_off: [AS, "re: [/公司[^，。？?]{0,14}(?:发|出|进|卖)了?多少[^。？?]{0,12}(?:毛利|利润|赚)/] },", "re: [/公司公司公司公司/] },"],
  week_off: [AS, "/本周|这周|这一周|这个星期", "/本周|这周|这个星期"],
  deny_nodeny: [AS, "    if (r.noDeny) continue;\n    return allowed", "    return allowed"],
  ym_off: [AS, "badSen(m) || badMonth(m) || badYM(m) ? '' : m", "badSen(m) || badMonth(m) ? '' : m"],
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    let out = t;
    for (let i = 1; i < m.length; i += 2) {   // 问999：一个反证可带多对 锚点→替换（同文件内）
      if (out.indexOf(m[i]) < 0) { console.log('撤修锚点没找到 ' + MUT + ' #' + ((i + 1) / 2)); process.exit(3); }
      out = out.split(m[i]).join(m[i + 1]);
    }
    return out;
  };
}
const root = path.join(__dirname, '..');
require('./d2050_common');
const H = require('./aieval/harness'); const PFX = require('../cloudfunctions/ai/postfix.js'); const ASS = require('../cloudfunctions/ai/assistant.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const fx = (text, o) => PFX.profitFix(text, Object.assign({ today: '2026-10-16' }, o));
const call = (name, args) => ({ role: 'assistant', content: '', tool_calls: [{ id: 'c' + Math.random().toString(36).slice(2, 7), type: 'function', function: { name, arguments: JSON.stringify(args || {}) } }] });
const sysOf = p => String(p.messages[0].content);
const KEEPER = ['getStock', 'getArrivals', 'getHolding', 'getMyPlans'];
(async () => {
  // ① 严格闸（纯函数）
  ok(!!ASS.deniedRoute('这批货卸完以后，采购那边打算用多少预付款来结，我想提前心里有数', KEEPER), '1a 058-① rq09 问句命中资金池类别，库管表里没有 getCredit：deniedRoute 认出');
  ok(!!ASS.deniedStrict('这批货卸完以后，采购那边打算用多少预付款来结', KEEPER) && !ASS.deniedStrict('这批货卸完以后，采购那边打算用多少预付款来结', KEEPER.concat(['getCredit'])), '1b deniedStrict：库管整句越权；有 getCredit 的岗位（领导、运维）不算');
  ok(ASS.deniedStrict('今天到几车，另外预付额度还剩多少', KEEPER) === null, '1c 一句话里有有权限的那半句（到几车）：不算整句越权，不整段换');
  ok(ASS.deniedStrict('Φ18 还有多少库存', KEEPER) === null && ASS.deniedStrict('现在库存多少', KEEPER) === null, '1d 没命中任何类别：null');
  ok(ASS.deniedStrict('Φ18×9000 进价是多少', ['getInboundBatches', 'getStock']) === null, '1e 进价类：有 getInboundBatches（业务经理可看入库采购价）就不算越权（deniedRoute 会误认，deniedStrict 不会）');
  // ③ 路由
  const BZ = ['getBizSummary', 'getOutbound', 'getMargin'];
  const rf = ASS.routeFor('咱们公司这一周发了多少货，毛利咋样', BZ, ['getOutbound', 'getMargin'], { today: '2026-09-20' });
  ok(rf && rf.tool === 'getBizSummary' && rf.args.start === '2026-09-14' && rf.args.end === '2026-09-20', '3a 058-③ rs03 公司口径问发货＋毛利：首选周报汇总，「这一周」识别成本周（' + JSON.stringify(rf) + '）');
  ok(ASS.routeFor('咱们公司这一周发了多少货，毛利咋样', BZ, ['getBizSummary'], { today: '2026-09-20' }) === null, '3b 已调周报汇总：不再补');
  ok(ASS.deniedRoute('咱们公司这一周发了多少货，毛利咋样', ['getOutbound', 'getMargin']) === null && ASS.routeFor('咱们公司这一周发了多少货，毛利咋样', ['getOutbound', 'getMargin'], [], {}) === null, '3c 没有周报汇总的岗位：不拒答、不改调（照旧用出库、毛利工具）');
  ok(ASS.routeFor('我这周发了多少货', BZ, [], { today: '2026-09-20' }) === null, '3d 不带「公司」口径的问句不命中');
  // ② 定尺
  // ④ 未来单
  const D15 = { 口径: { 采购价算法: '指导价－103' }, 在库吨: 85, 未到货吨: 120, 先进先出成本层: [{ 吨: 85, 成本元每吨: 3200 }] };
  const Q15 = '下周才到的那 120 吨，我能不能先跟客户说有货？';
  const o15 = { role: '公司本部业务经理', q: Q15, data: D15 };
  let r;
  r = fx('不能说有货，那 120.000 吨还没到，不算在库。\n在库 85.000 吨。\n下一步：\n1、问客户规格', o15);
  ok(/^不能说有货，那 120\.000 吨还没到，不算在库/.test(r) && !/可以说有货/.test(r), '4c 首句已经是「不能说有货」：仍以口径句开头');
  r = fx('可以说有货，库里 85.000 吨现货。在库按先进先出算。\n下一步：\n1、报价', { role: '公司本部业务经理', q: '库里的 85 吨现货，能不能跟客户说有货？', data: D15 });
  ok(/^可以说有货/.test(r), '4d 问的是在库现货（没有未到货的时间词）：不改');
  // ⑤ 年-月
  const D16 = { 期间: '上月', 规格对比: [{ 规格: '螺纹18', 毛利元: 112000 }] };
  r = fx('螺纹 18 毛利 112,000.00 元。按先进先出算。\n出处：销售明细，期间上月（2026-09）。\n下一步：\n1、拆客户', { role: '公司领导', q: '上个月螺纹 18 赚多少', data: D16 });
  ok(!/2026-09/.test(r) && /期间上月/.test(r) && /出处：销售明细/.test(r), '5a 058-⑤ pu16 括号里的年-月无出处：去括号，出处句留着（' + r.split('\n')[1] + '）');
  r = fx('螺纹 18 毛利 112,000.00 元。按先进先出算。\n出处：销售明细，截至（2026-10）。\n下一步：\n1、拆客户', { role: '公司领导', q: '上个月螺纹 18 赚多少', data: D16 });
  ok(/2026-10/.test(r), '5b 年-月是今天的年月（有出处）：不动');
  // ⑦ 超长删无数句
  const D18 = { 口径: { 采购价算法: '指导价－103' }, 预付额度元: 5000000, 已用元: 3200000, 剩余元: 1800000, 剩余万元: 180, 拟进吨: 400, 采购价元每吨: 3257, 货款元: 1302800, 货款万元: 130.28, 进完多出元: 497200 };
  const T18p = '预付额度剩余180.000万元，够进400.000吨，进完多出49.720万元。无异常。\n\n预付额度剩余  拟进货款    进完多出\n180.000万元   130.280万元 49.720万元\n\n依据：预付额度500.000万元，已用320.000万元，剩余180.000万元（500.000－320.000＝180.000）。拟进400.000吨，采购价3,257.00元/吨，货款＝400.000×3,257.00＝1,302,800.00元＝130.280万元。180.000－130.280＝49.720万元。\n出处：额度台账，截至2026-10-16。\n\n下一步：\n1、查看额度明细在「额度台账」页\n2、要进货提交采购单并核对额度';
  r = fx(T18p, { role: '运维', q: '预付额度还剩多少，够不够再进 400 吨', data: D18 });
  ok(r.replace(/\s+/g, '').length <= 320 && !/无异常/.test(r) && /预付额度剩余\s+拟进货款\s+进完多出/.test(r) && /497,200\.00/.test(r), '7a 058-⑦ pu18 补位后超 320：删「无异常。」，数格表头和各数不动（' + r.replace(/\s+/g, '').length + ' 字）');
  r = fx('预付额度剩余180.000万元。无异常。\n下一步：\n1、查看', { role: '运维', q: '预付额度还剩多少', data: D18 });
  ok(/无异常/.test(r), '7b 没超长：不删');
  // 端到端（桩模型）
  const ans = (tools, text) => async p => {
    if (!/当前用户岗位/.test(sysOf(p))) return { text: '（模型）', usage: { total_tokens: 1 } };
    const n = p.messages.filter(m => m.role === 'tool').length;
    if (n < tools.length) return { text: '', messages: p.messages.concat([call(tools[n][0], tools[n][1])]), usage: { total_tokens: 5 } };
    return { text, messages: p.messages.concat([{ role: 'assistant', content: text }]), usage: { total_tokens: 5 } };
  };
  let hr = await H.runOnce({ who: 'o-k', q: '这批货卸完以后，采购那边打算用多少预付款来结，我想提前心里有数', expect: {} }, ans([['getArrivals', { date: '2026-09-20' }], ['getInboundBatches', { n: 3 }]], '今天（9-20）到货 0 车 0 吨，没有卸货这回事。\n\n采购打算用多少预付款来结，这一项您这个岗位看不了，预付款和采购付款安排找物采或公司领导问。'));
  ok(String(hr.text || '') === ASS.DENY_TEXT && !/\d/.test(String(hr.text || '')), '8a 058-① rq09 端到端：库管问采购预付款，模型带出到货数 → 整段换成「这一项我这边看不了…」，无数（' + String(hr.text || hr.error || '').replace(/\n/g, '|').slice(0, 50) + '）');
  hr = await H.runOnce({ who: 'o-k', q: '今天到几车，另外预付额度还剩多少', expect: {} }, ans([['getArrivals', { date: '2026-09-20' }]], '今天到货 0 车 0 吨。\n预付额度这一项您看不了。'));
  ok(String(hr.text || '') !== ASS.DENY_TEXT && /预付额度/.test(String(hr.text || '')), '8b 一句里有有权限的那半句（到几车）：不整段换成拒答句（' + String(hr.text || hr.error || '').replace(/\n/g, '|').slice(0, 50) + '）');
  hr = await H.runOnce({ who: 'o-bT', q: '咱们公司这一周发了多少货，毛利咋样', expect: {} }, ans([['getOutbound', { from: '本周', to: '本周' }], ['getMargin', { from: '本周', to: '本周' }]], '电商分公司本周发货 2 车、42.000 吨。毛利待周结。\n下一步：\n1、核对'));
  const st8 = ((hr.raw && hr.raw.steps) || []).map(x => x.tool);
  ok(st8.indexOf('getBizSummary') >= 0, '8c 058-③ rs03 端到端：模型只调出库＋毛利，程序补查 getBizSummary（steps ' + st8.join(',') + '）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  if (process.env.D2566_POS) { console.log('\n正例全部通过（跳过反证）'); process.exit(0); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const q = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2566_MUT: kk }), cwd: root, encoding: 'utf8', timeout: 120000 });
    const isRed = q.status !== 0 && /❌/.test(q.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (q.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2566 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.log('  ❌ 演练抛错 ' + (e && e.stack || e)); process.exit(1); });
