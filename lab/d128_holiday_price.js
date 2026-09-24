// d128 · 节假日与补班日的取价规则（马超 2026-09-20 本人定）
// 原话：「今天是周日，但是是工作日。」「但凡遇到法定节假日，全部按照法定节假日前一天的工作日价格。」
//       「补班日也要正常录入。」
// 老规则「周六日用当周周五」没有被推翻，它是新规则的一个特例：**非工作日一律往前找最近的工作日**。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const R = p => { try { return fs.readFileSync(path.join(MP, p), 'utf8'); } catch (e) { return ''; } };
const H = require(path.join(MP, 'utils', 'holiday.js'));

console.log('【d128】节假日 / 补班日取价');

console.log('\n① 补班日按当天，不再归到周五');
ok(H.isWorkday('2026-09-20') === true, '2026-09-20 是周日，但它是补班日 → 工作日');
ok(H.prevWorkday('2026-09-20') === '2026-09-20', '补班日取价就取当天（正常录入，不归）');

console.log('\n② 法定节假日按「前一天的工作日」');
ok(H.isWorkday('2026-10-02') === false, '国庆假期是非工作日');
ok(H.prevWorkday('2026-10-02') === '2026-09-30', '10-02 → 09-30（节前最后一个工作日）');
ok(H.prevWorkday('2026-10-07') === '2026-09-30', '国庆七天假最后一天，仍然沿用节前 09-30 的价');
ok(H.isWorkday('2026-10-08') === true, '10-08 假期结束，恢复正常');
ok(H.isWorkday('2026-10-10') === true && H.prevWorkday('2026-10-10') === '2026-10-10', '10-10 是补班的周六，按当天');
// 春节那一段是两张表配合的最好证明：2/20 在九天假期里，往前找到的是 2/14 —— 一个"补班的周六"。
ok(H.prevWorkday('2026-02-20') === '2026-02-14', '春节假期里的日子 → 落到节前那个补班的周六');
ok(Object.keys(H.HOLIDAYS).length === 33 && Object.keys(H.WORKDAYS).length === 6,
   '2026 全年 33 个放假日 + 6 个补班日（国办发明电〔2025〕7 号逐日展开）');
ok(H.prevWorkday('2026-01-01') === '2025-12-31', '元旦 → 前一天的工作日');

console.log('\n③ 普通周末仍然落到周五（老规则是新规则的特例，不许被改坏）');
ok(H.prevWorkday('2026-09-19') === '2026-09-18', '普通周六 → 周五');
ok(H.prevWorkday('2026-09-13') === '2026-09-11', '普通周日 → 周五');
ok(H.isWorkday('2026-09-21') === true && H.prevWorkday('2026-09-21') === '2026-09-21', '周一按当天');

console.log('\n④ 取价那一份真的用上了日历（不是只写了个模块没人调）');
const pj = R('utils/price.js');
ok(/require\('\.\/holiday\.js'\)/.test(pj), 'price.js 引了工作日历');
ok(/const w = isWorkday\(d\);/.test(pj) && /return prevWorkday\(d\)/.test(pj), 'toPriceCeiling 按工作日历归，不再写死周六周日');
const { toPriceCeiling } = require(path.join(MP, 'utils', 'price.js'));
if (typeof toPriceCeiling === 'function') {
  ok(toPriceCeiling('2026-09-20') === '2026-09-20', '实调：补班日取当天');
  ok(toPriceCeiling('2026-09-19') === '2026-09-18', '实调：普通周六取周五');
  ok(toPriceCeiling('2026-10-03') === '2026-09-30', '实调：国庆假期取节前最后一个工作日');
  // ★ 日历里没有的年份按老规则走（周末归周五、工作日取当天）——有意的兜底，不是漏。
  // 2027-02-16 是春节（周二），但 2027 年的安排**要等国务院 2026 年底发通知**，现在按工作日算。
  // **这条断言同时是一张提醒条**：2027 年的日历没填之前，那年的节假日取价是不准的。
  ok(toPriceCeiling('2027-02-16') === '2027-02-16', '没填的年份退回老规则（2027 要等通知发布后补）');
  ok(toPriceCeiling('2027-02-14') === '2027-02-12', '没填的年份里，普通周末仍然落到周五');
} else {
  ok(false, 'toPriceCeiling 没导出，验不了实调');
}

console.log('\n⑤ 服务端同一套口径（两头分叉 = 前端能存、服务端拒，还是静默的）');
const api = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
ok(/require\('\.\/holiday\.js'\)/.test(api), 'api 引了同一份日历');
ok(/const wk = isWorkday\(date\);/.test(api), '存价拦截按工作日历判，不再按星期几');
ok(!/if \(dow === 6 \|\| dow === 0\)/.test(api), '写死的「周六或周日就拒」已经撤掉');
ok(/if \(isWorkday\(nd\) !== false\) break;/.test(api), '镜像改成「往后铺到下一个工作日为止」——节前存一次，整段假期都是它的价');
const hA = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'holiday.js'), 'utf8');
ok(hA === fs.readFileSync(path.join(MP, 'utils', 'holiday.js'), 'utf8'), '两份日历逐字一致');

console.log('\n⑥ 界面不再写死「周末→周五」（今天就是个周日的工作日，那句话会当场打脸）');
const prW = R('pages/prices/index.js');
ok(/不是工作日，生效日期按规则归到上一个工作日/.test(prW), '指导价页说的是「上一个工作日」');
ok(!/是周末，生效日期按规则归到周五/.test(prW), '旧说法已清干净');

console.log(bad ? '\n❌ d128 有 ' + bad + ' 处不对' : '\n✅ d128 全部通过');
process.exit(bad ? 1 : 0);
