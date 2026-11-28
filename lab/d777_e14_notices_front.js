// d777 · 2026-10-05 乙组 E14 前端（五页预览「通知-1列表」「通知-2入口角标」）
// ① 通知列表页在分包、中央路由和未读数共用层在主包
// ② 列表页真本接真服务端：两格计数、红点、胶囊（待响应 / 环节已变不出 / 未知）、只看未读、点一行不先标已读（等详情回执，见 d785）再走 route.open
// 2026-10-05 E14 返修改断言：对象不存在的行不出（N02 无权与不存在同口径）；第二格字面「通知待响应」（C6）；点一行不先标已读（C1）
// ③ 空态「没有通知」、读失败「网络连接失败 / 点屏幕重试」、低端机降级类
// ④ 入口：「我的」页身份卡后一行通知 + 角标（没未读不出），「我的」页签小红点（有待办数字时不叠），客户「我的计划」页顶同一行
// ⑤ 未读数共用层：闻喜库不问服务端；读失败保留上次的数
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { setClock } = require('./fixclock');
setClock('2026-10-05T04:00:00Z');
require('./mpload');
const { mkPage } = require('./mpload');
const { load, S, as } = require('./load');
const allPages = require('./apppages');
const ROOT = path.join(__dirname, '..');
const MP = path.join(ROOT, 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const tick = () => new Promise(r => setTimeout(r, 0));
const settle = async () => { for (let i = 0; i < 8; i++) await tick(); };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_人' + id, role: role, status: 'active', phoneVerified: true }, x || {});

(async () => {
  console.log('\n【d777】E14 前端：通知列表、入口角标、页签红点');

  console.log('\n① 分包与主包');
  const app = JSON.parse(rd('app.json'));
  const sub = (app.subpackages || []).find(s => s.root === 'pages/notices');
  ok(!!sub && (sub.pages || []).indexOf('index') >= 0 && (app.pages || []).indexOf('pages/notices/index') < 0 && allPages(app).indexOf('pages/notices/index') >= 0, '★ 777-1 通知列表页在分包 pages/notices，不在主包');
  ok(fs.existsSync(path.join(MP, 'utils/route.js')) && fs.existsSync(path.join(MP, 'utils/notice.js')), '777-2 中央路由 route.js、未读数 notice.js 在主包 utils');

  console.log('\n② 列表页接真服务端');
  const api = load('cloudfunctions/api/index.js');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__missing = [];
  S.users = [U('b', 'boss')];
  S.plans = [{ _id: 'P1', code: 'P20261005-001', status: 'pending', rev: 1, orgUnit: '' }, { _id: 'P2', code: 'P20261005-002', status: 'approved', rev: 1, orgUnit: '' }];
  S.orders = []; S.requests = []; S.oplogs = []; S.counters = []; S.reqResults = [];
  const t0 = Date.parse('2026-10-05T03:00:00Z');
  // 发送时状态：P1 没变（待办）；P2 发送时待审、现在已批（已办）；P9 对象不存在（未知）
  const T = (() => {
    const vm = require('vm'), Module = require('module'), stub = require('wx-server-sdk');
    const file = path.join(ROOT, 'cloudfunctions/api/index.js');
    const src = fs.readFileSync(file, 'utf8') + '\n;module.exports.__T = { notify: notify };\n';
    const m = new Module(file, null); m.filename = file;
    m.paths = Module._nodeModulePaths(path.dirname(file)).concat([__dirname + '/node_modules', __dirname + '/vendor/node_modules']);
    const req = id => { if (id === 'wx-server-sdk') return stub; try { return m.require(id); } catch (e) { if (/^[a-z@]/.test(id)) return {}; throw e; } };
    req.resolve = id => Module._resolveFilename(id, m);
    vm.runInThisContext(Module.wrap(src), { filename: file }).call(m.exports, m.exports, req, m, file, path.dirname(file));
    return m.exports.__T;
  })();
  await T.notify({ t: 'plan', id: 'P1' }, [{ openid: 'o-b' }], { result: '待审批', title: '计划 P20261005-001 待你审批' });
  S.plans[1].status = 'pending';
  await T.notify({ t: 'plan', id: 'P2' }, [{ openid: 'o-b' }], { result: '待审批', title: '计划 P20261005-002 待你审批' });
  S.plans[1].status = 'approved';
  await T.notify({ t: 'plan', id: 'P9' }, [{ openid: 'o-b' }], { result: '待审批', title: '计划 P20261005-009 待你审批' });
  S.notices[0].createdAt = t0; S.notices[1].createdAt = t0 - 60000; S.notices[2].createdAt = t0 - 120000;
  S.notices[1].readAt = t0;   // P2 那条已读

  global.wx._store = {}; global.wx.setStorageSync('user_role', 'boss');
  global.getCurrentPages = () => [];
  const navs = [], calls = [];
  global.wx.navigateTo = o => { navs.push(o.url); if (o.success) o.success(); if (o.complete) o.complete(); };
  global.wx.getDeviceInfo = () => ({ benchmarkLevel: 10 });
  let down = false;
  const callSrv = async (a, d) => { calls.push(a); if (down) throw new Error('cloud.callFunction:fail'); as('o-b'); const r = await api.main(Object.assign({ action: a }, d || {})); if (!r || !r.ok) throw new Error((r && r.msg) || 'x'); return r.data; };
  const pg = mkPage('pages/notices/index.js', { call: callSrv, me: S.users[0] });
  pg.onLoad({}); await settle();
  const L = pg.data.list;
  ok(pg.data.cnt === 'ok' && pg.data.unread === 1 && pg.data.todo === 1, '★ 777-3 顶部两格：未读 1、待办 1（对象不存在那条不出；实得 ' + pg.data.unread + ' / ' + pg.data.todo + '）');
  ok(L.length === 2 && L.map(x => x.todo ? '待办' : x.st).join() === '待办,已处理' && pg.data.pri.length === 1 && pg.data.pri[0].id === L[0].id && !L.some(x => x.st === '未知'), '★ 777-4 胶囊（问330 改版：待办进优先块、已办写「已处理」、整词不出「未知」）：环节没变＝优先块、环节已变＝已办；对象不存在的不出');
  ok(L.map(x => x.read).join() === 'false,true' && pg.data.pri[0].dot === true && L[1].dot === false && /^\d+月\d+日$|^\d\d:\d\d$/.test(pg.data.pri[0].tm) && pg.data.groups.length === 1 && /^\d+月\d+日$|^今天$/.test(pg.data.groups[0].sec), '777-5 红点按未读、时间按北京（今天写时分、其余写月日，分组标题按日期）');
  ok(pg.data.lite === true, '777-6 低端机（benchmarkLevel < 20）走降级类');
  calls.length = 0;
  pg.open({ currentTarget: { dataset: { i: 0 } } }); await settle();
  ok(calls.indexOf('markNoticeRead') < 0 && pg.data.list[0].read === false && pg.data.unread === 1 && !S.notices[0].readAt, '★ 777-7 点未读那条：不先标已读（库里 readAt 仍 0、红点不灭、未读数不减），等详情回执');
  ok(navs.length === 1 && /^\/pages\/detail\/index\?plan=P1&from=notice$/.test(navs[0]), '★ 777-8 再走中央路由进详情（' + (navs[0] || '没跳') + '）');
  await new Promise(r => setTimeout(r, 900));
  calls.length = 0;
  pg.open({ currentTarget: { dataset: { i: 1 } } }); await settle();
  ok(calls.indexOf('markNoticeRead') < 0 && navs.length === 2, '777-9 已读那条：不再标已读，直接跳');
  pg.pick({ currentTarget: { dataset: { v: 'unread' } } }); await settle();
  ok(pg.data.only === 'unread' && pg.data.list.length === 1 && pg.data.list[0].todo === true && pg.data.pri.length === 1 && pg.data.groups.length === 0, '777-10 只看未读：只剩没标过的那条');

  console.log('\n③ 空态、读失败');
  S.notices = [];
  const pe = mkPage('pages/notices/index.js', { call: callSrv, me: S.users[0] });
  pe.onLoad({}); await settle();
  ok(pe.data.ready && !pe.data.err && pe.data.list.length === 0 && pe.data.cnt === 'ok' && pe.data.unread === 0 && pe.data.todo === 0, '777-11 没有通知：ready、空列表、两格 0');
  down = true;
  const pf = mkPage('pages/notices/index.js', { call: callSrv, me: S.users[0] });
  pf.onLoad({}); await settle();
  ok(pf.data.err === true && pf.data.list.length === 0, '★ 777-12 读失败：err 态（不当成没有通知）');
  down = false; pf.retry(); await settle();
  ok(pf.data.err === false && pf.data.ready === true, '777-13 点屏幕重试：重读成功回正常态');
  const wxml = rd('pages/notices/index.wxml');
  const texts = (wxml.replace(/<!--[\s\S]*?-->/g, '').match(/>([^<{}]+)</g) || []).map(s => s.slice(1, -1).trim()).filter(Boolean);
  ok(/没有通知/.test(wxml) && /网络连接失败/.test(wxml) && /点屏幕重试/.test(wxml) && texts.every(t => ['未读', '未读（条）', '待办（条）', '全部', '全部已读', '优先', '没有通知', '网络连接失败', '点屏幕重试', '加载更多'].indexOf(t) >= 0), '777-14 页面文字只有图上那几句，不加说明性灰字（' + texts.join('、') + '）');
  ok(/\.lite \.pri\{[^}]*#FFFFFF[^}]*backdrop-filter:none/.test(rd('pages/notices/index.wxss')), '777-15 降级：优先块白底无模糊');

  console.log('\n④ 入口');
  const mine = rd('pages/mine/index.wxml');
  // 问911（用户 11-11「全不要这几个功能了，去掉」）：「我的」页不再有通知／待办／任务中心三数格，通知入口随之去掉
  const noCells = w => !/goNotices|goTaskCenter|class="mh-cells"|通知（条）|待办（条）|任务中心（项）/.test(w);
  ok(noCells(mine), '★ 777-16 「我的」页（问911）：通知三数格不在，无 goNotices、无 mh-cells');
  ok(!noCells(mine.replace('</view>', '<view class="mh-cells" bindtap="goNotices">通知（条）</view></view>')), '777-16 反证：把通知格加回去 → 红');
  const mp = rd('pages/myplan/index.wxml');
  const jU = mp.indexOf('</usercard>'), jN = mp.indexOf('goNotices'), jS = mp.indexOf('mp-seg');
  ok(jU > 0 && jN > jU && jN < jS && /ntbd" wx:if="\{\{ntUnread > 0\}\}"/.test(mp), '777-17 客户「我的计划」页顶：同一行（身份卡之后、计划分段之前）');
  const tb = rd('custom-tab-bar/index.wxml');
  ok(/wx:elif="\{\{item\.path === '\/pages\/mine\/index' && ntDot\}\}"/.test(tb), '777-18 「我的」页签：有未读出小红点；已有待办数字时用 elif 不叠第二个');
  // 「我的」页真本：角标数取共用层
  const mpg = mkPage('pages/mine/index.js', { call: async () => ({}), me: S.users[0] });
  ok(typeof mpg.loadNotice !== 'function' && typeof mpg.goNotices !== 'function' && !('ntShow' in mpg.data) && !('ntUnread' in mpg.data), '777-19 「我的」页（问911）：loadNotice／goNotices／通知数据都不在');

  console.log('\n⑤ 未读数共用层');
  const nc = [];
  const NJ = (() => { const m = { exports: {} }; const vm = require('vm'), Module = require('module');
    const f = path.join(MP, 'utils/notice.js');
    const req = id => /api/.test(id) ? { call: async (a, d) => { nc.push(a); if (global.__ntDown) throw new Error('x'); return { unread: 5 }; } } : require(path.join(MP, 'utils', id));
    vm.runInThisContext(Module.wrap(fs.readFileSync(f, 'utf8')), { filename: f }).call(m.exports, m.exports, req, m, f, path.dirname(f)); return m.exports; })();
  global.wx.setStorageSync('user_role', 'boss');
  const v1 = await NJ.unread(true);
  global.__ntDown = true; const v2 = await NJ.unread(true); global.__ntDown = false;
  ok(v1 === 5 && v2 === 5, '777-20 读失败保留上次的数（5 → 失败后仍 5）');
  global.wx.setStorageSync('user_role', 'wenxi'); nc.length = 0;
  const v3 = await NJ.unread(true);
  ok(v3 === 0 && nc.length === 0, '★ 777-21 闻喜库：不问服务端、恒 0');

  console.log('\n【d777】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全部通过') + '（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('d777 异常', e); process.exit(2); });
