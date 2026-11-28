// d4955 · 问197 M3x 误伤查：「我按公司口径算保本」是邀请给条件再算，不算盈亏结论；真结论（能保本、会亏、有利润）仍拦。
// 反证：D4955_MUT=off 撤豁免 → 正例变红。末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const path = require('path'), fs = require('fs'), Module = require('module');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const f = path.join(__dirname, '..', 'cloudfunctions/ai/nocall.js');
let src = fs.readFileSync(f, 'utf8');
if (process.env.D4955_MUT === 'off') src = src.replace(' && !calcOffer(x))', ')');
const m = new Module(f, null); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f)); m._compile(src, f);
const n = t => m.exports.pnlClaims(t).length;
['要跟价，可以说说你们要对标的价，我按公司口径算保本。', '你告诉我对方报价，我来算保本价。', '请提供售价，我按在库均价算保本。'].forEach(t => ok(n(t) === 0, '正例不拦：' + t));
['这批能保本。', '按这个价会亏，不保本。', '这单有利润，赚 5 万元。', '你给的价可以保本。', '这单刚好保本。', '说说看，这单肯定赚。'].forEach(t => ok(n(t) === 1, '反例仍拦：' + t));
process.exit(K ? 1 : 0, console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K));
