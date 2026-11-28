// -*- coding: utf-8 -*-
// d3475 · 2026-10-24 m1024-l6 问088 补 L386：回退到这一轮：菜单标「同一轮」；追问胶囊发的问话不是检查点，只留复制
// 末行「共 N 项，通过 M，失败 K」。每组都带撤修反证：把落地代码改回去（字符串替换后重载），对应判据必须变红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram', 'pages', 'aiask'), CF = path.join(ROOT, 'cloudfunctions', 'ai');
const rd = p => fs.readFileSync(p, 'utf8');
const load = (src, req) => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, req || require); return m.exports; };


const X = load(rd(path.join(MP, 'hist', 'sess', 'x1024_l6.js')));
const turns = [{ q: '一' }, { q: '一的追问', fu: true }, { q: '一的再追问', fu: true }, { q: '二' }, { q: '二的追问', fu: true }];
ok(X.roundStart(turns, 2) === 0 && X.roundStart(turns, 1) === 0 && X.roundStart(turns, 0) === 0, '1 追问回到所在一轮的开头');
ok(X.roundStart(turns, 4) === 3 && X.roundStart(turns, 3) === 3, '2 第二轮同理');
ok(X.roundEnd(turns, 0) === 2 && X.roundEnd(turns, 3) === 4, '3 一轮的末尾算到下一个非追问之前');
ok(X.isCheckpoint(turns, 0, 'q') === true && X.isCheckpoint(turns, 3, 'q') === true, '4 一轮开头的问话是检查点');
ok(X.isCheckpoint(turns, 1, 'q') === false && X.isCheckpoint(turns, 4, 'q') === false, '5 追问发的问话不是检查点');
ok(X.isCheckpoint(turns, 1, 'a') === true, '6 追问那一轮的回答仍可回到这一轮开头');
ok(X.roundStart([], 0) === 0 && X.roundEnd([], 0) === 0 && X.roundStart(null, 3) === 0, '7 空数据不越界');
const wxml = rd(path.join(MP, 'hist', 'sess', 'index.wxml'));
ok(/回退到这一轮/.test(wxml) && /恢复到这一轮开头/.test(wxml) && />同一轮</.test(wxml), '8 菜单标题「回退到这一轮」、项「恢复到这一轮开头」带「同一轮」');
ok(/这条不是一轮的开头/.test(wxml) && /menuCopyDo/.test(wxml) && /wx:if="{{menuCopy}}"/.test(wxml), '9 非检查点显示「这条不是一轮的开头」，只留复制');
const hx = rd(path.join(CF, 'histx.js'));
ok(/followOf/.test(hx) && /fu:/.test(hx), '10 服务端 histOpen 给每个回合标 fu');
const H = load(hx, m => m.charAt(0) === '.' ? require(path.join(CF, m)) : require(m));
ok(typeof H.followOf === 'function' || /followOf\(/.test(hx), '11 followOf 存在');
// 撤修反证
const bad = load(rd(path.join(MP, 'hist', 'sess', 'x1024_l6.js')).rg("return !(part === 'q' && isFu(t));", 'return true;'));
ok(bad.isCheckpoint(turns, 1, 'q') === true, '12 撤修反证：追问也当检查点时，第 5 项会变红');
const bad2 = load(rd(path.join(MP, 'hist', 'sess', 'x1024_l6.js')).rg('while (j > 0 && isFu(ts[j])) j--;', ''));
ok(bad2.roundStart(turns, 2) === 2, '13 撤修反证：不回溯到一轮开头时，第 1 项会变红');
// ---- 审核退回补：L386-1 整轮青瓷竖线（定稿 border-left:3px solid rgba(66,146,150,.65) → 6rpx；.lite 实色线）----
const D = require('./_d326x');
const sw = rd(path.join(MP, 'hist', 'sess', 'index.wxss'));
const RL = "{{menu && !menuCopy && item.i >= rl0 && item.i <= rl1 ? 'rl' : ''}}";
ok(wxml.split(RL).length === 3, '14 问句和回答两种条目都按「整轮范围」挂竖线类 rl');
// 问113-D（用户令：问114「预览全部通过」，十条规矩 10「不做左色条」）：定稿的 6rpx 青瓷左竖线改为左侧 16rpx 青瓷圆点；颜色仍是青瓷 rgba(66,146,150,.85)（只更实不更淡），.lite 降级仍是实色 #429296，宿主 relative 定位、圆形（999rpx）
ok(/\.um\.rl, \.ab\.rl\{ position:relative; \}/.test(sw) && /\.um\.rl::before, \.ab\.rl::before\{[^}]*content:''[^}]*width:16rpx; height:16rpx; border-radius:999rpx; background:rgba\(66,146,150,\.85\);/.test(sw) && !/\.(um|ab)\.rl\{[^}]*border-left/.test(sw), '15 整轮标记：左侧 16rpx 青瓷圆点 rgba(66,146,150,.85)，不再是左色条');
ok(/\.lite \.um\.rl::before, \.lite \.ab\.rl::before\{ background:#[0-9A-Fa-f]{6}; \}/.test(sw), '16 .lite 降级也有圆点，且是实色');
const tt = [{ q: '一', text: 'A' }, { q: '一追', text: 'B', fu: true }, { q: '一再追', text: 'C', fu: true }, { q: '二', text: 'D' }, { q: '二追', text: 'E', fu: true }];
const open = () => ({ ok: true, data: { turns: tt, packs: [], base: 0, from: null } });
const flagged = pg => pg.data.items.filter(it => pg.data.menu && !pg.data.menuCopy && it.i >= pg.data.rl0 && it.i <= pg.data.rl1).map(it => it.id).sort().join();
(async () => {
  const { pg } = D.loadSess({ role: 'boss', ask: (a) => a === 'histOpen' ? open() : { ok: false } });
  pg.onLoad({ sid: 'sidL386rl0001' }); await D.tick();
  pg.hold({ currentTarget: { dataset: { id: 'a1', i: 1, part: 'a' } } });
  ok(flagged(pg) === 'a0,a1,a2,q0,q1,q2', '17 长按第一轮中间的回答：第一轮每条（问句、回答共 6 条）都带竖线类');
  ok(pg.data.items.filter(it => it.i >= 3).every(it => !(pg.data.menu && it.i >= pg.data.rl0 && it.i <= pg.data.rl1)), '18 别的轮（第二轮）没有竖线类');
  pg.menuClose();
  ok(flagged(pg) === '', '19 关掉菜单竖线撤掉');
  pg.hold({ currentTarget: { dataset: { id: 'q3', i: 3, part: 'q' } } });
  ok(flagged(pg) === 'a3,a4,q3,q4', '20 长按第二轮的开头：只有第二轮四条带竖线类');
  pg.menuClose();
  pg.hold({ currentTarget: { dataset: { id: 'q1', i: 1, part: 'q' } } });
  ok(pg.data.menuCopy === true && flagged(pg) === '', '21 反例：长按追问发的问句只留复制，不画竖线');
  // 撤修反证：撤掉竖线类 → 17 变红；撤掉样式规则 → 15／16 变红
  const bad = D.loadSess({ role: 'boss', ask: (a) => a === 'histOpen' ? open() : { ok: false } }, [[', rl0: this._hold.rs, rl1: this._hold.re', '']]);
  bad.pg.onLoad({ sid: 'sidL386rl0001' }); await D.tick();
  bad.pg.hold({ currentTarget: { dataset: { id: 'a1', i: 1, part: 'a' } } });
  ok(flagged(bad.pg) !== 'a0,a1,a2,q0,q1,q2', '22 撤修反证：页面不给出整轮范围时，竖线类一条都挂不上（第 17 项会变红）');
  ok(flagged(bad.pg) === '', '22b 反证确认：撤掉范围后 flagged 为空，与第 17 项的期望不符');
  const dotRe = /\.um\.rl::before, \.ab\.rl::before\{[^}]*width:16rpx; height:16rpx; border-radius:999rpx; background:rgba\(66,146,150,\.85\);/;
  ok(dotRe.test(sw) && !dotRe.test(sw.rg('width:16rpx; height:16rpx; border-radius:999rpx;', 'width:0; height:0; border-radius:999rpx;')) && !dotRe.test(sw.rg('rgba(66,146,150,.85)', 'rgba(255,0,0,.85)')), '23 撤修反证：圆点尺寸撤掉或换掉青瓷色后，第 15 项判据会变红');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
