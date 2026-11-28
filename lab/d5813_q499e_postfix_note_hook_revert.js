// -*- coding: utf-8 -*-
// 演练 d5813（问499-E 11-03）：两处修复的撤修反证
//   ① postfix.finalFit 不删「只给了起日／止日，另一头按默认补」的口径说明句（T06-fuzzy-date 曾红）：真跑 aieval T06 须通过；撤保护 → 该题变红
//   ② solvehook239 的寄存账话术随单位配置：本部／集采带钱时不再说「不算利润，只给吨数」；撤条件 → 话术回到旧口径（源文件锚点＋行为）
const { execFileSync } = require('child_process');
const path = require('path'), fs = require('fs');
const ROOT = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const run = (id, mut) => {
  let out = '';
  try { out = String(execFileSync(process.execPath, ['-r', path.join(__dirname, '_mut_hook_q499e.js'), 'lab/aieval/run.js', '--id', id], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], timeout: 250000, env: Object.assign({}, process.env, mut || {}) })); } catch (e) { out = String((e && e.stdout) || ''); }
  return out;
};
const J01 = o => (o.match(/J01[^\n]*/) || [''])[0];
console.log('══ ① T06 日期补说明句 ══');
const base = run('T06-fuzzy-date');
ok(/✓ 通过/.test(J01(base)), '现状：T06 通过（' + J01(base).slice(0, 40) + '）');
const FROM = '|另一头按默认补|只给了(?:起|止)日';
ok(fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/postfix.js'), 'utf8').indexOf(FROM) >= 0, '源文件保护锚点在');
const mut = run('T06-fuzzy-date', { MUT_FILE: 'cloudfunctions/ai/postfix.js', MUT_FROM: FROM, MUT_TO: '' });
console.log('  末行：' + J01(mut).slice(0, 80));
ok(!/MUT_ANCHOR/.test(mut) && /不通过/.test(J01(mut)), '撤保护 → T06 变红');
console.log('\n══ ② 寄存话术随单位配置 ══');
const src = fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/solvehook239.js'), 'utf8');
const OU = require(path.join(ROOT, 'cloudfunctions/ai/orgunits.js'));
// 问1184-03：按单位去钱已删——话术只剩带钱口径（各看本账），旧「不算利润，只给吨数」与 unitNoMoney 不得再现
ok(/'集采分公司、物资贸易总部各看本账，这里没有单算毛利/.test(src), '话术在：带钱口径「各看本账」');
ok(!/不算利润，只给吨数/.test(src) && !/unitNoMoney|moneyOff/.test(src), '旧「不算利润」话术与去钱判断已不在');
ok(OU.unitNoMoney === undefined && Object.keys(OU.UNIT_RULES).every(u => !('noMoney' in OU.UNIT_RULES[u])), 'unitNoMoney 与 UNIT_RULES.noMoney 已删（没有任何单位去钱）');
ok(OU.unitRule('集采分公司', 'noMoney') === undefined && OU.unitRule('物资贸易总部', 'noMoney') === undefined, '两单位都带钱（无 noMoney 规则）');
console.log(bad ? '❌ d5813 有失败：' + bad : '✅ d5813 全部通过');
process.exit(bad ? 1 : 0);
