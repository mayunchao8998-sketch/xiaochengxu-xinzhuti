// d6076 · 问723／727／728／733 空白首屏 → 问766 反向：吉祥物旁的气泡整体删除（用户原话「把气泡删了吧，不留了」）。
//   本演练保留文件：气泡相关断言改成「不存在」（节点、数据、轮播定时器、云端 bubbles 动作、x735_bub.js），入口格／吉祥物／胶囊的原有静态断言一条不删。
//   反证：把气泡接线塞回 index.js／index.wxml／index.wxss，「没有气泡」断言必须变红（文末就地实跑）。
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d6076_q735_bubbles_front.js
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const js = rd('pages/aiask/index.js'), wxml = rd('pages/aiask/index.wxml'), wxss = rd('pages/aiask/index.wxss');
// 没有气泡：返回问题清单（空＝干净）
function bubbleLeft(j, x, s) {
  const bad = [];
  if (/bubFocus|bubBlur|bubLoad|bubSync|bubStop|bubTap/.test(j)) bad.push('index.js 还有气泡方法');
  if (/bubText|bubQ\b|bubIn\b|_bubT|_bub\b/.test(j)) bad.push('index.js 还有气泡数据／定时器');
  if (/x735_bub/.test(j)) bad.push('index.js 还在引气泡模块');
  if (/askFull\('bubbles'\)/.test(j)) bad.push('前端还在调 bubbles');
  if (/bubTap|bubFocus|bubBlur|bubText|bubOk/.test(x)) bad.push('wxml 还有气泡节点／事件');
  if (/\.welcome \.bub\b|\.bub \.(bua|bud|but)/.test(s)) bad.push('wxss 还有吉祥物气泡样式');
  return bad;
}
{ const bad = bubbleLeft(js, wxml, wxss); ok(bad.length === 0, '没有吉祥物气泡：' + (bad.join('；') || '干净')); }
ok(!fs.existsSync(path.join(R, 'pages/aiask/x735_bub.js')), 'x735_bub.js 已删除');
ok(!fs.existsSync(path.join(R, '..', 'cloudfunctions/ai/bubbles.js')), '云函数 bubbles.js 已删除');
ok(!/bubbles/.test(fs.readFileSync(path.join(R, '..', 'cloudfunctions/ai/index.js'), 'utf8')), '云函数 index.js 没有 bubbles 动作／放行／免额度');
// 反证：塞回任一处，上面的检查必须红
ok(bubbleLeft(js + "\nbubTap(){}", wxml, wxss).length > 0, '反证：index.js 塞回 bubTap 会红');
ok(bubbleLeft(js, wxml + '<view bindtap="bubTap"></view>', wxss).length > 0, '反证：wxml 塞回气泡节点会红');
ok(bubbleLeft(js, wxml, wxss + '.page.v8 .welcome .bub{display:flex}').length > 0, '反证：wxss 塞回气泡样式会红');
ok(bubbleLeft(js + "\nconst B=require('./x735_bub.js');", wxml, wxss).length > 0, '反证：index.js 塞回 x735_bub 引用会红');
// 仍在的：fitWelcome 标题缩放接线、胶囊、首屏整块
ok(/FIT\.fitWelcome\(this\)/.test(js), '标题缩放 fitWelcome 仍在 boot 接线');
ok(/class="welcome" wx:if="\{\{!msgs\.length\}\}"/.test(wxml), '对话一开始（msgs 有内容）首屏整块消失');
ok(/tapQuick\(e\)/.test(js) && /bindtap="tapQuick"/.test(wxml), '胶囊点击仍走 tapQuick（程序固定流程）');
ok(/Array\.isArray\(d\.suggest\) && d\.suggest\.length \? d\.suggest : \(d\.welcome \|\| q\)/.test(js), '胶囊数据：后台 suggest，旧后台退回 welcome');
ok(/\.chip\{[^}]*height:88rpx/.test(wxss.slice(wxss.indexOf('问723／727'))), '建议胶囊热区 88rpx');

// 问735：问723 预览补齐（入口格、彩色副标题、顶栏光球让位）——只加严
ok(/class="gsub" wx:if="\{\{hello\}\}">我是<text class="gbr">山晋国贸<\/text>智能体/.test(wxml), '彩色副标题「我是山晋国贸智能体」');
ok(/\.gbr\{[^}]*linear-gradient\([^}]*background-clip:text/.test(wxss) && !/\.gbr\{[^}]*background:#/.test(wxss), '副标题品牌词用渐变字，不做实心块');
ok(!/class="wents/.test(wxml) && !/bindtap="entGo"/.test(wxml.slice(wxml.indexOf('class="welcome'), wxml.indexOf('class="sgent'))), '问942：问AI 首屏没有功能入口格（待出库、资料缺项等一律撤），只留让 AI 回答的提问');   // 原断言（入口格走 entGo）由用户令撤销
ok(/\.welcome \.went\{[^}]*height:168rpx/.test(wxss) && /\.went \.wlb\{[^}]*font-size:28rpx/.test(wxss), '入口格 168rpx 高、标签 28rpx（标签在下）');
const E = require(path.join(R, 'pages/aiask/x735_ents.js'));
const lab = (r, c) => E.entsOf(r, c).map(x => x.label).join('|');
ok(lab('boss') === '待批|库存|额度', '公司领导三格：待批|库存|额度，实得 ' + lab('boss'));
ok(lab('admin') === '待批|库存|额度', '运维同公司领导三格');
ok(lab('sales') === '我的计划|待开票|额度', '业务经理三格：我的计划|待开票|额度，实得 ' + lab('sales'));
ok(['keeper', 'purchase', 'guest', ''].every(r => E.entsOf(r, false).filter(x => x.key === 'quota').length === 0), '额度入口只给公司领导、运维、业务经理（物采、库管、客户、无身份没有）');
for (const r of ['boss', 'admin', 'sales', 'purchase', 'keeper']) { const ic = E.entsOf(r, false).map(x => x.ic); ok(ic.every(Boolean) && new Set(ic).size === ic.length, r + '：每格都有图标且互不重复（' + ic.join('|') + '）'); }
ok(E.entsOf('sales', false).find(x => x.key === 'quota').url === '/pages/climit/index' && E.entsOf('sales', true).length === 3, '业务经理额度格落预付额度页（走 entGo），csu 身份同三格');
ok(E.entsOf('boss').find(x => x.key === 'quota').url === '/pages/climit/index', '额度入口落预付额度页');
ok(E.entsOf('guest').length === 0, '客户无入口格');
ok(E.entsOf('wenxi', false).length === 0 && E.entsOf('wenxi', true).length === 0 && !/'wenxi'\s*\?\s*\[\]/.test(js), '闻喜库身份不出入口格（模块白名单挡掉，页面不写闻喜库分支）');
// 问670（11-07 用户「这个不要了」）→ 问843 落地：返回键右边的装饰光球整个删掉（原断言「让位、占位保留」反转为「节点和样式都不存在」，更严）；页签胶囊位置由 .segs.ob 左距保持（问411 不跳）
{ const strip = t => t.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, ''); const w0 = strip(wxml), s0 = strip(require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/pages/aiask/index.wxss'), 'utf8'));
  ok(!/norb/.test(w0) && !/norb/.test(s0), '空白首屏返回键右边的装饰光球（.norb）节点和样式都不存在（问670／问843）');
  ok(/norb/.test(w0 + '<view class="norb"></view>') && /norb/.test(s0 + '.norb{width:88rpx}'), '反证：把光球补回节点或样式 → 报红');
  ok(/class="segs segt \{\{narrow \? '' : 'ob'\}\}"/.test(w0) && /\.nav \.segs\.ob\{ margin-left:104rpx; \}/.test(s0), '页签胶囊位置不动：宽屏 .segs.ob 左距 104rpx＝返回钮 88＋16（原 16＋光球 88＋16 起点相同）'); }
ok(!/wenxi|闻喜/.test(E.entsOf.toString()) , '入口格模块不含闻喜库分支');
// 问735 退回：间距、吉祥物只在空白首屏、光晕并入背景层
ok(/\{\{seg === 'ask' && !msgs\.length \? 'wb' : ''\}\}/.test(wxml) && !/\.wb::after/.test(wxss), '问785：空白首屏不再有静态彩虹边缘光晕（.wb::after 已撤，边缘光只在提问后出）');
ok(/\.gsub\{[^}]*margin-top:8rpx/.test(wxss) && /\.hline\{[^}]*margin-bottom:0/.test(wxss), '副标题紧贴问候（8rpx，4pt 网格）');
ok(!/换一组/.test(wxml) && /bindtouchstart="tkHold"/.test(wxml) && /class="tkin /.test(wxml) && /\.chips\.tk\{[^}]*overflow:hidden/.test(wxss) && /tkStep\(\)/.test(js), '问942：待问问题循环滚动（无「换一组」；滚动条、停按、逐行上移都在）');   // 原断言（换一组图标）由用户令撤销
{ const sels = (wxss.match(/[^{}]*\{/g) || []).map(x => x.trim()); const hit = sels.filter(x => /\.(hero|horb|mk|gico)\b/.test(x) && /v8/.test(x) && /(\.page\.v8 \.welcome|\.mk)/.test(x) && !/\.hero\.mv/.test(x)); ok(hit.length > 0 && hit.every(x => /\.welcome|^\.mk/.test(x)), '吉祥物放大只改 .page.v8 .welcome 下的类（' + hit.length + ' 条选择器）'); }
ok(/\.page\.v8 \.welcome \.hero\{[^}]*height:448rpx/.test(wxss) && /\.mk\{[^}]*width:344rpx[^}]*height:448rpx/.test(wxss), '吉祥物放大到 344×448rpx');
ok(/\.page\.v8 \.welcome \.horb\{[^}]*margin:0 0 -48rpx/.test(wxss), '吉祥物整体下移（horb 外距 -48rpx）');
ok(/id="mic"|class="[^"]*mic/.test(wxml) || /voice|语音/.test(wxml), '输入条麦克风沿用现有语音入口');
console.log(fail ? '❌ d6076 ' + fail + ' 条失败' : '✅ d6076 全部通过（共 ' + pass + ' 条）');
process.exit(fail ? 1 : 0);
