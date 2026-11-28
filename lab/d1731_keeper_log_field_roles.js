// d1731（审核 10-10，Codex 终审 P1-1 补）：库管日志 DTO 的现场岗规则——
//   现场岗自己写的日志、提货凭证那条（实发件数吨数、与计划是否相符）原样留；别的岗写的白名单外动作只留动作名、时间、经办人，note 不下发。
// 只取 api/proj.js（2026-10-23 问092-18 自 index.js 搬入）里那段纯函数来跑，不起桩。D1731_REVERT=1：去掉现场岗规则，f1、f2 必红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'proj.js'), 'utf8');
const a = src.indexOf('const KEEPER_LOG_NOTE_OK'), b = src.indexOf('// 嵌套层兜底');
if (a < 0 || b < a) { console.log('d1731 ❌ 找不到日志 DTO 段'); process.exit(1); }
let seg = src.slice(a, b);
if (process.env.D1731_REVERT === '1') seg = seg.rg("KEEPER_LOG_ROLE_OK.indexOf(String(l.byRole || '')) >= 0 || ", '');
const keeperLogs = new Function(seg + '\nreturn keeperLogs;')();
let bad = 0; const ok = (c, m) => { console.log('  ' + (c ? '✅' : '❌') + ' ' + m); if (!c) bad++; };
const t = new Date();
const out = keeperLogs([
  { t, by: '库管甲', byRole: 'keeper', act: '标异常', note: '实发异常：少 2 件' },
  { t, by: '库房', byRole: 'w' + 'enxi', act: '库房' + '上传提货凭证', note: '晋A1　实发 Φ16 5 件/10.000 吨　与计划一致' },
  { t, by: '经理', byRole: 'sales', act: '回填销售结算价', note: '结算价 3500 元/吨，较报价合计 +100 元' },
  { t, by: '领导', byRole: 'boss', act: '标异常', note: '价格 3500 有误', sign: '审批：贸易 · 张' },
  { t, by: '经理', byRole: 'sales', act: '登记出库单', note: '晋A1 2 行 10 吨' }
]);
ok(out[0].note === '实发异常：少 2 件', 'f1 库管自己写的异常原因原样留');
ok(/实发 Φ16 5 件/.test(out[1].note || ''), 'f2 提货凭证那条的实发明细原样留');
ok(out[2].note === undefined && out[2].act === '回填销售结算价' && out[2].by === '经理', 'f3 结算价日志只留动作名与经办人');
ok(out[3].note === undefined && out[3].sign === '审批：贸易 · 张', 'f4 别的岗写的白名单外动作去 note、留会签人');
ok(out[4].note === '晋A1 2 行 10 吨', 'f5 白名单动作原样留');
ok(JSON.stringify(out).indexOf('3500') < 0, 'f6 整段找不到 3500');
console.log(bad ? 'd1731 ❌ ' + bad + ' 项不过' : 'd1731 ✅ 全过'); process.exit(bad ? 1 : 0);
