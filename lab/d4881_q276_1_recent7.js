// -*- coding: utf-8 -*-
// d4881 · 问276-1：「最近」不反问，服务端兜底近 7 天（问196），答首句写明「按近 7 天」。
// 问197 纠偏 2（11-01）：首句口径不再由程序拼，改由工具结果末尾一行「【口径】回答第一句要写明：…」交给模型；
//   回答里没有「按近 7 天」→ 递回混元重写一次（用户消息带「上一版回答违反了」）；重写后还没有 → 出 revise.FAIL_LINE。
// 判什么：①「最近销售情况」不出选项卡；②模型没给区间时查询区间是 [今天-6, 今天]，工具结果带【口径】行，行里区间＝今天往前 6 天至今天；
//        ③桩第一次不写口径、重写时写 → 最终首句「按近 7 天（区间）」，模型调了 3 次（问587：重写带数不再取数，原 4 次）、重写的用户消息带违反原则；
//        ④桩两次都不写 → 最终是 FAIL_LINE，且不含「按近 7 天」；⑤桩第一次就写 → 不触发重写（只 2 次模型调用）；
//        ⑥「这几天」等含糊词仍照问；⑦明确本月：工具结果无【口径】行、不重写、不加「按近 7 天」。
// 反证：D4881_MUT=nofill 撤区间兜底→②红；noask 恢复反问→①红；nolead 撤工具结果的【口径】行→①③⑤红；norevise 撤递回重写→③红；nocheck 撤口径检查（不再要求首句口径）→④红。
// 本机桩，不连线上、不调真模型。末行「共 N 项，通过 M，失败 K」。
const LD = require('./load');
const MUT = process.env.D4881_MUT || '';
const R = (from, to) => ({ from, to });
if (['nofill', 'nolead', 'norevise', 'nocheck', 'noask'].indexOf(MUT) >= 0) {
  const _l = LD.load;
  LD.load = (rel, o) => {
    if (MUT === 'nofill' && /cloudfunctions\/ai\/index\.js$/.test(rel)) return _l(rel, { replace: [R("/最近/.test(qq) ? [require('./askfirst.js').addDays(today(), -6), today()] : [today().slice(0, 8) + '01', today()]", "[today().slice(0, 8) + '01', today()]"), R("has(kf[1]) && /最近/.test(qq) && !asst.rangeOf", "has(kf[1]) && false && !asst.rangeOf")] });   // 两处都撤：缺省区间兜底＋模型自己写了别的区间时改回近 7 天（d4889）
    if (MUT === 'nolead' && /cloudfunctions\/ai\/index\.js$/.test(rel)) return _l(rel, { replace: [R("(L.length ? '\\n【口径】", "(false ? '\\n【口径】")] });
    if (MUT === 'norevise' && /cloudfunctions\/ai\/index\.js$/.test(rel)) return _l(rel, { replace: [R("if (ctx.deadline - Date.now() >= 3000) {\n        try {\n          const res7", "if (false) {\n        try {\n          const res7")] });
    if (MUT === 'nocheck' && /cloudfunctions\/ai\/index\.js$/.test(rel)) return _l(rel, { replace: [R("ctx && ctx.recent7 ? '按近 7 天' : ''", "''")] });
    return _l(rel, o);
  };
}
if (MUT === 'noask') {   // 反证：index.js 用普通 require 取 askfirst，改缓存里的模块源码，恢复对「最近」的反问
  const fs = require('fs'), Module = require('module'), path = require('path');
  const fp = path.join(__dirname, '../cloudfunctions/ai/askfirst.js');
  let src = fs.readFileSync(fp, 'utf8'); const a = " && !/最近/.test(q)) {   // 问276-1";
  if (src.indexOf(a) < 0) throw new Error('撤修锚点没找到');
  const mod = new Module(fp, module); mod.filename = fp; mod.paths = Module._nodeModulePaths(path.dirname(fp));
  mod._compile(src.replace(a, ") {   // 问276-1"), fp); require.cache[fp] = mod;
}
const { ai, S, as, d, seed, fake } = require('./d2050_common');
// 问1053-07：「最近销售情况」已走固定流程（preroute.recentFlow，d7602 覆盖）；本演练测模型自选工具这条路径（去重／口径重写），固定关预取，断言不动
process.env.AI_PREROUTE = '0';
const RV = require('../cloudfunctions/ai/revise.js');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const rec = {};
const leadOf = p => { for (const m of p.messages) if (m.role === 'tool' || (m.role === 'user' && /系统已按当前身份查好/.test(String(m.content || '')))) { const x = String(m.content || '').match(/【口径】回答第一句要写明：([^\n]*)/); if (x) return x[1]; } return ''; };   // 问587：重写一次的数在用户消息的「已查好」块里
const userHas = (p, k) => p.messages.some(m => m.role === 'user' && String(m.content || '').indexOf(k) >= 0);
// 桩模型：没拿到工具结果就先调 getSales；拿到后按 mode 决定首句写不写口径（口径原文取自工具结果的【口径】行，不凭空写）
//   never＝从不写；first＝第一次就写；second＝只有用户消息带「上一版回答违反了」（递回重写）才写
const behave = mode => p => {
  if (!p.messages.some(m => m.role === 'tool') && !userHas(p, '系统已按当前身份查好')) return { call: 'getSales', args: {} };   // 问587：重写一次带数不带工具
  const lead = leadOf(p), redo = userHas(p, '上一版回答违反了');
  return { say: ((mode === 'first' || (mode === 'second' && redo)) && lead ? lead + '\n' : '') + '好的。' };
};
async function q(text, mode) {
  seed(S2 => { S2.users.push({ _id: 'ad', _openid: 'o-ad', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }); });
  as('o-ad');
  fake([1, 2, 3, 4, 5, 6].map(() => ({ fn: behave(mode || 'never') })), rec);
  return JSON.stringify(await ai.main({ action: 'assistant', question: text })).replace(/\\n/g, '\n');
}
(async () => {
  const day = (n) => d(n), LEAD = '按近 7 天（' + day(6).slice(5) + ' 至 ' + day(0).slice(5) + '）';
  // 模型写的 09-14 在出口会被 pf 统一成 9月14日（dashDateCN），两种写法都认，但起止日必须对
  const cn = n => Number(day(n).slice(5, 7)) + '月' + Number(day(n).slice(8, 10)) + '日';
  const hasLead = t => t.indexOf(LEAD) >= 0 || t.indexOf('按近 7 天（' + cn(6) + ' 至 ' + cn(0) + '）') >= 0;
  // ③ 第一次不写、重写时写
  let r = await q('最近销售情况', 'second');
  ok(!/要看哪一段时间/.test(r), '①最近销售情况→不反问时间段');
  ok(rec.seen.some(t => t.indexOf(day(6) + ' 至 ' + day(0)) >= 0), '②查询真按近 7 天走：工具返回的数据区间＝' + day(6) + ' 至 ' + day(0) + '（不看口径行，看取数结果本身）');
  ok(rec.seen.some(t => t.indexOf('【口径】回答第一句要写明：' + LEAD) >= 0), '①工具结果末尾带【口径】行，区间＝今天往前 6 天至今天（' + LEAD + '）');
  ok(rec.n === 3 && !!rec.last && !(rec.last.tools || []).length && userHas(rec.last, '系统已按当前身份查好'), '③第一次没写口径→递回重写一次（问587：重写带已取到的数、不带工具、不再取数——模型共调用 3 次：取数、答、重写答；实际 ' + rec.n + '）');
  ok(userHas(rec.last, '上一版回答违反了') && userHas(rec.last, '第一句要写明口径：「按近 7 天」'), '③重写那次的用户消息带违反的原则和要求的口径短语');
  ok(hasLead(r) && r.indexOf(RV.FAIL_LINE) < 0, '③重写后最终答首句写明「' + LEAD + '」');
  // ④ 两次都不写
  r = await q('最近销售情况', 'never');
  ok(r.indexOf(RV.FAIL_LINE) < 0 && /口径：按近 7 天/.test(r.replace(/\\n/g, '\n')) && r.indexOf('好的') < 0 && r.indexOf(day(6) + ' 至 ' + day(0) + '：成交 1 笔、30.000 吨') >= 0 && JSON.parse(r.replace(/\n/g, '\\n')).data.verified === true, '④两次都没写口径→问666 出程序骨架答（工具成品句，区间取自取数结果本身；模型那句「好的。」不进正文），不是失败一行，末尾补程序实际用的口径行「口径：按近 7 天」（问666 审核裁 11-07）');
  ok(rec.n === 3, '④只重写一次、不无限重写（模型共调用 3 次；实际 ' + rec.n + '）');
  // ⑤ 第一次就写
  r = await q('最近销售情况', 'first');
  ok(rec.n === 2 && hasLead(r) && r.indexOf(RV.FAIL_LINE) < 0, '⑤第一次就写口径→不触发重写（模型只调用 2 次；实际 ' + rec.n + '）');
  r = await q('这几天销售情况', 'never');
  ok(/要看哪一段时间/.test(r), '⑥「这几天」仍照问');
  r = await q('帮我看看本月销售情况', 'never');   // 问652-②：整句「本月销售情况」改走程序预取固定流程（模型 1 次，见 d5981），本项要测模型自己调工具的路径，换成不命中预取的问法
  ok(!/按近 7 天/.test(r) && !/要看哪一段时间/.test(r) && r.indexOf(RV.FAIL_LINE) < 0 && rec.n === 2 && !rec.seen.some(t => t.indexOf('【口径】') >= 0), '⑦明确本月不加近 7 天、不反问、工具结果无【口径】行、不触发重写');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
