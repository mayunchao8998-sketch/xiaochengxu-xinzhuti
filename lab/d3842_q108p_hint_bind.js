// -*- coding: utf-8 -*-
// d3842 · 问108-P 3/5 混元句前端绑定：预付额度页顶一句（climit）、本月利润半屏一句（stock kpiSheet.ai，问108-P 第三轮，审核裁定照先例换基线）
// 只读服务端 qMoneyHint 的 ai 字符串；没有就不显示；不写死常显。反证：撤掉改动判红。末行「共 N 项，通过 M，失败 K」
'use strict';
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const cj = rd('miniprogram/pages/climit/index.js'), cw = rd('miniprogram/pages/climit/index.wxml'), cs = rd('miniprogram/pages/climit/index.wxss');
const sj = rd('miniprogram/pages/stock/index.js');
const okC = (j, w) => /ask\('qMoneyHint', \{ kind: 'fund' \}\)/.test(j) && /typeof x\.ai === 'string'/.test(j) && /wx:if="\{\{hint\}\}"/.test(w) && /\{\{hint\}\}/.test(w) && /混元/.test(w) && /hint: ''/.test(j);
ok(okC(cj, cw), 'climit：页顶一句只读服务端 ai 字符串，hint 为空不显示');
ok(!okC(cj, cw.rg('wx:if="{{hint}}"', 'wx:if="{{true}}"')), '反证：写死常显判红');
ok(!okC(cj.rg("ask('qMoneyHint', { kind: 'fund' })", "ask('x')"), cw), '反证：撤掉取数判红');
ok(/loadHint\(\)/.test(cj) && /this\.loadHint\(\);/.test(cj) && /\.catch\(\(\) => \{\}\)/.test(cj.slice(cj.indexOf('loadHint() {'), cj.indexOf('loadHint() {') + 400)), 'climit：失败静默，不拖主页面');
ok(!/说明|提示|请/.test(cw.slice(cw.indexOf('hxai'), cw.indexOf('hxai') + 200)), 'climit：不写说明性文字');
const mg = x => /\.hxai\{[^}]*margin:0 0 16rpx;\s*padding:16rpx 24rpx;/.test(x); // 问1104-32：现行样式无空格（问1061-02 整理），判据同；下行补反证
ok(mg(cs), 'climit wxss：页边 32rpx，间距 8 的倍数');
ok(!mg(cs.rg('align-items:flex-start;margin:0 0 16rpx;padding:16rpx 24rpx;', 'align-items:flex-start;margin:0 0 18rpx;padding:16rpx 24rpx;')) && !mg(cs.rg('align-items:flex-start;margin:0 0 16rpx;padding:16rpx 24rpx;', 'align-items:flex-start;margin:0 0 16rpx;padding:18rpx 24rpx;')), '反证：.hxai 间距改成非 8 倍数判红');
ok(/wx:if="\{\{kpiSheet\.ai\}\}"/.test(rd('miniprogram/pages/stock/index.wxml')), 'stock wxml：有才显示（原有绑定未改）');
const { execSync } = require('child_process');
// 问108-P4 起：本月利润半屏（kmask 里的 kx* 类）按定稿重做。冻结判据（问108-P 补三·2 收严）：
//   wxss：a051a14e 版与当前版各自去掉「选择器含 .kx 的整条规则」（含只讲 kx 的注释）后，剩余逐字相等；
//   wxml：各自去掉 kmask 半屏里含 kx 类名的行后，整份逐字相等（首屏任何一行、半屏里非 kx 行都不许动）；
//   json、wxtask、role.js、tabBar 仍须零差异。
const stripKxCss = css => {
  const out = []; let i = 0; const n = css.length;
  while (i < n) {
    if (css.startsWith('/*', i)) { const e = css.indexOf('*/', i); const end = e < 0 ? n : e + 2; const c = css.slice(i, end); if (!/\.kx|kx(eq|gd|ai|r|tot|code|cu|at)|问108-P4/.test(c)) out.push(c); i = end; continue; }
    const b = css.indexOf('{', i); if (b < 0) { out.push(css.slice(i)); break; }
    const sel = css.slice(i, b); let d = 1, k = b + 1;
    while (k < n && d > 0) { if (css[k] === '{') d++; else if (css[k] === '}') d--; k++; }
    const body = css.slice(b + 1, k - 1);
    if (/^\s*@/.test(sel)) out.push(sel + '{' + stripKxCss(body) + '}');
    else if (!/\.kx/.test(sel)) out.push(sel + '{' + body + '}');
    i = k;
  }
  return out.join('').replace(/\s+/g, ' ').replace(/ ?([{};:,]) ?/g, '$1').trim();
};
const stripKxWxml = x => {
  const L = x.split('\n'); const a = L.findIndex(l => /class="kmask"/.test(l)); if (a < 0) return 'NO_KMASK';
  const ind = /^\s*/.exec(L[a])[0]; let b = a + 1; while (b < L.length && L[b] !== ind + '</view>') b++;
  return L.filter((l, k) => !(k > a && k < b && /\bkx[a-z]*\b/.test(l))).join('\n');
};
const css0 = '.hero{ background:#fff; }\n.kxai{ display:flex; }\n@media (max-width:600px){ .kxeq{ color:red; } .hero{ top:0; } }\n';
const wx0 = '<view class="hero"></view>\n  <view class="kmask" wx:if="{{a}}">\n    <view class="ksheet">\n      <view class="kxeq">1</view>\n      <view class="ksrow">2</view>\n    </view>\n  </view>\n';
ok(stripKxCss(css0) === stripKxCss(css0.rg('display:flex', 'display:grid').rg('color:red', 'color:blue')) && stripKxCss(css0) !== stripKxCss(css0.rg('#fff', '#eee')) && stripKxCss(css0) !== stripKxCss(css0 + '.hero2{ top:1px; }'), '反证：只改 .kx 规则放行；改 .hero 的 background 判红；多一条首屏规则判红');
ok(stripKxWxml(wx0) === stripKxWxml(wx0.rg('<view class="kxeq">1</view>', '<view class="kxeq">9</view><view class="kxgd">8</view>')) && stripKxWxml(wx0) !== stripKxWxml(wx0.rg('<view class="hero"></view>', '<view class="hero"></view>\n<view class="x"></view>')) && stripKxWxml(wx0) !== stripKxWxml(wx0.rg('class="ksrow">2', 'class="ksrow">3')), '反证：只改半屏 kx 行放行；首屏加一行判红；半屏里非 kx 行被改判红');
const git = a => execSync('git ' + a, { cwd: path.join(__dirname, '..') }).toString();
const frozenDiff = () => {
// 2026-10-31 问329（用户通过）：看板 stock 钉点 f5576201 → 15562093，差异只有三本账筛选条 .bookbar／.bkpill 改灰轨道分段；首屏结构、闻喜库、ROLE_TABS 零差异，只换基线，判据不变
  // 2026-10-31 问335（用户通过）：看板利润块重做，钉点 15562093 → ea4a5693；只换基线，判据不变
  // 2026-10-31 补7（集采胶囊并入 noMoney）：钉点 ea4a5693 → 07847c9f；只换基线，判据不变
  // 2026-11-16 问1104-32 重钉（照问1104-34：钉点到 HEAD 之间碰这些路径的 48 个提交逐个核过台账，每个都带台账里有行的问号才换；清单存档于回执）：
  //   stock 整体 07847c9f → a4fb1e049（含问805 specbatch 声明、问1093-12 首屏待核短标等，均有号）；wxtask → 9361c6ecf（问1017 用户令，b1a54d8ea＋9361c6ecf）；
  //   custom-tab-bar → cf2257c4b（问795 .aib.kbhide）；role.js 对 07847c9f 本就零差异，不动。判据（零差异）不变。
  // 2026-11-17 问1163 重钉（钉点滞后，只换基线、判据零差异不变）：stock wxml 旧钉 a4fb1e049 → 63f58ebf2（问1125 库管看板三卡，审核已核合入 hb6；
  //   该提交到 HEAD 之间 stock 的 wxss／json 本就零差异）；custom-tab-bar 旧钉 cf2257c4b → 23b39aef4（问1120 运维退出后不轮询，审核已核）；
  //   wxtask、role.js 不动。到 HEAD 的 stock／tab-bar 提交逐个核过：各只有这一个，都带台账有行的问号。
  const gp = (p, a) => git('diff ' + p + ' -U0 -- ' + a);
  let r = gp('a4fb1e049', 'miniprogram/pages/stock/index.json') + gp('9361c6ecf', 'miniprogram/pages/wxtask') + gp('07847c9f', 'miniprogram/utils/role.js') + gp('23b39aef4', 'miniprogram/custom-tab-bar');
  const cur = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8'), old = f => git('show 63f58ebf2:' + f);
  const W = 'miniprogram/pages/stock/index.wxss', X = 'miniprogram/pages/stock/index.wxml';
  if (stripKxCss(old(W)) !== stripKxCss(cur(W))) r += 'STOCK_WXSS_NON_KX_CHANGED';
  if (stripKxWxml(old(X)) !== stripKxWxml(cur(X))) r += 'STOCK_WXML_NON_KX_CHANGED';
  return r;
};
{
  // 真文件反证（对当前仓库里的 stock 页）：.hero 改 background 判红、首屏 wxml 加一行判红、只改 .kx 规则放行
  const RW = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/stock/index.wxss'), 'utf8'), RX = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/stock/index.wxml'), 'utf8');
  ok(/\.hero\s*\{/.test(RW) && stripKxCss(RW) !== stripKxCss(RW.rg(/\.hero\s*\{/, '.hero{ background:red;')), '反证（真文件）：.hero 里加／改 background 判红');
  ok(stripKxWxml(RX) !== stripKxWxml(RX.rg(/^/, '<view class="zz"></view>\n')), '反证（真文件）：首屏 wxml 加一行判红');
  ok(stripKxCss(RW) === stripKxCss(RW.replace(/(\.kxai\s*\{)/, '$1 outline:1px solid red;')), '放行（真文件）：只改 .kx 规则不红');
}
const dl = frozenDiff();
ok(dl === '', '冻结：stock wxml／wxss／json（首屏 hero、KPI、fbcard、grid）、wxtask、role.js、tabBar 零差异');
const okS = j => /ask\('qMoneyHint', \{ kind: 'profit' \}\)/.test(j) && /Promise\.all\(\[pO, pA\]\)/.test(j) && /ai = t \|\| \(o && typeof o\.ai === 'string'/.test(j) && /kpiSheet\.title === '本月利润' && \(ranks \|\| ai\)\) this\.setData/.test(j) && /\}\)\.catch\(\(\) => \{\}\);\n      \}\n    \}\n  \},\n  closeKpi/.test(j);
ok(okS(sj), 'stock：本月利润半屏两路并行、等齐再写一次，混元句非空优先，只写当前半屏，空或失败静默');
ok(!okS(sj.rg("kind: 'profit'", "kind: 'x'")), '反证：撤掉取数判红');
ok(!okS(sj.rg("kpiSheet.title === '本月利润' && (ranks || ai)", "true && (ranks || ai)")), '反证：不核半屏标题（串到别的半屏）判红');
// 竞态行为：把 openKpi 里那段真代码抠出来，用桩跑先后到达
const seg = src => { const i = src.indexOf('const pO = call('), k = src.indexOf('}).catch(() => {});', src.indexOf('Promise.all([pO, pA])')) + '}).catch(() => {});'.length; return src.slice(i, k).replace('Promise.all(', 'return Promise.all('); };
const run = async (src, { oDelay, aDelay, o, ai, aiFail, title }) => {
  const sets = []; const self = { data: { kpiSheet: { title: title || '本月利润' } }, setData(x) { sets.push(x); } };
  const call = () => new Promise(r => setTimeout(() => r({ orders3: o }), oDelay));
  const req = () => ({ ask: () => new Promise((r, j) => setTimeout(() => (aiFail ? j(new Error('x')) : r({ ai })), aDelay)) });
  const F = new Function('call', 'require', 'FSHEET', seg(src));
  await F.call(self, call, req, { ranksOf: x => (x && x.r) || null, totalsOf: () => null });
  return sets;
};
(async () => {
  const sj2 = sj;
  const A = { oDelay: 30, aDelay: 1, o: { r: [1], ai: '' }, ai: '混元句' };       // 混元先到，orders3 后到且 ai 为空
  const r1 = await run(sj2, A);
  ok(r1.length === 1 && r1[0]['kpiSheet.ai'] === '混元句' && r1[0]['kpiSheet.ranks'].length === 1, '竞态：混元先到、orders3 后到且 ai 为空，最终仍是混元句，排名不丢');
  const bad = sj2.rg("ai = t || (o &&", "ai = (o &&");
  const r1b = await run(bad, A);
  ok(!(r1b.length && r1b[r1b.length - 1]['kpiSheet.ai'] === '混元句'), '反证：撤修（只取 orders3.ai）则混元句被清空，判红');
  const r2 = await run(sj2, { oDelay: 1, aDelay: 30, o: { r: [1], ai: '' }, ai: '混元句' });
  ok(r2.length === 1 && r2[0]['kpiSheet.ai'] === '混元句', '竞态：orders3 先到、混元后到，最终是混元句');
  const r3 = await run(sj2, { oDelay: 1, aDelay: 1, o: { r: [1], ai: '旧句' }, aiFail: true });
  ok(r3.length === 1 && r3[0]['kpiSheet.ai'] === '旧句', '混元失败：用 orders3.ai，界面照旧、不报错');
  const r4 = await run(sj2, { oDelay: 1, aDelay: 1, o: null, ai: '' });
  ok(r4.length === 0, '两路都空：不写、不显示');
  const r5 = await run(sj2, { oDelay: 1, aDelay: 1, o: { r: [1], ai: '' }, ai: '混元句', title: '别的半屏' });
  ok(r5.length === 0, '半屏已换成别的：不写');
  const dl2 = frozenDiff();
  ok(dl2 === '', '冻结：stock wxml／wxss／json、wxtask、role.js、tabBar 零差异（异步段）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
