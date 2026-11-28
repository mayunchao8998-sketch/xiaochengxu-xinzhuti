// d1955 · 2026-10-16 J04/J06 问 AI 页面接线（静态核对页面源码，同 d1905）
//   1 回答消息带 cands（最多 3 个、转字符串）和 lim
//   2 候选胶囊点了走 tapOpt（再问一次，权限照常），局限一行在「查了：」之上、最后一块
//   3 样式用预览的值：胶囊 999rpx 圆角、渐变 .88→.6、内高光；局限 23rpx、#7B7F85；.lite 降级帧都有
//   4 J02 的两个工具中文名登进 TOOL_NAME／TOOL_ZH；没有新增说明性灰字（除 lmt 本身）
// 撤修反证：去掉 cands 下发、改点击处理、去掉 .lite
const fs = require('fs'), path = require('path');
const K = require('./d1900_common');
const { ok } = K;
const rd = (d, f) => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', d, f), 'utf8');
// 2026-10-29 问168（用户看过三张预览说「开工」，168-1/2/3 定稿）：候选胶囊 .cand／.cand.on 与点击 tapCand 由 pick-list 组件取代——候选（cands／mcands）并进 PK.local 的选项，
// 点选项走 tapPick（send 类仍是再问一次，权限照常）；选项行是无底无线的行（.pk-r，88rpx 热区，序号 --fs-2、正文 --fs-3，首项推荐青瓷加粗），不再是胶囊，故 3a 改钉行样式，
// 3c 改钉「行里没有任何毛玻璃／阴影／动画／底色，.lite 无物可降」（若将来加了，必须同时补 .lite，此条即红）。局限 .lmt 的灰改走 --ink3 令牌（#5F6368，比旧 #7B7F85 更深，问113 令牌化）。
function suite(tag, js, wx, css, st, pkw, pks, pkj) {
  ok('1', /pk: PK\.dedupLead\(PK\.ofServer\(d\.pick\) \|\| PK\.local\(\{ cands: \(Array\.isArray\(d\.cands\) \? d\.cands : \[\]\)\.concat\(Array\.isArray\(d\.mcands\) \? d\.mcands : \[\]\)\.slice\(0, 3\)\.map\(String\)/.test(js) && /\(parts\.cands \|\| \[\]\)\.forEach\(\(c, i\) => add\(c, \{ send: c/.test(pkj) && /lim: typeof d\.lim === 'string' \? d\.lim : ''/.test(js), tag + '1 消息带 cands（最多 3 个、转字符串，进 pick 选项）、lim');
  const nPk = (wx.match(/<pick-list /g) || []).length, nBind = (wx.match(/<pick-list [^>]*bindpick="tapPick"/g) || []).length;
  ok('2', nPk >= 2 && nPk === nBind && /class="pk-r /.test(pkw) && /triggerEvent\('pick'/.test(L_pkjs()) && /tapPick\(e\)[\s\S]{0,1800}this\.run\(m\.pk\.pid \? \{ question: q, pick: \{ pid: m\.pk\.pid, oid \} \} : \{ question: q \}, m\.pk\.pid && m\.pk\.kind === 'ask' \? null : q\)/.test(js) && !/class="cand /.test(wx) && wx.indexOf('class="lmt fin"') > 0 && wx.indexOf('class="lmt fin"') < wx.indexOf('afoot'), tag + '2 选项点了再问（pick-list → tapPick → run）；局限在查了之上');
  const pr = (pks.replace(/\n/g, '').match(/\.pk-r\s*\{[^}]*\}/) || [''])[0], pt = (pks.replace(/\n/g, '').match(/\.pk-t\s*\{[^}]*\}/) || [''])[0], pc = (pks.replace(/\n/g, '').match(/\.pk-r\.rec \.pk-t\s*\{[^}]*\}/) || [''])[0];
  ok('3a', /min-height:\s*88rpx/.test(pr) && /font-size:\s*var\(--fs-pick\)/.test(pt) && /color:\s*var\(--kink\)/.test(pc) && /font-weight:\s*600/.test(pc) && !/border-radius|999rpx/.test(pks.split('/* 问1191 提问卡')[0]), tag + '3a 选项行照问168 定稿：88rpx 热区、正文 --fs-3、首项推荐青瓷加粗、不是胶囊');
  ok('3b', /\.lmt\{[^}]*font-size:24rpx[^}]*color:var\(--ink3\)/.test(css), tag + '3b 局限样式照预览');
  ok('3c', !/backdrop-filter|box-shadow|animation|transition|background|border(?!-box)/.test(pks.split('/* 问1191 提问卡')[0]), tag + '3c .lite 降级帧：选项行无毛玻璃／阴影／动画／底色，无物可降');
  ok('4', /getCustOverview: '客户全貌'/.test(js) && /getPlanProgress: '计划进度'/.test(js) && /getCustOverview: '客户全貌'/.test(st) && /getPlanProgress: '计划进度'/.test(st), tag + '4 工具中文名');
}
const L_pkjs = () => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask', 'components', 'pick-list', 'index.js'), 'utf8');
(() => {
  console.log('\n【d1955】J04/J06 页面接线');
  const js = rd('aiask', 'index.js'), wx = rd('aiask', 'index.wxml'), css = rd('aiask', 'index.wxss'), st = rd('aistats', 'index.js');
  const comp = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask', 'components', 'pick-list', f), 'utf8');
  const pkw = comp('index.wxml'), pks = comp('index.wxss'), pkj = rd('aiask', 'pk.js');
  suite('', js, wx, css, st, pkw, pks, pkj);
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const R = async (name, f) => { const b0 = K.badN(), log = console.log, L = []; console.log = x => L.push(x); try { f(); } catch (e) { L.push('❌ ' + e.message); } console.log = log; const red = L.filter(l => /❌/.test(l)); K.resetBad(b0); ok('r', red.length > 0, '反证 ' + name + '：红了 ' + red.length + ' 条'); };
  R('不下发 cands', () => suite('', js.replace('cands: (Array.isArray(d.cands)', 'cands0: (Array.isArray(d.cands)'), wx, css, st, pkw, pks, pkj));
  R('选项不绑点击', () => suite('', js, wx.replace('bindpick="tapPick"', ''), css, st, pkw, pks, pkj));
  R('选项行加毛玻璃却没补 .lite', () => suite('', js, wx, css, st, pkw, pks.replace('.pk-r {', '.pk-r { backdrop-filter: blur(8px);'), pkj));
  R('选项热区缩小', () => suite('', js, wx, css, st, pkw, pks.replace('min-height: 88rpx; box-sizing', 'min-height: 40rpx; box-sizing'), pkj));
  K.done('d1955');
})();
