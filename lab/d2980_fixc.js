// 问070-I／070 其余首载／067-1／085-w1／问001 同类深色按钮：fixC 批断言 + 撤修反证
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const rgIf = (s, a, b) => ((typeof a === 'string' ? s.indexOf(a) >= 0 : a.test(s)) ? s.rg(a, b) : s);   // 问1104-28：该文件含锚点才替换（多文件通配的反证表里，不含锚点的文件原样返回）
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
let fail = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { fail++; console.log('  ✗ ' + m); } };
const rd = (f, mut) => { const s = fs.readFileSync(path.join(MP, f), 'utf8'); return mut ? mut(s, f) : s; };
const skelTag = x => (x.match(/<skel [^>]*>/g) || []);
// 070-1/2/3 每页行数与题头条：[页, 期望标签正则]
const CFG = [
  ['components/pg-approve/index', /rows=/, false, 'title="{{false}}"'],
  ['pages/plan/index', 0, 2, 'title="{{false}}"'], ['pages/add-tool/pg-plan/index', 0, 2, 'title="{{false}}"'],
  ['pages/list/index', 0, 3, ''], ['pages/myplan/index', 0, 3, ''], ['pages/salesplan/index', 0, 3, ''],
  ['pages/planexport/index', 0, 3, ''], ['pages/pickup-tool/index', 0, 3, '']
];
const SWAP = ['aistats', 'inventory', 'climit', 'aiprio', 'aimem', 'remindcfg', 'ledgerdraft', 'dayin'];
// 070-B：列表首载换骨架条的 5 页（路径全写）
const SWAP2 = ['pages/losspending/index', 'pages/aioutcome/index', 'pages/aiexam/wrong', 'pages/monthtrial/diff'];
function run(mut) {
  const r = []; const t = (c, m) => r.push([!!c, m]);
  for (const [f, , rows, ttl] of CFG) {
    const x = rd(f + '.wxml', mut), tags = skelTag(x).join('');
    const rowOk = rows === 2 ? /rows="\{\{2\}\}"/.test(tags) : !/rows=/.test(tags) || rows === false;
    t(tags && rowOk && (ttl ? tags.includes(ttl) : !/title=/.test(tags)), f + '：骨架' + (rows === 2 ? '两行' : '三行') + (ttl ? '、无题头条' : '、带题头条'));
  }
  for (const p of SWAP) {
    const x = rd('pages/' + p + '/index.wxml', mut), j = rd('pages/' + p + '/index.json', mut);
    t(/<skel show="\{\{loading\}\}"/.test(x) && !/brandload/.test(x) && /"skel"/.test(j) && !/brandload/.test(j), p + '：首载用骨架条，不再用白塔转场');
  }
  for (const p of SWAP2) {
    const x = rd(p + '.wxml', mut), j = rd(p + '.json', mut);
    t(/<skel show="\{\{loading\}\}" \/>/.test(x) && !/brandload/.test(x) && /"skel"/.test(j) && !/brandload/.test(j), p + '：070-B 首载用骨架条');
  }
  const ax = rd('pages/aiask/index.wxml', mut), aj = rd('pages/aiask/index.json', mut);
  t(/<skel show="\{\{!ready\}\}" rows="\{\{2\}\}" title="\{\{false\}\}" \/>/.test(ax) && !/wx:if="\{\{!ready\}\}">正在载入…/.test(ax) && /"skel"/.test(aj), 'aiask：配置未回时用骨架条，不写「正在载入」字');
  // 067-1：三点呼吸周期与边缘光同周期（N12 定稿 2.8s）
  const aw = rd('pages/aiask/index.wxss', mut);
  const edge = (aw.match(/\.edge \.rg\{[^}]*animation:ebrl ([\d.]+)s/) || [])[1], dot = (aw.match(/\.wbd\{[^}]*animation:wbrth ([\d.]+)s/) || [])[1];
  // 问1009／1010：待批页壳化（b8bacb849），pages/planapprove 退为 pg-approve 薄壳，骨架已由上面 components/pg-approve 一条钉住；这里钉壳本身不得再长出自己的骨架或白塔
  { const sw = rd('pages/planapprove/index.wxml', mut); t(/<pg-approve id="mod" wx:if="\{\{modKey === 'approve'\}\}" \/>/.test(sw) && !/<skel/.test(sw) && !/brandload/.test(sw), 'pages/planapprove/index：薄壳挂 pg-approve，自身无骨架无白塔'); }
  t(edge && dot && edge === dot, '067-1：三点呼吸 ' + dot + 's 与边缘光 ' + edge + 's 同周期');
  // 问001 同类：深色实心按钮改青瓷染色玻璃
  const glass = (f, sel) => { const s = rd(f, mut); const re = new RegExp('(?:^|\\n)' + sel.replace(/[.]/g, '\\.') + '\\{([^}]*)\\}', 'g'); let m, hit = false; while ((m = re.exec(s))) if (/background:var\(--kbp\)/.test(m[1]) && /box-shadow:var\(--kshp\)/.test(m[1])) hit = true; return hit; };
  t(glass('pages/aiask/index.wxss', '.pbn.pri'), 'aiask .pbn.pri 青瓷染色玻璃');
  // 清红二1102（9612fcc10）后 .kbtn 直写青瓷渐变＋玻璃影，不再走 --kbp／--kshp；仍须青瓷渐变底、玻璃阴影、深青灰字，不得深色实心
  const glassK = (f, sel) => { const s = rd(f, mut); const re = new RegExp('(?:^|\\n)' + sel.replace(/[.]/g, '\\.') + '\\{([^}]*)\\}', 'g'); let m, hit = false; while ((m = re.exec(s))) if (/background:linear-gradient\([^;]*rgba\(176,214,203/.test(m[1]) && /box-shadow:var\(--sh-glass\)/.test(m[1]) && /color:var\(--cel-ink\)/.test(m[1]) && !/background:var\(--ink\)/.test(m[1])) hit = true; return hit; };
  t(glassK('pages/import/index.wxss', '.kbtn'), 'import .kbtn 青瓷染色玻璃');
  t(glass('pages/import/index.wxss', '.rxsave'), 'import .rxsave 青瓷染色玻璃');
  t(!/\.rxsave\{[^}]*var\(--ink\)/.test(rd('pages/import/index.wxss', mut)) && !/\.pbn\.pri\{[^}]*#46594E/.test(aw), '深色实心底已去');
  return r;
}
console.log('── 正例 ──');
for (const [c, m] of run(null)) ok(c, m);
const MUTS = [
  ['骨架行数被改回', (s, f) => /plan\/index\.wxml/.test(f) ? rgIf(s, /rows="\{\{2\}\}" /g, '') : s],
  ['题头条被改回', (s, f) => /components\/pg-approve\/index\.wxml/.test(f) ? rgIf(s, 'title="{{false}}"', '') : s],
  ['首载换回白塔', (s, f) => /pages\/(aistats|inventory|climit|aiprio|aimem|remindcfg|ledgerdraft|dayin)\/index\.wxml/.test(f) ? rgIf(s, '<skel show="{{loading}}" />', '<brandload show="{{loading}}" />') : s],
  ['070-B 页换回白塔', (s, f) => /(losspending\/index|aioutcome\/index|aiexam\/wrong|monthtrial\/diff|ext\/admin\/index)\.wxml/.test(f) ? rgIf(s, '<skel show="{{loading}}" />', '<brandload show="{{loading}}" />') : s],
  ['aiask 换回灰字', (s, f) => /aiask\/index\.wxml/.test(f) ? rgIf(s, /<skel show="\{\{!ready\}\}"[^>]*>/, '<view class="tip">正在载入…</view>') : s],
  ['呼吸周期被改', (s, f) => /aiask\/index\.wxss/.test(f) ? rgIf(s, 'wbrth 2.8s', 'wbrth 2.4s') : s],
  ['import .kbtn 改回深色', (s, f) => /import\/index\.wxss/.test(f) ? rgIf(s, '.kbtn{color:var(--cel-ink);background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0) 55%),linear-gradient(160deg,rgba(176,214,203,.7),rgba(214,230,224,.85));', '.kbtn{color:#fff;background:var(--ink);') : s],
  ['按钮改回深色', (s, f) => /(aiask|import)\/index\.wxss/.test(f) ? s.split('background:var(--kbp)').join('background:var(--ink)') : s]
];
console.log('── 反证（撤修必转红）──');
for (const [n, mut] of MUTS) { const red = run(mut).filter(([c]) => !c).length; ok(red > 0, n + '：转红 ' + red + ' 项'); }
console.log(fail ? '❌ d2980 有 ' + fail + ' 处失败' : '✅ d2980 全过');
process.exit(fail ? 1 : 0);
