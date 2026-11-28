// 「我的」页业务工具重做（2026-10-06）三方向预览生成器。设计出图用，不是小程序代码。
// 用法：node build.js <小程序目录>   → 写 预览.html（单文件，图标与 ai-head 内嵌）
// 尺寸全部按 rpx 写，按 375/320 两种宽度各换算一份（k = 宽/750），和真机 rpx 行为一致。
const fs = require('fs'), path = require('path');
const MP = process.argv[2];
const OUT = path.join(__dirname, '预览.html');
const wx = fs.readFileSync(MP + '/pages/mine/index.wxss', 'utf8');
const IC = {};
wx.replace(/\.mic\.g(\w+)\{background-image:url\("(data:image\/svg\+xml;base64,[^"]+)"\)/g, (m, k, u) => { IC[k] = u; });
const AI = 'data:image/png;base64,' + fs.readFileSync(MP + '/images/ai-rig/ai-head.png').toString('base64');

// ---------- 四个岗位的入口集合（按 index.wxml 业务工具段 wx:if + index.js roleFlags 推） ----------
// 运维本人 role=admin：isPurchase/isSales 都含 admin → 指导价/出库定价/结算/开销售结算单都出；canCustStock 权限表 admin any；canUnitStock 只 sales；canFund 只 boss
const T = {
  appr: { n: '我的申请', ic: 'appr', sub: '2 条在批' }, price: { n: '指导价', ic: 'price' }, quote: { n: '出库定价', ic: 'quote' },
  settle: { n: '结算', ic: 'settle' }, bill: { n: '开销售结算单', ic: 'bill' }, inv: { n: '单位寄存货', ic: 'inv' },
  aiL: { n: '山晋智能体建议', ai: 1 }, aiS: { n: 'AI建议', ai: 1 }, aiset: { n: '建议设置', ic: 'aiset' },
  climit: { n: '预付额度', ic: 'climit' }, rpt: { n: '经营报告', ic: 'rpt' }, sfc: { n: '收发存报表', ic: 'sfc' }, binder: { n: '装订清单', ic: 'binder' }
};
const ROLES = [
  { k: 'admin', n: '运维本人', rq: 1, it: ['price', 'quote', 'settle', 'bill', 'inv', 'aiL', 'aiset', 'sfc', 'binder'], recent: 1 },
  { k: 'sales', n: '业务经理', it: ['appr', 'quote', 'settle', 'bill', 'aiS'], unit: 1 },
  { k: 'purchase', n: '采购', it: ['appr', 'price', 'aiL'], inbound: 1 },
  { k: 'boss', n: '公司领导', it: ['appr', 'inv', 'aiL', 'climit', 'rpt'] }
];

// ---------- 公共 CSS（rpx）。.ph = 一部手机 ----------
const COMMON = `
.ph{width:750rpx;background:linear-gradient(165deg,#F2F0EC 0%,#EAE7E2 58%,#E3DFD8 100%);padding:16rpx 32rpx 64rpx;box-sizing:border-box;font-family:-apple-system,"PingFang SC",sans-serif;color:#25272A;border-radius:28px;overflow:hidden;box-shadow:0 0 0 1px rgba(0,0,0,.08),0 10px 40px rgba(0,0,0,.10)}
.ph *{box-sizing:border-box}
.ph .uc{height:300rpx;border-radius:40rpx;margin-top:16rpx;padding:36rpx 40rpx;color:#FDFBF7;background:radial-gradient(70% 55% at 14% 0%,rgba(255,255,255,.34),rgba(255,255,255,0) 70%),linear-gradient(180deg,rgba(255,255,255,.22) 0%,rgba(255,255,255,.04) 42%,rgba(10,14,18,.26) 100%),linear-gradient(160deg,rgba(78,92,98,.94),rgba(48,60,66,.92));box-shadow:inset 0 2rpx 0 rgba(255,255,255,.45),0 16rpx 40rpx rgba(30,36,40,.16)}
.ph .uc .o{font-size:26rpx;opacity:.9}.ph .uc .nm{font-size:44rpx;font-weight:700;margin-top:6rpx}
.ph .uc .pn{margin-top:28rpx;height:112rpx;border-radius:24rpx;background:linear-gradient(180deg,rgba(255,255,255,.78),rgba(255,255,255,.6));display:flex;align-items:center;justify-content:center;color:#5F6368;font-size:22rpx}
.ph .glabel{font-size:24rpx;color:#80848A;padding:0 8rpx 16rpx;margin-top:40rpx;display:flex;justify-content:space-between}
.ph .glabel .r{color:#5F6368}
.ph .wrow{display:flex;overflow:hidden;margin-bottom:8rpx}
.ph .wc{flex-shrink:0;width:520rpx;height:164rpx;margin-right:20rpx;border-radius:32rpx;padding:30rpx 32rpx 0 64rpx;position:relative;background:linear-gradient(160deg,rgba(255,255,255,.60),rgba(255,255,255,.36));border:1rpx solid rgba(255,255,255,.7);box-shadow:inset 0 2rpx 0 rgba(255,255,255,.9),0 8rpx 24rpx rgba(30,36,40,.06)}
.ph .wc.solo{width:100%;margin-right:0}
.ph .wc::before{content:'';position:absolute;left:32rpx;top:50%;margin-top:-8rpx;width:16rpx;height:16rpx;border-radius:50%;background:#BC5A36}
.ph .wc.dim::before{background:#80848A}
.ph .wc .t{display:flex;justify-content:space-between;align-items:baseline;font-size:30rpx;font-weight:600}
.ph .wc .t i{font-style:normal;font-size:26rpx;color:#96601F}
.ph .wc .t em{font-style:normal;font-weight:400;font-size:26rpx;color:#80848A;margin-right:8rpx}
.ph .wc .d{font-size:24rpx;color:#5F6368;margin-top:8rpx}
.ph .psep{font-size:22rpx;color:#5F6368;padding:32rpx 0 8rpx}
.ph .flow{padding:0 8rpx}.ph .flow .fr{padding:20rpx 0;border-bottom:1rpx solid rgba(60,66,72,.10)}
.ph .flow .a{display:flex;justify-content:space-between;font-size:28rpx;font-weight:600}.ph .flow .b{display:flex;justify-content:space-between;font-size:24rpx;color:#5F6368;margin-top:6rpx}
/* 统一材质：一块 L2 玻璃面板。全区只用这一种外形（同宽、同圆角、同一道阴影） */
.ph .pn2{border-radius:36rpx;background:linear-gradient(162deg,rgba(255,255,255,.66) 0%,rgba(255,255,255,.40) 100%);border:1rpx solid rgba(255,255,255,.78);box-shadow:inset 0 2rpx 0 rgba(255,255,255,.95),inset 0 -1rpx 0 rgba(60,66,72,.06),0 10rpx 30rpx rgba(30,36,40,.06);overflow:hidden}
.ph .ico{flex-shrink:0;background-repeat:no-repeat;background-position:center;position:relative}
.ph .ico.ai{background:rgba(255,255,255,.75)}
.ph .ico img{position:absolute;left:8%;top:8%;width:84%;height:84%;object-fit:contain}
.ph .dot{position:absolute;width:16rpx;height:16rpx;border-radius:50%;background:radial-gradient(circle at 34% 28%,rgba(255,255,255,.95) 0 16%,rgba(255,255,255,0) 17%),radial-gradient(circle at 50% 55%,#D78A7B,#A5483C);box-shadow:0 0 0 3rpx rgba(255,255,255,.9),0 0 12rpx rgba(176,88,72,.5)}
.ph .rdot{display:inline-block;width:12rpx;height:12rpx;border-radius:50%;background:#A5483C;margin-right:10rpx;vertical-align:middle;position:relative;top:-2rpx;box-shadow:0 0 8rpx rgba(176,88,72,.5)}
.ph .num{font-variant-numeric:tabular-nums;font-weight:600;color:#2A251C}
.ph .hl{height:1rpx;background:rgba(60,66,72,.12)}
`;

// ---------- 方向一：iOS 设置 inset grouped ----------
const A_CSS = `
.A .rq{display:flex;padding:28rpx 0 26rpx}
.A .rq .c{flex:1;padding:0 32rpx}.A .rq .c+.c{border-left:1rpx solid rgba(60,66,72,.12)}
.A .rq .k{font-size:24rpx;color:#5F6368;line-height:32rpx}
.A .rq .v{font-size:56rpx;line-height:68rpx;margin-top:6rpx}.A .rq .u{font-size:24rpx;color:#5F6368;font-weight:400;margin-left:8rpx}
.A .row{display:flex;align-items:center;min-height:100rpx;padding:0 28rpx 0 24rpx;position:relative}
.A .row+.row::before{content:'';position:absolute;left:104rpx;right:0;top:0;height:1rpx;background:rgba(60,66,72,.12)}
.A .row .ico{width:56rpx;height:56rpx;border-radius:16rpx;background-color:rgba(70,76,82,.08);background-size:34rpx 34rpx;margin-right:24rpx}
.A .row .ico.ai{background-color:rgba(255,255,255,.85);box-shadow:inset 0 0 0 1rpx rgba(60,66,72,.08)}
.A .row .ico .dot{top:-4rpx;right:-4rpx}
.A .row .nm{flex:1;font-size:30rpx;line-height:40rpx;padding:24rpx 0}
.A .row .sb{font-size:26rpx;color:#5F6368;margin-left:16rpx;white-space:nowrap}
.A .row .ar{font-size:34rpx;color:#A3A6AA;margin-left:14rpx;line-height:1}
.A .gap{height:32rpx}
`;
function rowA(t, opt) {
  opt = opt || {};
  const ic = t.ai ? `<span class="ico ai"><img src="${AI}">${opt.dot ? '<span class="dot"></span>' : ''}</span>`
    : `<span class="ico" style="background-image:url(${IC[t.ic]})"></span>`;
  return `<div class="row">${ic}<span class="nm">${t.n}</span>${t.sub ? `<span class="sb">${t.sub}</span>` : ''}${opt.noArr ? '' : '<span class="ar">›</span>'}</div>`;
}
function rqStrip(cls) {
  return `<div class="rq ${cls || ''}"><div class="c"><div class="k"><span class="rdot"></span>注册申请</div><div class="v num">3<span class="u">人在等</span></div></div><div class="c"><div class="k"><span class="rdot"></span>改单申请</div><div class="v num">12<span class="u">张在等</span></div></div></div>`;
}
function toolsA(r) {
  let h = `<div class="pn2">`;
  if (r.rq) h += rqStrip() + `<div class="hl"></div>`;
  h += r.it.map(k => rowA(T[k], { dot: 1 })).join('') + `</div>`;
  if (r.unit) h += `<div class="glabel">单位寄存</div><div class="pn2">${rowA(T.inv)}</div>`;
  h += `<div class="gap"></div><div class="pn2">${rowA({ n: '设置', ic: 'notice' }, { noArr: 1 })}${r.recent ? rowA({ n: '我的最近操作', ic: 'recent' }) : ''}</div>`;
  return h;
}

// ---------- 方向二：支付宝/微信「服务」宫格面板 ----------
const B_CSS = `
.B .rq{display:flex;padding:30rpx 0 28rpx}
.B .rq .c{flex:1;padding:0 36rpx}.B .rq .c+.c{border-left:1rpx solid rgba(60,66,72,.12)}
.B .rq .k{font-size:24rpx;color:#5F6368;line-height:32rpx}
.B .rq .v{font-size:60rpx;line-height:72rpx;margin-top:6rpx}.B .rq .u{font-size:24rpx;color:#5F6368;font-weight:400;margin-left:8rpx}
.B .grid{display:flex;flex-wrap:wrap;padding:12rpx 8rpx 16rpx}
.B .cell{width:33.3333%;display:flex;flex-direction:column;align-items:center;padding:24rpx 8rpx 20rpx;position:relative}
.B .cell .ico{width:84rpx;height:84rpx;border-radius:26rpx;background-color:rgba(70,76,82,.075);background-size:44rpx 44rpx;box-shadow:inset 0 2rpx 0 rgba(255,255,255,.8)}
.B .cell .ico.ai{background-color:rgba(255,255,255,.85);box-shadow:inset 0 0 0 1rpx rgba(60,66,72,.08)}
.B .cell .ico .dot{top:-4rpx;right:-4rpx}
.B .cell .nm{font-size:24rpx;line-height:32rpx;margin-top:14rpx;text-align:center;word-break:break-all}
.B .cell .sb{font-size:20rpx;line-height:26rpx;color:#5F6368;margin-top:2rpx}
.B .row{display:flex;align-items:center;min-height:100rpx;padding:0 28rpx 0 24rpx;position:relative}
.B .row+.row::before{content:'';position:absolute;left:104rpx;right:0;top:0;height:1rpx;background:rgba(60,66,72,.12)}
.B .row .ico{width:56rpx;height:56rpx;border-radius:16rpx;background-color:rgba(70,76,82,.08);background-size:34rpx 34rpx;margin-right:24rpx}
.B .row .nm{flex:1;font-size:30rpx;line-height:40rpx;padding:24rpx 0}
.B .row .ar{font-size:34rpx;color:#A3A6AA;margin-left:14rpx;line-height:1}
.B .gap{height:32rpx}
`;
function cellB(t) {
  const ic = t.ai ? `<span class="ico ai"><img src="${AI}"><span class="dot"></span></span>` : `<span class="ico" style="background-image:url(${IC[t.ic]})"></span>`;
  return `<div class="cell">${ic}<div class="nm">${t.n}</div>${t.sub ? `<div class="sb">${t.sub}</div>` : ''}</div>`;
}
function toolsB(r) {
  let h = `<div class="pn2">`;
  if (r.rq) h += rqStrip() + `<div class="hl" style="margin:0 32rpx"></div>`;
  h += `<div class="grid">${r.it.map(k => cellB(T[k])).join('')}</div></div>`;
  if (r.unit) h += `<div class="glabel">单位寄存</div><div class="pn2">${rowA(T.inv)}</div>`;
  h += `<div class="gap"></div><div class="pn2">${rowA({ n: '设置', ic: 'notice' }, { noArr: 1 })}${r.recent ? rowA({ n: '我的最近操作', ic: 'recent' }) : ''}</div>`;
  return h;
}

// ---------- 方向三：两列账格（一张面板，细线分格） ----------
const C_CSS = `
.C .tb{display:flex;flex-wrap:wrap}
.C .cl{width:50%;min-height:124rpx;display:flex;align-items:center;padding:20rpx 20rpx 20rpx 28rpx;position:relative}
.C .cl:nth-child(odd){border-right:1rpx solid rgba(60,66,72,.11)}
.C .cl.top{border-top:1rpx solid rgba(60,66,72,.11)}
.C .cl .ico{width:60rpx;height:60rpx;border-radius:18rpx;background-color:rgba(70,76,82,.075);background-size:36rpx 36rpx;margin-right:20rpx}
.C .cl .ico.ai{background-color:rgba(255,255,255,.85);box-shadow:inset 0 0 0 1rpx rgba(60,66,72,.08)}
.C .cl .ico .dot{top:-4rpx;right:-4rpx}
.C .cl .tx{flex:1;min-width:0}
.C .cl .nm{font-size:28rpx;line-height:36rpx;font-weight:500;word-break:break-all}
.C .cl .sb{font-size:22rpx;line-height:30rpx;color:#5F6368;margin-top:2rpx}
.C .cl.big{min-height:164rpx;flex-direction:column;align-items:flex-start;justify-content:center;padding:24rpx 32rpx}
.C .cl.big .k{font-size:24rpx;color:#5F6368;line-height:32rpx}
.C .cl.big .v{font-size:60rpx;line-height:72rpx;margin-top:4rpx}.C .cl.big .u{font-size:24rpx;color:#5F6368;font-weight:400;margin-left:8rpx}
.C .cl.empty{background:repeating-linear-gradient(135deg,rgba(60,66,72,0) 0 14rpx,rgba(60,66,72,.025) 14rpx 15rpx)}
.C .cl.set .nm{font-weight:400}
.C .gap{height:32rpx}
.C .cl .ar{font-size:32rpx;color:#A3A6AA;margin-left:8rpx}
`;
function clC(t, i, arr) {
  const ic = t.ai ? `<span class="ico ai"><img src="${AI}"><span class="dot"></span></span>` : `<span class="ico" style="background-image:url(${IC[t.ic]})"></span>`;
  return `<div class="cl${i >= 2 ? ' top' : ''}">${ic}<div class="tx"><div class="nm">${t.n}</div>${t.sub ? `<div class="sb">${t.sub}</div>` : ''}</div></div>`;
}
function toolsC(r) {
  let cells = [];
  if (r.rq) cells.push(`<div class="cl big"><div class="k"><span class="rdot"></span>注册申请</div><div class="v num">3<span class="u">人在等</span></div></div>`,
    `<div class="cl big"><div class="k"><span class="rdot"></span>改单申请</div><div class="v num">12<span class="u">张在等</span></div></div>`);
  r.it.forEach(k => cells.push(null));
  let h = '', idx = 0;
  const parts = [];
  if (r.rq) { parts.push(cells[0], cells[1]); idx = 2; }
  r.it.forEach(k => { parts.push(clC(T[k], parts.length)); });
  if (parts.length % 2) parts.push(`<div class="cl top empty"></div>`);
  h += `<div class="pn2"><div class="tb">${parts.join('')}</div></div>`;
  if (r.unit) h += `<div class="glabel">单位寄存</div><div class="pn2"><div class="tb">${clC(T.inv, 0).replace('class="cl"', 'class="cl" style="width:100%;border-right:0"')}</div></div>`;
  const set = `<div class="cl set"${r.recent ? '' : ' style="width:100%;border-right:0"'}><span class="ico" style="background-image:url(${IC.notice})"></span><div class="tx"><div class="nm">设置</div></div></div>`;
  const rec = r.recent ? `<div class="cl set"><span class="ico" style="background-image:url(${IC.recent})"></span><div class="tx"><div class="nm">我的最近操作</div></div><span class="ar">›</span></div>` : '';
  h += `<div class="gap"></div><div class="pn2"><div class="tb">${set}${rec}</div></div>`;
  return h;
}

// 「我的最近操作」现网没有图标，三个方向为对齐列补一枚线描时钟（交代码时一并出 data URI）
IC.recent = 'data:image/svg+xml;base64,' + Buffer.from(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='#43464A' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'><circle cx='12' cy='12' r='8.5'/><path d='M12 7.5V12l3 2'/></svg>`).toString('base64');

function page(r, tools) {
  const todo = `<div class="uc"><div class="o">山晋国贸</div><div class="nm">示例姓名</div><div class="pn">工牌卡 · 不动</div></div>
<div class="glabel"><span>我的待办</span><span class="r">3 笔 · 最长 5 天</span></div>
<div class="wrow"><div class="wc"><div class="t">待你补车牌<i>2 天</i></div><div class="d">1 笔</div></div><div class="wc"><div class="t">待你确认价格<i>5 天</i></div><div class="d">2 笔</div></div></div>
<div class="psep">其他环节待办</div>
<div class="wrow"><div class="wc dim solo"><div class="t"><span><em>示例领导</em>等领导审批</span></div><div class="d">1 笔</div></div></div>
<div class="glabel">业务工具</div>`;
  const inb = r.inbound ? `<div class="glabel"><span>最近入库</span><span class="r">查看全部 ›</span></div><div class="flow"><div class="fr"><div class="a"><span>RK-1005-03</span><span class="num">32.416 吨</span></div><div class="b"><span>螺纹钢 HRB400E Φ20 12m</span><span>10-05</span></div></div><div class="fr"><div class="a"><span>RK-1004-11</span><span class="num">28.004 吨</span></div><div class="b"><span>盘螺 HRB400E Φ8</span><span>10-04</span></div></div></div>` : '';
  return todo + tools(r) + inb;
}

function cssFor(src, W) {
  const k = W / 750;
  return src.replace(/(-?\d*\.?\d+)rpx/g, (m, n) => (+n * k).toFixed(3) + 'px').replace(/\.ph/g, '.w' + W).replace(/\.([ABC]) /g, '.w' + W + '.$1 ');
}
const ALLCSS = COMMON + A_CSS + B_CSS + C_CSS;
const DIRS = [
  { k: 'A', t: '方向一 · 一张分组列表', ref: '参照 iOS「设置」inset grouped 分组列表、微信「我」页的分组行', f: toolsA },
  { k: 'B', t: '方向二 · 一块服务宫格面板', ref: '参照 支付宝「我的」/微信「服务」页的图标宫格面板', f: toolsB },
  { k: 'C', t: '方向三 · 两列账格面板', ref: '参照 Apple 健康「摘要」两列数格 + 记账本式细线分格', f: toolsC }
];

let body = '';
DIRS.forEach(d => {
  body += `<section><h2>${d.t}</h2><p class="ref">${d.ref}（未能对实物逐项核验）</p>`;
  [375, 320].forEach(W => {
    body += `<div class="line">`;
    ROLES.forEach(r => {
      body += `<figure><figcaption>${r.n} · ${W} 宽</figcaption><div class="ph w${W} ${d.k}" data-dir="${d.k}" data-role="${r.k}" data-w="${W}">${page(r, d.f)}</div></figure>`;
    });
    body += `</div>`;
  });
  body += `</section>`;
});

const html = `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>我的页业务工具重做</title>
<style>
:root{--bg:#DCD9D4;--fg:#25272A;--mut:#5F6368}
body{margin:0;background:var(--bg);color:var(--fg);font-family:-apple-system,"PingFang SC",sans-serif;padding:28px 32px 40px}
h1{font-size:22px;margin:0 0 6px}.lead{font-size:13px;color:var(--mut);margin:0 0 8px}
h2{font-size:19px;margin:34px 0 2px}.ref{font-size:13px;color:var(--mut);margin:0 0 12px}
.line{display:flex;gap:22px;align-items:flex-start;margin-bottom:22px}
figure{margin:0}figcaption{font-size:13px;font-weight:600;margin:0 0 8px}
#chk{font-size:12px;color:var(--mut);margin-top:6px}
${cssFor(ALLCSS, 375)}
${cssFor(ALLCSS, 320)}
</style></head><body>
<h1>「我的」页 · 业务工具重做三方向（2026-10-06）</h1>
<p class="lead">每个方向：运维本人、业务经理、采购、公司领导 × 375 / 320 宽。工牌卡、待办区不动（工牌卡只画占位）。入口集合按 index.wxml 业务工具段 wx:if + index.js roleFlags 推，顺序不变。</p>
<div id="chk"></div>
${body}
<script>
// 自检：用文字 Range 量——文字外框是否越出名字框（截断/溢出）、是否压到同一块里别的元素；折几行
(function(){var bad=[],lines={},ov=[];document.querySelectorAll('.ph .row .nm,.ph .cell .nm,.ph .cl .nm').forEach(function(e){var rg=document.createRange();rg.selectNodeContents(e);var rr=rg.getBoundingClientRect(),er=e.getBoundingClientRect();
if(rr.left<er.left-0.5||rr.right>er.right+0.5||rr.bottom>er.bottom+2)bad.push(e.textContent);
var tops={};Array.prototype.forEach.call(rg.getClientRects(),function(q){tops[Math.round(q.top)]=1});var n=Object.keys(tops).length;var ph=e.closest('.ph');var key=ph.dataset.dir+'-'+ph.dataset.w;if(n>1)(lines[key]=lines[key]||[]).push(e.textContent+'×'+n);
var cell=e.closest('.row,.cell,.cl');var cr=cell.getBoundingClientRect();if(rr.right>cr.right+0.5||rr.left<cr.left-0.5)ov.push(e.textContent);});
document.getElementById('chk').textContent='自检（浏览器实量）：文字越出名字框 '+bad.length+' 处；越出所在格 '+ov.length+' 处；折成两行及以上：'+(Object.keys(lines).length?JSON.stringify(lines):'无');
document.body.setAttribute('data-h',document.documentElement.scrollHeight);document.body.setAttribute('data-w',document.documentElement.scrollWidth);})();
</script></body></html>`;
fs.writeFileSync(OUT, html);
console.log('wrote', OUT, html.length, 'icons', Object.keys(IC).join(','));
