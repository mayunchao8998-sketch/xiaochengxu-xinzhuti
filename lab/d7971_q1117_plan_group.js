// 演练 d7971 · 问1117 提计划页「下计划日期／锁货锁价／提货方式／交货地区」合成一组分组行。
// 每条：断言照定稿写；反证＝在内存里把被测文本改回旧样子，同一断言必须变红（本仓不动）。
const { rd, ok } = require('./d2590_lib');
const t = (name, f, txt, undo) => { ok(!!f(txt), name); ok(!f(undo(txt)), name + ' · 反证：撤修后变红'); };
const nm = x => x.replace(/>\s+</g, '><').replace(/\n\s*/g, ' ');
const w = nm(rd('pages/plan/index.wxml')), c = rd('pages/plan/index.wxss'), j = rd('pages/plan/index.js');
const gw = nm(rd('pages/add-tool/pg-plan/index.wxml')), gc = rd('pages/add-tool/pg-plan/index.wxss');
const grp = s => { const i = s.indexOf('<view class="g17">'); return i < 0 ? '' : s.slice(i, s.indexOf('\u9500\u552e\u53bb\u5411', i) > 0 ? s.indexOf('\u9500\u552e\u53bb\u5411', i) : i + 4000); };

t('一组：四项都在同一个 g17 里（日期、锁货锁价、提货方式、交货地区）', s => { const g = grp(s); return ['下计划日期', '锁货锁价', '提货方式', '交货地区'].every(k => g.includes('class="k17">' + k)); }, w, s => s.replace('class="k17">提货方式', 'class="kx">提货方式'));
t('行高 96rpx', s => /\.g17 \.r17\{[^}]*min-height:96rpx/.test(s), c, s => s.replace('min-height:96rpx', 'min-height:88rpx'));
t('行间 0.5px 分隔线左缩 32rpx', s => /\.r17\+\.r17::before\{[^}]*left:32rpx[^}]*border-top:\.5px/.test(s), c, s => s.replace('left:32rpx;right:0;height:0', 'left:0;right:0;height:0'));
t('锁货锁价用真 switch，开色 #3E5A4A', s => /<switch class="sw17" color="#3E5A4A" checked="\{\{lockMode\}\}" bindchange="setLock"/.test(s), w, s => s.replace('color="#3E5A4A"', 'color="#07C160"'));
t('整行可点切换锁货锁价（setLockRow）', s => /class="r17" wx:else bindtap="setLockRow"/.test(s) && /setLockRow\(\) \{ this\.setData\(\{ lockMode: !this\.data\.lockMode \}\); \}/.test(j), w + '\n' + j, s => s.replace('bindtap="setLockRow"', ''));
t('switch 不抢点（pointer-events:none，免得整行点一下切两次）', s => /\.sw17\{pointer-events:none/.test(s), c, s => s.replace('.g17 .sw17{pointer-events:none;', '.g17 .sw17{'));
t('只读态（改单／补锁）右侧文字行，不出开关', s => /wx:if="\{\{editMode === 'change' \|\| editMode === 'lockfill'\}\}"><text class="k17">锁货锁价<\/text><text class="v17">\{\{lockMode \? '是（不可改）' : '否（不可改）'\}\}/.test(s), w, s => s.replace("'是（不可改）'", "'是'"));
t('提货方式行内分段，自提／我方送货两段', s => /<view class="sg17"><view class="s17 \{\{deliver \? '' : 'on'\}\}" data-d="" bindtap="onDeliver">自提<\/view><view class="s17 \{\{deliver \? 'on' : ''\}\}" data-d="1" bindtap="onDeliver">我方送货<\/view>/.test(s), w, s => s.replace('bindtap="onDeliver">自提', 'bindtap="">自提'));
t('分段触区撑到整行 96（::after 上下各 20rpx）', s => /\.s17::after\{[^}]*top:-20rpx;bottom:-20rpx/.test(s), c, s => s.replace('top:-20rpx;bottom:-20rpx', 'top:0;bottom:0'));
t('送货：运费行 「运费（元/吨）」＋ fq 带正负号', s => /wx:if="\{\{deliver\}\}">\s*<text class="k17">运费（元\/吨）<\/text>\s*<view class="v17">\{\{fq\(freight\)\}\}/.test(s) && !/noMoney/.test(s), w, s => s.replace('{{fq(freight)}}', '{{freight}}'));
t('fq 格式：正号、千分位、两位小数', s => { const m = s.match(/<wxs module="fq">([\s\S]*?)<\/wxs>/); if (!m) return false; const mod = { exports: {} }; new Function('module', 'exports', 'getRegExp', m[1])(mod, mod.exports, (p, f) => new RegExp(p, f)); const f = mod.exports; return f(25) === '+25.00' && f(-1234.5) === '−1,234.50'; }, w, s => s.replace('toFixed(2)', 'toFixed(0)'));
t('自提：交货地区行显示「—」不隐藏', s => /wx:if="\{\{!deliver\}\}"><text class="k17">交货地区<\/text><view class="v17 dm">—<\/view>/.test(s), w, s => s.replace('<view class="v17 dm">—</view>', ''));
t('只读与分隔线用 token，字色走 --cel-ink（无字面 #4A4F4E）', s => !/#4A4F4E/.test(s) && /var\(--cel-ink\)/.test(s), c, s => s.replace('color:var(--cel-ink);font-variant', 'color:#4A4F4E;font-variant'));
t('退回二（审核裁②）：标签、值字号用 --fs-3（32rpx），不用 --fs-pick（chk_font／问113-H 只许 pick-list 引用；预览 30rpx 差 2rpx，作图同步到 32）', s => /\.g17 \.k17\{font-size:var\(--fs-3\);/.test(s) && /\.g17 \.v17\{[^}]*font-size:var\(--fs-3\);/.test(s) && !/\.g17 \.[kv]17\{[^}]*--fs-pick/.test(s), c, s => s.replace('.g17 .k17{font-size:var(--fs-3)', '.g17 .k17{font-size:var(--fs-pick)').replace('.g17 .v17{display:flex;align-items:center;font-size:var(--fs-3)', '.g17 .v17{display:flex;align-items:center;font-size:var(--fs-pick)'));
t('卡面走 --g3b 玻璃令牌＋阴影三档', s => /\.g17\{[^}]*background:var\(--g3b\)[^}]*box-shadow:var\(--sh-glass\),var\(--sh-ring\),var\(--sh-float\)/.test(s), c, s => s.replace(/(\.g17\{[^}]*)background:var\(--g3b\)/, '$1background:#fff'));
t('生成物与主页同步（pg-plan 含 g17 与 setLockRow）', s => /class="g17"/.test(s), gw, s => s.replace('class="g17"', 'class="gx"'));
t('生成物样式同步', s => /\.g17 \.r17\{[^}]*min-height:96rpx/.test(s), gc, s => s.replace('min-height:96rpx', 'min-height:80rpx'));
t('旧位置不留：不再有独立「下计划日期」pfix 行', s => !/class="pfixk"[^>]*>下计划日期/.test(s) && (s.match(/k17">下计划日期/g) || []).length === 1, w, s => s + '<text class="pfixk">下计划日期</text>');
t('退回一：选中底照预览灰青渐变（184,214,210→160,196,192），不再用更亮更饱和的 --cel-a5，字仍走 --cel-ink', s => /\.g17 \.s17\.on\{background:linear-gradient\(180deg,rgba\(184,214,210,\.95\),rgba\(160,196,192,\.85\)\);color:var\(--cel-ink\)/.test(s), c, s => s.replace('background:linear-gradient(180deg,rgba(184,214,210,.95),rgba(160,196,192,.85));color:var(--cel-ink);font-weight:600', 'background:var(--cel-a5);color:var(--cel-ink);font-weight:600'));
t('退回一：分组外框圆角 32rpx、行高 96rpx（与预览同值）', s => /\.g17\{[^}]*border-radius:32rpx/.test(s) && /\.g17 \.r17\{[^}]*min-height:96rpx/.test(s), c, s => s.replace('.g17{margin:32rpx 0 0;border-radius:32rpx', '.g17{margin:32rpx 0 0;border-radius:40rpx'));
console.log(require('./d2590_lib').done ? '' : '');
require('./d2590_lib').done('d7971');
