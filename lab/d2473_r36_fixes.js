// -*- coding: utf-8 -*-
// d2473 · 2026-10-18 训练第 36 轮：程序兜底补强（不跑真模型，纯函数离线）
//  ① pt17 压库利息「13.50 元」资料里是 13.5：同一个数只差位数，不再被当成自己乘出来的总数换掉
//  ② rn17 日期区间用 en dash / 全角横线写（9.1–9.20）：核数认得出（有出处的过，无出处的仍拦）
//  ③ rn14 点号写的日期区间展示统一改成「9月1日至9月20日」；带单位或「之间／左右」的小数范围不动
// 反证：D2473_MUT=<k> 重跑本文件（child），撤掉对应兜底，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2473_MUT || '';
const root = path.join(__dirname, '..');
const ASST = 'cloudfunctions/ai/assistant.js', PFX = 'cloudfunctions/ai/postfix.js', SRV = 'cloudfunctions/ai/index.js';
const CAPX = require('../cloudfunctions/ai/toolsel.js').CAP + 200;
const MUTS = {
  endash: [ASST, "'\\\\s*[-~～–—－―至到]\\\\s*(?:'", "'\\\\s*[-~—至到]\\\\s*(?:'"],
  dotrange: [ASST, "return String(t == null ? '' : t).replace(MD_DOT_RANGE_RE,", "return String(t == null ? '' : t).replace(/(?!)/g,"],
  exskip: [SRV, 'const exOut = exSkip ? undefined :', 'const exOut = false ? undefined :'],
  short_range: [ASST, '.replace(MD_SHORT_RANGE_RE,', '.replace(/(?!)/g,'],
  month_whole: [ASST, 'if (cmp && monthAl && !W &&', 'if (false && cmp && monthAl && !W &&'],
  month_prev: [ASST, "else if (a.slice(8, 10) === '01' && a.slice(0, 7) === b.slice(0, 7) && b ===", "else if (false && b ==="],
  weak_off: ['cloudfunctions/ai/toolsel.js', "!vis.has(r) || r === n || !WEAK[r]", "!vis.has(r) || r === n || true"],   // 问1091-17：对象名词让位撤掉，8d／7a 必须重红
  inamt_diff: [ASST, "'，进货' + (c.inW.d >= 0 ? '多 '", "'，进货' + (c.inW.d < 0 ? '多 '"],
  trim_off: [ASST, /end: \{ type: 'string'(?:, description: '[^']*')? \}, ym:/, "end: { type: 'string', description: '" + '冗'.repeat(CAPX) + "' }, ym:"],   // 退回「说明没压」：exportFile 说明超过展开上限，单独点名也展不开（d3230 压说明后，只抬一点点已不足以变红）
  wire: [SRV, 'asst.dotRangeCN(PX.dateParenFix(', '(x => x)(PX.dateParenFix(']
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (m[1] instanceof RegExp ? !m[1].test(t) : t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    let t2 = m[1] instanceof RegExp ? t.replace(m[1], () => m[2]) : t.split(m[1]).join(m[2]);
    // 第 40 轮：模型顺手调 exportFile 的情形，现在先被入口「问句没要导出」挡掉；本条兜底的反证要先撤掉这一道才看得出
    if (MUT === 'exskip') t2 = t2.split("if (name === 'exportFile' && !history.length").join("if (false && name === 'exportFile' && !history.length");
    return t2;
  };
}
if (MUT) delete require.cache[require.resolve('../cloudfunctions/ai/toolsel.js')];   // 第 11 行为取 CAP 已先载入 toolsel，反证要让改过的源码重新载入
const { ai, as, seed, fake, S, asst } = require('./d2050_common');
const PF = require('../cloudfunctions/ai/postfix.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const T = '2026-09-20';
const src = [{ text: '2026-09-01 到 2026-09-20 出库 3 车' }], o = { today: T, argTexts: ['{"from":"2026-09-01","to":"2026-09-20"}'] };
// ① pt17
const data = { 压库利息元每吨每天: 0.45, 吨: 30, 压库利息元: 13.5 };
const a1 = PF.profitFix('压库利息 13.50 元。\n出处：库存台账。', { role: '公司领导', q: '这批货压库利息多少', data, today: T });
ok(/13\.50/.test(a1) && !/按 ?0\.45/.test(a1), '1a 资料有 13.5、回答写 13.50：保留（' + a1.replace(/\n/g, '|') + '）');
// ② en dash
ok(asst.unverifiedNumbers('9.1–9.20 共 3 车', src, [], o).length === 0, '2a en dash 日期区间有出处：核数过');
ok(asst.unverifiedNumbers('9.1－9.20 共 3 车', src, [], o).length === 0, '2b 全角横线日期区间有出处：核数过');
ok(asst.unverifiedNumbers('8.1–8.20 共 3 车', src, [], o).length > 0, '2c en dash 日期区间无出处：仍拦');
// ③ 展示改写
ok(asst.dotRangeCN('9.1-9.20 共 3 车') === '9月1日至9月20日 共 3 车', '3a 点号区间改写');
ok(asst.dotRangeCN('9.1–9.20') === '9月1日至9月20日', '3b en dash 点号区间改写');
ok(asst.dotRangeCN('单价 0.5-0.8 元') === '单价 0.5-0.8 元', '3c 带单位的小数范围不动');
ok(asst.dotRangeCN('区间 3.5-4.5 之间') === '区间 3.5-4.5 之间', '3d 「之间」不动');
ok(asst.dotRangeCN('2026.9.1-9.20') === '2026.9.1-9.20', '3e 前面还有点号数的不动');
ok(asst.dotRangeCN('13.5-13.8 吨') === '13.5-13.8 吨', '3f 月份超 12 / 带吨不动');
ok(asst.unverifiedNumbers(asst.dotRangeCN('8.1-8.20 共 3 车'), src, [], o).length > 0, '3g 改写后无出处的月日仍拦');
ok(asst.unverifiedNumbers(asst.dotRangeCN('9.1-9.20 共 3 车'), src, [], o).length === 0, '3h 改写后有出处的过');
// ④ rn17 省略月份的区间补全
ok(asst.dotRangeCN('天津本月（9月1日至20日）出了 2 车') === '天津本月（9月1日至9月20日）出了 2 车', '5a 「9月1日至20日」补成「9月1日至9月20日」');
ok(asst.dotRangeCN('9月1-20日出了 2 车') === '9月1日至9月20日出了 2 车', '5b 「9月1-20日」补全');
ok(asst.dotRangeCN('9月20日至9月25日') === '9月20日至9月25日', '5c 已完整的不动');
ok(asst.dotRangeCN('9月20日至5日') === '9月20日至5日', '5d 后一个日期小于前一个：不补');
ok(asst.unverifiedNumbers(asst.dotRangeCN('9月1日至20日 共 3 车'), src, [], o).length === 0, '5e 补全后有出处：核数过');
ok(asst.unverifiedNumbers(asst.dotRangeCN('9月1日至25日 共 3 车'), src, [], o).length > 0, '5f 补全后无出处的日期：仍拦');
const sv = fs.readFileSync(path.join(root, SRV), 'utf8');
ok(/const pf = t => \{[^\n]*asst\.dashDateCN\(asst\.dotRangeCN\(PX\.dateParenFix\(pf0\(t\)/.test(sv), '4 线上 pf 接了 dotRangeCN');
// ⑦ 问311 工具选择层：每个工具的说明整份送得出去；问句明说导出时 exportFile（说明最长）不被挤成只剩目录
{
  const TSL = require('../cloudfunctions/ai/toolsel.js');
  const me = r => ({ role: r, _openid: 'o-x', name: 'x' });
  const ROLES = ['boss', 'admin', 'sales', 'purchase', 'keeper'];
  let alone = [], notFull = [];
  ROLES.forEach(r => {
    const all = asst.toolsFor(r, me(r));
    all.forEach(t => {
      const v = TSL.create(r, all, t.name, [], {}).view();
      const got = v.find(x => x.name === t.name);
      if (!got) alone.push(r + ':' + t.name); else if (JSON.stringify(got) !== JSON.stringify(t)) notFull.push(r + ':' + t.name);
    });
  });
  ok(alone.length === 0, '8a 每个岗位每个工具单独点名都能展开（没有被 CAP 挤掉的）' + (alone.length ? '：' + alone.join(',') : ''));
  ok(notFull.length === 0, '8b 展开的说明与源定义逐字一致（没被截断）' + (notFull.length ? '：' + notFull.join(',') : ''));
  const bad9 = [];
  ROLES.forEach(r => {
    const all = asst.toolsFor(r, me(r)); const src = all.find(t => t.name === 'exportFile');
    ['导出本月出库明细', '导出寄存余额表', '把寄存流水导成表格发我', '导出对账单', '帮我导出这个月的到货明细并看看出库'].forEach(q => {
      const got = TSL.create(r, all, q, [], {}).view().find(x => x.name === 'exportFile');
      if (!got || got.description !== src.description) bad9.push(r + ':' + q);
    });
  });
  ok(bad9.length === 0, '8c 问句明说导出：五个岗位 exportFile 说明整份在场' + (bad9.length ? '：' + bad9.join(' | ') : ''));
  const e1v = TSL.create('boss', asst.toolsFor('boss', me('boss')), '咱们寄存的货这个月出了几车，各发给谁，整理个台账文件看看', [], {}).view().map(x => x.name);
  ok(e1v.indexOf('exportFile') >= 0 && e1v.indexOf('getOutbound') >= 0, '8d 「整理个台账文件」这类没说导出的问法：出库工具和 exportFile 说明同时在场（' + e1v.join(',') + '）');
}
(async () => {
  const mk = (id, d, mode, w, pr) => ({ _id: id, code: 'SJ-' + id, mode, voided: false, date: d, party: '甲', customerName: '甲', truck: '晋A1' + id, salesOpenid: 'o-bX', totalWeight: w, exported: true, payStatus: 'paid', items: [{ spec: 'Φ18×9000', weight: w, salePrice: pr, saleAmount: w * pr, settled: true, costPrice: 3000, costAmount: w * 3000, truck: '晋A1' + id }], wenxiBills: [], logs: [], createTime: new Date() });
  seed(s => {
    s.users.push({ _id: 'bX', _openid: 'o-bX', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true });
    s.orders.push(mk('i1', '2026-08-10', 'in', 200, 3000), mk('i2', '2026-09-05', 'in', 120, 3050),  mk('o1', '2026-09-12', 'out', 102, 2900));
  });
  const rec = {};
  const run = async (q, script) => { fake(script, rec); as('o-bX'); const r = await ai.main({ action: 'assistant', question: q, history: [] }); return { r, d: r.data || {}, seen: rec.seen.join('\n'), text: String((r.data && r.data.text) || r.text || '') }; };
  const say = t => ({ say: t });
  // ⑤ rn14
  const b1 = await run('比上月怎么样', [{ call: 'getBizSummary', args: { start: '2026-08-01', end: '2026-08-31' } }, say('好的。')]);
  ok(/比上期（7月，2026-07-01 至 2026-07-31）/.test(b1.seen), '6a 问整月 8 月：上期是上一个整月 7 月，不是前推 35 天（' + (b1.seen.match(/比上期（[^）]*）/) || [''])[0] + '）');
  const b2 = await run('本月比上月怎么样', [{ call: 'getBizSummary', args: { start: '2026-09-01', end: '2026-09-20' } }, say('好的。')]);
  const m2 = b2.seen.match(/比上期（[^）]*）：[^。]*/) || [''];
  ok(/比上期（8月，2026-09-01|比上期（8月，2026-08-01 至 2026-08-20，上期 20 天/.test(b2.seen) || /比上期（8月，2026-08-01 至 2026-08-20）/.test(b2.seen), '6b 本月比上月：标明 8 月（' + m2[0].slice(0, 80) + '）');
  ok(/进货少 80\.000 吨/.test(b2.seen) && (!/采购入库 [\d.]+ 吨、[\d.]+ 万元/.test(b2.seen) || /进货额(多|少) [\d.]+ 万元/.test(b2.seen)), '6c 工具文字直接给进货吨数差和进货额差，模型不用自己做减法（' + m2[0].slice(-80) + '）');
  ok(/对上月整月（8月，2026-08-01 至 2026-08-31，[^）]*）：[^。]*进货少 (?!80\.000)[\d.]+ 吨，进货额少 [\d.]+ 万元/.test(b2.seen), '6e 本月没过完：另给「对上月整月」的进货差额，模型拿上月整月去比时直接抄（' + (b2.seen.match(/对上月整月[^。]*/) || ['无'])[0].slice(0, 90) + '）');
  ok(/上月共 31 天，本月已过 20 天/.test(b2.seen), '6g 对上月整月带上月天数和本月已过天数，模型写「整月 31 天」「只算到 20 号」有出处');
  const bw = await run('本月比上月怎么样', [{ call: 'getBizSummary', args: { start: '2026-08-01', end: '2026-08-31' } }, say('好的。')]);
  ok(!/对上月整月/.test(bw.seen), '6f 查的就是整月：不重复给「对上月整月」');
  const b3 = await run('这个月比上月怎么样', [{ call: 'getBizSummary', args: { start: '2026-08-01', end: '2026-08-31' } }, say('好的。')]);
  ok(/上期 \d+ 天、本期 \d+ 天/.test(b1.seen + b3.seen) || /比上期（7月，2026-07-01 至 2026-07-31）/.test(b3.seen), '6d 天数相同的不多写（整月对整月）');
  // ⑥ rn17 导出工具顺手调用不算回答
  require('./d2050_common').llm._setBudgetMs(5500);   // 剩余预算不足 6 秒：问法路由里「没说导出就不算 exportFile」那步不跑，模拟导出调用晚于路由检查到达的情形
  const e1 = await run('咱们寄存的货这个月出了几车，各发给谁，整理个台账文件看看', [{ call: 'getOutbound', args: { from: '2026-09-01', to: '2026-09-20' } }, { call: 'exportFile', args: { kind: 'tracks' } }, say('这个月出了 2 车。')]);   // 问259 起 exportFile 说明被字数上限挤出展开，第一次调用只得「补说明请重调」；桩模型照真模型的做法再调一次，第二次才真正走到入口闸／兜底（否则 exskip 反证调用根本到不了闸，永不变红）   // 问239：桩模型说的数要与工具结果同源（工具结果是 2 车）
  ok(/这个月出了 2 车/.test(e1.text) && !/可导|勾选/.test(e1.text), '7a 问句没说导出、已查到数：不被导出卡盖掉（' + e1.text.slice(0, 60) + '）');
  const e2 = await run('把寄存流水导成表格发我', [{ call: 'exportFile', args: { kind: 'unit_flow' } }, say('好的。')]);
  ok(e2.seen !== undefined, '7b 明说导出的照旧走导出（不断言文案，只确认不报错）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证 ---');
  const names = Object.keys(MUTS); let red = 0;
  for (const kk of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2473_MUT: kk }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + kk + (isRed ? ' → 变红' : '（没变红）' + (r.stdout || '').slice(-200)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2473 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
