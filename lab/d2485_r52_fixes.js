// -*- coding: utf-8 -*-
// d2485 · 2026-10-18 训练第 52 轮：r51 两遍整卷（train3）错题按根因分组的程序侧修法（本地桩，不跑真模型）
//  A 口径：答里用了成本／毛利／进价／均价／货值／账面而没写「先进先出」，程序补一句（postfix.fix52 A）
//  B 首句：首句缺问句要的数（名称后补数）；问指导价变了在库货值怎么变，首句改「货值不变」（fix52 B）
//  C 必报数：元／万元成对只写了元、前后键、差额键缺、保本价缺压库利息，程序按资料补位（fix52 C）
//  D 编数：核数报出的没出处数、毛利类钱数不在资料里，含它的小句删；没有亏损证据时含「亏」的小句删（fix52 D、⑧b）
//  E 超长：超 300 字时删整组数都在别处出现过的算式复述句，不丢必报数（fix52 E）；删句后整理编号（tidy）
//  F 角色面：「N米的螺纹M」「螺纹M N米」语序归一（tools2.specAskLoose）；「有哪些计划等着批」走 getApprovals（ROUTES approvals + 工具描述分工）；
//    getApprovals 结果带「合计 N 张」，模型说出的总数有出处，核数不放松
// 夹具 d2485_r51_raw.json = r51 两遍 train3 盈利面错题的模型原答（答后兜底之前）
// 反证：D2485_MUT=<k> 重跑本文件（child），撤掉对应修法，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2485_MUT || '';
const root = path.join(__dirname, '..');
const PF = 'cloudfunctions/ai/postfix.js', AS = 'cloudfunctions/ai/assistant.js', T2 = 'cloudfunctions/ai/tools2.js';
const MUTS = {
  fix52_off: [PF, '  t = fix52(t, c);', ''],
  a_fifo: [PF, "if (!/先进先出/.test(t) && !guideSeries(c) && !require('./policy.js').carries(t) && /成本|毛利|进价|采购价|均价|货值|账面/.test(t) && !/额度|预付/.test(q)) {", 'if (false) {'],
  c_twin: [PF, "if (re.test(t)) t = t.replace(re, (m, a, b) => a + b + '（'", "if (false) t = t.replace(re, (m, a, b) => a + b + '（'"],
  c_pair: [PF, 'if (!(q.indexOf(stem) >= 0 || origHas(stem))) return;', 'return;'],
  c_delta: [PF, 'if (!DELTA_STEM.test(k.stem) || hasNumTxt(t, k)', 'if (true || hasNumTxt(t, k)'],
  c_jk: [PF, 'if (jk && (q.indexOf', 'if (false && jk && (q.indexOf'],
  b_stem: [PF, 'if (cand) { f = f.replace', 'if (false) { f = f.replace'],
  b_fv: [PF, 'if (fv && noChg &&', 'if (false && fv && noChg &&'],
  d_core: [PF, 'if (t2.trim() && t2.length < t.length) t = t2;', ''],
  d_mg: [PF, 'Array.from(new Set(badN)).forEach(n => {', 'Array.from(new Set([])).forEach(n => {'],
  d_loss: [PF, 'const t8 = dropClauses(t, /亏/); if (t8.trim()) t = t8;', ''],
  e_trim: [PF, 'if (len(t) > 300) {', 'if (false) {'],
  tidy_off: [PF, 'if (t !== orig0 && t.length < orig0.length) {', 'if (false) {'],
  spec_a: [T2, '\\s*米\\s*(?:长)?的?', '\\s*米QQ\\s*(?:长)?的?'],
  route_appr: [AS, '/等着?(被)?(领导)?(批|审批|审核)|待(批|审批)|在等(批|审批)/, ', ''],
  desc_plan: [AS, '，等着批用 getApprovals', ''],   // 问1101：锚点跟上问953-t7 瘦身后的现行措辞，判据不变
  desc_appr: [AS, '（带合计张数）', ''],   // 问999：锚点跟上现行描述措辞（问587 之后缩写），判据不变
  appr_sum: [T2, "(has.length > 1 && !split ? '，合计 '", "(false ? '，合计 '"],   // 问1101：锚点跟上问1085-05
  split_off: [T2, "(has.length > 1 && !split ? '，合计 '", "(has.length > 1 ? '，合计 '"]   // 4a'：撤掉问1085-05 的分账不加合计，运维看全部单位又出跨账合计
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    let t2 = t.split(m[1]).join(m[2]);
    // 第 55 轮：fix55 的「问句点到的量」补数与 C 组的差额补数同功能，撤 C 组差额的反证要先把它也撤掉才看得出
    if (MUT === 'c_delta') t2 = t2.split('if (need.length) t = ins(').join('if (false) t = ins(');
    // 10-19 修红：后来的同功能规则（056-③ 在库补口径、finalFit 补回口径、finalFit／trimNoNum 删句压长）与 A、E 组重叠，撤 A／E 的反证要连它们一起撤才看得出
    const co = (from, to) => { if (t2.indexOf(from) >= 0) t2 = t2.split(from).join(to); };
    if (MUT === 'a_fifo') {
      co("if (!keeper && !/先进先出/.test(t) && /在库|有货|库存|现货|库里|仓里|成本|毛利|赚|亏/.test(q)", "if (false && !keeper && !/先进先出/.test(t) && /在库|有货|库存|现货|库里|仓里|成本|毛利|赚|亏/.test(q)");
      co("if (!pureRef && !/keeper|库管/.test(role) && !/先进先出/.test(t) && /成本|毛利|进价|采购价|均价|货值|账面/.test(t.split(/下一步/)[0])", "if (false && !pureRef && !/keeper|库管/.test(role) && !/先进先出/.test(t) && /成本|毛利|进价|采购价|均价|货值|账面/.test(t.split(/下一步/)[0])");
    }
    if (MUT === 'e_trim') {
      co("while (len(x) > 320 && !pureRef && guard++ < 6) {", "while (false && len(x) > 320 && !pureRef && guard++ < 6) {");
      co("if (len(t) <= 320 || REF_RE.test(t.slice(0, 40))) return t;", "return t;");
    }
    return t2;
  };
}
require('./d2050_common');
const H = require('./aieval/harness'); const PFX = require('../cloudfunctions/ai/postfix.js');
const A = require('../cloudfunctions/ai/assistant.js');
const T2m = require('../cloudfunctions/ai/tools2.js');
const { grade } = require('./aieval/surfaces/profit_price/grade');
const { postfix } = require('./aieval/surfaces/_lib/postfix');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const jf = f => { const d = JSON.parse(fs.readFileSync(path.join(root, f), 'utf8')); return Array.isArray(d) ? d : d.cases; };
// 真链路：桩模型按指定工具调一次，返回该次工具结果文本（没有这个工具就记 NOTOOL）
async function viaChain(who, name, args, q) {
  const script = async p => {
    if (!/当前用户岗位/.test(String(p.messages[0].content))) return { text: '（模型）', usage: { total_tokens: 1 } };
    // 预取路径（preroute）：程序先取数，模型只组一次句——桩照取到的「text」复述，答案里的数就来自程序取的数
    const lastU = [].concat(p.messages).reverse().find(m => m.role === 'user');
    if (lastU && /【以下是查询结果数据/.test(String(lastU.content))) { const m = /"text":"([^"]+)"/.exec(String(lastU.content)); const t = m ? m[1] : '（没取到）'; return { text: t, messages: p.messages.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } }; }
    if (!(p.tools || []).some(t => t.function.name === name)) return { text: 'NOTOOL', messages: p.messages.concat([{ role: 'assistant', content: 'NOTOOL' }]) };
    if (!p.messages.some(m => m.role === 'tool')) return { text: '', messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] }]), usage: { total_tokens: 5 } };
    return { text: '完', messages: p.messages.concat([{ role: 'assistant', content: '完' }]) };
  };
  const r = await H.runOnce({ who, q: q || '帮我查一下', expect: {} }, script);
  return { called: (r.calls || []).some(x => x.name === name), calls: r.calls || [], out: (r.toolOut || []).join('\n'), text: String(r.text || '') };
}
(async () => {
  const cs = jf('lab/aieval/surfaces/profit_price/cases.train3.json');
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, 'd2485_r51_raw.json'), 'utf8'));
  // 1 r51 盈利面错题两遍原答：过答后兜底后全过判分（A～E）
  Object.keys(raw).forEach(id => {
    const c = cs.find(x => x.id === id);
    raw[id].forEach((r, i) => {
      const t = PFX.profitFix(postfix(r), { role: c.role, q: c.input.q, data: c.input.data, today: '2026-10-16' });
      const g = grade(c, t); const fails = g.checks.filter(x => !x.ok).map(x => x.name + (x.why ? '：' + x.why : ''));
      ok(g.pass, '1 ' + id + ' 第 ' + (i + 1) + ' 遍原答过兜底后判分通过' + (g.pass ? '' : '（' + fails.join('；') + '）'));
    });
  });
  // 2 F 角色面
  ok(T2m.specAskLoose('12米的螺纹20 有多少吨').spec === 'Φ20×12000', '2a rq19 「12米的螺纹20」→ Φ20×12000（' + T2m.specAskLoose('12米的螺纹20 有多少吨').spec + '）');
  ok(T2m.specAskLoose('12 米的螺纹 20').spec === 'Φ20×12000', '2b 带空格「12 米的螺纹 20」→ Φ20×12000');
  ok(T2m.specAskLoose('螺纹20 12米').spec === 'Φ20×12000', '2c 「螺纹20 12米」→ Φ20×12000');
  ok(T2m.specAskLoose('Φ25×9000').spec === 'Φ25×9000' && T2m.specAskLoose('螺纹 22').spec === 'Φ22×12000', '2d 已有写法不受影响（Φ25×9000、螺纹 22）');
  const gs = await viaChain('o-g', 'getStock', { spec: '12 米的螺纹 20' }, '12 米的螺纹 20 你们现在有多少吨能卖');
  const gc = gs.calls.find(x => x.name === 'getStock');
  ok(gc && gc.args.spec === 'Φ20×12000', '2e rq19 真链路：记下的 getStock 调用参数归一为 Φ20×12000（' + (gc ? gc.args.spec : '没调') + '）');
  const al = ['getApprovals', 'getPlanProgress', 'getBizSummary'];
  const r18 = A.routeFor('有没有我们寄存的货在等着批的计划', al, ['getPlanProgress'], {});
  ok(r18 && r18.tool === 'getApprovals', '3a rq18 模型只调了 getPlanProgress 时路由补调 getApprovals');
  const r18b = A.routeFor('审批里现在压着几张单，各是谁报的', al, [], {});
  ok(r18b && r18b.tool === 'getApprovals', '3b 「审批里压着几张单」路由到 getApprovals');
  const rp = A.routeFor('计划到哪了', al, [], {});
  ok(!rp || rp.tool !== 'getApprovals', '3c 「计划到哪了」不被新路由抢走');
  ok(/getApprovals/.test(A.TOOLS.getPlanProgress.description) && /合计张数/.test(A.TOOLS.getApprovals.description), '3d 工具描述写明 getPlanProgress／getApprovals 分工');
  // 问1101（审核裁）：4a 判据不变，夹具换成单一本账的领导（公司领导 o-bT）并造 ≥2 行待办（待审批计划＋待接受缺证），让「合计 N 张」真出；
  //   运维看全部单位时问1085-05 起三本账分行、不出跨账合计，由 4a' 另钉（更严，不删不放宽 4a）
  // 夹具：harness 每次 runOnce 重播种，只有 seedSalt 是调用时才取的——临时挂一份加料（待接受缺证单），调完还原
  const SD = require('./aieval/seed'), saltOrig = SD.seedSalt;
  SD.seedSalt = function (S1, n) { saltOrig.apply(this, arguments); S1.orders = (S1.orders || []).concat([{ _id: 'gp4a', code: 'CK-4A', mode: 'out', voided: false, gapPending: true, date: '2026-10-16', party: '甲家客户有限公司', items: [{ spec: 'Φ16×9000', weight: 10 }] }]); };
  const ap = await viaChain('o-bT', 'getApprovals', {}, '审批里现在压着几张单，各是谁报的');
  ok(ap.out.length > 0 && /合计 \d+ 张/.test(ap.out) && /合计 \d+ 张/.test(ap.text), '4a rq14 getApprovals：程序取数（工具结果）与回答都带「合计 N 张」（' + ap.out.replace(/\n/g, '⏎').slice(0, 80) + '）');
  SD.seedSalt = saltOrig;
  const apA = await viaChain('o-a', 'getApprovals', {}, '审批里现在压着几张单，各是谁报的');
  ok(/待审批计划·自营账/.test(apA.out) && /待审批计划·集采分公司（寄存账）/.test(apA.out) && !/合计 \d+ 张/.test(apA.out) && !/合计 \d+ 张/.test(apA.text), "4a' 运维看全部单位：待批计划按三本账分行、不出跨账合计（问1085-05；撤分账即红）（" + apA.out.replace(/\n/g, '⏎').slice(0, 120) + '）');
  // 5 合成小例（A～E 的通用规则，不是用例原句）
  const say = (t, c) => PFX.profitFix(t, Object.assign({ role: '领导', today: '2026-10-16' }, c));
  const tl = say('让价后毛利 9,000.00 元。\n出处：本批数据，截至 2026-10-16。\n下一步：\n1、核对。', { q: '让价后这批少赚多少', data: { 让价前毛利元: 12000, 让价后毛利元: 9000, 少赚元: 3000 } });
  ok(/少赚 3,000\.00 元/.test(tl) && /让价前毛利 12,000\.00 元/.test(tl), '5a 差额键、前后键缺的按资料补位（' + tl.split('\n')[0] + '）');
  const dq = { q: '这批毛利多少', data: { 毛利元: 12000 } };
  const orgU = A.unverifiedNumbers; A.unverifiedNumbers = () => [];
  const td = say('这批毛利 12,000.00 元，按市价算毛利 98,765.00 元。\n出处：本批数据，截至 2026-10-16。', dq);
  A.unverifiedNumbers = orgU;
  ok(!/98,765/.test(td) && /12,000\.00/.test(td), '5b 毛利类钱数不在资料里：核数没报也整小句删（' + td.split('\n')[0] + '）');
  const tn = say('这批毛利 12,000.00 元。\n出处：本批数据，截至 2026-10-16。\n下一步：\n1、没依据 7777 吨\n2、核对。', dq);
  ok(!/7777/.test(tn) && /下一步：\n1、核对。/.test(tn), '5c 删句后下一步编号重排、不留空行（' + tn.replace(/\n/g, '⏎').slice(-24) + '）');
  ok(T2m.specAskLoose('Φ20 的 12 米 现货').spec === 'Φ20×12000' && T2m.specAskLoose('螺纹 20的12米').spec === 'Φ20×12000' && T2m.specAskLoose('螺纹钢 22 的 12 米').spec === 'Φ22×12000', '2f 「Φ20 的 12 米」「螺纹 20的12米」「螺纹钢 22 的 12 米」归一');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2485_MUT: kk }), cwd: root, encoding: 'utf8', timeout: 120000 });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2485 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
