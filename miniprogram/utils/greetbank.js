// 生成文件，禁止手改：正本 shared/greetbank.js，由 tools/gen_shared.py 生成。正本 sha256 267faa8af30c3ca1ca880a3151484a657efac5c08617c9fe3fc94b87b2da689a
// 问候句库（问1103，11-16 用户令：学 Claude——每天不一样、每个时段不一样、逢星期几有专属）。
// 前端（miniprogram/utils/greet.js、aitoday.js）和云端（cloudfunctions/ai/style.js）共用这一份，镜像由 tools/gen_shared.py 生成，禁止手改。
// 句库＝七个时段（清晨／上午／中午／下午／傍晚／晚上／深夜）的通用句 ＋ 星期一到日的专属句，两类混排；{c} 是称呼，没有称呼时句子自动成句。
// 选句是纯函数：北京日期＋时段＋人（openid 或姓名）做确定性取模——同一天、同一时段、同一人固定一句，不随刷新跳；隔天、换时段就换。
// 隔 ≥3 天回来＝「欢迎回来」优先。不带感叹号、不带表情、不说教。
const PARTS = ['dawn', 'morning', 'noon', 'afternoon', 'dusk', 'evening', 'night'];
const PART_NAME = { dawn: '清晨', morning: '上午', noon: '中午', afternoon: '下午', dusk: '傍晚', evening: '晚上', night: '深夜' };
// 时段通用句：每个时段 3 句
const PART_BANK = {
  dawn: ['早，{c}', '起得真早，{c}', '清晨好，{c}'],
  morning: ['上午好，{c}', '{c}，今天也顺利', '新的一天，{c}'],
  noon: ['中午好，{c}', '{c}，该吃午饭了', '{c}，中午歇一歇'],
  afternoon: ['下午好，{c}', '{c}，辛苦了', '{c}，下午顺利'],
  dusk: ['傍晚好，{c}', '{c}，一天快收尾了', '{c}，忙了一天了'],
  evening: ['晚上好，{c}', '{c}，今天辛苦了', '{c}，晚上顺利'],
  night: ['夜深了，{c}', '这么晚还在忙，{c}辛苦了', '{c}，早点休息']
};
// 星期专属句（每天 3 句，七天各不相同，占每格一半），下标 0＝周日 … 6＝周六。DAY_BANK 清晨到晚上用；DAY_NIGHT 深夜用（体贴口吻）
const DAY_BANK = [
  ['周日好，{c}', '{c}，周日也在忙，辛苦了', '{c}，周日清静些'],
  ['周一快乐，{c}', '新的一周，{c}', '{c}，一周从今天开始'],
  ['周二好，{c}', '{c}，周二，节奏顺起来了', '{c}，才周二，稳着来'],
  ['周三好，{c}', '{c}，一周过半了', '{c}，周三了，慢慢来'],
  ['周四好，{c}', '{c}，周四了，快到周末了', '{c}，再一天就周五了'],
  ['周五了，{c}', '{c}，周五愉快', '{c}，周末就在眼前'],
  ['周六好，{c}', '{c}，周末愉快', '{c}，周六也在忙，辛苦了']
];
const DAY_NIGHT = [
  ['周日了，{c}早点休息', '{c}，明天周一，今晚早睡', '周日夜里，{c}别熬太晚'],
  ['周一了，{c}别熬太晚', '周一夜里，{c}辛苦了', '{c}，周一的夜，早点睡'],
  ['周二了，{c}早点休息', '周二夜里，{c}辛苦了', '{c}，周二别熬太晚'],
  ['周三了，{c}别熬太晚', '周三夜里，{c}辛苦了', '{c}，周三过半，早点睡'],
  ['周四了，{c}早点休息', '周四夜里，{c}辛苦了', '{c}，周四别熬太晚'],
  ['周五了，{c}别熬太晚', '周五夜里，{c}辛苦了', '{c}，周五晚了，早点睡'],
  ['周六了，{c}早点休息', '周六夜里，{c}辛苦了', '{c}，周六也别熬太晚']
];
const BACK = ['欢迎回来，{c}'];

// 北京时间的时段：5～8 清晨、8～11 上午、11～14 中午、14～17 下午、17～19 傍晚、19～23 晚上、23～5 深夜
function partOf(hour) {
  const h = Number(hour);
  if (!(h >= 0 && h < 24)) return 'morning';
  return h >= 23 || h < 5 ? 'night' : h < 8 ? 'dawn' : h < 11 ? 'morning' : h < 14 ? 'noon' : h < 17 ? 'afternoon' : h < 19 ? 'dusk' : 'evening';
}
function p2(n) { return (n < 10 ? '0' : '') + n; }
// 北京时间（只用 getUTC*，和设备时区无关）：{ date:'YYYY-MM-DD', hour, wd(0＝周日) }
function bjParts(now) {
  const t = now instanceof Date ? now.getTime() : typeof now === 'number' ? now : Date.now();
  const d = new Date((isFinite(t) ? t : Date.now()) + 8 * 3600000);
  return { date: d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()), hour: d.getUTCHours(), wd: d.getUTCDay() };
}
// 某个格子（星期×时段）的全部句子模板
function templates(wd, part) {
  const w = ((Number(wd) % 7) + 7) % 7;
  const day = part === 'night' ? DAY_NIGHT[w] : DAY_BANK[w];
  return (PART_BANK[part] || PART_BANK.morning).concat(day);
}
function tidy(t) { return String(t).replace(/，{2,}/g, '，').replace(/^，+|，+$/g, ''); }
function fill(list, c) { return list.map(function (x) { return tidy(x.replace('{c}', c || '')); }); }
// 全部候选句（已填称呼）；gapDays≥3＝欢迎回来
function poolOf(hour, wd, c, gapDays) {
  if (typeof gapDays === 'number' && gapDays >= 3) return fill(BACK, c);
  return fill(templates(wd, partOf(hour)), c);
}
// FNV-1a 32 位，纯整数，两端同结果
function hash(s) {
  let h = 0x811c9dc5;
  const str = String(s);
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
// 选一句：同日期、同时段、同人固定。key＝openid 或姓名（取不到给空串）
function pick(hour, wd, c, key, date, gapDays) {
  const pool = poolOf(hour, wd, c, gapDays);
  const seed = hash(String(date || '') + '|' + partOf(hour) + '|' + String(key || ''));
  return pool[seed % pool.length];
}
// 直接按时刻选：now＝Date／毫秒；返回问候句（不带句号）
function greetAt(now, c, key, gapDays) {
  const b = bjParts(now);
  return pick(b.hour, b.wd, c, key, b.date, gapDays);
}
module.exports = { PARTS, PART_NAME, PART_BANK, DAY_BANK, DAY_NIGHT, BACK, partOf, bjParts, templates, poolOf, hash, pick, greetAt };
