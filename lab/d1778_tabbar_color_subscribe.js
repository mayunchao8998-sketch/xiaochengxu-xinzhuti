// -*- coding: utf-8 -*-
// d1778 · 底栏图标各自专属色（方案一「全彩」）＋切页静默攒订阅额度（2026-10-12 用户令）
// 一 每个非闻喜库角色的每个页签都有专属色（kc.js 取值、wxss 的 k-<icon> 类、-m/-d 两版图标）
// 二 闻喜库渲染与改前一致（wxml 属性表达式在 kc=false 时求值与改前基线（d91e872b）逐一相等；底栏条件仍是 list.length>1；组件 data 不带色）
// 三 切页攒额度：缓存 accept 同步调一次、非 accept 不调、失败不影响切页、闻喜库不调
// 四 反向守卫：askNotice 授权成功后不弹说明性提示语（不调 wx.getSetting、不弹 modal、不写标记），api.js 源码里无引导函数/文案
// 五 撤修反证（子进程，hook 读文件拆掉守卫，对应项必须红）
const fs = require('fs'), path = require('path'), cp = require('child_process'), vm = require('vm');
const CHILD = process.env.D1778_CHILD || '';
const ROOT = path.join(__dirname, '..');
const MP = path.join(ROOT, 'miniprogram');
const MUTS = {
  M1: ['miniprogram/custom-tab-bar/kc.js', "if (!list || list.length < 2) return", "if (!list || !list.length) return"],            // 闻喜库也上色
  M2: ['miniprogram/utils/api.js', "if (noticeItem !== 'accept' || noticeBusy) return false;", "if (noticeBusy) return false;"],                  // 非 accept 也请求
  M3: ['miniprogram/utils/api.js', "success: res => resolve(res[id] === 'accept'),", "success: res => { resolve(res[id] === 'accept'); modal({ title: '', content: '勾选「总是保持以上选择」', showCancel: false }); },"],   // 授权成功后弹提示语
  M4: ['miniprogram/custom-tab-bar/index.js', "if (this.data.kc) { try { quietNotice(); } catch (err0) {} }", "quietNotice();"],                  // 闻喜库切页也请求
  M5: ['miniprogram/utils/api.js', "success: res => resolve(res[id] === 'accept'),", "success: res => { resolve(res[id] === 'accept'); wx.getSetting({ withSubscriptions: true, success() {} }); },"]   // 授权成功后读设置
};
if (CHILD) {
  const m = MUTS[CHILD], rd = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = rd.apply(fs, arguments);
    if (!String(f).replace(/\\/g, '/').endsWith(m[0].replace('miniprogram/', 'miniprogram/'))) return s;
    const t = String(s); if (t.indexOf(m[1]) < 0) throw new Error('变异钩子找不到原文：' + m[1]);
    return t.replace(m[1], m[2]);
  };
}
const { mkPage } = require('./mpload');
const fsr = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0;
const ok = (id, c, m) => { if (!CHILD || !c) console.log('  ' + (c ? '✅ ' : '❌ ') + id + ' ' + m); if (!c) bad++; };
const only = (ids) => (id) => !CHILD || ids.indexOf(id.slice(0, 2)) >= 0;
const flush = () => new Promise(r => setTimeout(r, 15));
const ROLES = ['boss', 'keeper', 'purchase', 'sales', 'admin', 'guest'];

// 加载真 api.js（vm，同 d212 做法）：wx 全桩
function loadApi(wxo) {
  const Module = require('module');
  const f = path.join(MP, 'utils/api.js'); const src = fs.readFileSync(f, 'utf8');
  const m = { exports: {} };
  const w = Object.assign({ _store: {}, getStorageSync(k) { return this._store[k] || ''; }, setStorageSync(k, v) { this._store[k] = v; },
    getAccountInfoSync: () => ({ miniProgram: { appId: 'wx6522e339a13645ea' } }), showModal() {}, cloud: { callFunction: async () => ({ result: {} }) } }, wxo);
  const fn = vm.runInThisContext(Module.wrap(src), { filename: f });
  const prev = globalThis.wx; globalThis.wx = w;
  const req = (i) => { if (i === './role.js' || /utils\/role/.test(i)) return { getRole: () => w._role || 'keeper', tabsOf: (r) => require(path.join(MP, 'utils/role.js')).tabsOf(r) }; return require(path.resolve(path.dirname(f), i)); };
  try { fn.call(m.exports, m.exports, req, m, f, path.dirname(f)); } catch (e) { globalThis.wx = prev; throw e; }
  globalThis.wx = prev;
  return { api: m.exports, w };
}

(async () => {
  const KC = require(path.join(MP, 'custom-tab-bar/kc.js'));
  const ROLE = require(path.join(MP, 'utils/role.js'));
  const wxss = fsr('miniprogram/custom-tab-bar/index.wxss'), wxml = fsr('miniprogram/custom-tab-bar/index.wxml');

  // ── 一 每个角色每个页签都有专属色
  if (only('一')('一')) {
    const seen = {};
    let allOk = true, n = 0;
    ROLES.forEach(r => {
      const list = ROLE.tabsOf(r);
      list.forEach((t, i) => {
        n++;
        const p = KC.paint(list, i, r);
        const c = KC.T[t.icon];
        const good = p.kc === true && p.kcs.length === list.length && /--l:#[0-9A-F]{6};/i.test(p.kcs[i]) && /--pgt:rgba/.test(p.kcp) && /--pgf:#/.test(p.kcp) && !!c
          && wxss.indexOf('.kc .it.k-' + t.icon + ' { --d: ' + c.d + ';') >= 0
          && fs.existsSync(path.join(MP, 'images/tab', t.icon + '-m.png')) && fs.existsSync(path.join(MP, 'images/tab', t.icon + '-d.png'));
        if (!good) { allOk = false; console.log('     缺：' + r + '/' + t.icon); }
        seen[t.icon] = seen[t.icon] || c.m + '|' + c.d;
        if (seen[t.icon] !== c.m + '|' + c.d) allOk = false;   // 同一图标同色
      });
    });
    ok('一a', allOk && n >= 20, '非闻喜库 6 个角色共 ' + n + ' 个页签，每个都有专属色（kc/文字色/选中块变量/降级色/k- 类/-m -d 图标）');
    const want = { board: ['#7993C1', '#274172'], add: ['#6DA07D', '#0A502B'], inout: ['#B9846B', '#683012'], list: ['#A88F5C', '#563E00'], settle: ['#57A19C', '#004D4A'], mine: ['#AF81A5', '#5E2E56'], approve: ['#9789BB', '#49366B'], plan: ['#8E9964', '#3E4800'], spot: ['#5D9CB5', '#004A60'], myplan: ['#BB7F88', '#692B37'] };
    ok('一b', Object.keys(want).every(k => KC.T[k] && KC.T[k].m === want[k][0] && KC.T[k].d === want[k][1]), '十个图标的 m/d 色同定稿预览取值');
    // 2026-10-17：60f4c53a R14 白屏重载去掉了选中块的 kcsheen 扫光（模糊 blur(10px) 留着，只去 saturate），这里改判扫光不再出现，其余照旧
    ok('一c', /\.kc \.pillg \{[^}]*backdrop-filter: blur\(10px\)[^}]*rgba\(255,255,255,\.9\)/s.test(wxss) && /\.kc\.lt \.pillg, \.kc\.lite \.pillg \{[^}]*backdrop-filter: none/.test(wxss) && /prefers-reduced-motion:no-preference\)\{[\s\S]*k-board \.ic \{ animation/.test(wxss) && !/kcsheen/.test(wxss), '选中块是带模糊的半透明玻璃（高光/亮边），有降级帧，动效全在「无偏好」媒体查询内（减少动态效果时停）；扫光已按 R14 去掉');
    ok('一d', !/\.kc [^{]*\{[^}]*background(-color)?: #[0-9A-Fa-f]{3,6};[^}]*\}/.test(wxss.slice(wxss.indexOf('==KC')).replace(/\.kc\.lt[^{]*\{[^}]*\}/g, '')), '一 .kc 下除降级帧外没有实心色块背景');
    ok('一e', /name\.png|k-\{\{|'k-' \+ item\.icon/.test(wxml) && /kcs\[index\]/.test(wxml) && /kcp/.test(wxml), '一 wxml 挂了每项 k-<icon> 类、每项 style、选中块变量');
  }

  // ── 二 闻喜库渲染与改前一致
  if (only('二')('二')) {
    let old = ''; try { old = cp.execFileSync('git', ['show', 'd91e872b:miniprogram/custom-tab-bar/index.wxml'], { cwd: ROOT, encoding: 'utf8' }); } catch (e) {}
    const attrs = (s) => { const o = {}; (s.match(/(class|src|style|wx:if)="[^"]*"/g) || []).forEach(a => { const k = a.split('=')[0]; (o[k] = o[k] || []).push(a.slice(k.length + 2, -1)); }); return o; };
    const evalT = (t, d) => t.replace(/\{\{([^}]*)\}\}/g, (_, e) => { try { return String(new Function('d', 'with(d){return (' + e + ')}')(d)); } catch (x) { return 'ERR'; } });
    const norm = (s) => s.replace(/\s+/g, ' ').trim();
    const wl = ROLE.tabsOf('wenxi');
    const d0 = { kc: false, kcs: [], kcp: '', lite: false, old: false, lt: false, aiShow: false, aiAnim: false, kb: false, hide: false, stacked: false, list: wl, selected: 0, pillW: 100, from: 0, moving: false, todo: 0 };
    let same = !!old, diffs = [];
    const A = attrs(wxml), B = attrs(old);
    Object.keys(B).forEach(k => B[k].forEach((t, i) => {
      const dd = Object.assign({ item: wl[0], index: 0 }, d0);
      if (k === 'wx:if') { if (evalT(t, dd).trim() !== evalT(A[k][i], dd).trim()) { same = false; diffs.push(k + '#' + i); } return; }
      if (!A[k] || norm(evalT(t, dd).replace(/ERR/g, '')) !== norm(evalT(A[k][i] || '', dd).replace(/ERR/g, ''))) { same = false; diffs.push(k + '#' + i); }
    }));
    ok('二a', same && A['class'].length === B['class'].length && A['src'].length === B['src'].length && (A['style'] || []).length - (B['style'] || []).length === 1, '闻喜库（kc=false）：wxml 每个 class/src/wx:if 属性求值与改前基线（d91e872b）逐一相等（空白归一）' + (diffs.length ? '：' + diffs.join(',') : ''));
    ok('二b', ROLE.tabsOf('wenxi').length === 1 && /wx:if="\{\{list\.length > 1 && !stacked\}\}"/.test(wxml), '闻喜库只有一个页签、底栏条件仍是 list.length>1（整条不渲染）');
    const p = KC.paint(ROLE.tabsOf('wenxi'), 0, 'wenxi');
    ok('二c', p.kc === false && p.kcs.length === 0 && p.kcp === '', '闻喜库 paint：kc=false、无 style、无选中块变量');
    globalThis.wx._store = { user_role: 'wenxi' }; globalThis.getCurrentPages = () => [{ route: 'pages/wxtask/index' }];
    const tb = mkPage('custom-tab-bar/index.js', { call: async () => ({}) }); tb.created();
    ok('二d', tb.data.kc === false && JSON.stringify(tb.data.kcs) === '[]' && tb.data.kcp === '' && tb.data.list.length === 1, '闻喜库组件首帧 data：kc=false、无色');
  }

  // ── 三 切页攒额度
  if (only('三')('三')) {
    const mkTb = (role, calls) => {
      globalThis.wx._store = { user_role: role }; globalThis.getCurrentPages = () => [{ route: role === 'guest' ? 'pages/customer/index' : 'pages/stock/index' }];
      const wxs = []; globalThis.wx.switchTab = (o) => wxs.push(['switchTab', o.url]); globalThis.wx.reLaunch = (o) => wxs.push(['reLaunch', o.url]);
      const tb = mkPage('custom-tab-bar/index.js', { call: async () => ({}), quietNotice: () => { calls.n++; if (calls.boom) throw new Error('boom'); return true; }, readNoticeSetting: () => { calls.r++; } });
      const M = tb.methods || {}; Object.keys(M).forEach(k => { tb[k] = M[k].bind(tb); });
      tb.created();   // 真机里 created 先于一切；mkPage 不自动跑
      return { tb, wxs };
    };
    let calls = { n: 0, r: 0 }, t = mkTb('keeper', calls);
    t.tb.attached(); await flush();
    ok('三a', calls.r >= 1, '三 非闻喜库：attached 时预读订阅设置缓存（' + calls.r + ' 次）');
    t.tb.onTap({ currentTarget: { dataset: { i: 1 } } });
    ok('三b', calls.n === 1 && t.wxs.length === 1, '三 点页签：同步调 quietNotice 一次且照常切页（调 ' + calls.n + ' 次，导航 ' + t.wxs.length + ' 次）');
    calls = { n: 0, r: 0, boom: true }; t = mkTb('keeper', calls);
    let threw = false; try { t.tb.onTap({ currentTarget: { dataset: { i: 2 } } }); } catch (e) { threw = true; }
    ok('三c', !threw && t.wxs.length === 1, '三 quietNotice 抛错：吞掉，切页照常');
    calls = { n: 0, r: 0 }; t = mkTb('boss', calls); t.tb.onTap({ currentTarget: { dataset: { i: 0 } } });
    ok('三d', calls.n === 1, '三 领导角色同样走');
    calls = { n: 0, r: 0 }; t = mkTb('wenxi', calls); t.tb.attached(); t.tb.refresh();
    t.tb.onTap({ currentTarget: { dataset: { i: 0 } } });
    ok('三e', calls.n === 0 && calls.r === 0, '三 闻喜库：切页与预读都不走（调 ' + calls.n + '/' + calls.r + ' 次）');

    // 真 api.js：缓存状态决定是否请求
    const mkApi = (item, o) => {
      const log = { req: 0, get: 0 };
      const r = loadApi(Object.assign({
        getSetting(op) { log.get++; Promise.resolve().then(() => op.success({ subscriptionsSetting: { mainSwitch: true, itemSettings: item === undefined ? {} : { 'OkjyRpAkO5kCFnX-j7QWh4Yy_6aIUIZpeAfcEXM-Sjw': item } } })); },
        requestSubscribeMessage(op) { log.req++; Promise.resolve().then(() => { if (o && o.fail) { op.fail({ errMsg: 'x' }); } else op.success({ 'OkjyRpAkO5kCFnX-j7QWh4Yy_6aIUIZpeAfcEXM-Sjw': 'accept' }); op.complete && op.complete(); }); }
      }, o && o.wx));
      return Object.assign(r, { log });
    };
    let a = mkApi('accept'); globalThis.wx = a.w; a.api.readNoticeSetting(true); await flush();
    const r1 = a.api.quietNotice(), r2 = a.api.quietNotice();
    ok('三f', r1 === true && a.log.req === 1, '三 缓存为 accept：tap 同步请求一次（' + a.log.req + '）');
    ok('三g', r2 === false && a.log.req === 1, '三 请求在途时再点不叠加');
    await flush();
    for (const [nm, v] of [['无记录', undefined], ['reject', 'reject'], ['ban', 'ban']]) {
      a = mkApi(v); globalThis.wx = a.w; a.api.readNoticeSetting(true); await flush();
      const r = a.api.quietNotice();
      ok('三h', r === false && a.log.req === 0, '三 缓存「' + nm + '」：不请求，不弹窗（' + a.log.req + '）');
    }
    a = mkApi('accept', { fail: true }); globalThis.wx = a.w; a.api.readNoticeSetting(true); await flush();
    let tr = false; try { a.api.quietNotice(); await flush(); } catch (e) { tr = true; }
    ok('三i', !tr, '三 requestSubscribeMessage 失败：静默吞掉');
    a = mkApi('accept', { wx: { getSetting: undefined, requestSubscribeMessage: undefined } }); globalThis.wx = a.w; a.api.readNoticeSetting(true);
    ok('三j', a.api.quietNotice() === false, '三 接口不存在：静默返回 false，不抛');
    a = mkApi('accept', { wx: { getSetting(op) { throw new Error('x'); } } }); globalThis.wx = a.w;
    let t2 = false; try { a.api.readNoticeSetting(true); } catch (e) { t2 = true; }
    ok('三k', !t2, '三 读设置抛错：静默');
  }

  // ── 四 反向守卫：askNotice 授权成功后不出说明性提示语
  if (only('四')('四')) {
    const mk = (role, item) => {
      const mods = []; const log = { get: 0 }; const b = loadApi({ _role: role,
        getSetting(op) { log.get++; Promise.resolve().then(() => op.success({ subscriptionsSetting: { itemSettings: item === undefined ? {} : { 'OkjyRpAkO5kCFnX-j7QWh4Yy_6aIUIZpeAfcEXM-Sjw': item } } })); },
        requestSubscribeMessage(op) { Promise.resolve().then(() => op.success({ 'OkjyRpAkO5kCFnX-j7QWh4Yy_6aIUIZpeAfcEXM-Sjw': 'accept' })); },
        showModal(o) { mods.push(o); } });
      return Object.assign(b, { mods, log });
    };
    const apiSrc = fsr('miniprogram/utils/api.js');
    ok('四a', !/noticeHintOnce/.test(apiSrc) && !/NOTICE_HINT_KEY|noticeAlwaysHint/.test(apiSrc), '四 api.js 源码不含 noticeHintOnce / 标记键');
    const codeOnly = apiSrc.split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');   // 去掉整行注释（quietNotice 的说明注释里合法提到该设置项名）
    ok('四b', !/总是保持以上选择/.test(codeOnly) && !/以后有消息都能收到/.test(apiSrc), '四 api.js 代码里不含「总是保持以上选择」提示文案（modal 文案）');
    for (const [role, item] of [['sales', undefined], ['sales', 'accept'], ['wenxi', undefined]]) {
      const m = mk(role, item); globalThis.wx = m.w;
      const r = await m.api.askNotice(); await flush();
      ok('四c', r === true && m.mods.length === 0 && m.log.get === 0 && !m.w._store.noticeAlwaysHint,
        '四 ' + role + '/' + (item || '无记录') + '：askNotice 允许后照常返回 true，不调 wx.getSetting、不弹 modal、不写标记（getSetting ' + m.log.get + ' 次，modal ' + m.mods.length + ' 次）');
    }
  }

  // ── 五 撤修反证
  if (!CHILD) {
    const want = { M1: '一', M2: '三', M3: '四', M4: '三', M5: '四' };
    for (const k of Object.keys(MUTS)) {
      const o = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D1778_CHILD: k }), encoding: 'utf8' });
      const red = o.status !== 0 && /❌/.test(o.stdout || '');
      ok('五' + k, red, '五 撤修反证 ' + k + '（' + MUTS[k][0].split('/').pop() + ' 拆守卫）→ 必须红' + (red ? '' : '（没红：' + (o.stdout || o.stderr).slice(0, 200) + '）'));
    }
  }
  if (!CHILD) console.log(bad ? '❌ d1778 有 ' + bad + ' 项红' : '✅ d1778 全绿');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常 ' + (e && e.stack || e)); process.exit(1); });
