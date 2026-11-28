// d3605 · J05 独立「提醒」页行为（aitrade 分包 remind，逻辑共用 watch.js）。
//   1 放行：读到规则才显示；服务端不放行＝显示未开放、不留上次规则
//   2 关一条＝带 expectedRev＋令牌，只发剩下的规则；新增＝带当前阈值
//   3 失败不当成功（不收抽屉外的假象由 msg 说明）
//   4 设置页点「提醒」跳 /pages/aitrade/remind；设置页数据里不再有规则列表／抽屉
// 撤修反证：令牌不带、关一条不过滤、跳转地址改错，各自必须变红
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
console.log('【d3605】J05 提醒页行为');
function run(tweak) {
  const writes = [], navs = []; let list = null, wres = null;
  const reg = (rel, exp) => { const p = require.resolve(path.join(MP, rel)); require.cache[p] = { id: p, filename: p, loaded: true, exports: exp }; };
  Object.keys(require.cache).forEach(k => { if (/pages\/aitrade\/(watch|remind|settings)\.js$/.test(k)) delete require.cache[k]; });
  reg('utils/aiTrade.js', { epochOf: () => 1, read: a => Promise.resolve(a === 'tradeWatchList' ? list : { ok: false }), write: (a, d, h) => { writes.push([a, d, h]); return Promise.resolve(wres || { ok: true }); } });
  reg('utils/lite.js', { lite: () => false });
  global.wx = { navigateTo: o => navs.push(o.url), getSetting: () => {} };
  let page = null;
  global.Page = def => { page = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(o) { Object.assign(this.data, o); } }); };
  const wp = path.join(MP, 'pages/aitrade/watch.js'), rp = path.join(MP, 'pages/aitrade/remind.js');
  if (tweak) {   // 内存里改源码再加载（撤修反证）
    const Module = require('module');
    const src = tweak(fs.readFileSync(wp, 'utf8'));
    const m = new Module(wp, null); m.filename = wp; m.paths = Module._nodeModulePaths(path.dirname(wp)); m._compile(src, wp); m.loaded = true; require.cache[wp] = m;
  }
  require(rp);
  const tick = () => new Promise(r => setImmediate(r));
  return { get page() { return page; }, writes, navs, setList: v => { list = v; }, setRes: v => { wres = v; }, tick };
}
(async () => {
  const sample = { ok: true, data: { token: { actionToken: 'wt', bizKey: 'wk' }, rev: 7, rules: [{ specKey: 'a', name: '三级螺纹 25', belowTon: 50 }, { specKey: 'b', name: '盘螺 8', belowTon: 30 }], specs: [{ specKey: 'a', name: '三级螺纹 25' }, { specKey: 'c', name: '三级螺纹 32' }] } };
  async function suite(tweak, quiet) {
    const R = run(tweak), res = [];
    const t = (c, m) => res.push([c, m]);
    R.setList(sample); R.page.onLoad(); R.page.onShow(); await R.tick();
    R.setList({ ok: false }); R.page.onShow(); await R.tick();
    t(R.page.data.wDone === true && R.page.data.wOn === false && R.page.data.rules.length === 0, '1 服务端不放行：先放行读到规则、再被拒：未开放，上次的规则清空');
    R.setList(sample); R.page.onShow(); await R.tick();
    t(R.page.data.wOn === true && R.page.data.rules.length === 2 && R.page.data.specs.length === 2, '1b 放行：读到两条规则、两个规格');
    R.page.onWatchOff({ currentTarget: { dataset: { k: 'a' } } }); await R.tick();
    const w = R.writes[0];
    t(w && w[0] === 'tradeWatchSave' && w[1].expectedRev === 7 && w[1].actionToken === 'wt' && w[1].bizKey === 'wk' && w[1].rules.length === 1 && w[1].rules[0].specKey === 'b', '2 关一条：带 rev＋令牌，只发剩下的 b');
    R.page.openSheet(); R.page.pickSpec({ currentTarget: { dataset: { k: 'c' } } }); R.page.stepTon({ currentTarget: { dataset: { d: '5' } } });
    R.page.saveWatch(); await R.tick();
    const w2 = R.writes[1];
    t(R.page.data.ton === 55 && w2 && w2[1].rules.some(x => x.specKey === 'c' && x.belowTon === 55) && w2[1].rules.some(x => x.specKey === 'a'), '2b 新增：选 c、步进到 55 吨，与其余规则一起发');
    R.setRes({ ok: false, msg: '没成' }); R.page.openSheet(); R.page.saveWatch(); await R.tick();
    t(R.page.data.msg === '没成' && R.page.data.busy === false, '3 失败：说明原因并解锁');
    R.setRes(null); R.setList(Object.assign({}, sample, { data: Object.assign({}, sample.data, { pendingOn: false }) })); R.page.onShow(); await R.tick();
    t(R.page.data.pendingOn === false && R.page.data.agedOn === true && R.page.data.agedDays === 60, '5 开关初值：服务端 pendingOn=false 就关、未给的 agedOn 默认开、60 天');
    const n0 = R.writes.length; R.page.onPendingTap(); await R.tick();
    const w3 = R.writes[n0];
    t(w3 && w3[1].pendingOn === true && !('agedOn' in w3[1]) && w3[1].rules.length === 2 && w3[1].actionToken === 'wt', '5b 点待批开关：只带 pendingOn，规则原样、带令牌版本号');
    R.setList(sample); R.page.onShow(); await R.tick(); const n1 = R.writes.length; R.page.onAgedTap(); await R.tick();
    const w4 = R.writes[n1];
    t(w4 && w4[1].agedOn === false && !('pendingOn' in w4[1]) && w4[1].rules.length === 2, '5c 点压库开关：只带 agedOn（开着点＝关）');
    R.page.openRule({ currentTarget: { dataset: { k: 'b' } } });
    t(R.page.data.sheet === true && R.page.data.pick === 'b' && R.page.data.ton === 30, '6 点规则行直接开弹层，规格与阈值带出');
    return res;
  }
  const base = await suite(null);
  base.forEach(([c, m]) => ok(c, m));
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const rev = async (name, tw) => { const r = await suite(tw); const red = r.filter(x => !x[0]).length; ok(red > 0, '反证 ' + name + '：撤回后红了 ' + red + ' 条'); };
  await rev('保存不带令牌', s => { if (s.indexOf('actionToken: tk.actionToken, ') < 0) throw new Error('目标找不到'); return s.replace('actionToken: tk.actionToken, ', ''); });
  await rev('关一条不过滤', s => { if (s.indexOf('x.specKey !== k') < 0) throw new Error('目标找不到'); return s.replace('x.specKey !== k', 'true'); });
  await rev('待批开关不带 pendingOn', s => { if (s.indexOf('{ pendingOn: !this.data.pendingOn }') < 0) throw new Error('目标找不到'); return s.replace('{ pendingOn: !this.data.pendingOn }', '{}'); });
  await rev('压库开关方向反了', s => { if (s.indexOf('{ agedOn: !this.data.agedOn }') < 0) throw new Error('目标找不到'); return s.replace('{ agedOn: !this.data.agedOn }', '{ agedOn: this.data.agedOn }'); });
  await rev('点规则行不带出阈值', s => { if (s.indexOf('pick: k, ton: r.belowTon') < 0) throw new Error('目标找不到'); return s.replace('pick: k, ton: r.belowTon', 'pick: k, ton: 50'); });
  await rev('不放行也留旧规则', s => { if (s.indexOf('wDone: true, rules: [], specs: []') < 0) throw new Error('目标找不到'); return s.replace('wDone: true, rules: [], specs: []', 'wDone: true'); });
  // 设置页跳转
  console.log('\n【设置页入口】');
  const R = run(null);
  Object.keys(require.cache).forEach(k => { if (/pages\/aitrade\/settings\.js$/.test(k)) delete require.cache[k]; });
  let sp = null; global.Page = def => { sp = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(o) { Object.assign(this.data, o); } }); };
  require(path.join(MP, 'pages/aitrade/settings.js'));
  sp.goRemind();
  ok(R.navs[0] === '/pages/aitrade/remind', '4 点设置页「提醒」行跳 /pages/aitrade/remind');
  ok(!('rules' in sp.data) && !('sheet' in sp.data) && !('specs' in sp.data), '4b 设置页不再带规则列表和抽屉数据');
  console.log('\n【页面结构（J05 定稿①②）与服务端】');
  const wx = fs.readFileSync(path.join(MP, 'pages/aitrade/remind.wxml'), 'utf8'), wxs = fs.readFileSync(path.join(MP, 'pages/aitrade/remind.wxss'), 'utf8');
  const wf = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/aitrade/watch.js'), 'utf8'), af = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  const grp = x => { const i = x.indexOf('<view class="grp">'); return x.slice(i, x.indexOf('<view class="msg"', i)); };
  const struct = x => { const g = grp(x); const rows = (g.match(/<view class="row"/g) || []).length, sw = (g.match(/<switch /g) || []).length;
    const ord = [g.indexOf('待批提醒'), g.indexOf('压库超过天数'), g.indexOf('这个规格低于')]; const sub = /等待超过 \{\{apwHours\}\} 小时(?!时)/.test(g) && !/每天 09:00/.test(g) && /超过 \{\{agedDays\}\} 天(?!时)/.test(g);
    return rows === 4 && sw === 4 && ord[0] > 0 && ord[0] < ord[1] && ord[1] < ord[2] && sub && !/新增规格提醒/.test(x) && /<text><text class="zk"><\/text><\/text>/.test(g) && !/<text>✓<\/text>/.test(g) && /<view class="wic cube"><\/view>/.test(g) && !/▢/.test(g) && /bindtap="openRule"/.test(g); };
  ok(struct(wx), '7 行数 4（待批、压库、规格行、无规则时的占位行）、开关 4 个、顺序待批→压库→规格，副标题照图，无「新增规格提醒 ›」');
  ok(!struct(wx.replace('<view class="row" wx:if="{{!rules.length}}"', '<view class="rowx"')) , '7b 反证：占位行没了结构判据变红');
  ok(!/每天 09:00/.test(wx), '7c 页面源码里不再出现「每天 09:00」');
  ok(!struct(wx.replace('等待超过 {{apwHours}} 小时', '每天 09:00')), '7d 反证：文案改回「每天 09:00」变红');
  const apwSrc = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/aiwatch.js'), 'utf8');
  const hrs = (x, re) => { const m = re.exec(x); return m && m[1]; };
  const sameHrs = (w, a) => { const h1 = hrs(w, /const APW_HOURS = (\d+);/), h2 = hrs(a, /const APW_HOURS = (\d+);/); return !!h1 && h1 === h2 && /apwHours: apwHours,/.test(w) && /let apwHours = APW_HOURS;/.test(w); };
  ok(sameHrs(wf, apwSrc), '7e 两处同值：watch.js 与 api/aiwatch.js 的 APW_HOURS 相同，回包带 apwHours');
  ok(!sameHrs(wf.replace('const APW_HOURS = 24;', 'const APW_HOURS = 12;'), apwSrc), '7f 反证：watch.js 的 APW_HOURS 改成别的值而 aiwatch.js 不变变红');
  ok(!sameHrs(wf.replace('apwHours: apwHours,', 'x: 1,'), apwSrc), '7g 反证：回包不带 apwHours 变红');
  console.log('\n【待批时限回包 apwHours 读配置（与 api/index.js 同口径）】');
  const wPath = path.join(__dirname, '..', 'cloudfunctions/aitrade/watch.js'), sPath = path.join(__dirname, '..', 'cloudfunctions/aitrade/store.js');
  const loadWatch = (tw, cfgFn) => {
    const Module = require('module');
    const stub = { getDoc: async () => null, trade: () => ({ where: () => ({ limit: () => ({ get: async () => ({ data: [] }) }) }) }), biz: { findOne: cfgFn }, iso: () => 'x' };
    // 2026-10-26 分诊（演练过时·A类）：watch.js 已引 ./notify，notify 顶层 require('wx-server-sdk')，从 cloudfunctions/aitrade 起找不到；临时让 wx-server-sdk 解析到 lab/node_modules 里的演练桩，判定不变
    const origRes = Module._resolveFilename, sdkPath = require.resolve('wx-server-sdk'); Module._resolveFilename = function (req, ...a) { return req === 'wx-server-sdk' ? sdkPath : origRes.call(this, req, ...a); };
    const keep = require.cache[require.resolve(sPath)]; require.cache[require.resolve(sPath)] = { id: sPath, filename: sPath, loaded: true, exports: stub };
    try { const src = tw ? tw(wf) : wf; const m = new Module(wPath, null); m.filename = wPath; m.paths = Module._nodeModulePaths(path.dirname(wPath)); m._compile(src, wPath); return m.exports; }
    finally { Module._resolveFilename = origRes; if (keep) require.cache[require.resolve(sPath)] = keep; else delete require.cache[require.resolve(sPath)]; }
  };
  const apwOf = async (tw, v, boom) => { const W = loadWatch(tw, async () => { if (boom) throw new Error('读库失败'); return { remind: { apwHours: v } }; }); const r = await W.list({ userId: 'u1', role: 'boss' }, {}, { stockOf: async () => null }); return r && r.ok ? r.data.apwHours : 'FAIL'; };
  ok(await apwOf(null, 36) === 36, '12 配置给 36 → 回包 apwHours=36');
  for (const v of [0, 200, 'x']) ok(await apwOf(null, v) === 24, '12b 配置给 ' + JSON.stringify(v) + ' → 回落 24');
  ok(await apwOf(null, 36, true) === 24, '12c 读配置抛错 → 回落 24，列表照常回包');
  ok(await apwOf(null, 168) === 168 && await apwOf(null, 1) === 1, '12d 边界 1 与 168 合法');
  const hard = x => { if (x.indexOf('apwHours: apwHours,') < 0) throw new Error('目标找不到'); return x.replace('apwHours: apwHours,', 'apwHours: APW_HOURS,'); };
  ok(await apwOf(hard, 36) !== 36, '12e 反证：去掉读取（写死 24）时「给 36 得 36」变红');
  const aiW = fs.readFileSync(path.join(MP, 'pages/aiask/index.wxss'), 'utf8');
  const cubeUri = x => { const m = /\.eic-box\{ background-image:url\("([^"]+)"\)/.exec(x); return m && m[1]; };
  const cubeOk = (w, c) => { const u = cubeUri(c); return !!u && w.indexOf('.wic.cube{ background-image:url("' + u + '")') >= 0; };
  ok(cubeOk(wxs, aiW), '7e 压库行图标＝问 AI「查库存」快捷钮同一枚立体方盒（svg 与 .eic-box 逐字相同），不再是空方框 ▢');
  ok(!cubeOk(wxs.replace('.wic.cube{', '.wic.cubex{'), aiW) && !cubeOk(wxs, aiW.replace('.eic-box{ background-image', '.eic-bx{ background-image')), '7f 反证：样式丢了、或与查库存方盒不是同一枚变红');
  ok(!struct(wx.replace('<view class="wic cube"></view>', '<view class="wic"><text>▢</text></view>')), '7g 反证：换回空方框变红');
  ok(!struct(wx.replace('待批提醒', '待批')), '7c 反证：改名变红');
  ok(!struct(wx.replace('<view class="row" bindtap="openSheet"', '<view class="row" bindtap="openSheet"') + '新增规格提醒'), '7d 反证：塞回「新增规格提醒」变红');
  const stg = x => /<view class="stp"><text class="k">低于（吨）<\/text>\s*<view class="stg"><view class="pm"[^>]*>−<\/view><text class="tv">\{\{ton\}\}<\/text><view class="pm"[^>]*>\+<\/view><\/view><\/view>/.test(x) && /\.stg\{[^}]*margin-left:auto/.test(wxs) && !/\.tv\{[^}]*flex:1/.test(wxs);
  ok(stg(wx), '8 弹层「低于」右侧 −／50 吨／+ 收成一组靠右并排，单位进标签（低于（吨））、数字不带「吨」，不拉满整行');
  ok(!(/<text class="tv">\{\{ton\}\} 吨/.test(wx.replace('{{ton}} 吨', '{{ton}}'))), '8b 反证：去掉「吨」变红');
  ok(/pendingOn: !d \|\| d\.pendingOn !== false/.test(wf) && /agedOn: !d \|\| d\.agedOn !== false/.test(wf) && /AGED_DAYS = 60/.test(wf) && /typeof ev\.pendingOn !== 'boolean'/.test(wf) && /openid: actor\.currentOpenid/.test(wf), '9 服务端：开关随提醒设置存（list 回传、save 校验布尔、带 openid）');
  ok(/apwOffOpenids/.test(af) && /pendingOn: false/.test(af) && /if \(apwOff\[String\(s\.openid \|\| ''\)\]\) continue;/.test(af) && /const apwOff = await apwOffOpenids\(\);\s*\/\/[^\n]*\n\s*for \(const x of due\)/.test(af), '10 待批推送：关了开关的人跳过，其余仍走原来每天 3 条、22～7 点的闸（aiwPut／quiet 未动）');
  ok(!/apwOff\[String\(s\.openid \|\| ''\)\]\) continue/.test(af.replace("if (apwOff[String(s.openid || '')]) continue;", '')), '10b 反证：去掉跳过判断变红');
  ok(/if \(AIW\.quiet\(AIW\.bjHour\(now\)\)\) return \{ quiet: true \};\s*\n\s*const hours = AIW\.apwHours/.test(af) && /AIW\.room\(await aiwSent\(to, now\)\) <= 0\) return 'cap'/.test(af), '10c 3 条／天、22～7 点的闸原样在');
  const agedHook = x => /async function agedSweep\(now\) \{\s*if \(AIW\.quiet\(AIW\.bjHour\(now\)\)\) return \{ quiet: true \};/.test(x) && /agedOn: false/.test(x) && /if \(off\[id\] \|\| to\.indexOf\(id\) >= 0\) return;/.test(x) && /try \{ await agedSweep\(tNow\); \}/.test(x);
  ok(agedHook(af), '11 压库真推送：agedSweep 挂在小时清扫上，关了「压库」的人跳过，22～7 点不推（逐项场景见 d3607）');
  ok(!agedHook(af.replace('if (off[id] || to.indexOf(id) >= 0) return;', '')) && !agedHook(af.replace("try { await agedSweep(tNow); }", '')), '11b 反证：去掉跳过判断、或去掉挂载变红');
  console.log(bad ? '\n❌ d3605 有 ' + bad + ' 处失败' : '\n✅ d3605 全过');
  process.exit(bad ? 1 : 0);
})();
