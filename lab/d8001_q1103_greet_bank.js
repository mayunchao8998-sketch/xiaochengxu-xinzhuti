// d8001 · 2026-11-16 问1103：问候语照 Claude——每天不一样、每个时段不一样、逢星期几有专属。
// 钉住：七天×七时段每格都有句；同输入同输出（同日同时段同人固定）；隔天会变（≥5 天里 ≥4 种）；前后端句库字节一致；
//   闻喜库不出问候；称呼（honorific／callOf）不变；欢迎回来（隔≥3天）优先；无感叹号／表情；aitoday／greet 走同一份句库。
// 反证（同一套判据喂变异版必红）：改回四档、撤确定性、只改一端句库。
// 用法：node lab/d8001_q1103_greet_bank.js
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = p => path.join(__dirname, '..', p);
const SRC = fs.readFileSync(R('shared/greetbank.js'), 'utf8');
function loadGB(src) { const m = { exports: {} }; vm.runInNewContext(src, { module: m, exports: m.exports, Math, Date, String, Number, isFinite }); return m.exports; }
// 核一套句库实现：返回失败说明数组（空＝全过）
function check(GB, mirrorFe, mirrorBe) {
  const bad = [];
  const T = (c, m) => { if (!c) bad.push(m); };
  const HOURS = { dawn: 6, morning: 9, noon: 12, afternoon: 15, dusk: 18, evening: 21, night: 2 };
  // 1 七天×七时段每格都有句，且句子是成句（无 {c} 残留、无感叹号表情）
  let cells = 0;
  for (let wd = 0; wd < 7; wd++) for (const part of Object.keys(HOURS)) {
    const pool = GB.poolOf(HOURS[part], wd, '马总');
    T(pool.length === 6, '每格 6 句＝3 通用＋3 星期专属 wd=' + wd + ' ' + part);
    T(pool.filter(x => (part === 'night' ? GB.DAY_NIGHT[wd] : GB.DAY_BANK[wd]).map(y => y.replace('{c}', '马总')).indexOf(x) >= 0).length === 3, '星期专属句占一半 wd=' + wd + ' ' + part);
    T(part === 'night' || !pool.some(x => /这么晚/.test(x)), '「这么晚」只在深夜 wd=' + wd + ' ' + part);
    T(!pool.some(x => /天要黑了/.test(x)), '没有「天要黑了」');
    T(pool.every(s => s && !/\{c\}|[！!]|\p{Extended_Pictographic}/u.test(s)), '句子不成句或带感叹号／表情 wd=' + wd + ' ' + part);
    T(new Set(pool).size === pool.length, '格内句子重复 wd=' + wd + ' ' + part);
    cells++;
  }
  T(cells === 49, '格子数');
  // 星期专属：每个星期的专属句只在那一天出现
  const dayOnly = wd => GB.DAY_BANK[wd].map(s => s.replace('{c}', '马总'));
  for (let wd = 0; wd < 7; wd++) for (let o = 0; o < 7; o++) if (o !== wd) {
    const pool = GB.poolOf(9, o, '马总');
    T(dayOnly(wd).every(s => pool.indexOf(s) < 0), '周' + wd + '专属句出现在周' + o);
  }
  { const all = []; for (let wd = 0; wd < 7; wd++) GB.DAY_BANK[wd].concat(GB.DAY_NIGHT[wd]).forEach(x => all.push(x)); T(new Set(all).size === all.length && all.length === 42, '七天专属句各不相同（42 句不重复）'); }
  { const gen = []; GB.PARTS.forEach(pt => GB.PART_BANK[pt].forEach(x => gen.push(x))); T(new Set(gen).size === gen.length, '时段通用句不重复'); T(GB.PARTS.every(pt => GB.PART_BANK[pt].length === 3), '每时段 3 句通用'); }
  T(GB.poolOf(9, 1, '马总').indexOf('周一快乐，马总') >= 0, '周一有「周一快乐」');
  T(GB.poolOf(9, 5, '马总').indexOf('周五了，马总') >= 0, '周五有「周五了」');
  // 时段不同通用句不同
  T(GB.poolOf(9, 3, '马总').join() !== GB.poolOf(15, 3, '马总').join() && GB.poolOf(6, 3, '马总').join() !== GB.poolOf(21, 3, '马总').join(), '各时段通用句不同');
  // 2 同输入同输出、不随刷新跳
  const t0 = new Date('2026-11-16T01:30:00Z');   // 北京 11-16 09:30 周一
  const a = GB.greetAt(t0, '马总', 'oid-1');
  let same = true; for (let i = 0; i < 50; i++) if (GB.greetAt(new Date(t0.getTime() + i * 60000), '马总', 'oid-1') !== a) same = false;
  T(same, '同日同时段同人 50 次刷新必须同一句');
  // 同日同时段内整段稳定（09:00～10:59）
  const seg = []; for (let h = 9; h < 11; h++) seg.push(GB.greetAt(new Date(Date.UTC(2026, 10, 16, h - 8, 5)), '马总', 'oid-1'));
  T(new Set(seg).size === 1, '同时段内不跳');
  // 3 隔天必变：连续 7 天（同时段同人）≥4 种；多个人都核
  ['oid-1', 'oid-2', '张三', 'o-xyz', '李四'].forEach(k => {
    const seen = new Set();
    for (let d = 0; d < 5; d++) seen.add(GB.greetAt(new Date(Date.UTC(2026, 10, 16 + d, 1, 30)), '马总', k));
    T(seen.size >= 4, '5 天里至少 4 种不同句：' + k + ' 只有 ' + seen.size);
  });
  // 换时段就换（同日同人，上午 vs 晚上 vs 深夜 通用部分不同）
  const parts = new Set(); [6, 9, 12, 15, 18, 21, 2].forEach(h => parts.add(GB.greetAt(new Date(Date.UTC(2026, 10, 17, h - 8 + (h < 8 ? 24 : 0), 10)), '马总', 'oid-1')));
  T(parts.size >= 5, '同一天七个时段至少 5 种不同句，实有 ' + parts.size);
  // 不同的人同日同时段有差异
  const ppl = new Set(); for (let i = 0; i < 20; i++) ppl.add(GB.greetAt(t0, '马总', 'p' + i));
  T(ppl.size >= 3, '不同人不全是同一句');
  // 4 欢迎回来优先、无称呼成句
  T(GB.greetAt(t0, '马总', 'x', 3) === '欢迎回来，马总' && GB.greetAt(t0, '', 'x', 9) === '欢迎回来', '隔≥3天＝欢迎回来（无称呼也成句）');
  T(GB.greetAt(t0, '马总', 'x', 2) !== '欢迎回来，马总', '隔 2 天不算回来');
  let emptyOk = true; for (let wd = 0; wd < 7; wd++) for (const part of Object.keys(HOURS)) GB.poolOf(HOURS[part], wd, '').forEach(s => { if (!s || /^，|，$|，，/.test(s)) emptyOk = false; });
  T(emptyOk, '没有称呼时每句都成句');
  // 5 北京时间切日：UTC 16:00＝北京次日 00:00（深夜）
  const b = GB.bjParts(new Date('2026-11-16T16:00:00Z'));
  T(b.date === '2026-11-17' && b.hour === 0 && b.wd === 2, '北京时间切日');
  // 6 两端句库字节一致
  T(mirrorFe === mirrorBe && mirrorFe.length > 0, '前后端句库字节一致');
  return bad;
}
let fails = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) fails++; };
console.log('\n【d8001】问1103 问候句库');
const fe = fs.readFileSync(R('miniprogram/utils/greetbank.js'), 'utf8'), be = fs.readFileSync(R('cloudfunctions/ai/greetbank.js'), 'utf8');
const GB = loadGB(SRC);
const bad = check(GB, fe, be);
ok(bad.length === 0, '主判据全过' + (bad.length ? '：' + bad.join('；') : '（49 格、确定性、隔天变、字节一致）'));
ok(fe.endsWith(SRC) && be.endsWith(SRC), '两端镜像＝生成头＋正本原文');
// 称呼不变 + 闻喜库不出
const S = require(R('cloudfunctions/ai/style.js')), G = require(R('miniprogram/utils/greet.js'));
const hn = (role, name) => S.honorific({ role, name });
ok(hn('boss', '马超') === '马总' && hn('sales', '周杰') === '周经理' && hn('keeper', '李明') === '老李' && hn('purchase', '王芳') === '王主管' && hn('admin', '张三') === '' && hn('guest', '赵六') === '赵总' && hn('wenxi', '孙七') === '' && hn('boss', '欧阳明') === '欧阳总' && hn('sales', '小王') === '王经理', '称呼规则（honorific）不变');
ok(G.callOf('boss', '马超') === '马总' && G.callOf('sales', '周杰') === '周经理' && G.callOf('keeper', '李明') === '李明' && G.callOf('boss', '欧阳明') === '欧阳总' && G.callOf('boss', '') === '', '称呼规则（callOf）不变');
ok(S.helloFor({ role: 'wenxi', name: '孙七' }) === '' && S.helloFor(null) === '' && S.helloFor({ name: '李' }) === '', '闻喜库、无岗位不出问候');
const t0 = new Date('2026-11-16T01:30:00Z');
const h1 = S.helloFor({ role: 'boss', name: '马超', _openid: 'o1' }, t0, 0);
ok(h1 === S.helloFor({ role: 'boss', name: '马超', _openid: 'o1' }, new Date(t0.getTime() + 600000), 0) && GB.poolOf(9, 1, '马总').indexOf(h1) >= 0, 'helloFor 同输入同输出且在本格句库里：' + h1);
ok(S.helloFor({ role: 'boss', name: '马超', _openid: 'o1' }, t0, 4) === '欢迎回来，马总', 'helloFor 隔 4 天＝欢迎回来');
// 前端 greetOf／aitoday 走同一份句库
const g1 = G.greetOf('boss', '马超', 9, t0);
ok(/。$/.test(g1) && GB.poolOf(9, 1, '马总').indexOf(g1.replace(/。$/, '')) >= 0 && g1 === G.greetOf('boss', '马超', 9, t0), 'greetOf 取同一份句库、同输入同输出：' + g1);
const AT = require(R('miniprogram/pages/aiask/aitoday.js'));
const sub = AT.greet([], '马超', 9, 0, t0).sub;
ok(GB.poolOf(9, 1, '马超').indexOf(sub) >= 0 && !/^(夜深了|上午好|下午好|晚上好)$/.test(sub), 'aitoday.greet 取同一份句库：' + sub);
ok(AT.greet([], '', 9, 0, t0).sub.length > 0 && !/，$/.test(AT.greet([], '', 9, 0, t0).sub), 'aitoday.greet 无姓名也成句');
const gsrc = fs.readFileSync(R('miniprogram/utils/greet.js'), 'utf8'), asrc = fs.readFileSync(R('miniprogram/pages/aiask/aitoday.js'), 'utf8');
ok(!/hiOf\(/.test(gsrc.slice(gsrc.indexOf('function sentenceOf'))) && !/夜深了|上午好|下午好|晚上好/.test(asrc) && !/夜深了|上午好|下午好|晚上好/.test(fs.readFileSync(R('cloudfunctions/ai/style.js'), 'utf8')), 'greetOf／aitoday／style 不再走写死的四档');
// 反证：同一套判据喂变异版必红
const mut = (name, src2, f2, b2) => { const r = check(loadGB(src2), f2 === undefined ? fe : f2, b2 === undefined ? be : b2); ok(r.length > 0, '反证·' + name + '：判据红（' + r.length + ' 条）'); };
mut('改回四档', SRC.replace(/function pick\([\s\S]*?\n\}\n/, "function pick(hour, wd, c, key, date, gapDays) { if (typeof gapDays === 'number' && gapDays >= 3) return fill(BACK, c)[0]; const h = Number(hour); return fill([h < 6 ? '夜深了，{c}' : h < 12 ? '上午好，{c}' : h < 18 ? '下午好，{c}' : '晚上好，{c}'], c)[0]; }\n"));
mut('撤确定性', SRC.replace("return pool[seed % pool.length];", "return pool[Math.floor(Math.random() * pool.length)];"));
mut('只改一端句库', SRC, fe.replace('周一快乐', '周一愉快'), be);
mut('撤星期专属', SRC.replace(/const day = part === 'night'[^\n]*\n/, "const day = [];\n"));
console.log('\n' + (fails ? '❌ d8001 失败 ' + fails + ' 项' : '✅ d8001 全过'));
process.exit(fails ? 1 : 0);
