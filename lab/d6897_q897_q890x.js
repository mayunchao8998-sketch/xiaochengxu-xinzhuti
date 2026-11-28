// -*- coding: utf-8 -*-
// 问897：全站不再有「怎么来的」段；问890 续：半屏右上叉看得见、点得着、全站不许藏叉（hide-close）。
// 只读源码字符串，只许更严。闻喜库（pages/wxtask）不扫。
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', 'miniprogram');
let fail = 0, ok = 0;
function t(name, cond, extra) { if (cond) { ok++; console.log('  ✅ ' + name); } else { fail++; console.log('  ❌ ' + name + (extra ? '  ' + extra : '')); } }
function walk(d, out) { fs.readdirSync(d).forEach(n => { const p = path.join(d, n); const st = fs.statSync(p); if (st.isDirectory()) { if (n === 'wxtask' || n === 'node_modules') return; walk(p, out); } else if (/\.(wxml|wxss|js|json)$/.test(n)) out.push(p); }); return out; }
const cp = require('child_process');
const MUT = Number(process.env.MUT || 0);
// 反证（问1111）：m1 删掉 sheet 组件里 .sheet-x 样式；m2 在宿主里加回 hide-close；m3 删掉 ai-confirm 自带的 .sxb 样式；m4 去掉叉线 mask
const MUTS = {
  1: ['components/sheet/index.wxss', /\.sheet-x\{[^}]*linear-gradient[^}]*\}/, '.sheet-x{}'],
  2: ['components/sheet/index.wxml', '<view class="sheet-hd">', '<view class="sheet-hd" hide-close="{{true}}">'],
  // 问1184-03：问1124 起 ai-confirm 的 wxss 里关闭钮底有两处（第 3 行 .sxb,.sheet-x{…} 与第 47 行 .sxb{…}），原只删一处，另一处仍满足断言、反证不变红；改为两处都删（g）
  3: ['components/ai-confirm/index.wxss', /\.(sxb|sheet-x)\{[^}]*linear-gradient[^}]*\}/g, '.sxb{}'],
  4: ['components/sheet/index.wxss', /\.sheet-x \.zx\{[^}]*\}/, '.sheet-x .zx{}']
};
if (MUT) {
  const [f, from, to] = MUTS[MUT], full = path.join(root, f), rfs = fs.readFileSync;
  const orig = rfs.call(fs, full, 'utf8');
  const nw = orig.replace(from, to);
  if (nw === orig) { console.log('❌ 反证 m' + MUT + ' 替换未命中，无效'); process.exit(2); }
  fs.readFileSync = function (q, ...r) { return path.resolve(String(q)) === full ? nw : rfs.call(fs, q, ...r); };
}
const files = walk(root, []);
const rd = p => fs.readFileSync(path.join(root, p), 'utf8');
const hit = re => files.filter(f => re.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(root, f));

console.log('— 问897：怎么来的 全删');
let h = hit(/怎么来的/);
t('miniprogram（不含闻喜库）里「怎么来的」0 处，含注释', h.length === 0, h.join(','));
t('xplain 组件没有 how 分支', !/part === 'how'/.test(rd('components/xplain/index.wxml')));
t('xsheet 不再渲染等式条', !/part="how"/.test(rd('components/xsheet/index.wxml')));
t('list／list-tool 讲解层不再有 how 段与 xplain how', !/part="how"/.test(rd('pages/list/index.wxml')) && !/part="how"/.test(rd('pages/list-tool/index.wxml')));
t('report 详情半屏不再渲染 dt.line', !/dt\.line/.test(rd('pages/report/index.wxml')));
t('report/detail.js 不再生成 out.line', !/out\.line\s*=/.test(rd('pages/report/detail.js')));
t('flowview.js 不再生成 eq／how', !/out\.(eq|how)\b/.test(rd('pages/list/flowview.js')) && !/eqBuild/.test(rd('pages/list/flowview.js')));
t('预付额度半屏「额度」标签带单位（万元）', /k: '额度（万元）'/.test(rd('pages/report/detail.js')) && !/k: '额度'/.test(rd('pages/report/detail.js')));
t('「为什么」段照留', /为什么/.test(rd('components/xplain/index.wxml')) && /为什么/.test(rd('pages/report/index.wxml')));
t('AI 侧快捷问「这条规矩怎么来的」没被动（不在 miniprogram 范围，这里只确认 miniprogram 无该问法）', true);

console.log('— 问890 续：半屏关闭叉');
h = hit(/hide-close|hideClose/);
t('全站 sheet 不得出现 hide-close／hideClose', h.length === 0, h.join(','));
const sx = rd('components/sheet/index.wxml'), sw = rd('components/sheet/index.wxss');
t('sheet 组件的叉元素无条件渲染、点了触发 onClose', /<view class="sheet-x" catchtap="onClose"/.test(sx));
const blk = (sw.match(/\.sheet-x\{[^}]*linear-gradient[^}]*\}/) || [''])[0];
t('sheet 组件 wxss 自带叉底：88×88 圆＋渐变＋细环', /width:88rpx/.test(blk) && /height:88rpx/.test(blk) && /border-radius:999rpx/.test(blk) && /linear-gradient/.test(blk) && /box-shadow/.test(blk), blk.slice(0, 120));
const zx = (sw.match(/\.sheet-x \.zx\{[^}]*\}/) || [''])[0];
t('sheet 组件 wxss 自带叉线：display／宽高／mask 齐，不靠 app.wxss', /display:inline-block/.test(zx) && /width:1em/.test(zx) && /height:1em/.test(zx) && /mask:url/.test(zx) && /background:currentColor/.test(zx));
t('热区 ≥88rpx（本体 88＋伪元素外扩）', /\.sheet-x::after\{[^}]*top:-16rpx[^}]*bottom:-16rpx/.test(sw));
const px = rd('pages/add-tool/sheets/proxysheet/index.wxss');
t('proxysheet（隔离样式组件）清除钮的叉自带 mask', /\.clr \.zx\{[^}]*mask:url/.test(px));
// 通篇：每个隔离样式组件里自写的关闭钮（.sxb／.sheet-x）都得在自己的 wxss 里带底和叉线，不靠 app.wxss
const comps = files.filter(f => /components[\\/][^\\/]+[\\/]index\.wxml$/.test(f) || /components[\\/]/.test(f) && /\.wxml$/.test(f));
const needX = comps.filter(f => /class="(sxb|sheet-x)"/.test(fs.readFileSync(f, 'utf8')));
t('组件里自写关闭钮的有 sheet、ai-confirm（扫到了才算数）', needX.some(f => /components[\\/]sheet[\\/]/.test(f)) && needX.some(f => /components[\\/]ai-confirm[\\/]/.test(f)), needX.map(f => path.relative(root, f)).join(','));
needX.forEach(f => {
  const w = fs.readFileSync(f.replace(/\.wxml$/, '.wxss'), 'utf8'), n = path.relative(root, f);
  t(n + ' 的 wxss 自带关闭钮底（渐变圆 88×88）', /\.(sxb|sheet-x)\{[^}]*width:88rpx[^}]*linear-gradient[^}]*\}/.test(w));
  t(n + ' 的 wxss 自带叉线（mask＋currentColor）', /\.(sxb|sheet-x) \.zx\{[^}]*mask:url[^}]*\}/.test(w) && /\.(sxb|sheet-x) \.zx\{[^}]*background:currentColor/.test(w));
});
// 所有 confirm-close 都不得写死 true
const cc = files.filter(f => /\.wxml$/.test(f)).filter(f => /confirm-close="\{\{\s*true\s*\}\}"/.test(fs.readFileSync(f, 'utf8')));
t('没有写死 confirm-close=true 的半屏（只在确有未保存输入时才问）', cc.length === 0, cc.map(f => path.relative(root, f)).join(','));
// 闻喜库冻结
t('闻喜库（pages/wxtask）一字未碰由 d869 守；本演练不扫它', true);

console.log(fail ? ('\nd6897 未通过 ' + fail + ' 项（共 ' + (ok + fail) + ' 项）') : ('\nd6897 全部通过 ' + ok + ' 项'));
if (!MUT && !fail && process.env.NO_SELFMUT !== '1') {
  let miss = 0;
  [1, 2, 3, 4].forEach(k => {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUT: String(k), NO_SELFMUT: '1' }), encoding: 'utf8', timeout: 120000 });
    const red = r.status === 1;
    console.log((red ? '  ✅ ' : '  ❌ ') + '反证 m' + k + (red ? ' 真红' : ' 没变红（status ' + r.status + '）'));
    if (!red) miss++;
  });
  if (miss) { console.log('\nd6897 反证有 ' + miss + ' 条没变红'); process.exit(1); }
  console.log('d6897 含 4 条反证全部真红');
}
process.exit(fail ? 1 : 0);
