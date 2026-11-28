// 2026-10-15 C04 改：欢迎态由「三行推荐卡＋绿点」改成「一句问候＋建议胶囊」（设计 C04，用户通过）；本演练随之改钉新结构，放大镜图形仍不许有。
// d1635 · E13c 条5（aiask 欢迎态）：推荐问题行首＝定稿里的一粒小绿点（原为蓝底放大镜）；标题与三条问题在
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const d = JSON.parse(fs.readFileSync(path.join(__dirname, 'render_out/ai_t/_data/p23n_aiask_welcome.json'), 'utf8'));
// 2026-11-07 问700 旧演练重钉：欢迎态由「问候＋三个建议胶囊」改为「Hi 问候＋我是〈山晋国贸〉智能体＋三入口＋试着问问三条」（问700／问705／问682 通过稿）；强度不降：三入口恰三个、试着问问恰三条，且不许有 .chip／.sug
const C3 = (d.data.welcome || []).slice(0, 3).map(x => ({ label: x.label, ask: x.ask, key: x.label }));
// 问1184-03 B 组重钉（页面已在问AI冻结前改成：hero 形象＋问候行＋「我是山晋国贸智能体」＋试着问问滚动三条 tkList；w7 三入口／w7caps 结构已不存在）；强度不降：问候与归属句、试着问问标题、恰三条胶囊都要有，且不许有 .sug／放大镜，源码三处结构各配一条反证
const h = pageHtml(d.page, Object.assign({}, d.data, { msgs: [], hello: 'Hi，上午好', chips: C3, tkList: C3, tkI: 0, tkAnim: false }));
const cnt = (s, re) => (s.match(re) || []).length;
ok(/Hi，上午好/.test(h) && /我是/.test(h) && /山晋国贸/.test(h) && /智能体/.test(h) && /试着问问/.test(h) && cnt(h, /class="chip"/g) === 3 && !/class="sug"/.test(h), '欢迎态：Hi 问候＋「我是山晋国贸智能体」＋试着问问恰三条（问700 后的现稿），不再是三行推荐卡、没有 .sug');
{ const wsrc = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.wxml'), 'utf8');
  const f = s => /<view class="welcome" wx:if="\{\{!msgs\.length\}\}"/.test(s) && /wx:for="\{\{tkList\}\}"/.test(s) && /<text class="cht">试着问问<\/text>/.test(s) && /我是<text class="gbr">山晋国贸<\/text>智能体/.test(s) && !/class="sug"/.test(s);
  ok(f(wsrc), '源码：欢迎块 .welcome、问候下「我是山晋国贸智能体」彩字 gbr、试着问问标题、胶囊绑 tkList，无 .sug');
  ok(!f(wsrc.replace('<view class="chips tk"', '<view class="sug"></view><view class="chips tk"')), '反证：加回一个 .sug 必红');
  ok(!f(wsrc.replace('wx:for="{{tkList}}"', 'wx:for="{{chips}}"')), '反证：试着问问不再绑 tkList 必红');
  ok(!f(wsrc.replace('<text class="gbr"', '<text class="gxx"')), '反证：去掉「山晋国贸」彩字类必红'); }
ok(!/class="sicl"/.test(h), '没有放大镜图形');
const css = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.wxss'), 'utf8');
ok(!/\.sicl/.test(css) && !/\.sic\{[^}]*#(E6EEFF|3E6FD8)/.test(css), '.sicl 放大镜样式已无、.sic 没有回到蓝底');
console.log(bad ? '❌ d1635 失败 ' + bad + ' 项' : '✅ d1635 全部通过'); process.exit(bad ? 1 : 0);
