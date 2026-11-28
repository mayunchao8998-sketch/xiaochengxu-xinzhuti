// d7988 · 问1159 价格页公众号条目直达原文（预览 /Volumes/尿袋/渲染/问1159/合成，用户 11-17「预览通过」）
// 热点／政策：mp.weixin.qq.com 条目整条可点、行尾「›」、去该条「复制链接」；其余站点照旧复制。专家观点：公众号卡整卡可点、去「外部参考 ›」钮、日期后「›」。
// 基础库不够（canIUse 假）或接口 fail → 回退复制链接。反证＝内存里改回旧样子，同一断言必须变红。
const { rd, ok, done } = require('./d2590_lib');
const nm = x => x.replace(/>\s+</g, '><').replace(/\n\s*/g, ' ');
const t = (name, f, txt, undo) => { ok(!!f(txt), name); ok(!f(undo(txt)), name + ' · 反证：撤修后变红'); };
const w = nm(rd('pages/prices/index.wxml')), c = rd('pages/prices/index.wxss'), js = rd('pages/prices/index.js');
const MB = require('../miniprogram/utils/marketbrief.js'), E = require('../miniprogram/pages/prices/expert.js');
// 数据：只认 https://mp.weixin.qq.com/
const v = MB.newsView([{ title: 'a', url: 'https://mp.weixin.qq.com/s/abc' }, { title: 'b', url: 'https://example.com/x' }, { title: 'c' }]);
ok(v[0].oa === true && v[1].oa === false && v[2].oa === false, '新闻行 oa：只有 https://mp.weixin.qq.com/ 开头才是公众号');
ok(MB.newsView([{ title: 'd', url: 'http://mp.weixin.qq.com/s/x' }, { title: 'e', url: 'https://mp.weixin.qq.com.evil.com/s/x' }]).every(r => !r.oa), '反证：http 或仿冒域名不算公众号');
// 行为
const mk = o => { const calls = []; const wx = Object.assign({ setClipboardData: x => { calls.push(['clip', x.data]); x.success && x.success(); }, showToast: x => calls.push(['toast', x.title]) }, o(calls)); return { calls, wx }; };
let r = mk(cs => ({ canIUse: () => true, openOfficialAccountArticle: x => cs.push(['open', x.url]) }));
ok(E.openOa('https://mp.weixin.qq.com/s/1', r.wx) === 'open' && r.calls[0][0] === 'open' && !r.calls.some(c => c[0] === 'clip'), '公众号条目：点击直接 openOfficialAccountArticle，不复制');
r = mk(cs => ({ canIUse: () => false, openOfficialAccountArticle: x => cs.push(['open', x.url]) }));
ok(E.openOa('https://mp.weixin.qq.com/s/1', r.wx) === 'copy' && r.calls[0][0] === 'clip' && !r.calls.some(c => c[0] === 'open'), '低版本（canIUse 假）：回退复制链接');
r = mk(cs => ({ openOfficialAccountArticle: undefined }));
ok(E.openOa('https://mp.weixin.qq.com/s/1', r.wx) === 'copy' && r.calls[0][0] === 'clip', '低版本（无该接口）：回退复制链接');
r = mk(cs => ({ canIUse: () => true, openOfficialAccountArticle: x => { cs.push(['open', x.url]); x.fail && x.fail({}); } }));
E.openOa('https://mp.weixin.qq.com/s/1', r.wx);
ok(r.calls[0][0] === 'open' && r.calls.some(c => c[0] === 'clip'), '接口 fail：回退复制链接');
r = mk(cs => ({ canIUse: () => true, openOfficialAccountArticle: x => cs.push(['open', x.url]) }));
ok(E.tapRef({ kind: '网页', url: 'https://example.com/a' }, r.wx) === 'copy' && r.calls[0][0] === 'clip', '非公众号（网页卡）：仍复制链接');
ok(E.tapRef({ kind: '公众号', url: 'https://mp.weixin.qq.com/s/9' }, r.wx) === 'open', '专家公众号卡：直达');
// 页面结构
t('热点／政策公众号条目：整条绑 mbNc（问1253-02：点开大卡片，不再直开原文），oa 才挂 nw-go／nw-mr、行尾 nw-ch「›」', s => (s.match(/nw-it\{\{item\.oa \? ' nw-go' : ''\}\}" wx:for="\{\{mb\.(hot|pol)\}\}" wx:key="k" data-c="(?:hot|pol)" data-i="\{\{index\}\}" bindtap="mbNc"/g) || []).length === 2 && (s.match(/<view class="nw-jp" wx:if="\{\{item\.oa\}\}"><view class="nw-ch">/g) || []).length === 2, w, s => s.replace('bindtap="mbNc"', 'bindtap="x"'));
t('公众号条目去掉「复制链接」，其他站点保留（nw-cp 只在 !oa）', s => (s.match(/class="nw-cp" wx:if="\{\{item\.url && !item\.oa\}\}"/g) || []).length === 2, w, s => s.replace('item.url && !item.oa', 'item.url'));
t('mbOpen 已删除（问1253-02：条目点开大卡片，不再直开原文；wxml 与 js 都不得再出现）', s => !/mbOpen/.test(s), js, s => s + '\n  mbOpen(e) {},');
ok(!/mbOpen/.test(w), 'wxml 不再绑 mbOpen');
// 问1159-01／03（11-17 落地核退回）：› 颜色由板块主色 var(--nw-c) 改深灰 var(--nw-dg)，字形 20rpx／6rpx 描边；旧断言 color:var(--nw-c) 留此注释
// 旧断言（问1159-03 一次）：字形 20rpx／6rpx 描边（比预览粗，问1159-03 二次退回收为 4rpx＋右距 12rpx）：/\.nw-ch\{width:20rpx;height:20rpx;border-right:6rpx solid currentColor;border-top:6rpx solid currentColor;/
// 旧断言（问1159-03 二次）：字形 20rpx／4rpx 描边＋右距 12rpx：/\.nw-ch\{width:20rpx;height:20rpx;margin-right:12rpx;border-right:4rpx solid currentColor;border-top:4rpx solid currentColor;/
// 问1159-03 三次（作图 11-20 对照，代码 11-20 落地）：› 改遮罩 SVG（320 档线宽随宽度等比）；data URI 里 < > 必须转义成 %3C %3E（裸尖括号在 wxss 里会被截断）；反证：裸 < 或 border 描边回退都必须变红
const nwch = s => (s.match(/\.nw-ch\{[^}]*\}/) || [''])[0];
t('「›」热区 ≥88rpx、颜色深灰 --nw-dg、字形遮罩 SVG 32rpx（stroke 1.8、viewBox 16、路径 M5.5 2.5L11 8l-5.5 5.5）、URI 内 < > 已转义', s => /\.nw-jp\{width:88rpx;height:88rpx;[^}]*color:var\(--nw-dg\)/.test(s) && /\.nw-ch\{width:32rpx;height:32rpx;background:currentColor;-webkit-mask:url\("data:image\/svg\+xml;utf8,%3Csvg /.test(s) && /stroke-width='1\.8'/.test(nwch(s)) && /d='M5\.5 2\.5L11 8l-5\.5 5\.5'/.test(nwch(s)) && !/[<>]/.test(nwch(s).replace(/\}$/, '').replace(/\/\*.*$/, '')) && !/border-(right|top)/.test(nwch(s)) && /\.nw-mr\{[^}]*min-height:88rpx/.test(s), c, s => s.replace(/%3C/g, '<'));
t('「›」不得回退成 border 描边（反证：换回旧 border 写法变红）', s => !/\.nw-ch\{[^}]*border-(right|top):/.test(s), c, s => s.replace(/\.nw-ch\{/, '.nw-ch{border-right:4rpx solid currentColor;'));
t('专家观点：公众号卡整卡 tapCard、去「外部参考 ›」钮（钮只给网页），日期后青瓷「›」', s => /class="ex-c\{\{item\.gz \? ' ex-go' : ''\}\}"[^>]*bindtap="tapCard"/.test(s) && /wx:if="\{\{item\.url && !item\.gz\}\}"/.test(s) && /class="ex-ar2"><view class="nw-ch">/.test(s) && /wx:elif="\{\{!item\.url\}\}"/.test(s), w, s => s.replace('item.url && !item.gz', 'item.url'));
t('tapCard 只认公众号卡', s => /tapCard\(e\) \{[^}]*it\.gz\) EXP\.tapRef\(it\)/.test(s), js, s => s.replace('it && it.gz', 'it'));
t('专家公众号卡行高 88rpx 保热区、「›」青瓷（--cel-11）、横滑卡等高（ex-row 弹性行）', s => /\.ex-go \.ex-m\{min-height:88rpx/.test(s) && /\.ex-ar2\{[^}]*height:88rpx[^}]*color:var\(--cel-11\)/.test(s) && /\.ex-row\{display:flex;/.test(s), c, s => s.replace('.ex-go .ex-m{min-height:88rpx', '.ex-go .ex-m{min-height:0'));
ok(/p-hot\{background:linear-gradient\(160deg,rgba\(236,98,70,/.test(c) && /p-pol\{background:linear-gradient\(160deg,rgba\(86,112,224,/.test(c), '问1138 三块染色玻璃配色未动');
ok(!/说明|提示：/.test(w.slice(w.indexOf('p-hot'), w.indexOf('价格走势预判'))), '热点／政策块无说明文字');
done('d7988');
