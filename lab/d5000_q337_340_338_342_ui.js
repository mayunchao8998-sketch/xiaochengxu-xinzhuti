// d5000 · 问337／问340／问338②③／问342 界面静态钉点（含撤修反证）
// 问340：AI 输入条空框不写字（主输入条、会话页 .sbar、旁问输入框三处，不写占位字；次数用完的状态提示保留）
// 问338②：回答首段（.nlw .cb）不整段加粗；③：提醒卡数格两列、列对齐、落单格靠左、不画列间竖线
// 问342：经营报告 .fcs／.cells 数格放不下 → 两列，标签不换行，无列间竖线，落单格靠左
const fs = require('fs'), path = require('path');
const R = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', f), 'utf8');
const F = { aw: 'pages/aiask/index.wxml', ac: 'pages/aiask/index.wxss', sw: 'pages/aiask/hist/sess/index.wxml', rc: 'pages/report/index.wxss' };
const SRC = () => ({ aw: R(F.aw), ac: R(F.ac), sw: R(F.sw), rc: R(F.rc) });
const rule = (css, sel) => { const m = css.match(new RegExp('(?:^|\\n)' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}')); return m ? m[1] : ''; };
function check(s) {
  const o = [], ok = (n, c) => o.push([n, !!c]);
  const mainTa = (s.aw.match(/<textarea class="inp"[^>]*>/) || [''])[0];
  ok('1 主输入条：空框不写字（占位只剩次数用完的状态句，空态为 \'\'）', /placeholder="\{\{usedUp \? '今天的次数用完了，明天 0 点恢复' : ''\}\}"/.test(mainTa) && s.aw.indexOf('发消息问我') < 0);
  const sessIn = (s.sw.match(/<input class="stx"[^>]*>/) || [''])[0];
  ok('2 会话页 .sbar 输入框：无占位字', sessIn && !/placeholder/.test(sessIn) && s.sw.indexOf('发消息问我') < 0);
  const asideIn = (s.aw.match(/<input class="asin"[^>]*>/) || [''])[0];
  ok('3 旁问半屏输入框：无占位字', asideIn && !/placeholder/.test(asideIn) && s.aw.indexOf('继续旁问…') < 0);
  ok('4 回答首段 .nlw .cb 不整段加粗（font-weight ≤ 500）', (() => { const w = /font-weight:\s*(\d+)/.exec(rule(s.ac, '.nlw .cb')); return w && +w[1] <= 500; })());
  const rc = rule(s.ac, '.remcells'), re = rule(s.ac, '.remce');
  ok('5 提醒卡数格：两列网格（grid 1fr 1fr），不再四格一行', /display:\s*grid/.test(rc) && /grid-template-columns:\s*1fr 1fr(?!\s*1fr)/.test(rc));
  ok('6 提醒卡数格：靠左对齐、不画列间竖线', /align-items:\s*flex-start/.test(re) && !/border-right/.test(re));
  ok('7 提醒卡标签不换行不截（.reml nowrap）', /white-space:\s*nowrap/.test(rule(s.ac, '.reml')));
  const fcs = rule(s.rc, '.fcs'), cells = rule(s.rc, '.cells'), cell = rule(s.rc, '.cell');
  const lastFcs = (s.rc.match(/\n\.fcs\{[^}]*\}/g) || []).pop() || '';
  ok('8 经营报告 .fcs（这周变了什么／为什么变／三件事）末条为两列网格', /grid-template-columns:\s*1fr 1fr(?!\s*1fr)/.test(lastFcs));
  ok('9 经营报告 .cells 两列网格、落单格靠左、无列间竖线', /grid-template-columns:\s*1fr 1fr(?!\s*1fr)/.test(cells) && /align-items:\s*flex-start/.test(cell) && !/border-left/.test(cell));
  ok('10 经营报告标签不换行（.cl nowrap）、数格不再 max-content 挤一行', /white-space:\s*nowrap/.test(rule(s.rc, '.cl')) && !/\.cgc \.fcs \.fc\s*\{[^}]*max-content/.test(s.rc) && !/min-width:\s*max-content/.test(cell + lastFcs));
  return o;
}
const MUT = {   // [文件键, 锚点, 回填, 应变红序号]
  '反1 主输入条占位字放回': ['aw', "'今天的次数用完了，明天 0 点恢复' : ''}}", "'今天的次数用完了，明天 0 点恢复' : '发消息问我…'}}", [1]],
  '反2 会话页占位字放回': ['sw', '<input class="stx" ', '<input class="stx" placeholder="发消息问我…" ', [2]],
  '反3 旁问占位字放回': ['aw', '<input class="asin" ', '<input class="asin" placeholder="继续旁问…" ', [3]],
  '反4 回答首段改回整段加粗': ['ac', 'padding:0; font-size:32rpx; font-weight:400;', 'padding:0; font-size:32rpx; font-weight:600;', [4]],
  '反5 提醒卡数格改回四格一行': ['ac', 'grid-template-columns:1fr 1fr; gap:16rpx 24rpx; margin:16rpx 0 8rpx;', 'grid-template-columns:1fr 1fr 1fr 1fr; gap:16rpx 24rpx; margin:16rpx 0 8rpx;', [5]],
  '反6 提醒卡数格放回列间竖线': ['ac', 'align-items:flex-start; padding:8rpx 0; }', 'align-items:flex-start; padding:8rpx 0; border-right:1rpx solid #ccc; }', [6]],
  '反7 经营报告 .fcs 改回三列': ['rc', '.fcs{ display:grid; grid-template-columns:1fr 1fr;', '.fcs{ display:grid; grid-template-columns:1fr 1fr 1fr;', [8]],
  '反8 经营报告 .cells 放回竖线': ['rc', '.cell{ min-width:0; display:flex; flex-direction:column; align-items:flex-start; padding:0; }', '.cell{ min-width:0; display:flex; flex-direction:column; align-items:flex-start; padding:0; border-left:1rpx solid #ccc; }', [9]],
  '反9 经营报告 .cl 放开换行': ['rc', '.cl{ font-size:var(--fs-1); color:var(--gray); white-space:nowrap; }', '.cl{ font-size:var(--fs-1); color:var(--gray); }', [10]],
};
let pass = 0, fail = 0;
const base = SRC();
check(base).forEach(([n, c]) => { console.log((c ? '  ✅ ' : '  ❌ ') + n); c ? pass++ : fail++; });
for (const k of Object.keys(MUT)) {
  const [f, a, b, want] = MUT[k]; const s = Object.assign({}, base);
  if (s[f].indexOf(a) < 0) { console.log('  ❌ ' + k + '：锚点不在'); fail++; continue; }
  s[f] = s[f].replace(a, b);
  const red = check(s).map((x, j) => x[1] ? 0 : j + 1).filter(Boolean), hit = want.every(x => red.indexOf(x) >= 0);
  console.log((hit ? '  ✅ ' : '  ❌ ') + k + '：变红 ' + JSON.stringify(red)); hit ? pass++ : fail++;
}
console.log(fail ? '\n❌ d5000 有 ' + fail + ' 处不对（共 ' + (pass + fail) + ' 项）' : '\n✅ d5000 全部通过（' + pass + ' 项）'); process.exit(fail ? 1 : 0);
