// -*- coding: utf-8 -*-
// d4690 · 问237 审核裁句号（10-31）：cloudfunctions/ai 里 18 处固定拒答句句末都带「。」（9 处＋范围外同类 9 处）
//   9 处（问1184-03 删去已无的寄存账 consign.js NOTE 后 8 处）= assistant.js 1 + staffq.js 2 + tools2.js 2 + exportx.js 1 + insight.js 1 + index.js ALLOW 角色闸 1
//   判：每处按【全句精确】带句号的原文在源文件里出现，次数一字不差；对应的无句号写法一处也不许有。
//   反证：子进程里逐组撤掉一个句号（D4690_MUT=序号），本演练必须变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d4690_q237_fixed_refusal_period.js
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..');
// [文件, 带句号的全句原文, 应出现次数, 无句号的写法（一处都不许有）, 名字]
const SITES = [
  ['assistant.js', "{ text: '无权限或不存在。', table: [], refused: true }", 1, "{ text: '无权限或不存在', table: [], refused: true }", 'assistant 分公司领导'],
  ['staffq.js', "{ text: '无权限或不存在。', table: [], refused: true }", 2, "{ text: '无权限或不存在', table: [], refused: true }", 'staffq 两处'],
  ['tools2.js', "{ text: '无权限或不存在。', table: [], refused: true }", 2, "{ text: '无权限或不存在', table: [], refused: true }", 'tools2 两处'],
  ['exportx.js', "{ text: '导出失败，请稍后重试。', table: [], exportFail: true, refused: true }", 1, "{ text: '导出失败，请稍后重试', table: [], exportFail: true, refused: true }", 'exportx 干跑失败'],
  ['insight.js', "{ text: '这一项（' + label + '）您看不了。', table: [], refused: true }", 1, "{ text: '这一项（' + label + '）您看不了', table: [], refused: true }", 'insight 岗位闸'],
  ['index.js', "if (roles.indexOf(me.role) < 0) return fail('无权进行此操作。');", 1, "if (roles.indexOf(me.role) < 0) return fail('无权进行此操作');", 'index ALLOW 角色闸'],
  // 审核裁（10-31）：范围外 8 处逐处 grep，miniprogram/cloudfunctions 无人按原句比，补句号；另查出同类 exportx 到货表拒话 1 处
  ['exportx.js', "msg: '导出失败，请稍后重试。' }", 3, "msg: '导出失败，请稍后重试' }", 'exportx 导出失败 msg 三处'],
  ['exportx.js', "|| '导出失败，请稍后重试。')", 2, "|| '导出失败，请稍后重试')", 'exportx 导出失败兜底两处'],
  ['exportx.js', "return '无权限或不存在。';", 1, "return '无权限或不存在';", 'exportx 到货表分公司领导'],
  ['exportx.js', "return '该单据由物采或库管导出。';", 1, "return '该单据由物采或库管导出';", 'exportx 到货表岗位闸'],
  ['index.js', "const NOPE_MSG = '无权限或不存在。';", 1, "const NOPE_MSG = '无权限或不存在';", 'index NOPE_MSG'],
  ['x088_g2.js', "return fail('无权进行此操作。');", 1, "return fail('无权进行此操作');", 'x088_g2 act 闸']
];
const mut = process.env.D4690_MUT === undefined ? -1 : Number(process.env.D4690_MUT);
const read = (f, i) => { let t = fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai', f), 'utf8'); if (i === mut) t = t.replace(SITES[i][1], SITES[i][3]); return t; };
const cnt = (t, s) => t.split(s).length - 1;
let bad = 0, total = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
SITES.forEach((s, i) => {
  const t = read(s[0], i);
  total += s[2];
  ok(cnt(t, s[1]) === s[2], s[4] + '：带句号的全句精确出现 ' + s[2] + ' 次（实际 ' + cnt(t, s[1]) + '）');
  ok(cnt(t, s[3]) === 0, s[4] + '：无句号写法 0 处（实际 ' + cnt(t, s[3]) + '）');
});
ok(total === 17, '固定拒答句合计 17 处（问1184-03 删寄存账 NOTE 后，原 18；实际 ' + total + '）');
if (mut < 0) {
  SITES.forEach((s, i) => {
    let out = '';
    try { out = String(execFileSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D4690_MUT: String(i) }), stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 })); } catch (e) { out = String(e.stdout || ''); }
    ok((out.match(/❌/g) || []).length >= 1, '反证 撤掉「' + s[4] + '」的句号 → 变红');
  });
  console.log(bad ? '\n❌ d4690 有 ' + bad + ' 处不对' : '\n✅ d4690 全部通过：17 处固定拒答句都带句号，反证 ' + SITES.length + '/' + SITES.length + ' 全红');
}
process.exitCode = bad ? 1 : 0;
