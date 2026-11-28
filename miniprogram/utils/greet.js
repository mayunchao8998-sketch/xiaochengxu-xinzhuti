// 问112-L01／L03／L05（10-25 预览通过，问112-01）：三岗首页顶部问候句——句子只说人，数字留在下面的数格。
// 时段词沿用 aitoday 四档；称谓：领导「姓＋总」、业务经理「姓＋经理」，其他岗位用全名；取不到名字只写时段词。
const GB = require('./greetbank.js');   // 问1103：句库与云端同一份（shared/greetbank.js 镜像）
const DOUBLE = ['欧阳', '司马', '上官', '诸葛', '东方', '慕容', '皇甫', '尉迟', '公孙', '令狐', '长孙', '夏侯'];
function surnameOf(name) {
  const n = String(name || '').trim();
  if (!n) return '';
  return DOUBLE.indexOf(n.slice(0, 2)) >= 0 && n.length > 2 ? n.slice(0, 2) : n.slice(0, 1);
}
function hiOf(hour) {
  const h = typeof hour === 'number' ? hour : new Date().getHours();
  return h < 6 ? '夜深了' : h < 12 ? '上午好' : h < 18 ? '下午好' : '晚上好';
}
function callOf(role, name) {
  const n = String(name || '').trim();
  if (!n) return '';
  if (role === 'boss') return surnameOf(n) + '总';
  if (role === 'sales') return surnameOf(n) + '经理';
  return n;
}
// 问1103：问候句按北京日期＋时段＋姓名选一句（同日同时段同人固定，隔天换），句库同云端；称呼规则不动。hour 可注入（演练用），now 默认当前
function sentenceOf(c, key, hour, now) {
  const b = GB.bjParts(now instanceof Date ? now : new Date());
  return GB.pick(typeof hour === 'number' ? hour : b.hour, b.wd, c, key, b.date);
}
function greetOf(role, name, hour, now) {
  const c = callOf(role, name);
  return sentenceOf(c, String(name || '').trim(), hour, now) + '。';
}
module.exports = { sentenceOf, greetOf, hiOf, callOf, surnameOf };
