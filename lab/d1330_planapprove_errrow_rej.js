// d1330 · P001 领导审批页（Pd 路 10-10）：定稿 01 第 6 帧读取失败 = 淡红行（左圆点「没加载出来」＋右「重试」）；
// 驳回次动作字 --out；毛利行在 .v2 下走 token（--v2-in / 亏损 --v2-out，不再落回全局 --red）
// 跑法：node lab/d1330_planapprove_errrow_rej.js（PD_ROOT=其他树 可对照原版）
const fs = require('fs'); const path = require('path');
const ROOT = process.env.PD_ROOT || path.resolve(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, 'miniprogram', f), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✗ ') + m); if (!c) bad++; };
const W = R('components/pg-approve/index.wxml'), S = R('components/pg-approve/index.wxss');
const err = (W.match(/<view class="card[^"]*" wx:if="\{\{!loading && error\}\}" bindtap="retry">[\s\S]*?<\/view>\s*<\/view>/) || [''])[0];
ok(/perrdot/.test(err) && />没加载出来</.test(err) && />重试</.test(err), '读取失败行：圆点＋「没加载出来」＋「重试」，整行 bindtap="retry"');
ok(!/点此重试/.test(W), '不再用「没加载出来，点此重试」一句居中灰字');
ok(/\.v2 \.card\.perrcard\{[^}]*176,88,74/.test(S) && /\.lite \.card\.perrcard\{[^}]*#F0D6CF/.test(S), '读取失败行淡红着色；.lite 底 #F0D6CF（规格 01 §5）');
ok(/\.v2 \.pbtn\.rej\{[^}]*--v2-out/.test(S), '驳回字 --out（规格 01 §2）');
// 2026-10-25 审核合 q112land：问113-L03 定稿把毛利行改成三格数格（.gk-c），旧 .c1g-row 已无元素、样式按 d720 删掉；钉点挪到新数格：亏损两格都绑 neg，且 .gk-c.neg .gk-n 着红，旧行不许回来
ok(!/c1g-row/.test(W) && (W.match(/class="gk-c \{\{p\.pl\.neg \? 'neg' : ''\}\}"/g) || []).length >= 2 && /\.gk-c\.neg \.gk-n\{[^}]*color:var\(--red\)/.test(S), '毛利数格亏损着红（问113-L03 新结构），旧毛利行不回来');
ok(/class="[^"]*\bpbtn rej [^"]*"[^>]*data-act="reject" catchtap="openFullDoc"/.test(W) && /data-act="approve" catchtap="openFullDoc"/.test(W), '卡上驳回/批准仍只进详情，不直接提交（业务不动）');
console.log(bad ? `❌ d1330 ${bad} 项不过` : '✅ d1330 全过'); process.exit(bad ? 1 : 0);
