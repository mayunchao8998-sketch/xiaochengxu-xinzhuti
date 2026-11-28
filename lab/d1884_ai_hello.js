// d1884 · 2026-10-15 C04 欢迎页问候（用户令：学 Claude，按时段和星期轮换，带称呼，不固定「上午好」，不叫「小王」）
// 钉住：各时段、周一、周五出对的句子；任何时候都没有「上午好」；称呼（领导 姓总、业务经理 姓经理、库管 老姓、物采 姓主管、运维无、客户 姓总）；
//   取不到姓不带称呼且不留「您好，」空壳；隔 3 天以上＝欢迎回来；不用感叹号和表情；闻喜库不出问候；quickList 下发 hello，前端只显示
// 用法：node lab/d1884_ai_hello.js
const fs = require('fs'), path = require('path');
const S = require(path.join(__dirname, '..', 'cloudfunctions', 'ai', 'style.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d1884】C04 欢迎页问候');
const P = (h, wd, c, g) => S.helloPool(h, wd, c, g);
const all = (h, wd, c, g) => P(h, wd, c, g).join('｜');
// 2026-11-16 问1103（审核令 11-16 准重钉）：句库改为七时段通用句 3 句＋该星期专属句 3 句（共用 shared/greetbank.js），选句按北京日期＋时段＋人确定性取模、不再随机；
//   下面凡钉旧句库、旧四档、rnd 注入的条目换成对新句库同样严或更严的断言，每组带反证；与新口径不冲突的条目一字不动。
const vm = require('vm');
const GBSRC = fs.readFileSync(path.join(__dirname, '..', 'shared/greetbank.js'), 'utf8');
const loadGB = src => { const m = { exports: {} }; vm.runInNewContext(src, { module: m, exports: m.exports, Math, Date, String, Number, isFinite }); return m.exports; };
const WED = ['周三好，马总', '马总，一周过半了', '马总，周三了，慢慢来'];
const MON = ['周一快乐，马总', '新的一周，马总', '马总，一周从今天开始'];
// 核心判据：时段边界精确、格子全句精确、同日同时段同人固定、星期专属命中；喂 GB 实现，变异版必红
function core(G) {
  const bad = [];
  const T = (c, m) => { if (!c) bad.push(m); };
  const p = (h, wd, c, g) => G.poolOf(h, wd, c, g);
  T(p(8, 3, '马总').join() === ['上午好，马总', '马总，今天也顺利', '新的一天，马总'].concat(WED).join(), '周三上午：整格六句');
  T(p(12, 3, '马总').join() === ['中午好，马总', '马总，该吃午饭了', '马总，中午歇一歇'].concat(WED).join(), '周三中午：整格六句');
  T(p(16, 3, '马总').join() === ['下午好，马总', '马总，辛苦了', '马总，下午顺利'].concat(WED).join(), '周三下午：整格六句');
  T(p(21, 3, '马总').join() === ['晚上好，马总', '马总，今天辛苦了', '马总，晚上顺利'].concat(WED).join(), '周三晚上：整格六句');
  T(p(2, 3, '马总').join() === ['夜深了，马总', '这么晚还在忙，马总辛苦了', '马总，早点休息', '周三了，马总别熬太晚', '周三夜里，马总辛苦了', '马总，周三过半，早点睡'].join(), '周三深夜：整格六句（体贴口吻）');
  const first = h => p(h, 3, '马总')[0];
  T(first(4) === '夜深了，马总' && first(5) === '早，马总' && first(7) === '早，马总' && first(8) === '上午好，马总' && first(10) === '上午好，马总' && first(11) === '中午好，马总' && first(13) === '中午好，马总' && first(14) === '下午好，马总' && first(16) === '下午好，马总' && first(17) === '傍晚好，马总' && first(18) === '傍晚好，马总' && first(19) === '晚上好，马总' && first(22) === '晚上好，马总' && first(23) === '夜深了，马总' && first(0) === '夜深了，马总', '七个时段边界精确：5／8／11／14／17／19／23 点切');
  T(p(9, 1, '马总').indexOf('新的一周，马总') >= 0 && p(9, 2, '马总').indexOf('新的一周，马总') < 0, '周一有「新的一周」，别的天没有');
  T(p(15, 5, '马总').indexOf('周五了，马总') >= 0 && p(15, 4, '马总').indexOf('周五了，马总') < 0, '周五有「周五了」，别的天没有');
  T(p(2, 1, '马总').indexOf('新的一周，马总') < 0 && p(2, 1, '马总').indexOf('周一了，马总别熬太晚') >= 0, '周一深夜不说「新的一周」，换体贴口吻');
  let n = 0; for (let h = 0; h < 24; h++) for (let wd = 0; wd < 7; wd++) if (p(h, wd, '马总').some(x => /上午好/.test(x)) !== (h >= 8 && h < 11)) n++;
  T(n === 0, '「上午好」只在上午档（8～11 点）');
  T(p(9, 3, '马总', 3).join() === '欢迎回来，马总' && p(9, 3, '马总', 2).length === 6 && p(9, 3, '马总').length === 6, '隔 3 天以上＝欢迎回来；判断不了不做');
  T(G.pick(8, 3, '马总', 'oA', '2026-11-16', 0) === G.pick(8, 3, '马总', 'oA', '2026-11-16', 0) && G.pick(8, 3, '马总', 'oA', '2026-11-16', 0) === G.pick(8, 3, '马总', 'oA', '2026-11-16'), '同日同时段同人：每次同一句');
  T(p(8, 3, '').join() === ['上午好', '今天也顺利', '新的一天', '周三好', '一周过半了', '周三了，慢慢来'].join() && p(21, 3, '')[0] === '晚上好' && p(14, 3, '')[1] === '辛苦了' && p(2, 3, '')[1] === '这么晚还在忙，辛苦了', '无称呼：整格句子成句、不留空壳');
  return bad;
}
{
  const bad0 = core(require(path.join(__dirname, '..', 'cloudfunctions/ai/greetbank.js')));
  ok(bad0.length === 0, '新句库核心判据全过（整格六句、时段边界、周几专属、确定性、无称呼成句）' + (bad0.length ? '：' + bad0.join('；') : ''));
  const mutOf = (name, src2) => { const r = core(loadGB(src2)); ok(r.length > 0, '反证·' + name + '：核心判据红（' + r.length + ' 条）'); };
  mutOf('晚上提前到 18 点', GBSRC.replace('h < 19 ? \'dusk\'', 'h < 18 ? \'dusk\''));
  mutOf('撤星期专属', GBSRC.replace("const day = part === 'night' ? DAY_NIGHT[w] : DAY_BANK[w];", 'const day = [];'));
  mutOf('撤确定性（改随机）', GBSRC.replace('return pool[seed % pool.length];', 'return pool[Math.floor(Math.random() * pool.length)];'));
  mutOf('深夜也说上午好（改回四档思路）', GBSRC.replace("night: ['夜深了，{c}'", "night: ['上午好，{c}'"));
  mutOf('无称呼留空壳', GBSRC.replace("function tidy(t) { return String(t).replace(/，{2,}/g, '，').replace(/^，+|，+$/g, ''); }", 'function tidy(t) { return String(t); }'));
}
ok(P(8, 3, '马总').join() === ['上午好，马总', '马总，今天也顺利', '新的一天，马总'].concat(WED).join(), '服务端 helloPool 周三上午：' + all(8, 3, '马总'));
// 无感叹号表情、无「您好，」空壳、无「小X」（全天全周）
let allText = '';
for (let h = 0; h < 24; h++) for (let wd = 0; wd < 7; wd++) allText += P(h, wd, '周经理', 0).concat(P(h, wd, '', 5)).concat(P(h, wd, '')).join('\n') + '\n';
ok(!/[！!\p{Extended_Pictographic}]/u.test(allText), '没有感叹号、表情');
ok(!/您好|小[一-龥]/.test(allText), '没有「您好，」空壳、没有「小X」');
ok(!/天要黑了/.test(allText) && !/这么晚/.test(P(21, 3, '马总').join()) && !/这么晚/.test(P(18, 3, '马总').join()), '没有「天要黑了」；「这么晚」只在深夜档');
// 称呼
const hn = (role, name) => S.honorific({ role, name });
ok(hn('boss', '马超') === '马总', '领导：马总');
ok(hn('sales', '周杰') === '周经理', '业务经理：周经理');
ok(hn('keeper', '李明') === '老李', '库管：老李');
ok(hn('purchase', '王芳') === '王主管', '物采：王主管');
ok(hn('admin', '张三') === '', '运维：不带称呼');
ok(hn('guest', '赵六') === '赵总', '客户：赵总');
ok(hn('wenxi', '孙七') === '', '闻喜库：不带');
ok(hn('boss', '欧阳明') === '欧阳总', '复姓取两字');
ok(hn('sales', '小王') === '王经理' && hn('keeper', '老李') === '老李', '名字带「小」「老」前缀的取后面的姓，不会叫小X');
['', null, undefined, '  ', 'A. Smith', '123'].forEach(n => ok(hn('boss', n) === '', '取不到姓不带称呼：' + JSON.stringify(n)));
ok(S.pickHello(8, 3, '', 0, 'oA', '2026-11-16') === S.pickHello(8, 3, '', 0, 'oA', '2026-11-16') && P(8, 3, '').indexOf(S.pickHello(8, 3, '', 0, 'oA', '2026-11-16')) >= 0, '无称呼：确定性选句且在本格句库里（rnd 注入改核确定性）');
ok(P(21, 3, '')[0] === '晚上好' && P(14, 3, '')[1] === '辛苦了' && P(2, 3, '')[1] === '这么晚还在忙，辛苦了', '无称呼：晚上、下午、深夜的句子也成句');
// helloFor：北京时间；随机可注入
const T = (iso) => new Date(iso);
{ const b1 = { role: 'boss', name: '马超' }, t1 = T('2026-10-12T00:30:00Z');   // 北京 10-12 08:30 周一上午
  ok(S.helloFor(b1, t1) === '新的一天，马总' && S.helloFor(b1, t1) === S.helloFor(b1, T('2026-10-12T02:50:00Z')) && P(8, 1, '马总').indexOf(S.helloFor(b1, t1)) >= 0, 'helloFor：UTC 00:30＝北京 08:30 周一上午，同日同时段同人固定、不随时刻跳（rnd 注入改核确定性）');
  ok(S.helloFor(b1, T('2026-10-13T00:30:00Z')) === '马总，今天也顺利' && S.helloFor(b1, T('2026-10-13T00:30:00Z')) !== S.helloFor(b1, t1), 'helloFor：隔天（周二上午）换一句，且在周二句库里');
  ok(S.helloFor({ role: 'purchase', name: '王芳' }, T('2026-10-16T13:00:00Z')) === '王主管，今天辛苦了' && P(21, 5, '王主管').indexOf('王主管，今天辛苦了') >= 0, 'helloFor：北京 21:00（周五晚上）物采＝王主管'); }
ok(S.helloFor({ role: 'wenxi', name: '孙七' }) === '' && S.helloFor(null) === '' && S.helloFor({ name: '李' }) === '', 'helloFor：闻喜库、无岗位不出问候');
// 接线
const cf = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/index.js'), 'utf8');
ok(/quickList: async \(me\)[^\n]*hello: sty\.helloFor\(me, new Date\(\), gap\)/.test(cf), 'quickList 下发 hello（服务端算好）');
const dir = path.join(__dirname, '..', 'miniprogram/pages/aiask');
const X = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8'), J = fs.readFileSync(path.join(dir, 'index.js'), 'utf8');
// 2026-10-17 P83：招呼气泡 class gt → gt hbub；后来问AI 页改成光球下方的单行招呼（gt hline），钉点跟现行 class，「只显示 hello、没有退回原标题」的逻辑不变
// 问1107：问745 起 hline 带 style 属性（标题一行等比缩字号，helloFs／fitOk），旧钉点要求标签无属性，基线本红；钉点改成允许 style，但仍须：招呼行 hello 优先、无 hello 退回 greet.title、副标题只在有 hello 时出、前端 d.hello 只取服务端下发
ok(/<view class="gt hline"(?: style="[^"]*")?>\{\{hello \|\| \(greet \? greet\.title : '[^']+'\)\}\}/.test(X) && /<view class="gsub" wx:if="\{\{hello\}\}">/.test(X) && /hello: String\(d\.hello \|\| ''\)/.test(J), '前端只显示 hello，没有的退回原标题');
ok(!/new Date|getHours|Math\.random/.test(J.slice(J.indexOf('boot() {'), J.indexOf('onShow() {'))), '前端 boot 里不自己算时段、不选句');
// 欢迎回来接线：上次来过＝此人自己最后一条 AI 留痕（ailogs.at，服务端时间），按 openid 取、隔了几个北京日历日
(async () => {
  const NOW = new Date('2026-10-16T04:00:00Z');   // 北京 10-16 12:00
  const day = n => new Date(NOW.getTime() - n * 86400000);
  const me = { _openid: 'oA', role: 'boss', name: '马超' };
  const store = [{ openid: 'oB', at: day(0) }, { openid: 'oA', at: day(5) }, { openid: 'oA', at: day(3) }];   // 别人今天来过；我 3 天前、5 天前
  const mine = async oid => store.filter(x => x.openid === oid).sort((a, b) => b.at - a.at)[0];
  ok(await S.gapDaysFor(me, mine, NOW) === 3, '隔 3 天：gap=3，别人今天的记录不算');
  ok(S.helloFor(me, NOW, 3) === '欢迎回来，马总', '隔 3 天出「欢迎回来，马总」');
  store.push({ openid: 'oA', at: day(0) });
  ok(await S.gapDaysFor(me, mine, NOW) === 0 && !/欢迎回来/.test(S.helloFor(me, NOW, 0) + S.helloFor(me, NOW, 0)), '当天来过：不出欢迎回来');
  store.pop(); store.push({ openid: 'oA', at: day(2) });
  ok(await S.gapDaysFor(me, mine, NOW) === 2 && !/欢迎回来/.test(S.helloFor(me, NOW, 2)), '隔 2 天：不出欢迎回来');
  ok(await S.gapDaysFor({ _openid: 'oZ', role: 'boss' }, mine, NOW) === 0, '此人没有记录（别人有）：按 0');
  ok(await S.gapDaysFor(me, async () => null, NOW) === 0 && await S.gapDaysFor(me, async () => { throw new Error('读失败'); }, NOW) === 0, '查不到、读失败：按 0');
  ok(await S.gapDaysFor(me, async () => ({ openid: 'oB', at: day(9) }), NOW) === 0, '取回来的是别人的记录：不算，按 0');
  ok(await S.gapDaysFor({ role: 'boss' }, mine, NOW) === 0 && await S.gapDaysFor(me, async () => ({ openid: 'oA', at: 'x' }), NOW) === 0, '没有 openid、时间坏了：按 0');
  ok(await S.gapDaysFor(me, async () => ({ openid: 'oA', at: new Date('2026-10-12T17:00:00Z') }), NOW) === 3, '按北京日历日算：10-13 01:00 到 10-16 12:00＝3');
  ok(/ai(Coll|Colls?)\(C\.logs\)\.where\(\{ openid: oid, incog: db\(\)\.command\.neq\(true\) \}\)\.orderBy\('at', 'desc'\)\.limit\(1\)/.test(cf) && /gapDaysFor\(me,/.test(cf) && /helloFor\(me, new Date\(\), gap\)/.test(cf), 'quickList 接线：只按本人 openid 取最后一条（无痕问答不算「上次来过」，J07），gap 传进 helloFor');
  console.log('\n' + (bad ? '❌ 失败 ' + bad : '✅ 全部通过'));
  process.exit(bad ? 1 : 0);
})();
