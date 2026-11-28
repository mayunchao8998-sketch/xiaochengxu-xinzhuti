// -*- coding: utf-8 -*-
// d7321 · 问1053-05：M20（重写先取数）与 hb 首答预取互相遮挡，d7318 单靠 AI_REWRITE_PRE=0 反证红不了；
//   这里在演练里撤掉首答预取那段（照 d7200_mut 的做法，改后恢复，线上代码不改），分两条更严的反证：
//   甲 关预取＋AI_REWRITE_PRE=0 → d7318 必须红（M20 与预取都没了，没人取数）；
//   乙 只关预取、重写照开 → d7318 的 a1／a2 仍绿（M20 是预取之外的兜底）、只有 a3（直出）红（f0d32e1db 后 a3 钉直出）。
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const F = path.join(__dirname, '..', 'cloudfunctions/ai/index.js');
const FROM = 'prp = PR.pick(elB ? roleScrub(elB.base) : q, ', TO = 'prp = null; void (0, ';
const run = env => cp.spawnSync('node', [path.join(__dirname, 'd7318_rewrite_prefetch.js')], { env: Object.assign({}, process.env, env), encoding: 'utf8', timeout: 280000 });
const last = r => String((r.stdout || '') + (r.stderr || '')).trim().split('\n').filter(l => !/^\[ai\] 运行告警：/.test(l)).pop();   // 环境告警（AI_HIST_KEY 未配）行不当结论行，只认 d7318 自己的末行
let bad = 0; const ck = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) bad++; };
const src = fs.readFileSync(F, 'utf8');
if (src.split(FROM).length !== 2) { console.log('  ✗ 反证锚点没找到或不唯一'); process.exit(1); }
try {
  fs.writeFileSync(F, src.replace(FROM, TO));
  const a = run({ AI_REWRITE_PRE: '0' }); ck(a.status === 1 && /❌/.test(a.stdout || ''), '甲 关首答预取＋AI_REWRITE_PRE=0 必须红：' + last(a));
  // 问1091-16 / f0d32e1db 后 d7318 的 a3 钉死「首答预取直出、模型 0 次」，只关预取时 a3 按设计必红；乙改为更细的判据：a1／a2（M20 重写先取数、成稿不含编数）仍绿，红的只有 a3
  const b = run({}), bo = String(b.stdout || '');
  const redL = bo.split('\n').filter(l => /❌/.test(l) && /^\s*❌\s*(a\d|z)/.test(l));
  ck(/✅ a1 /.test(bo) && /✅ a2 /.test(bo) && redL.length === 1 && /❌\s*a3 /.test(redL[0]), '乙 只关首答预取、重写照开：M20 兜底 a1／a2 仍绿、只有 a3（直出）红：' + (redL[0] || last(b)).trim().slice(0, 60));
} finally { fs.writeFileSync(F, src); }
console.log(bad ? 'd7321 未通过：' + bad + ' 项失败' : 'd7321 全部通过：2 项');
process.exit(bad ? 1 : 0);
