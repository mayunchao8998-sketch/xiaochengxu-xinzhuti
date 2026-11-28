// -*- coding: utf-8 -*-
// d4003 · 问696（只复现、不改存法）：运维切视角后提计划页填了一半的草稿「不见了」
//   现状事实：草稿 key 带视角（draft.js viewOf：本机当前岗位），运维在 admin 视角存一格、sales 视角另存一格，切视角后读的是另一格——
//   草稿没被删，只是读不到；purgeOthers 只在「身份（openid|公司）变了」时才删。本演练把几种操作逐个钉出来：
//   ①admin 存→切 sales→读不到、原格还在→切回 admin 读得到  ②sales 视角填→切回 admin：读不到，但 sales 那格还在
//   ③代办（proxy.enter/leave）：fetchMe 不带 asUid，身份仍是运维 → 草稿不删  ④风险复现：若 me 换成被代办人（purgeOthers 收到被代办人），运维全部视角的草稿被删
//   ⑤真正会删的操作：换账号／退出登录／超 24 小时
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./mpload');
const D = require('../miniprogram/utils/draft.js');
const U = require('../miniprogram/utils/user.js');
const R = require('../miniprogram/utils/role.js');
const P = require('../miniprogram/utils/proxy.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ADMIN = { _openid: 'o-admin', companyKey: '山晋国贸', status: 'active', role: 'admin' };
const BOSS = { _openid: 'o-boss', companyKey: '山晋国贸', status: 'active', role: 'boss' };   // 问699：运维已改成所有视角共用一格（见 d4011），「按视角分格」这条反证改用非运维岗位验，证明其他岗位照旧分格
const LI = { _openid: 'o-li', companyKey: '山晋国贸', status: 'active', role: 'sales', name: '李京' };
let WHO = ADMIN;
wx.cloud.callFunction = async o => ({ result: o.data.action === 'me' ? { ok: true, data: { user: WHO } } : { ok: true, data: {} } });
const slots = () => Object.keys(wx._store).filter(k => /^draft_plan_/.test(k)).sort();
const view = v => { R.setRole(v); R.setPreview(v !== 'admin' && v !== 'boss'); };
(async () => {
  console.log('\n【d4003】问696 切视角后草稿读不到：在不在、谁会删');
  wx._store = {}; WHO = BOSS; await U.fetchMe(true);
  R.setRole('boss'); R.setPreview(false);
  D.save('plan', { customerName: '运维视角填了一半' });
  ok(slots().length === 1 && /_boss_/.test(slots()[0]) && D.load('plan').customerName === '运维视角填了一半', '① 运维视角存草稿：落在 boss 那一格');
  view('sales');
  ok(D.load('plan') === null && slots().length === 1, '① 切到业务经理视角：读不到（key 里视角变了），但 boss 那一格还在、没被删');
  view('boss');
  ok(D.load('plan') && D.load('plan').customerName === '运维视角填了一半', '① 切回运维视角：原草稿读得回来');
  // ②
  wx._store = {}; await U.fetchMe(true); view('sales');
  D.save('plan', { customerName: '业务经理视角填了一半' });
  view('boss');
  ok(D.load('plan') === null, '② 在业务经理视角填了一半、切回运维视角：读不到（用户报的「不见了」）');
  ok(slots().length === 1 && /_sales_/.test(slots()[0]), '② 但草稿还在，躺在 sales 那一格（再切到业务经理视角能读到）');
  view('sales');
  ok(D.load('plan') && D.load('plan').customerName === '业务经理视角填了一半', '② 再切到业务经理视角又读得到');
  // ③ 代办
  wx._store = {}; WHO = ADMIN; view('admin'); await U.fetchMe(true);
  D.save('plan', { customerName: '运维自己的草稿' });
  P.enter({ uid: 'u-li', name: '李京', role: 'sales' });
  WHO = ADMIN; await U.fetchMe(true);   // 真实 fetchMe 不带 asUid，服务端回的仍是运维本人
  ok(wx._store && slots().some(k => /_admin_/.test(k)), '③ 进入代办后重新 fetchMe：运维 admin 格草稿没被删（fetchMe 请求不带 asUid，身份仍是运维）');
  ok(D.load('plan') === null, '③ 代办中（视角＝sales）：读不到运维自己的草稿，只是看不见');
  P.leave();
  ok(D.load('plan') && D.load('plan').customerName === '运维自己的草稿', '③ 退出代办回到运维视角：草稿读得回来');
  const us = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/utils/user.js'), 'utf8');
  const fm = (us.match(/callFunction\(\{ name: 'api', data: \{ action: 'me'[^}]*\}/) || [''])[0];
  ok(fm && !/asUid/.test(fm), '③ 静态：fetchMe 的请求体不带 asUid（所以不会拿到被代办人的 me）');
  // ④ 风险复现：purgeOthers 收到被代办人的 me
  WHO = BOSS; await U.fetchMe(true); view('boss');
  D.save('plan', { customerName: '运维自己的草稿' }); view('sales'); D.save('plan', { customerName: '运维 sales 视角草稿' });
  const before = slots().length;
  D.purgeOthers(LI);
  ok(before === 2 && slots().length === 0, '④ 风险：若 me 换成被代办人（purgeOthers(被代办人)），运维 admin、sales 两个视角的草稿全删（' + before + ' → ' + slots().length + '）');
  ok(wx.getStorageSync('draft_owner') === D.ownerOf(LI), '④ 且 draft_owner 改记成被代办人——之后运维本人回来 fetchMe 又会 purge 被代办人的草稿');
  // 守门：现在没有任何路径把被代办人的 me 交给 purgeOthers
  const ru = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/utils/user.js'), 'utf8');
  const callers = (ru.match(/purgeOthers\(/g) || []).length;
  ok(callers === 4 && !/asUid/.test(ru), '④ 静态：purgeOthers 只在 user.js 四处调用（fetchMe 两处、退出、登录），user.js 里没有 asUid——没有路径把被代办人的 me 交给它');
  // ⑤ 真正会删的操作
  wx._store = {}; WHO = ADMIN; await U.fetchMe(true); view('admin');
  D.save('plan', { customerName: 'x' });
  WHO = LI; await U.fetchMe(true);
  ok(slots().length === 0, '⑤ 换账号（fetchMe 回来是另一个人）：旧身份全部视角的草稿删');
  WHO = ADMIN; await U.fetchMe(true); view('admin'); D.save('plan', { customerName: 'y' });
  D.purgeOthers(null);
  ok(slots().length === 0, '⑤ 退出登录（purgeOthers(null)）：全删');
  D.save('plan', { customerName: 'z' });
  D.purgeOthers(ADMIN); view('admin'); D.save('plan', { customerName: 'z' });
  const k = slots()[0], rec = wx._store[k]; rec.t = Date.now() - 25 * 3600 * 1000; wx._store[k] = rec;
  ok(D.load('plan') === null && !slots().length, '⑤ 超过 24 小时：读时顺手删');
  console.log(bad ? '\n❌ d4003 有 ' + bad + ' 处不对' : '\n✅ d4003 全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack); process.exit(1); });
