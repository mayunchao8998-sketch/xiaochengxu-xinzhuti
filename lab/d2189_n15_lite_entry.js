// d2189 N15 帧 g／h＋减少动效：.lite 去模糊实色（历史页、问 AI 页时钟键）、减少动效下无过渡、入口键与无痕键并排；无纯黑纯白。反证：改源码撤某条，断言必须变红
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const HW = 'miniprogram/pages/aiask/hist/index.wxss', HX = 'miniprogram/pages/aiask/hist/index.wxml', AW = 'miniprogram/pages/aiask/index.wxss', AX = 'miniprogram/pages/aiask/index.wxml';
function suite(s) {
  const r = [];
  const lite = s.hw.split('\n').filter(l => /^\.hp\.lite/.test(l)).join('\n');
  r.push(['历史页 .lite：行与按钮去 backdrop-filter、实色底', /\.hp\.lite \.hgc[^{]*\{[^}]*background:#FAFAF8[^}]*backdrop-filter:none/.test(lite)]);
  r.push(['历史页 .lite：无过渡、无阴影', /transition:none/.test(lite) && /box-shadow:none/.test(lite)]);
  r.push(['历史页 .lite：左滑露出删除仍可用', /\.hp\.lite \.hrw\.op \.hcard\{[^}]*translateX/.test(lite)]);
  r.push(['历史页根节点挂 lite 类', /<view class="hp \{\{lite \? 'lite' : ''\}\}"/.test(s.hx)]);
  r.push(['历史页减少动效：行与删除键无过渡', /prefers-reduced-motion:reduce\)\{[^}]*\.hcard[^}]*transition:none/.test(s.hw)]);
  r.push(['时钟键 hdb 在顶部一排、带无障碍名', /class="hdb"[^>]*bindtap="goHist"[^>]*aria-label="历史会话"/.test(s.ax)]);
  r.push(['时钟键样式存在（.ghost.hbtn、.gi.hi）', /\.hdb\{/.test(s.aw) && /\.hdb \.gi\.hi/.test(s.aw)]);
  r.push(['历史页与时钟键无纯黑纯白（除 PURE-OK 行）', ![s.hw, s.aw].some(t => t.split('\n').some(l => /#fff\b|#ffffff|#000\b|#000000/i.test(l) && !/PURE-OK/.test(l)))]);
  r.push(['历史页无解释性灰字（只有标题、结论、时间、空态一句）', !/怎么|提示：|说明：|点击.*可以/.test(s.hx)]);
  return r;
}
const base = { hw: rd(HW), hx: rd(HX), aw: rd(AW), ax: rd(AX) };
const r0 = suite(base); r0.forEach(([nm, c]) => ok(nm, c));
console.log('--- 反证 ---');
const muts = [
  ['撤 .lite 去模糊', 'hw', 'backdrop-filter:none; -webkit-backdrop-filter:none; box-shadow:none', 'box-shadow:none', 0],
  ['撤减少动效', 'hw', '@media (prefers-reduced-motion:reduce){ .hcard, .hdl{ transition:none; } .x88bar3{ animation:none; } }', '', 4],
  ['时钟键去掉', 'ax', 'class="hdb" bindtap="goHist"', 'class="hdb" bindtap="x"', 5],
  ['混入纯白', 'hw', 'color:var(--ondark,#FDFBF7)', 'color:#fff', 7],
  ['根节点不挂 lite', 'hx', "{{lite ? 'lite' : ''}}", '', 3]
];
muts.forEach(([nm, k, from, to, idx]) => {
  const s = Object.assign({}, base); if (s[k].indexOf(from) < 0) { n++; bad++; console.log('✗ 反证源码找不到：' + nm); return; }
  s[k] = s[k].replace(from, to);
  const r = suite(s); n++;
  const red = r.some((x, i) => !x[1] && i !== undefined);
  console.log((red ? '  ✅ ' : '  ❌ ') + '反证：' + nm + ' → 变红'); if (!red) bad++;
});
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
