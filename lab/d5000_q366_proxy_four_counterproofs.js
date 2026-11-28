// -*- coding: utf-8 -*-
// d5000 · 问366（落地问353「运维代办·替谁办」前端，对 6 张定稿图 353-01／02／02b／03／04／05）
//   四条必红反证，每条都在演练里真跑「改坏源码 → 断言必须变红」：
//     ① 非运维看到入口：入口只在 isAdmin 块内；openProxy／pickProxy 非运维直接返回（wxml 与 js 两道门）
//     ② 代办不留痕：代办中每个 api 请求（读、写）都带 asUid；换人时缓存作废；服务端 logOf 记「谁替谁办」且只认真实运维（只读核云函数文本，不改它）
//     ③ 退出代办后身份没复原：leave() 与常驻条「退出代办」后角色回 admin、预览标记清、asUid 清、回运维首页签；退出登录也清 proxy_as
//     ④ 搜索越权露人：选人名单只含「启用且岗位在服务端 ADMIN_VIEW_ROLES 内」的人，搜任何字都不得带出运维自己、停用账号、非代办岗位
//     ⑤ 静态：6 张图的关键结构／热区 ≥88rpx／8 倍数间距／字号只 24、32／.lite 平色／无说明性灰字
//   用法：UNITSTOCK_LEGACY_NEW=1 perl -e 'alarm 300; exec @ARGV' node lab/d5000_q366_proxy_four_counterproofs.js
//   判据只许更严：反证没变红＝本演练失败；改坏用的锚点在源码里找不到＝本演练失败（防源码漂移后反证静默失效）
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module');
const ROOT = path.join(__dirname, '..');
const MP = path.join(ROOT, 'miniprogram');
const rd = rel => fs.readFileSync(path.join(MP, rel), 'utf8');
const CLOUD = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');

// ---- 改坏工具：锚点找不到直接判失败 ----
const driftErr = [];
function sub(from, to) {
  return src => {
    const hit = typeof from === 'string' ? src.indexOf(from) >= 0 : from.test(src);
    if (!hit) { driftErr.push(String(from).slice(0, 60)); return src; }
    return src.replace(from, to);
  };
}

// ---- 一份干净的小环境（每次跑都重建模块图，互不串）----
function mkEnv(mut) {
  mut = mut || {};
  const store = {}, calls = [], jumps = [];
  global.wx = {
    getStorageSync: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : ''), setStorageSync: (k, v) => { store[k] = v; },
    removeStorageSync: k => { delete store[k]; }, getStorageInfoSync: () => ({ keys: Object.keys(store) }),
    reLaunch: o => jumps.push(o.url), navigateTo: () => {}, switchTab: () => {}, redirectTo: () => {}, showToast: () => {}, showModal: () => {}, nextTick: cb => cb && cb(),
    getSystemInfoSync: () => ({ windowWidth: 375, statusBarHeight: 20 }),
    cloud: { callFunction: o => { calls.push(JSON.parse(JSON.stringify(o.data))); return Promise.resolve({ result: { ok: true, data: o.data.action === 'activeUsers' ? env.users : [] } }); } }
  };
  global.getApp = () => ({ globalData: {} }); global.getCurrentPages = () => [];
  const cache = {};
  function req(id, dir) {
    if (id[0] !== '.' && id[0] !== '/') return require(id);
    const p = path.resolve(dir, id.replace(/^\/(?=components|pages|utils)/, MP + '/'));
    return load(fs.existsSync(p) && fs.statSync(p).isFile() ? p : p + '.js');
  }
  function src_(abs) { let s = fs.readFileSync(abs, 'utf8'); const m = mut[path.relative(MP, abs)]; return m ? m(s) : s; }
  function load(abs, fresh) {
    if (!fresh && cache[abs]) return cache[abs].exports;
    const m = { exports: {} }; cache[abs] = m;
    vm.runInThisContext(Module.wrap(src_(abs)), { filename: abs }).call(m.exports, m.exports, i => req(i, path.dirname(abs)), m, abs, path.dirname(abs));
    return m.exports;
  }
  const env = { store, calls, jumps, users: [], load: rel => load(path.join(MP, rel)),
    mount(rel) {
      let def; global.Component = d => { def = d; };
      load(path.join(MP, rel), true);
      const inst = { data: JSON.parse(JSON.stringify(def.data)), properties: {}, events: [], setData(o) { Object.assign(this.data, o); }, triggerEvent(n, d) { this.events.push([n, d]); } };
      Object.keys(def.methods || {}).forEach(k => { inst[k] = def.methods[k].bind(inst); });
      return { def, inst };
    },
    src: rel => src_(path.join(MP, rel)) };
  return env;
}

// 括号配对取出对象字面量里的一个方法
function methodSrc(src, name) {
  const i = src.search(new RegExp('\\n  ' + name + '\\('));
  if (i < 0) return '';
  let j = src.indexOf('{', i), d = 0, k = j;
  for (; k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) break; } }
  return src.slice(i, k + 1).replace(/^\n/, '');
}
// 小程序 wxml 极简标签栈：找出带某属性片段的元素的祖先属性串
function ancestorsOf(wxml, needle) {
  wxml = wxml.replace(/<!--[\s\S]*?-->/g, '').replace(/<wxs[\s\S]*?<\/wxs>/g, '');
  const re = /<(\/?)([\w-]+)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g, st = [], res = []; let m;
  while ((m = re.exec(wxml))) {
    if (m[1]) { st.pop(); continue; }
    if (m[3].indexOf(needle) >= 0) res.push(st.map(x => x.attr));
    if (!m[4] && !/^(input|image)$/.test(m[2])) st.push({ tag: m[2], attr: m[3] });
  }
  return res;
}
// 取一条 wxss 规则的声明
function rule(css, sel) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const esc = sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const m = new RegExp('(?:^|\\})\\s*' + esc + '\\s*\\{([^}]*)\\}').exec(css);
  const o = {}; if (!m) return null;
  m[1].split(';').forEach(d => { const k = d.indexOf(':'); if (k > 0) o[d.slice(0, k).trim()] = d.slice(k + 1).trim(); });
  return o;
}

// 混合名单：含运维自己、停用账号、老结算岗、闻喜库、客户
const MIX = [
  { _id: 'u1', name: '张建国', role: 'boss', orgUnit: '物资贸易总部', status: 'active' },
  { _id: 'u2', name: '周立军', role: 'keeper', orgUnit: '物资贸易总部', status: 'active' },
  { _id: 'u3', name: '周文斌', role: 'purchase', orgUnit: '集采分公司', status: 'active' },
  { _id: 'u4', name: '吴俊杰', role: 'sales', orgUnit: '建投物贸', status: 'active' },
  { _id: 'u5', name: '周客户', role: 'guest', company: '太原某公司', status: 'active' },
  { _id: 'a1', name: '林海', role: 'admin', orgUnit: '山晋国贸', status: 'active' },
  { _id: 'd1', name: '周已停', role: 'keeper', orgUnit: '集采分公司', status: 'disabled' },
  { _id: 's1', name: '周结算', role: 'settle', orgUnit: '本部', status: 'active' },
  { _id: 'e1', name: '闻喜周', role: 'wenxi', status: 'active' }
];
const RN = { boss: '领导', keeper: '库管', purchase: '物采', sales: '业务经理', guest: '客户', wenxi: '闻喜库', admin: '运维', settle: '结算' };
// 服务端口径（只读云函数文本）：ROLES 去掉 admin ＝ ADMIN_VIEW_ROLES
const SERVER_ROLES = (/const ROLES = \[([^\]]*)\]/.exec(CLOUD) || [0, ''])[1].split(',').map(s => s.replace(/['\s]/g, '')).filter(Boolean).filter(r => r !== 'admin');
const allowed = u => u.status === 'active' && SERVER_ROLES.indexOf(u.role) >= 0 && u.role !== 'wenxi' && u.role !== 'guest';   // 问382：运维代办不含闻喜库岗位；问418：不含客户

// ================= 场景：一次跑完，返回 [{g, m, ok}] =================
async function scenario(mut) {
  const out = [], T = (g, m, ok) => out.push({ g: g, m: m, ok: !!ok });
  const env = mkEnv(mut); env.users = MIX;
  const P = env.load('utils/proxy.js'), R = env.load('utils/role.js'), API = env.load('utils/api.js');
  const rows = P.toRows(MIX, RN);

  // ---------- ① 非运维看不到入口（两道门）----------
  const mineW = env.src('pages/mine/index.wxml'), mineJ = env.src('pages/mine/index.js');
  const anc = ancestorsOf(mineW, 'bindtap="openProxy"');
  T(1, '入口元素只有一处', anc.length === 1);
  T(1, '入口的祖先里有 wx:if="{{isAdmin}}"（非运维整组不渲染）', anc.length === 1 && anc[0].some(a => /wx:if="\{\{isAdmin\}\}"/.test(a)));
  T(1, 'isAdmin 只由服务端认的岗位推出（me.role === admin）', /const admin = !!\(me && me\.role === 'admin'\)/.test(mineJ) && /isAdmin: admin\s*\n/.test(mineJ));
  T(1, '入口在「切换页签视图」之前（运维组下、页签视图上方）', mineW.indexOf('bindtap="openProxy"') > 0 && mineW.indexOf('bindtap="openProxy"') < mineW.indexOf('切换页签视图</view>') && mineW.indexOf('bindtap="openProxy"') > mineW.indexOf('bindtap="goBoard" data-p="usage"'));
  const mk = isAdmin => {
    const o = new Function('require', 'return ({' + ['openProxy', 'closeProxy', 'pickProxy', 'closeSettings'].map(n => methodSrc(mineJ, n)).join(',\n') + ',_tabHide(){}})')(id => req_(env, id));
    const self = Object.assign({ data: { isAdmin: isAdmin, proxyOpen: false, setOpen: true }, setData(d) { Object.assign(this.data, d); } }, o);
    return self;
  };
  const nonAdmin = mk(false);
  nonAdmin.openProxy(); nonAdmin.setData({ proxyOpen: true }); nonAdmin.pickProxy({ detail: rows[0] });
  const nonAdmin2 = mk(false); nonAdmin2.openProxy();
  T(1, '非运维 openProxy：半屏不开', nonAdmin2.data.proxyOpen === false);
  T(1, '非运维 pickProxy：不进入代办（本机无 proxy_as）', P.get() === null && P.asUid() === '');
  const yes = mk(true); yes.openProxy();
  T(1, '运维 openProxy：设置半屏关、选人半屏开', yes.data.proxyOpen === true && yes.data.setOpen === false);

  // ---------- ② 代办留痕（每个请求带 asUid；服务端记谁替谁办）----------
  R.setRole('admin'); R.setPreview(false);
  const u = rows.filter(r => r.name === '周文斌')[0];
  await API.call('qPlans', { n: 1 }); const before = env.calls.length;
  T(2, '没代办：请求不带 asUid', env.calls.every(c => c.asUid === undefined));
  P.enter(u);
  await API.call('qPlans', { n: 1 });          // 同一读：缓存必须作废，真发一次
  await API.call('qLedger', {});
  await API.call('saveThing', { reqId: 'r' + 'a'.repeat(31), x: 1 });
  const after = env.calls.slice(before);
  T(2, '代办中读、写请求各发一次且都带 asUid＝被代办人', after.length === 3 && after.every(c => c.asUid === u.uid));
  T(2, '换人时缓存作废（同一读没被上一身份的缓存吃掉）', after.length >= 1 && after[0].action === 'qPlans');
  T(2, '服务端：asUid 只在真实身份是运维时才认', /if \(me\.role === 'admin' && event && event\.asUid\) \{\s*const px = await findProxyTarget\(event\.asUid\);\s*if \(!px\) return fail\(NOPE_MSG\);/.test(CLOUD));
  T(2, '服务端：被代办人须启用且在 ADMIN_VIEW_ROLES 内', /!u \|\| u\.status !== 'active' \|\| ADMIN_VIEW_ROLES\.indexOf\(u\.role\) < 0\) return null/.test(CLOUD));
  T(2, '服务端：logOf 每步记「运维代办（替谁）」，by 记运维本人', /const px = me && me\.__proxyAdmin;[\s\S]{0,300}by: px \? String\(px\.name \|\| ''\)[\s\S]{0,200}'运维代办（替' \+ String\(\(me && me\.name\) \|\| ''\) \+ '）：'/.test(CLOUD));

  // ---------- ③ 退出代办后身份复原 ----------
  const bar = env.mount('components/proxybar/index.js');
  bar.inst.refresh();
  T(3, '代办中常驻条读到被代办人', !!bar.inst.data.p && bar.inst.data.p.name === '周文斌' && R.getRole() === 'purchase' && R.isPreview() === true);
  const nj = env.jumps.length;
  bar.inst.out();
  T(3, '点「退出代办」：条消失、记录与 asUid 清', bar.inst.data.p === null && P.get() === null && P.asUid() === '');
  T(3, '退出后身份回到运维本人（角色 admin、预览标记清）', R.getRole() === 'admin' && R.isPreview() === false);
  T(3, '退出后回运维首页签（整栈重建一次）', env.jumps.length === nj + 1 && env.jumps[env.jumps.length - 1].indexOf((R.tabsOf('admin')[0] || {}).path || '@@') >= 0);
  await API.call('qPlans', { n: 2 });
  T(3, '退出后请求不再带 asUid', env.calls[env.calls.length - 1].asUid === undefined);
  const userJ = env.src('utils/user.js');
  T(3, '退出登录随会话钥匙清掉 proxy_as', /SESSION_KEYS = \[[^\]]*'proxy_as'/.test(userJ));

  // ---------- ④ 选人名单／搜索不越权 ----------
  const S = env.mount('pages/add-tool/sheets/proxysheet/index.js');
  S.def.observers.show.call(S.inst, true);
  await new Promise(r => setTimeout(r, 15));
  const okIds = MIX.filter(allowed).map(x => x.uid || x._id).sort().join();
  const seen = () => S.inst.data.groups.reduce((a, g) => a.concat(g.items.map(i => i.uid)), []);
  T(4, '服务端口径取到：ADMIN_VIEW_ROLES 不含 admin', SERVER_ROLES.length >= 5 && SERVER_ROLES.indexOf('admin') < 0);
  T(4, '默认名单＝启用且岗位在范围内的人，无运维自己', seen().sort().join() === okIds && seen().indexOf('a1') < 0);
  let leak = [];
  ['', '海', '林', '运维', '周', '已停', '结算', '管', '领导', '山晋国贸', '本部', '闻喜'].forEach(q => {
    ['role', 'unit'].forEach(m => {
      S.inst.setData({ mode: m }); S.inst.onInput({ detail: { value: q } });
      seen().forEach(id => { const x = MIX.filter(y => y._id === id)[0]; if (!x || !allowed(x)) leak.push(m + ':' + q + '→' + id); });
    });
  });
  T(4, '各种搜索词、两种分组下，结果里没有范围外的人', leak.length === 0);
  S.inst.setData({ mode: 'role' }); S.inst.onInput({ detail: { value: '运维' } });
  T(4, '搜「运维」：搜无此人（运维自己不在名单）', S.inst.data.state === 'none' && S.inst.data.groups.length === 0);
  S.inst.onInput({ detail: { value: '林海' } });
  T(4, '搜运维自己的名字：搜无此人', S.inst.data.state === 'none');
  S.inst.onInput({ detail: { value: '' } }); S.inst.events.length = 0;
  S.inst.pick({ currentTarget: { dataset: { uid: 'a1' } } });
  S.inst.pick({ currentTarget: { dataset: { uid: 'd1' } } });
  T(4, '范围外的 uid 点不出 pick 事件', S.inst.events.length === 0);
  R.setRole('admin'); R.setPreview(false);
  const adminRow = { uid: 'a1', name: '林海', role: 'admin', roleName: '运维', unit: '' };
  T(4, 'enter 拒收运维岗位（本机也不留记录）', P.enter(adminRow) === false && P.get() === null && R.getRole() === 'admin');
  T(4, '本机 GROUP_ROLES ＝ 服务端 ADMIN_VIEW_ROLES 去掉闻喜库岗位（问382）和客户（问418）', P.GROUP_ROLES.slice().sort().join() === SERVER_ROLES.filter(r => r !== 'wenxi' && r !== 'guest').slice().sort().join() && P.GROUP_ROLES.indexOf('wenxi') < 0 && P.GROUP_ROLES.indexOf('guest') < 0);
  return out;
}
function req_(env, id) {   // 供抽出来的 mine 方法里的 require('../../utils/proxy.js') 用
  return env.load(id.replace(/^(\.\.\/)+/, ''));
}

// ================= 静态：6 张图的结构／热区／间距／字号 =================
function staticChecks(mut) {
  mut = mut || {};
  const g = rel => (mut[rel] ? mut[rel](rd(rel)) : rd(rel));
  const out = [], T = (m, ok) => out.push({ g: 5, m: m, ok: !!ok });
  const SW = g('pages/add-tool/sheets/proxysheet/index.wxml'), SC = g('pages/add-tool/sheets/proxysheet/index.wxss'), SJ = g('pages/add-tool/sheets/proxysheet/index.js');
  const BW = g('components/proxybar/index.wxml'), BC = g('components/proxybar/index.wxss');
  const TW = g('pages/taskcenter/index.wxml'), MW = g('pages/mine/index.wxml');
  const num = v => parseFloat(v);
  // 02／02b／03／05 选人半屏
  const sb = rule(SC, '.sb') || {};
  T('搜索条 96 高、胶囊圆角(999，视觉 48)、左内边 32（图1 Siri 输入条）', num(sb.height) === 96 && /^999rpx$/.test(sb['border-radius'] || '') && /0 32rpx/.test(sb.padding || '') );
  const sbf = rule(SC, '.sb.f') || {};
  T('03 聚焦：搜索条聚焦边＝定稿 token var(--sh-focus)（问370，不是 --kshp）', /^var\(--sh-focus\)$/.test((sbf['box-shadow'] || '').trim()));
  const AW = g('app.wxss'), tok = (AW.match(/(?:^|[;{\s])--sh-focus:([^;}]*)/) || [])[1] || '', tokL = (AW.match(/\.lite\{[^}]*--sh-focus:([^;}]*)/) || [])[1] || '';
  T('03 聚焦 token 本体含 44rpx 青瓷光晕', /0 0 44rpx/.test(tok));
  T('03 聚焦 token 本体含 2rpx 青瓷环', /0 0 0 2rpx/.test(tok));
  T('03 .lite 聚焦＝2rpx 实环、无光晕', /^0 0 0 2rpx /.test(tokL.trim()) && !/44rpx/.test(tokL));
  T('03 .lite 搜索条聚焦也走 var(--sh-focus)', /\.sb\.lite\.f\{[^}]*box-shadow:var\(--sh-focus\)/.test(SC));
  T('03 同类：补录格 .cb.f／.cb.f.lite 走 var(--sh-focus)', /\.cb\.f\{[^}]*box-shadow:var\(--sh-focus\)/.test(g('pages/add-tool/sheets/manualin-sheet/index.wxss')) && /\.cb\.f\.lite\{[^}]*box-shadow:var\(--sh-focus\)/.test(g('pages/add-tool/sheets/manualin-sheet/index.wxss')));
  T('04 同类：小点外环为 24rpx 底圆＋内芯 ::before、.lite 退出钮走 var(--sh-out)', /\.dot\{[^}]*width:24rpx[^}]*background:rgba\(92,170,172,\.22\)/.test(BC) && /\.dot::before\{[^}]*width:16rpx[^}]*background:#429296/.test(BC) && /\.pbar\.lite \.out\{[^}]*box-shadow:var\(--sh-out\)/.test(BC));
  T('03 清除钮只在有字时出，热区 ≥88×88', /class="hot" wx:if="\{\{q\}\}" bindtap="clear"/.test(SW) && num((rule(SC, '.hot') || {})['min-width']) >= 88 && num((rule(SC, '.hot') || {}).height) >= 88);
  T('02 搜索条下两颗胶囊「按岗位」「按单位」，各自一个 88 高热区', /class="hot ch" data-m="role"[\s\S]*按岗位[\s\S]*class="hot ch" data-m="unit"[\s\S]*按单位/.test(SW));
  const chip = rule(SC, '.chip') || {};
  T('胶囊 56 高、胶囊圆角(999，视觉 28)、字号 fs-1；选中才着青瓷', num(chip.height) === 56 && /^999rpx$/.test(chip['border-radius'] || '') && /fs-1/.test(chip['font-size'] || '') && /\.chip\.on\{/.test(SC.replace(/\s/g, '')) && !/rgba\(92,170,172/.test(chip.background || ''));
  const pr = rule(SC, '.pr') || {};
  T('人员行 ≥96 高、细线分隔（不套卡）', num(pr['min-height']) >= 96 && /1rpx solid/.test(pr['border-bottom'] || '') && !/box-shadow|border-radius/.test(JSON.stringify(pr)));
  T('人员行三列：姓名 192／岗位 192／单位，姓名 fs-3 加粗', num((rule(SC, '.pr .nm') || {}).width) === 192 && num((rule(SC, '.pr .rl') || {}).width) === 192 && /fs-3/.test((rule(SC, '.pr .nm') || {})['font-size'] || ''));
  T('02b 单位模式存在：默认 role，切 unit，本部／总部排前', /mode: 'role'/.test(SJ) && /data-m="unit"/.test(SW) && /HOME = \['本部', require\('\.\/bookunits\.js'\)\.HQ\]/.test(g('utils/proxy.js')) && require(path.join(__dirname, '..', 'miniprogram/utils/bookunits.js')).HQ === '物资贸易总部');
  const gh = rule(SC, '.gh') || {};
  T('分组标题 fs-1 加粗灰、组间 32', /fs-1/.test(gh['font-size'] || '') && num((rule(SC, '.gh.g2') || {})['margin-top']) === 32);
  const none = rule(SC, '.none') || {};
  T('05 搜无此人：只一句「没有找到「X」」，240 高，fs-3', /没有找到「\{\{q\}\}」<\/view>/.test(SW) && num(none.height) === 240 && /fs-3/.test(none['font-size'] || ''));
  T('无头像（问112-R）', !/avatar|surname|class="(av|head)/i.test(SW + SC));
  T('命中字青瓷加粗点缀', /\.hlt\{[^}]*color:var\(--cel-11\)[^}]*font-weight:600/.test(SC.replace(/\s/g, '').replace(/\.hlt\{/, '.hlt{')) || (rule(SC, '.hlt') || {}).color === 'var(--cel-11)');
  T('半屏用中性玻璃；装了输入的弹层点 ✕ 照预检第三十条随输入问一句（有搜索词才问）', /<sheet neutral="\{\{true\}\}"/.test(SW) && /confirm-close="\{\{!!q\}\}"/.test(SW));
  // 04 常驻条
  const pb = rule(BC, '.pbar') || {};
  T('04 常驻条 112 高、32 圆角、右内边 12、左 32（带出退出钮 88 热区）', num(pb.height) === 112 && num(pb['border-radius']) === 32 && /0 12rpx 0 32rpx/.test(pb.padding || ''));
  T('04 常驻条是青瓷染色玻璃（带模糊）；.lite 平色无模糊', /backdrop-filter:blur/.test(pb['backdrop-filter'] ? 'backdrop-filter:' + pb['backdrop-filter'] : '') && /#FAFAF8/.test((rule(BC, '.pbar.lite') || {}).background || '') && (rule(BC, '.pbar.lite') || {})['backdrop-filter'] === 'none');
  const hot = rule(BC, '.hot') || {};
  T('04 退出代办热区 ≥88×88', num(hot['min-width']) >= 88 && num(hot.height) >= 88 && /bindtap="out"[^>]*>\s*<text class="out">退出代办</.test(BW));
  T('04 小点 16、青瓷点缀、无左色条', num((rule(BC, '.dot') || {}).width) === 24 && num((rule(BC, '.dot::before') || {}).width) === 16 && !/border-left/.test(BC + SC));
  T('04 条文案：正在替「姓名」办＋岗位＋单位', /正在替<text class="nm">\{\{p\.name\}\}<\/text>办/.test(BW) && /p\.roleName/.test(BW) && /p\.unit/.test(BW));
  T('04 我的页与任务中心页各挂一条（页顶第一个元素）', /<view class="v17 page[^>]*>\s*<proxybar lite="\{\{lite\}\}" \/>/.test(MW) && /<view class="page[^>]*>\s*<view class="bglow">[\s\S]{0,80}<\/view>\s*<proxybar lite="\{\{lite\}\}" \/>/.test(TW));
  // 01 入口行文案
  T('01 入口：「代办」一组标题＋「替谁办」行（箭头为镜像图标 zf）', /<view class="ssec">代办<\/view>\s*<view class="mrow" bindtap="openProxy"><text>替谁办<\/text><text class="sarr"><text class="zf"><\/text><\/text><\/view>/.test(MW));
  // .lite 帧
  T('.lite：搜索条白底、胶囊平色、选中无模糊', /#FFFEFC/.test((rule(SC, '.sb.lite') || {}).background || '') && /#E4E2DE/.test((rule(SC, '.chip.lite') || {}).background || '') && (rule(SC, '.chip.on.lite') || {})['backdrop-filter'] === 'none');
  // 字号、间距
  const all = (SC + BC).replace(/\/\*[\s\S]*?\*\//g, '').replace(/box-shadow:[^;}]*/g, '').replace(/\.mag[^{]*\{[^}]*\}/g, '');
  const fsz = {}; all.replace(/font-size:\s*([^;}]+)/g, (s, v) => { fsz[v.trim()] = 1; return s; });
  T('字号只用 fs-1(24)／fs-3(32)，≥12', Object.keys(fsz).sort().join() === 'var(--fs-1),var(--fs-3)');
  const bads = []; all.replace(/(-?\d+(?:\.\d+)?)rpx/g, (s, v) => { v = Math.abs(+v); if (v > 4 && v % 8 !== 0 && [12, 20, 28, 36, 44, 999].indexOf(v) < 0) bads.push(s); return s; });
  T('rpx 取 8 的倍数（排版值 12／20／28／36／44 与 1～4 细节除外）' + (bads.length ? ' 违例：' + bads.join(',') : ''), bads.length === 0);
  T('无说明性灰字：组件文案只在白名单内', (() => {
    const txt = (SW + BW).replace(/<!--[\s\S]*?-->/g, '').replace(/\{\{[^}]*\}\}/g, '#').replace(/<[^>]*>/g, '|').split('|').map(s => s.trim()).filter(Boolean);
    const ok = ['搜索', '按岗位', '按单位', '加载中', '读取失败，点一下重试', '没有找到「#」', '没有可代办的人', '✕', '#', '正在替', '办', '退出代办'];
    return txt.every(t => ok.indexOf(t) >= 0 || /^[#✕\s]+$/.test(t));
  })());
  T('无「·」串数字', !/[0-9]·[0-9]/.test(SW + BW));
  // 冻结区
  let diff = ''; try { diff = require('child_process').execSync('git diff --stat 2c67eb5e^ -- miniprogram/pages/wxtask miniprogram/utils/role.js', { cwd: ROOT }).toString().trim(); } catch (e) { diff = 'ERR'; }
  // 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
let dRole = ''; try { dRole = require('child_process').execSync('git diff --stat 2c67eb5e^ -- miniprogram/utils/role.js', { cwd: ROOT }).toString().trim(); } catch (e) { dRole = 'ERR'; }
  // 问1184-02 用户令删寄存货页：role.js 容许且只容许删掉 T.custstock（指向已删 pages/unitstock）这一行，页签 ROLE_TABS 内容和顺序零差异
  if (dRole && dRole !== 'ERR') { try { const ch = require('child_process').execSync('git diff -U0 2c67eb5e^ -- miniprogram/utils/role.js', { cwd: ROOT }).toString().split('\n').filter(l => /^[-+]/.test(l) && !/^(---|\+\+\+)/.test(l)); if (ch.length === 1 && /^-\s+custstock:\s*\{\s*path:\s*'\/pages\/unitstock\/index'/.test(ch[0])) dRole = ''; } catch (e) { dRole = 'ERR'; } }
  T('冻结区：pages/wxtask、utils/role.js 对基线零差异（wxtask 仅问1017 出货单位两笔那几行除外）', dRole === '' && diff !== 'ERR' && (diff === '' || require('./_wx1017.js').only1017('2c67eb5e^')));
  return out;
}

// ================= 反证清单 =================
const MUTS = [
  { g: 1, n: '①a 入口从 isAdmin 块里跑出来（非运维可见）', m: { 'pages/mine/index.wxml': sub('<block wx:if="{{isAdmin}}">\n    <view class="ssec">代办</view>', '<block>\n    <view class="ssec">代办</view>') } },
  { g: 1, n: '①b openProxy／pickProxy 去掉 isAdmin 门', m: { 'pages/mine/index.js': src => sub('openProxy() { if (!this.data.isAdmin) return;', 'openProxy() {')(sub(/pickProxy\(e\) \{\n    if \(!this\.data\.isAdmin\) return;/, 'pickProxy(e) {')(src)) } },
  { g: 1, n: '①c isAdmin 改成人人为真', m: { 'pages/mine/index.js': sub("const admin = !!(me && me.role === 'admin');", 'const admin = true;') } },
  { g: 2, n: '②a api.js 不再带 asUid（代办不留痕）', m: { 'utils/api.js': sub(/if \(fn === 'api' && body\.asUid === undefined\) \{[^\n]*\}\n/, '') } },
  { g: 2, n: '②b 换人不清缓存（读到上一身份的数据）', m: { 'utils/proxy.js': sub("try { require('./api.js').dropCache(); } catch (e) {}", '') } },
  { g: 3, n: '③a leave() 不还身份', m: { 'utils/proxy.js': sub("switchView_('admin', false);", '') } },
  { g: 3, n: '③b 常驻条「退出代办」不调 leave', m: { 'components/proxybar/index.js': sub('proxy.leave();', '') } },
  { g: 3, n: '③c 退出不回运维首页签', m: { 'utils/proxy.js': sub("require('./go.js').goFreshHome(role);", '') } },
  { g: 3, n: '③d 退出登录不清 proxy_as', m: { 'utils/user.js': sub(", 'proxy_as'];", '];') } },
  { g: 4, n: '④a toRows 不再过滤岗位与启用状态（运维自己、停用账号进名单）', m: { 'utils/proxy.js': sub("if (!u || !u._id || GROUP_ROLES.indexOf(u.role) < 0) return;\n    if (u.status && u.status !== 'active') return;", 'if (!u || !u._id) return;') } },
  { g: 4, n: '④b GROUP_ROLES 放进 admin', m: { 'utils/proxy.js': sub("const GROUP_ROLES = ['boss',", "const GROUP_ROLES = ['admin', 'boss',") } },
  { g: 4, n: '④c 选人半屏点任意 uid 都抛 pick（不限名单）', m: { 'pages/add-tool/sheets/proxysheet/index.js': sub("const row = (this._rows || []).filter(r => r.uid === uid)[0];", "const row = { uid: uid, role: 'admin' };") } },
  { g: 4, n: '④d 搜索绕过名单（直接用整份服务端数据）', m: { 'pages/add-tool/sheets/proxysheet/index.js': sub("this._rows = proxy.toRows(Array.isArray(d) ? d : [], ROLE_NAME);", "this._rows = (Array.isArray(d) ? d : []).map(u => ({ uid: String(u._id), name: u.name, role: u.role, roleName: ROLE_NAME[u.role] || '', unit: '' }));") } }
];
const SMUTS = [
  { n: '⑤a 热区缩到 80', m: { 'pages/add-tool/sheets/proxysheet/index.wxss': sub('min-width:88rpx; height:88rpx', 'min-width:80rpx; height:80rpx') } },
  { n: '⑤b 退出钮热区缩到 80', m: { 'components/proxybar/index.wxss': sub('min-width:88rpx;height:88rpx', 'min-width:80rpx;height:80rpx') } },
  { n: '⑤c 字号写成字面 22rpx', m: { 'pages/add-tool/sheets/proxysheet/index.wxss': sub('.chip{ height:56rpx; line-height:56rpx; padding:0 24rpx; border-radius:999rpx; font-size:var(--fs-1)', '.chip{ height:56rpx; line-height:56rpx; padding:0 24rpx; border-radius:999rpx; font-size:22rpx') } },
  { n: '⑤d 间距写成 18rpx', m: { 'pages/add-tool/sheets/proxysheet/index.wxss': sub('.gap{ height:16rpx; }', '.gap{ height:18rpx; }') } },
  { n: '⑤e 搜无此人多写一句教学灰字', m: { 'pages/add-tool/sheets/proxysheet/index.wxml': sub('没有找到「{{q}}」</view>', '没有找到「{{q}}」，请换个关键词再试试</view>') } },
  { n: '⑤f 选人半屏去掉随输入的关闭确认', m: { 'pages/add-tool/sheets/proxysheet/index.wxml': sub(' confirm-close="{{!!q}}"', '') } },
  { n: '⑥a 搜索条聚焦边改回旧的 --kshp', m: { 'pages/add-tool/sheets/proxysheet/index.wxss': sub('.sb.f{ box-shadow:var(--sh-focus); }', '.sb.f{ box-shadow:var(--kshp); }') } },
  { n: '⑥b --sh-focus 去掉 44rpx 光晕', m: { 'app.wxss': sub('0 0 44rpx rgba(92,170,172,.34),', '') } },
  { n: '⑥c --sh-focus 去掉 2rpx 环', m: { 'app.wxss': sub('0 0 0 2rpx rgba(66,146,150,.34),', '') } },
  { n: '⑥d .lite 聚焦环改成 1rpx', m: { 'app.wxss': sub('--sh-focus:0 0 0 2rpx rgba(66,146,150,.5)', '--sh-focus:0 0 0 1rpx rgba(66,146,150,.5)') } },
  { n: '⑥e 补录格 .cb.f 去掉聚焦边', m: { 'pages/add-tool/sheets/manualin-sheet/index.wxss': sub('.cb.f{ background:rgba(255,255,255,.9); box-shadow:var(--sh-focus); }', '.cb.f{ background:rgba(255,255,255,.9); }') } },
  { n: '⑥f 小点去掉外环底色', m: { 'components/proxybar/index.wxss': sub('background:rgba(92,170,172,.22);color', 'background:none;color') } },
  { n: '⑥g .lite 退出钮去掉 --sh-out', m: { 'components/proxybar/index.wxss': sub('.pbar.lite .out{ background:#FFFEFC;box-shadow:var(--sh-out); }', '.pbar.lite .out{ background:#FFFEFC; }') } },
  { n: '⑤g .lite 常驻条保留模糊', m: { 'components/proxybar/index.wxss': sub('-webkit-backdrop-filter:none;backdrop-filter:none; }\n.l{', ' }\n.l{') } }
];

(async () => {
  let bad = 0, n = 0;
  const say = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  console.log('— 正常（未改坏）—');
  const base = (await scenario(null)).concat(staticChecks(null));
  base.forEach(r => say(r.ok, '[' + r.g + '] ' + r.m));
  say(driftErr.length === 0, '改坏锚点无漂移');
  console.log('— 反证：改坏源码，对应组必须变红 —');
  for (const x of MUTS) {
    const r = await scenario(x.m);
    const red = r.filter(y => y.g === x.g && !y.ok);
    say(red.length > 0, '反证 ' + x.n + '：变红 ' + red.length + ' 项' + (red[0] ? '（如：' + red[0].m.slice(0, 28) + '）' : ''));
  }
  for (const x of SMUTS) {
    const r = staticChecks(x.m);
    const red = r.filter(y => !y.ok);
    say(red.length > 0, '反证 ' + x.n + '：变红 ' + red.length + ' 项' + (red[0] ? '（如：' + red[0].m.slice(0, 28) + '）' : ''));
  }
  say(driftErr.length === 0, '反证锚点全部命中源码' + (driftErr.length ? '，漂移：' + driftErr.join(' | ') : ''));
  console.log(bad ? '\n❌ d5000 ' + bad + ' 项不对' : '\n✅ d5000 全部通过（' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ d5000 异常', e && e.stack || e); process.exit(1); });
