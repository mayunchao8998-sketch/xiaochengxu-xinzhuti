// d3090～d3129 共用（问088 L 号落地 · 工具层／运行预算调度）：断言计数、撤修反证（把一段原文换掉再装一份，套件必须变红）
const path = require('path');
const REPO = path.join(__dirname, '..');
const L = require('./load');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const done = name => { console.log(bad ? (name + ' ❌ ' + bad + ' 项不过') : (name + ' ✅ 全过')); process.exit(bad ? 1 : 0); };
// suite(rep) 用 rep（[{from,to}] 或 undefined）装被测模块并断言；rev 跑一遍撤修版，要求至少红一条
async function rev(name, suite, rep) {
  const b0 = bad, log = console.log, lines = [];
  console.log = x => lines.push(String(x));
  try { await suite(rep); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
  console.log = log;
  const red = lines.filter(l => /❌/.test(l)); bad = b0;
  ok('r', red.length > 0, '反证 ' + name + '：撤回后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 60) + '…）');
}
const src = rel => require('fs').readFileSync(path.join(REPO, rel), 'utf8');
module.exports = { ok, done, rev, L, REPO, src, load: L.load, S: L.S, stub: L.stub, as: L.as };
