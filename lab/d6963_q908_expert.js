// -*- coding: utf-8 -*-
// d6963 · 问908＋979＋981 前端：专家观点块只读（无录入入口）＋外部参考胶囊两分支＋无条目整块不出＋六格标签同一行＋运维列表页／下架半屏／「我的」入口
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let n = 0; const ok = (c, m) => { n++; if (!c) { console.log('FAIL ' + m); process.exitCode = 1; throw new Error(m); } };
const E = require('../miniprogram/pages/prices/expert.js');
(async () => {
  console.log('\n【d6963】问908＋979＋981 专家观点前端');
  const gz = { id: 'a', text: 'x', source: 's', org: 'o', pubText: '11-10', url: 'https://mp.weixin.qq.com/s/abc', kind: '公众号' };
  const wb = { id: 'b', text: 'y', source: 's', org: 'o', pubText: '11-08', url: 'https://example.com/a', kind: '网页' };
  const nu = { id: 'c', text: 'z', source: 's', org: 'o', pubText: '11-07', url: '', kind: '' };
  const calls = [];
  const w = { openOfficialAccountArticle: o => calls.push(['open', o.url]), setClipboardData: o => { calls.push(['clip', o.data]); o.success(); }, hideToast: o => { calls.push(['hide']); o.complete(); }, showToast: o => calls.push(['toast', o.title]) };
  const vg = E.viewOf(gz), vw = E.viewOf(wb), vn = E.viewOf(nu);
  ok(vg.gz && !vg.web && vw.web && !vw.gz && !vn.gz && !vn.web, 'viewOf 三分支标记');
  ok(E.tapRef(vg, w) === 'open' && calls[0][0] === 'open' && calls[0][1] === gz.url, '公众号：直接打开原文');
  calls.length = 0;
  ok(E.tapRef(vw, w) === 'copy' && calls[0][1] === wb.url && calls.some(c => c[0] === 'toast' && c[1] === '链接已复制'), '网页：复制链接并提示「链接已复制」');
  calls.length = 0;
  ok(E.tapRef(vn, w) === '' && calls.length === 0, '无链接：不响应');
  ok(E.MIN_LIB === '3.4.8', '最低基础库钉在 3.4.8（问1159：官方文档 wx.openOfficialAccountArticle 自 3.4.8 起支持；旧值 2.19.2）');
  ok(!E.save && !E.del && !E.today, '前端没有录入／删除（问981：运维只看、只下架）');
  // 看板块：无条目整块不出、无录入入口
  const wx = rd('miniprogram/pages/prices/index.wxml'), js = rd('miniprogram/pages/prices/index.js'), css = rd('miniprogram/pages/prices/index.wxss'), band = rd('miniprogram/pages/prices/band.js');
  // [问1139-03 旧正则，仅留注释] /class="ex-gp"[^>]*wx:if="\{\{ex\.length( && !mb)?\}\}"|wx:if="\{\{ex\.length( && !mb)?\}\}"[^>]*class="ex-gp"/（问1139-02 把整块 wx:if 改成 ex.length && (!mb || mb.noBrief) 后旧正则不认）
  const EXGP = /class="ex-gp"[^>]*wx:if="\{\{ex\.length && \(!mb \|\| mb\.noBrief\)\}\}"|wx:if="\{\{ex\.length && \(!mb \|\| mb\.noBrief\)\}\}"[^>]*class="ex-gp"/;
  ok(EXGP.test(wx), '无条目整块不出（wx:if ex.length && (!mb || mb.noBrief)，问1139-02 新写法）');
  ok(!EXGP.test(wx.replace(' wx:if="{{ex.length && (!mb || mb.noBrief)}}"', '')) && !EXGP.test(wx.replace('ex.length && ', '')), '反证：撤掉整块 wx:if 或 ex.length 条件即红（问1139-03）');
  ok(!/exForm|goEx|exSave|exDel|专家观点录入/.test(wx + js), '看板页没有专家观点录入入口');
  ok(/ex-pl/.test(wx) && /ex-cp/.test(wx) && /ex-tg/.test(wx), '胶囊：复制图标／无链接旧样都在（问1159：公众号卡去掉「外部参考 ›」钮，整卡直达）');
  ok(/\.ex-lk\s*\{[^}]*height:\s*88rpx/.test(css) || /ex-lk[^{]*\{[^}]*88rpx/.test(css), '胶囊所在行热区 ≥88rpx');
  ok(/56rpx/.test(css), '胶囊高 56rpx');
  ok(/\.bd-k1\s*\{[^}]*white-space:\s*nowrap/.test(css), '数格标签单行不折');
  ['近5期平均变动', '预计变动', '把握', '近20期区间命中', '方向命中', '同向期数'].forEach(k => ok(band.indexOf("cell('" + k + "'") >= 0, '六格含 ' + k));
  ok(band.indexOf("'（元/吨）'") >= 0 && /往后5期/.test(band), '单位贴标签、往后5期');
  // 运维列表页与下架半屏（定稿图 F／G）
  const pj = rd('miniprogram/pages/opsfix/expert.js'), pw = rd('miniprogram/pages/opsfix/expert.wxml'), pc = rd('miniprogram/pages/opsfix/expert.wxss');
  ok(/guardPage\(\['admin'\]\)/.test(pj), '只许运维进页');
  ok(/expertAdminList/.test(pj) && /expertOff/.test(pj) && !/expertSave|expertDel/.test(pj), '只读列表接口＋下架接口，无新增编辑');
  ok(/在架/.test(pw) && /已过期/.test(pw) && /还剩 \{\{item\.left\}\} 天/.test(pw), '分在架、已过期两组，行内还剩 N 天');
  ok((pw.match(/bindtap="openOff"/g) || []).length === 1 && /下架/.test(pw), '行尾只有「下架」一个动作（只在在架组）');
  ok(/class="b sub"[^>]*>取消</.test(pw) && />下架<\/view><\/view>\s*<\/view>\s*<\/view>/.test(pw), '半屏按钮：取消、下架');
  ok(!/rgba\(\s*\d+,\s*\d+,\s*\d+,[^)]*\)[^;]*;\s*[^}]*\.sh\b/.test(pc) && /\.sh\{[^}]*backdrop-filter/.test(pc), '半屏用现网中性玻璃（不加底色）');
  ok(/dn\{[^}]*min-width:88rpx;\s*height:88rpx/.test(pc), '下架热区 ≥88rpx');
  ok(JSON.parse(rd('miniprogram/app.json')).subpackages.some(s => (s.pages || []).indexOf('expert') >= 0 && /opsfix/.test(s.root)), 'app.json 分包 opsfix 含 expert');
  ok(/data-p="\{\{item\.p\}\}"/.test(rd('miniprogram/pages/mine/index.wxml')) && /p: 'expert'/.test(rd('miniprogram/pages/mine/index.js')) && /\['health', 'usage', 'plancols', 'expert'\]/.test(rd('miniprogram/pages/mine/index.js')), '「我的」运维组入口＋仅运维能进');
  // 不进 AI、不占额度、写闸登记
  const aiSrc = rd('cloudfunctions/ai/index.js');
  const hit = fs.readdirSync(path.join(ROOT, 'cloudfunctions/ai')).filter(f => /\.js$/.test(f) && !/^(index|writegate|expert|opsbeat)\.js$/.test(f) && /expert|market_expert/.test(rd('cloudfunctions/ai/' + f)));
  // 问1305-144：opsbeat.js 是定时任务心跳登记（问1301-04 JOBS 补 expertIngest 一行），不是问答／工具／取数；只许它出现这一个任务名，多一处就红
  ok((rd('cloudfunctions/ai/opsbeat.js').match(/expert\w*/g) || []).every(w => w === 'expertIngest'), 'opsbeat.js 里的 expert 只有心跳任务名 expertIngest');
  ok(hit.length === 0, '专家观点不进 AI 问答／工具／取数：' + hit.join(','));
  ok(/NO_QUOTA[\s\S]{0,400}expertList/.test(aiSrc), '不占 AI 额度');
  ['ai', 'api', 'export', 'settle', 'aitrade/runtime'].forEach(c => ok(/expertOff: 'safe'/.test(rd('cloudfunctions/' + c + '/writegate.js')) && /expertList: 'read'/.test(rd('cloudfunctions/' + c + '/writegate.js')), c + ' writegate 登记'));
  // 问983：下架半屏关闭钮是裸「×」（无底无环），热区仍 88×88rpx（取自全局 .sxb）
  {
    const wx = rd('miniprogram/pages/opsfix/expert.wxss'), app = rd('miniprogram/app.wxss');
    const bare = w => /\.sh \.sxb\.sxb\{[^}]*background:\s*none[^}]*box-shadow:\s*none[^}]*right:\s*8rpx[^}]*--v2i3:\s*#6B6E72/.test(w) && /\.sh \.sxb \.zx\{[^}]*color:\s*var\(--v2i3\)/.test(w);
    ok(bare(wx), '问983：下架半屏关闭钮不是裸「×」');
    ok(!bare(wx.replace('background:none;', '')) && !bare(wx.replace('box-shadow:none;', '')) && !bare(wx.replace('right:8rpx;', '')) && !bare(wx.replace('--v2i3:#6B6E72;', '--v2i3:#2A251C;')), '问983 反证：撤掉去底或去环要变红');
    ok(/\.sxb,\.sheet-x\{[^}]*width:88rpx;\s*height:88rpx/.test(app), '问983：关闭钮热区 ≥88rpx');
  }
  console.log('通过 ' + n + ' 项');
})().catch(e => { console.log(e.message); process.exit(1); });
