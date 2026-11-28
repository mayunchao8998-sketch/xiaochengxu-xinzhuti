// -*- coding: utf-8 -*-
// 拦在哪一层（问1091-07）：收尾程序闸（descwatch.judge，纯程序，不进模型）；撤闸＝MUTS 逐条放松一处，必须有断言变红。
// d7911 · 问1091-05：描述变更闸（descwatch.judge）正反证。纯程序，不调模型。
// 反证：MUTS 逐条把闸放松一处，必须有断言变红；末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const F = path.join(__dirname, 'aieval/tools/descwatch.js');
const SRC = fs.readFileSync(F, 'utf8');
const MUTS = {
  allow_two: ["if (its.length > 1) {", "if (false) {"],
  no_record: ["if (!r) { out.push(", "if (!r) { return out; out.push("],
  wrong_pos: ["r.stableToWrong === 0)", "r.stableToWrong >= 0)"],
  no_stable: ["r.stable > 0)", "r.stable >= 0)"],
  no_guide: ["else if (gb[f] !== cur.guide[f])", "else if (false)"],
};
const mut = process.env.D7911_MUT || '';
let mod;
if (mut) { const m = MUTS[mut]; if (!m || SRC.indexOf(m[0]) < 0) { console.log('反证定位失败：' + mut); process.exit(2); } const tmp = F.replace(/\.js$/, '.mut.js'); fs.writeFileSync(tmp, SRC.replace(m[0], m[1])); mod = require(tmp); fs.unlinkSync(tmp); } else mod = require(F);
const base = { tools: { a: 'h1', b: 'h2' }, guest: {}, guide: { 'guide.js': 'g1', 'guide_shots.json': 's1' }, catalog: 'c1' };
const cp = o => JSON.parse(JSON.stringify(Object.assign({}, base, o)));
const rec = (item, to, o) => Object.assign({ item, toHash: mod.sha(to), matrix: 'x.md', stable: 40, stableToWrong: 0 }, o || {});
let n = 0, ok = 0; const bad = [];
function t(name, got, want) { n++; if (!!got === want) ok++; else bad.push(name); console.log((!!got === want ? '  ✓ ' : '  ✗ ') + name); }
const hashOf = (cur, it) => mod.flat(cur)[it];
const guideOk = { 'guide.js': 'g1', 'guide_shots.json': 's1' };
// 没变
t('没变＝过', mod.judge(cp(), base, [], guideOk).length === 0, true);
// 改一个工具、有记录
const c1 = cp({ tools: { a: 'h1x', b: 'h2' } });
t('改一个工具且附矩阵＝过', mod.judge(c1, base, [{ item: 'tool:a', toHash: hashOf(c1, 'tool:a'), matrix: 'x.md', stable: 40, stableToWrong: 0 }], guideOk).length === 0, true);
t('改一个工具没记录＝拒', mod.judge(c1, base, [], guideOk).length > 0, true);
t('对转错 > 0＝拒', mod.judge(c1, base, [{ item: 'tool:a', toHash: hashOf(c1, 'tool:a'), matrix: 'x.md', stable: 40, stableToWrong: 1 }], guideOk).length > 0, true);
t('基线稳定题数 0＝拒', mod.judge(c1, base, [{ item: 'tool:a', toHash: hashOf(c1, 'tool:a'), matrix: 'x.md', stable: 0, stableToWrong: 0 }], guideOk).length > 0, true);
t('记录 toHash 对不上＝拒', mod.judge(c1, base, [{ item: 'tool:a', toHash: 'zzz', matrix: 'x.md', stable: 40, stableToWrong: 0 }], guideOk).length > 0, true);
// 改两个工具
const c2 = cp({ tools: { a: 'h1x', b: 'h2x' } });
t('一次改两个工具（即使都有记录）＝拒', mod.judge(c2, base, [{ item: 'tool:a', toHash: hashOf(c2, 'tool:a'), matrix: 'x.md', stable: 40, stableToWrong: 0 }, { item: 'tool:b', toHash: hashOf(c2, 'tool:b'), matrix: 'x.md', stable: 40, stableToWrong: 0 }], guideOk).length > 0, true);
// 守则没重封
t('守则变了没重封＝拒', mod.judge(cp(), base, [], { 'guide.js': 'g0', 'guide_shots.json': 's1' }).length > 0, true);
t('守则与封存一致＝过', mod.judge(cp(), base, [], guideOk).length === 0, true);
console.log('共 ' + n + ' 项，通过 ' + ok + '，失败 ' + bad.length);
process.exit(bad.length ? 1 : 0);
