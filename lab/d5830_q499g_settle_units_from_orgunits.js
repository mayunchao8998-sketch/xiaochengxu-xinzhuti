// -*- coding: utf-8 -*-
// d5830 · 问499-G · cloudfunctions/settle/index.js 手写单位清单改走 orgunits 配置（行为不变）
//   判据：①源码里不再有手写的「集采分公司,物资贸易总部」清单与 26 项单位串；②stmtFull 对全部岗位×单位的结果与原手写版逐格一致；
//   ③ADMIN_CONSIGN_UNITS 与原 26 项逐项同序；④CONSIGN_UNITS_S／_X 即 orgunits.CONSIGN_UNITS。
//   反证：把源码换回手写清单／换错 isFullUnit 判断，对应判据必须红（内存替换，不动文件）。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const SRC = fs.readFileSync(path.join(ROOT, 'cloudfunctions/settle/index.js'), 'utf8');
const OU = require(path.join(ROOT, 'cloudfunctions/settle/orgunits.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else console.log('  ✅ ' + m); };
// 问753（问524／526 本部同集采）：对账单的公司级闸不再把本部排除，参照式改为「集采、本部领导同公司级」（逐格对照仍严：电商等其余单位领导、物采、客户照旧不放）
const OLD_STMT = u => !!u && ((u.role === 'boss' && (!u.orgUnit || u.orgUnit === '公司领导' || u.orgUnit === '贸易分公司' || u.orgUnit === '集采分公司' || u.orgUnit === '物资贸易总部')) || u.role === 'admin' || u.role === 'keeper' || u.role === 'sales');
// 问1029-01：ADMIN_CONSIGN_UNITS 应为原 26 项扣掉已注销单位，其余仍须逐项同序
const OLD_ADMIN = ['物资贸易总部','电商分公司','租赁分公司','贸易分公司','集采分公司','建材分公司','仓储物流分公司','国贸分公司','华东分公司','华南分公司','天津分公司','西北分公司','山西建投智慧物联科技有限公司','山晋国际贸易（海南）有限公司','综合办公室','财务资产部','法务合规部','商务经营部','资源供应部','资金管理部','审计风控部','技术研发中心','集采中心合规管理科','集采中心招标服务科','集采中心综合业务科','集采中心资源管理科'];
function check(src, tag) {
  const out = [];
  const t = c => out.push(c);
  t(!/\['集采分公司', '物资贸易总部'\]/.test(src));
  t(!/const ADMIN_CONSIGN_UNITS = \['/.test(src));
  const fm = /function stmtFull\(u\) \{[^\n]*\}/.exec(src);
  let same = false;
  if (fm) {
    const ctx = { require: () => OU, String: String }; vm.createContext(ctx);
    vm.runInContext(fm[0] + '; this.f = stmtFull;', ctx);
    same = true;
    const units = OU.ORG_UNITS.concat(['', undefined, null, '乱写单位']);
    for (const role of ['admin', 'boss', 'keeper', 'sales', 'purchase', 'guest']) for (const ou of units) { const u = { role: role, orgUnit: ou }; if (!!ctx.f(u) !== !!OLD_STMT(u)) same = false; }
    if (!!ctx.f(null) !== !!OLD_STMT(null)) same = false;
  }
  t(same);
  const am = /const ADMIN_CONSIGN_UNITS = (\(function[^\n]*\)\(\));/.exec(src);
  let eq = false; if (am) { try { eq = JSON.stringify(vm.runInNewContext(am[1], { require: () => OU })) === JSON.stringify(OLD_ADMIN.filter(function (u) { return OU.ORG_CANCELLED.indexOf(u) < 0; })); } catch (e) { eq = false; } }
  t(eq);
  t(/CONSIGN_UNITS_S = require\('\.\/orgunits\.js'\)\.CONSIGN_UNITS/.test(src) && /CONSIGN_UNITS_X = require\('\.\/orgunits\.js'\)\.CONSIGN_UNITS/.test(src));
  return out;
}
const names = ['源码不再手写集采／本部清单', '源码不再手写 26 项运维清单', 'stmtFull 全岗位×全单位与原版一致', 'ADMIN_CONSIGN_UNITS 与原 26 项同序', 'CONSIGN_UNITS_S／_X 取自 orgunits'];
const base = check(SRC, '');
base.forEach((c, i) => ok(c, names[i]));
// 反证
const mut = (tag, f, idx) => { const m = f(SRC); const r = check(m, tag); ok(m !== SRC && r[idx] === false, '反证 ' + tag + '：第 ' + (idx + 1) + ' 项变红'); };
mut('换回手写集采／本部清单', s => s.replace("CONSIGN_UNITS_S = require('./orgunits.js').CONSIGN_UNITS;", "CONSIGN_UNITS_S = ['集采分公司', '物资贸易总部'];"), 0);
mut('换回手写 26 项', s => s.replace(/const ADMIN_CONSIGN_UNITS = \(function[^\n]*\)\(\);/, "const ADMIN_CONSIGN_UNITS = ['物资贸易总部'];"), 1);
mut('isFullUnit 换成只认公司领导', s => s.replace("require('./orgunits.js').isFullUnit(u.orgUnit)", "u.orgUnit === '公司领导'"), 2);
mut('运维清单少一项', s => s.replace('return u !== OU_.TOP_UNIT && u !== OU_.WUMAO_UNIT && OU_.ORG_CANCELLED.indexOf(u) < 0;', 'return u !== OU_.TOP_UNIT && u !== OU_.WUMAO_UNIT && OU_.ORG_CANCELLED.indexOf(u) < 0 && u !== OU_.ORG_UNITS[3];'), 3);
mut('_X 清单手写漏本部', s => s.replace("CONSIGN_UNITS_X = require('./orgunits.js').CONSIGN_UNITS;", "CONSIGN_UNITS_X = ['集采分公司'];"), 4);
console.log(bad ? '❌ d5830 有失败（' + bad + '）' : '✅ d5830 全部通过（共 ' + n + ' 条）');
process.exit(bad ? 1 : 0);
