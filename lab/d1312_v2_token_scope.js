// d1312（Pb 路，Codex 0003 §二第 7 项 P082/P084）：新版作用域 token 一份；冻结页不被全局默认连带重色；降级帧与「减少动态效果」收动效。
// 跑法：node lab/d1312_v2_token_scope.js
//  T1 app.wxss 的 page{} 根变量与改前一致（不在全局换色）——用改前的固定指纹比
//  T2 app.wxss 有一份新版 token（与现行局部 .v2 同值），选择器恰好是新版页根标记（v2skin 名单里的 pages）
//  T3 新版页根都带自己的标记；冻结页根不带任何新版标记、根上不挂 lite（降级与重色都连带不到）
//  T4 app.wxss：.page.lite / .wrap.lite 去模糊 + 收动效；@media (prefers-reduced-motion:reduce) 下新版页标记全收动效
//  T5 其余非冻结页（不在新版名单里的）各自 wxss 有 reduced-motion 收动效段
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const FROZEN = ['pages/stock/', 'pages/customer/', 'pages/wxtask/', 'pages/millstock/', 'components/pg-spot/'];
const isFrozen = f => FROZEN.some(p => f.startsWith(p));
let bad = 0; const ng = (k, m) => { bad++; console.log('  ✗ ' + k + ' ' + m); }, ok = (k, m) => console.log('  ✓ ' + k + ' ' + m);
const css = rd('app.wxss');
const V2 = '--ink:#25272A;--ink2:#43464A;--ink3:#5F6368;--ink4:#80848A;--gray:#5F6368;--gray2:#80848A;--in:#3E5A4A;--out:#8F4F43;--red:#8F4F43;--warnfg:#7A6540;--direct:#5A6679;--line:rgba(60,66,72,.12);--numink:#25272A;--faint:#80848A;';

// T1
// 2026-10-28 问113 审核补漏：原写法按行豁免了 F1/G/H 的新增行（整行不比值），改 --sh-ring、--ts-dark、--sh-sheet 都不红。
// 现改为：page{} 整块（含现有全部根变量）逐字取 md5，不再豁免任何行；旧值（改前 4282c65d 的口径）：扣掉 --sand-/--cel- 十二阶、F1/G/H 新增行、正文 30→32rpx 后为 4282c65d4fdb2fad32dab6599fcfe5a0，已由 37005afc 起点比对确认。
// 值层面的逐 token 钉死另见 lab/chk_tokens.js（钉值表 chk_tokens_pins.json）；本条改动任何一个根变量、任何一处值都红。
const fpOf = text => { const mm = text.match(/^page \{[\s\S]*?\n\}/m); const a = mm ? (mm[0].match(/--(sand|cel)-\d+:#[0-9a-fA-F]{6};/g) || []).length : 0; return mm && a === 24 ? crypto.createHash('md5').update(mm[0] + '\n').digest('hex') : null; };
// 2026-11-15 问1081-43 重钉：旧指纹 b222db04（2d2527ae9）→ 99a5d437。page{} 之后的逐项改动都有授权：问806 --xink、问810c --up／--down、问1028 补二 --cel-ink（#4A4F4E，令牌值由 chk_tokens 钉值表另钉）、问370 光晕档 --sh-focus／--sh-halo（连同 glow／out）、问395 --fs-pick、问1044 主包压缩（去分号后空格）；钉值层面 lab/chk_tokens.js 全绿
// 2026-11-16 问1104-32：指纹 99a5d437 → 603324d9。差异＝5b94dd0c1（问1093-04 退回七）page{} 新增两个令牌 --amber-12:#7A5416、--fs-num-l:64rpx（chk_tokens 钉值表同提交已钉），逐行核对 git diff cbfd38654 5b94dd0c1，只有这两处；判据不变
// 2026-11-22 问1184-03 A组：指纹 603324d9 → dd2977ba。差异＝a18798d65（问1143 全站颜色规范）page{} 新增 --c-blue／--c-indigo／--c-ink／--c-ink2／--c-ink3／--c-indigo-bg／--c-amber-bg／--c-green-bg 八个令牌（chk_tokens 钉值表同提交已钉）；只换指纹、判据不变
const FP_NOW = 'dd2977bae68a770b287af80e81593bfd';
const fp = fpOf(css);
fp === FP_NOW ? ok('T1', 'page{} 整块指纹未动（' + FP_NOW.slice(0, 8) + '，不豁免任何行）') : ng('T1', 'page{} 根变量变了：' + fp);
[['--sh-ring', /(--sh-ring:)[^;]*/], ['--ts-dark', /(--ts-dark:)[^;]*/], ['--sh-sheet', /(--sh-sheet:)[^;]*/], ['--sh-glass', /(--sh-glass:)[^;]*/], ['--sh-float', /(--sh-float:)[^;]*/], ['--red-9', /(--red-9:)[^;]*/]].forEach(([n, re]) => {
  const t = css.rg(re, '$1none'); (t !== css && fpOf(t) !== FP_NOW) ? ok('T1反证', '改 ' + n + ' 的值指纹变红') : ng('T1反证', '改 ' + n + ' 的值指纹没变红');
});

// T2
const roster = ((css.split('\n').find(l => l.includes('页根标记类：')) || '').match(/ v\d+=pages\/\S+/g) || []).map(x => x.trim().split('='));
const marks = roster.map(r => '.' + r[0]);
const tk = css.match(/^((?:\.v\d+,)*\.v\d+)\{(--ink:[^}]*)\}/m);
(tk && tk[2] === V2 && tk[1] === marks.join(',')) ? ok('T2', `新版 token 一份（14 个变量），挂在 ${marks.length} 个新版页根标记上`) : ng('T2', '新版 token 缺、值不对或选择器不是新版页标记：' + (tk ? tk[1].slice(0, 80) : '无'));

// 页根
const app = JSON.parse(rd('app.json'));
const pages = app.pages.concat(...(app.subPackages || app.subpackages || []).map(s => s.pages.map(p => s.root.replace(/\/$/, '') + '/' + p)));
// 问1009／1010：pages/planapprove 退为薄壳，模板与样式在 components/pg-approve，按现址读
const alias = p => p === 'pages/planapprove/index' ? 'components/pg-approve/index' : p;
const rootsOf = p => { const s = rd(alias(p) + '.wxml').replace(/<!--[\s\S]*?-->/g, ''); return s.match(/<view class="(?:v\d+ )?(?:page|wrap)\b[^"]*"/g) || []; };

// T3
(function () {
  const miss = roster.filter(r => !rootsOf(r[1] + '/index').some(x => new RegExp('class="' + r[0] + ' ').test(x))).map(r => r[1]);
  const fz = pages.filter(isFrozen), fzHit = fz.filter(p => rootsOf(p).some(x => /\bv\d+\b|\blite\b/.test(x)));
  (roster.length >= 27 && !miss.length && !fzHit.length) ? ok('T3', `新版页 ${roster.length} 个根都带标记；冻结页 ${fz.length} 个根不带标记、不挂 lite`) : ng('T3', `缺标记：${miss.join(' ') || '无'}；冻结页根带了：${fzHit.join(' ') || '无'}`);
})();

// T4
(function () {
  const a = /\.page\.lite view,[^{]*\.wrap\.lite view[^{]*\{backdrop-filter:none !important/.test(css);
  const b = /\.page\.lite view,[^{]*\{animation-duration:\.001s !important;[^}]*transition-duration:0s !important/.test(css);
  const rm = css.match(/@media \(prefers-reduced-motion:reduce\)\{\s*([^{]*)\{animation-duration:\.001s !important;[^}]*animation-iteration-count:1 !important;transition-property:opacity !important;transition-duration:120ms !important;\}\s*([^{]*)\{animation:rmin 180ms ease both;\}\s*\}/);   // 10-10 审核合并 Pe2：app.wxss 末尾追加「V2 按钮扩展」段，去掉行尾锚点
  const c = !!rm && marks.every(m => rm[1].split(',').includes(m + ' view')) && marks.every(m => rm[2].split(',').includes(m)) && /@keyframes rmin\{from\{opacity:0\}to\{opacity:1\}\}/.test(css);   // 问073：入场只淡入 180ms、状态切换只留不透明度 120ms
  (a && b && c) ? ok('T4', '.page.lite / .wrap.lite 去模糊 + 收动效；reduced-motion 下新版页标记全收动效') : ng('T4', `去模糊=${a} lite 收动效=${b} reduced-motion=${c}`);
})();

// T5
(function () {
  const mset = new Set(roster.map(r => r[0]));   // 根上带新版标记的（含 pgmod 生成的 add-tool / pickup-tool）由 app.wxss 那段管
  const rest = pages.filter(p => !isFrozen(p) && !rootsOf(p).some(x => mset.has((x.match(/class="(v\d+) /) || [])[1])));
  // 2026-10-17：N15 历史会话页 pages/aiask/hist（f02bfe64）根类是 hp，不是 page／wrap，自己写了 reduced-motion 段；
  //   这类根：wxss 里每条带 transition／animation 的规则，其选择器的末级类都要在 reduce 段里被收（transition:none 或 animation:none），漏一个照旧红
  const ownRm = w => { const m = w.match(/@media \(prefers-reduced-motion:reduce\)\{([\s\S]*?\})\s*\}/); if (!m) return false;
    const body = m[1], rmSel = (body.match(/([^{}]+)\{[^}]*(transition|animation)\s*:\s*none/g) || []).map(s => s.split('{')[0]).join(',');
    const rules = w.replace(m[0], '').replace(/\/\*[\s\S]*?\*\//g, '').match(/([^{}@]+)\{[^}]*\b(transition|animation)\s*:\s*(?!none)[^;}]+/g) || [];
    const need = rules.map(s => s.split('{')[0]).join(',').split(',').map(x => (x.trim().match(/\.([\w-]+)(?![\s\S]*\.)/) || [])[1]).filter(Boolean);
    return need.length > 0 && need.every(c => new RegExp('\\.' + c + '(?![\\w-])').test(rmSel)); };
  const noMo = [];
  const miss = rest.filter(p => { const w = rd(alias(p) + '.wxss'), root0 = rootsOf(p)[0] || '', r = /class="wrap/.test(root0) ? 'wrap' : 'page';
    // 2026-11-15 问1081-43：自己 wxss 里一条 transition／animation 都没有的页（问1044 之后的 arbook、opsfix 新页）无动效可收，不要求 reduced-motion 段；一旦写了任何 transition／animation 立刻回到全套要求
    const first = (rd(alias(p) + '.wxml').replace(/<!--[\s\S]*?-->/g, '').match(/<view class="[^"]*"/) || [''])[0];
    if (!root0 && first && !/class="[^"]*\b(page|wrap)\b/.test(first)) { const bad0 = !ownRm(w); if (bad0 && !/transition|animation/.test(w.replace(/\/\*[\s\S]*?\*\//g, ''))) { noMo.push(p); return false; } return bad0; }
    const tail = '[^}]*transition-property:opacity !important;transition-duration:120ms !important;\\}\\s*\\.' + r + '\\{animation:rmin 180ms ease both;\\}';
    const bad = !new RegExp('@media \\(prefers-reduced-motion:reduce\\)\\{ \\.' + r + ' view,\\.' + r + ' text,\\.' + r + ' image\\{animation-duration:\\.001s !important;' + tail).test(w);
    if (bad && !/transition|animation/.test(w.replace(/\/\*[\s\S]*?\*\//g, ''))) { noMo.push(p); return false; }
    return bad; });
  !miss.length ? ok('T5', `其余非冻结页 ${rest.length} 个各自有 reduced-motion 收动效`) : ng('T5', `缺 ${miss.length} 个：${miss.slice(0, 10).join(' ')}${miss.length > 10 ? ' …' : ''}`);
  noMo.every(q => !/transition|animation/.test(rd(alias(q) + '.wxss').replace(/\/\*[\s\S]*?\*\//g, ''))) && noMo.length <= 7 ? ok('T5b', `免收动效段的页 ${noMo.length} 个（≤7），其 wxss 确无 transition／animation`) : ng('T5b', '免收页超出 7 个或含动效：' + noMo.join(' '));
})();

console.log(bad ? `❌ d1312 ${bad} 项不通过` : '✅ d1312 全部通过');
process.exit(bad ? 1 : 0);
