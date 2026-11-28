// d6970 · 问968 H 库存「在库批次」半屏照定稿：批次头＝入库日＋状态小标（无 RK 单号、无「成本层」标）；
//   组内六行左标签右数（库龄／原／剩／进货价／成本层测算金额／出库毛利），行高≥88rpx，右对齐 tabular-nums；
//   售价输入条仍在；毛利正数绿、亏本红；查看单据／人工结算是带 › 的整行（热区≥88rpx，data-*／catchtap 原样）；
//   标题「{规格} 在库批次」；关闭叉热区≥88rpx；无权限锁行仍在。每条带变异反证。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const real = f => fs.readFileSync(path.join(MP, f), 'utf8');
const strip = s => s.replace(/<!--[\s\S]*?-->/g, '');
const css = (s, sel) => { const m = s.match(new RegExp('(?:^|\\n)' + sel.replace(/[.]/g, '\\.') + '\\s*\\{([^}]*)\\}')); return m ? m[1] : ''; };
let fails = 0;
function check(R) {
  const bad = [], ok = (c, m) => { if (!c) bad.push(m); };
  const w = strip(R('pages/inventory/index.wxml')), c = R('pages/inventory/index.wxss'), j = R('pages/inventory/index.js'), app = R('app.wxss');
  const sheet = (w.match(/<!-- 批次弹层 -->[\s\S]*?<!-- T3/) || w.match(/class="mask"[\s\S]*?<oksign/) || [''])[0];
  ok(sheet.length > 500, '找不到批次半屏');
  const top = (sheet.match(/<view class="btop">([\s\S]*?)<\/view>\s*<view class="bface">/) || [])[1] || '';
  ok(/入库日　\{\{item\.date\}\}/.test(top), '批次头缺「入库日　{date}」');
  ok(!/bcode|item\.code \|\| item\.ticketNo\}\}<\/text>\s*$/m.test(top) && !/ticketNo/.test(top), '批次头仍有 RK 单号');
  ok(!/成本层<\/text>/.test(sheet.replace(/成本层测算金额/g, '')) && !/btag layer/.test(sheet), '批次头仍有「成本层」小标');
  ok(/'已结算'[\s\S]*'暂估'[\s\S]*'待计价'/.test(top) && !/未计价/.test(top), '状态小标缺 已结算／暂估／待计价，或混入自造词「未计价」');
  ok(!/推荐先出|亏本|mrec|mloss/.test(top) && !/\.btag\.(mrec|mloss)/.test(c), '问968 裁定：批次半屏里不出现推荐先出、亏本小标');
  ok(/<view class="grab"><\/view>/.test(sheet), '批次半屏缺顶部抓手');
  ok(/\.sxh \.grab\{[^}]*width:72rpx;\s*height:8rpx[^}]*background:rgba\(60,\s*66,\s*72/.test(c), '抓手缺宽高底色（渲染看不见）');
  ok(/\.sxh \.sxb\.sxb\{[^}]*background:none;\s*box-shadow:none;\s*right:8rpx;\s*--v2i3:#6B6E72/.test(c) && /\.sxh \.sxb \.zx\{[^}]*color:var\(--v2i3\)/.test(c) && /\.sxb,\.sheet-x\{[^}]*width:88rpx;\s*height:88rpx/.test(app), '关闭叉应为裸×（无圆底无环），热区仍 88×88rpx');
  ok(/\.btop \.btag\.btag\{[^}]*box-shadow:\s*none/.test(c) && /\.btop \.btag\.btag\{[^}]*background:\s*rgba\(60,\s*66,\s*72/.test(c), '状态小标应为灰色平底小标（非玻璃胶囊）');
  ok(/toFixed\(2\)/.test(R('pages/inventory/index.js').split('hasM: true')[1] || ''), '出库毛利须两位小数（+48.00）');
  ok(!/class="btag mrec[^"]*loss/.test(top) && !/recLoss/.test(top) && !/mrec\.loss/.test(c), '问968 裁定：全亏时「推荐先出」不得带红色类（定稿没画，亏本交给「亏本」小标）');
  ok(!/bmargin/.test(sheet) && !/\.bmargin/.test(c), '.bmargin 灰底块未删');
  const face = (sheet.match(/<view class="bface">([\s\S]*?)<\/scroll-view>/) || [])[1] || '';
  const labels = ['库龄（天）', '原（吨）', '剩（吨）', '进货价（元/吨', '成本层测算金额（元）', '出库毛利（元/吨）'];
  let pos = -1, inOrder = true; labels.forEach(l => { const i = face.indexOf(l); if (i <= pos) inOrder = false; pos = i; });
  ok(inOrder, '组内六行不齐或顺序错（库龄／原／剩／进货价／成本层测算金额／出库毛利）');
  ok(!/bgrid|bpgrid|bgc|bgk/.test(sheet), '仍有旧 2×2／三数格');
  ok(/item\.age >= ageWarnDays \? 'old'/.test(face) && /class="brv bstrong">\{\{item\.remain\}\}/.test(face), '库龄 old 色或「剩」加粗丢了');
  ok(/wx:if="\{\{item\.price\}\}"/.test(face) && /wx:if="\{\{item\.costRemain\}\}"/.test(face) && /wx:if="\{\{item\.hasM\}\}"/.test(face) && /<block wx:if="\{\{seeMoney\}\}">/.test(face) && /<view class="x88lk brow" wx:else>/.test(face), '权限／有无价条件或无权限锁行丢了');
  ok(/'进货价（元\/吨，暂估）'/.test(face), '暂估进货价标签丢了');
  ok(/\{\{item\.marginNeg \? 'neg' : 'pos'\}\}/.test(face), '毛利正负样式判断丢了');
  const br = css(c, '.brow'), bv = css(c, '.brv');
  ok(/display:\s*flex/.test(br) && /justify-content:\s*space-between/.test(br) && /min-height:\s*88rpx/.test(br), '行不是左右两端、行高<88rpx');
  ok(/text-align:\s*right/.test(bv) && /tabular-nums/.test(bv), '数字未右对齐 tabular-nums');
  ok(/\.brow \+ \.brow\{[^}]*border-top:\s*0\.5px/.test(c), '行间缺 0.5px 细线');
  ok(/\.brv\.pos\{[^}]*color:\s*var\(--(down|in)\)/.test(c) && /\.brv\.neg\{\s*color:\s*var\(--(up|red)\)/.test(c), '毛利正数绿／亏本红色丢了');
  ok(!/\.bpgrid \.bgv\.(pos|neg)/.test(c), '旧红涨绿跌毛利色还在');
  ok(/class="saleask" wx:if="\{\{seeMoney\}\}"/.test(sheet) && /class="salin"[^>]*bindinput="onSalePrice"/.test(sheet) && /售价（元\/吨）/.test(sheet), '售价（元/吨）输入条丢了');
  ok(sheet.indexOf('class="saleask"') < sheet.indexOf('<scroll-view'), '售价条不在标题下方原位');
  const links = face.match(/<view class="brow blink"[\s\S]*?<\/view>/g) || [];
  ok(links.length === 2 && links.every(l => /›/.test(l)), '查看单据／人工结算不是带 › 的行');
  ok(/data-id="\{\{item\.orderId\}\}" catchtap="goDetail"/.test(face), '查看单据 data-id／catchtap 变了');
  ok(/wx:if="\{\{!item\.settled && canSettle\}\}"[\s\S]*?data-idx="\{\{item\.idx\}\}"[\s\S]*?data-code="\{\{item\.code \|\| item\.ticketNo\}\}"[\s\S]*?data-spec="\{\{batchSpec\}\}"[\s\S]*?data-orig="\{\{item\.orig\}\}"[\s\S]*?catchtap="manualSettle"/.test(face), '人工结算 wx:if／data-*／catchtap 变了');
  ok(!/class="bbtn/.test(sheet), '仍有胶囊按钮');
  ok(/batchTitle: sp\.spec \+ ' 在库批次'/.test(j) && !/batchTitle: this\.data\.houses\[h\]\.name/.test(j), '标题不是「{规格} 在库批次」');
  ok(/class="sxb"[^>]*bindtap="closeBatch"/.test(sheet) && /<view class="stt sxt">\{\{batchTitle\}\}/.test(sheet), '关闭叉或标题行缺失');
  ok(/\.sxb,\.sheet-x\{[^}]*width:88rpx;\s*height:88rpx/.test(app) && /\.sxb\.sxb\{[^}]*position:absolute;\s*top:40rpx;\s*right:32rpx/.test(app), '关闭叉热区<88rpx 或不在右上');
  ok(/\.b \+ \.b \{ margin-top: 48rpx; \}/.test(c) && /\.btop \{[^}]*margin-bottom: 16rpx/.test(c) && /\.bface\{[^}]*padding:0 32rpx/.test(c), '组间距 48／组头到面 16／面内边距 32 不对');
  ok(/\.slist \{[^}]*max-height/.test(c), '列表不可滚（.slist 丢了）');
  return bad;
}
const bad0 = check(real);
bad0.filter(Boolean).forEach(m => { fails++; console.log('❌ ' + m); });
console.log('问968 H 批次半屏检查：' + (fails ? '红 ' + fails : '全绿'));
const mut = (file, fn) => f => { const s = real(f); return f === file ? fn(s) : s; };
const W = 'pages/inventory/index.wxml', C = 'pages/inventory/index.wxss', J = 'pages/inventory/index.js';
const CP = [
  ['加回 RK 单号', mut(W, s => s.replace('<text class="bdate">', '<text class="bcode">{{item.code || item.ticketNo}}</text><text class="bdate">'))],
  ['加回成本层小标', mut(W, s => s.replace('<text class="bdate">', '<text class="btag layer" wx:if="{{seeMoney}}">成本层</text><text class="bdate">'))],
  ['撤成本层测算金额行', mut(W, s => s.replace('<text class="brk">成本层测算金额（元）</text>', '<text class="brk">金额（元）</text>'))],
  ['撤售价输入条', mut(W, s => s.replace('bindinput="onSalePrice"', ''))],
  ['改回 2×2 数格', mut(W, s => s.replace('<view class="bface">', '<view class="bface"><view class="bgrid"></view>'))],
  ['毛利正数改红', mut(C, s => s.replace('color:var(--down); }   /* 问968', 'color:var(--up); }   /* 问968'))],
  ['亏本改绿', mut(C, s => s.replace('.brv.neg{ color:var(--up);', '.brv.neg{ color:var(--down);'))],
  ['行高降到 72', mut(C, s => s.replace('min-height:88rpx; box-sizing', 'min-height:72rpx; box-sizing'))],
  ['数字不右对齐', mut(C, s => s.replace('text-align:right;', ''))],
  ['按钮改回胶囊', mut(W, s => s.replace('class="brow blink" data-id', 'class="bbtn" data-id'))],
  ['去掉 › ', mut(W, s => s.split('<text class="bch">›</text>').join(''))],
  ['人工结算 data-idx 丢', mut(W, s => s.replace('data-idx="{{item.idx}}"', ''))],
  ['标题改回库名＋规格', mut(J, s => s.replace("batchTitle: sp.spec + ' 在库批次',", "batchTitle: this.data.houses[h].name + '　' + sp.spec,"))],
  ['关叉热区缩到 60', mut('app.wxss', s => s.replace('.sxb,.sheet-x{ display:flex; align-items:center; justify-content:center; flex:none; width:88rpx; height:88rpx;', '.sxb,.sheet-x{ display:flex; align-items:center; justify-content:center; flex:none; width:60rpx; height:60rpx;'))],
  ['组间距改 24', mut(C, s => s.replace('.b + .b { margin-top: 48rpx; }', '.b + .b { margin-top: 24rpx; }'))],
  ['撤无权限锁行', mut(W, s => s.replace('<view class="x88lk brow" wx:else>', '<view class="x88lk brow" wx:if="{{false}}">'))],
  ['撤细线', mut(C, s => s.replace('border-top:0.5px solid var(--line);', ''))],
  ['批次头加回推荐先出小标', mut(W, s => s.replace('<text class="bdate">', '<text class="btag mrec">推荐先出</text><text class="bdate">'))],
  ['批次头加回亏本小标', mut(W, s => s.replace('<text class="bdate">', '<text class="btag mloss">亏本</text><text class="bdate">'))],
  ['抓手去宽高', mut(C, s => s.replace('.sxh .grab{ width:72rpx; height:8rpx;', '.sxh .grab{ width:0; height:0;'))],
  ['叉心位置改回距右 32', mut(C, s => s.replace('right:8rpx; --v2i3', '--v2i3'))],
  ['叉色改回问806 深色', mut(C, s => s.replace('--v2i3:#6B6E72; }   /* 问986', '--v2i3:#2A251C; }   /* 问986'))],
  ['关闭叉恢复玻璃圆钮', mut(C, s => s.replace('.sxh .sxb.sxb{ background:none; box-shadow:none;', '.sxh .sxb.sxb{'))],
  ['撤抓手', mut(W, s => s.replace('<view class="grab"></view>', ''))],
  ['状态标改回玻璃（带阴影）', mut(C, s => s.replace('background:rgba(60,66,72,.10); box-shadow:none;', 'background:rgba(60,66,72,.10); box-shadow:0 1px 2px #000;'))],
  ['待计价改回未计价', mut(W, s => s.replace("'待计价'", "'未计价'"))],
  ['毛利改回整数', mut(J, s => s.replace('Math.abs(m).toFixed(2)', 'Math.abs(m).toFixed(0)'))]
];
CP.forEach(([n, R]) => { const b = check(R).filter(Boolean); if (!b.length) { fails++; console.log('❌ 反证「' + n + '」未变红'); } else console.log('  反证「' + n + '」红 ' + b.length + ' 条'); });
console.log(fails ? '❌ d6970 失败 ' + fails : '✅ d6970 全部通过');
process.exit(fails ? 1 : 0);
