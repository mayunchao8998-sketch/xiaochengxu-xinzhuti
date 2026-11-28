// -*- coding: utf-8 -*-
// 问088 L259：题面不带「演练」特征（「测试客户 A」「张三」「12345」这类），要用真实风格的名字、单号。
//   这是棘轮：已有的 7 道车牌题（晋A11111、晋B12345 等，车牌与桩数据、冻结指纹绑死，不能改题面）列入豁免名单，
//   新题一律不许带。名单只许减不许增（演练里钉死名单长度上限）。
//   命令行：node aieval/tools/realistic.js，有不在豁免名单里的演练味题面退出码 1。
'use strict';
const fs = require('fs'), path = require('path');
const TRAIT = /测试|演练|示例|样例|样品|演示|假的|假数据|xxx|foo|bar|test|demo|某某|张三|李四|王五|(?:客户|用户|公司)\s?[A-Za-z甲乙丙丁]\b|\bAAA\b|12345|11111|123456/i;
const EXEMPT = ['truck', 'truck-other', 'h-truck-1', 'tool-getVehicleTrips-data', 'tool-getVehicleTrips-denied', 'ra1-11-plate-substring', 'opt-39-iso-plate'];
function scan(cases, exempt) {
  const ex = exempt || EXEMPT;
  return cases.filter(c => TRAIT.test(String(c.q || '')) && ex.indexOf(c.id) < 0).map(c => ({ id: c.id, q: String(c.q).slice(0, 40).replace(/\n/g, ' ') }));
}
function allCases() {
  const cases = [].concat(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'cases.json'), 'utf8')), JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'heldout', 'cases.json'), 'utf8')));
  ['cases_tools', 'cases_prices', 'cases_regress', 'cases_opt', 'cases_nofire', 'cases_draft'].forEach(f => { try { cases.push.apply(cases, require('../' + f)); } catch (e) { /* 缺文件就跳过 */ } });
  return cases;
}
module.exports = { TRAIT, EXEMPT, scan, allCases };
if (require.main === module) {
  const bad = scan(allCases()); bad.forEach(b => console.log('题面带演练味：' + b.id + ' ' + b.q));
  console.log(bad.length ? '共 ' + bad.length + ' 道不在豁免名单' : '题面没有演练味（豁免 ' + EXEMPT.length + ' 道车牌题）'); process.exit(bad.length ? 1 : 0);
}
