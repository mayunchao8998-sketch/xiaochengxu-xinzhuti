// 问598：入库入口态不亮底部提交条（.dock）。
// 真机现象（11-05 作图看问593 时报）：运维账号进「入库」，入口格＋「本月出货（吨）」卡下面压着「总重 吨／项数／登记人／提交」条。
// 根因：role.js isKeeper／isSales 都含 admin → onShow 里 showForm＝cIn 为真、isSalesView＝cOut 也为真，
//       入库表单排在业务经理视图下面，提交条固定在屏底却只看 showForm，入口态就亮。
// 修法（只修状态，不动卡片和样式）：提交条条件加 formSeen——表单区（.basic-card）顶边进到屏底让出线以上才亮，往回滚到入口态再灭。
// 本演练：①两页 wxml 提交条条件；②运维 onShow 复现根因（showForm、isSalesView 同为真）且入口态不亮；
//        ③观察器回调：顶边在线下不亮、过线亮、滚过顶仍亮、滚回入口态灭；④业务经理直发、清空补录跟着重判；⑤工具页同一份；⑥反证。
const fs = require('fs'), path = require('path');
const { mkPage, ROOT } = require('./mpload');
const tick = () => new Promise(r => setImmediate(r));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) bad++; };

const dockIf = rel => { const s = fs.readFileSync(path.join(ROOT, rel), 'utf8'); const m = /<view class="dock" wx:if="\{\{([^}]*)\}\}"/.exec(s); return m ? m[1] : null; };
// 按 wxml 原文条件求值（只认 a && b 这种与式）
const lit = (cond, d) => cond.split('&&').map(x => x.trim()).every(k => !!d[k]);

function fakeIO(page) {
  const box = { cb: null, sel: null, margins: null, dis: 0 };
  page.createIntersectionObserver = () => {
    const io = { relativeToViewport(m) { box.margins = m; return io; }, observe(sel, cb) { box.sel = sel; box.cb = cb; }, disconnect() { box.dis++; } };
    return io;
  };
  return box;
}
// 屏高 812，屏底让出线 = 812 - 160
const fire = (box, top) => box.cb({ intersectionRatio: top < 652 && top > -400 ? 1 : 0, boundingClientRect: { top, bottom: top + 400 }, relativeRect: { top: 0, bottom: 652 } });

async function run(rel, srcReplace, quiet) {
  let n = 0; const o = (c, m) => { if (!c) n++; if (!quiet) ok(c, m); };
  const tag = rel.indexOf('add-tool') >= 0 ? '工具页' : '原页';
  // ② 运维 onShow：复现根因，入口态不亮
  wx._store = { user_role: 'admin' };
  const p = mkPage(rel, { call: async () => ({}), srcReplace });
  p.getTabBar = () => null;
  const box = fakeIO(p);
  try { p.onLoad && p.onLoad({}); p.onShow(); } catch (e) { o(false, tag + ' onShow 跑通（' + e.message + '）'); return n; }
  await tick(); await tick();
  o(p.data.showForm === true && p.data.isSalesView === true, tag + ' 根因复现：运维 showForm、isSalesView 同为真（表单排在本月出货卡下面）');
  o(box.sel === '.basic-card' && box.margins && box.margins.bottom === -160, tag + ' 表单渲染后挂观察器：盯 .basic-card、屏底让出 160');
  const cond = dockIf(rel.replace(/index\.js$/, 'index.wxml'));
  o(p.data.formSeen === false && !lit(cond, p.data), tag + ' 入口态（观察器没回调）提交条不亮');
  // ③ 回调四态
  if (box.cb) {
    fire(box, 900); o(p.data.formSeen === false && !lit(cond, p.data), tag + ' 表单顶边在屏底让出线以下：不亮');
    fire(box, 500); o(p.data.formSeen === true && lit(cond, p.data), tag + ' 表单顶边过线：亮');
    fire(box, -450); o(p.data.formSeen === true && lit(cond, p.data), tag + ' 表单顶边滚过屏顶（在填货物明细）：仍亮');
    fire(box, 700); o(p.data.formSeen === false && !lit(cond, p.data), tag + ' 滚回入口态：灭');
  } else o(false, tag + ' 观察器没挂上，回调四态没法核');
  // 库管：表单紧跟入口格，顶边一进线照常亮
  wx._store = { user_role: 'keeper' };
  const k = mkPage(rel, { call: async () => ({}), srcReplace }); k.getTabBar = () => null; const kb = fakeIO(k);
  k.onLoad && k.onLoad({}); k.onShow(); await tick(); await tick();
  o(k.data.showForm === true && k.data.isSalesView === false && k.data.formSeen === false, tag + ' 库管入口态：表单开、提交条先不亮');
  if (kb.cb) { fire(kb, 600); o(lit(cond, k.data), tag + ' 库管表单顶边过线：亮'); } else o(false, tag + ' 库管观察器没挂上');
  // ④ 业务经理：入口态无表单；点直发表单展开要挂观察器；清空补录回入口态灭
  wx._store = { user_role: 'sales' };
  const s = mkPage(rel, { call: async () => ({}), srcReplace }); s.getTabBar = () => null; const sb = fakeIO(s);
  s.onLoad && s.onLoad({}); s.onShow(); await tick(); await tick();
  o(s.data.showForm === false && !lit(cond, s.data) && sb.sel === null, tag + ' 业务经理入口态：无表单、不挂观察器、不亮');
  s.goDirect(); await tick(); await tick();
  o(sb.sel === '.basic-card', tag + ' 业务经理点直发：表单展开后挂观察器');
  if (sb.cb) { fire(sb, 400); o(lit(cond, s.data), tag + ' 直发表单顶边过线：亮'); } else o(false, tag + ' 直发观察器没挂上');
  s.closeDirect(); await tick(); await tick();
  o(s.data.showForm === false && s.data.formSeen === false && !lit(cond, s.data), tag + ' 关直发回入口态：灭、formSeen 复位');
  // 老基础库没有观察器：照旧亮（不因修这个把提交弄没）
  wx._store = { user_role: 'keeper' };
  const old = mkPage(rel, { call: async () => ({}), srcReplace }); old.getTabBar = () => null;
  old.onLoad && old.onLoad({}); old.onShow(); await tick(); await tick();
  o(old.data.formSeen === true && lit(cond, old.data), tag + ' 没有观察器的老基础库：提交条照旧亮');
  // 离页断开
  const before = box.dis; p.onUnload(); o(box.dis > before, tag + ' 离页断开观察器');
  [k, s, old].forEach(x => { try { x.onUnload(); } catch (e) {} });   // 停各页轮询，进程才退得出
  return n;
}

(async () => {
  console.log('问598 入库入口态不亮提交条');
  // ① 两页提交条条件
  for (const w of ['pages/add/index.wxml', 'pages/add-tool/index.wxml']) {
    const c = dockIf(w);
    ok(!!c && c.split('&&').map(x => x.trim()).indexOf('formSeen') >= 0 && c.split('&&').map(x => x.trim()).indexOf('showForm') >= 0, w + ' 提交条条件含 showForm 与 formSeen（' + c + '）');
  }
  ok(!/\.dock|\.sa-hero|\.s-recent/.test(require('child_process').execSync('git diff HEAD -- miniprogram/pages/add/index.wxss miniprogram/pages/add-tool/index.wxss', { cwd: path.join(ROOT, '..'), encoding: 'utf8' })), '没动卡片和提交条样式（两页 wxss 对 HEAD 无 .dock／.sa-hero／.s-recent 改动）');
  await run('pages/add/index.js');
  await run('pages/add-tool/index.js');

  // ⑥ 反证（原页源码换回旧样／改坏，必须红）
  console.log('反证：');
  const X = [
    ['X1 初值改亮', [{ from: "    formSeen: false,  ", to: "    formSeen: true,  " }]],
    ['X2 判线恒真（入口态也亮）', [{ from: 'r.boundingClientRect.top < r.relativeRect.bottom', to: 'true' }]],
    ['X3 只认相交（滚过顶就灭）', [{ from: 'r.boundingClientRect.top < r.relativeRect.bottom', to: 'r.intersectionRatio > 0' }]],
    ['X4 onShow 不挂观察器', [{ from: 'this.setData({}, () => this._watchForm());', to: '' }]],
    ['X5 直发不重判', [{ from: 'if (this.fetchDayPrices) this.fetchDayPrices(); this._watchForm();', to: 'if (this.fetchDayPrices) this.fetchDayPrices();' }]],
    ['X6 关表单不复位', [{ from: "if (!this.data.showForm) { if (this.data.formSeen) this.setData({ formSeen: false }); return; }", to: 'if (!this.data.showForm) return;' }]],
    ['X7 不让屏底', [{ from: 'relativeToViewport({ bottom: -FORM_EDGE_PX })', to: 'relativeToViewport({ bottom: 0 })' }]],
    ['X8 离页不断开', [{ from: 'if (this._fio) { try { this._fio.disconnect(); } catch (e) {} this._fio = null; } },\n', to: '},\n' }]],
  ];
  for (const [name, rep] of X) {
    let n; try { n = await run('pages/add/index.js', rep, true); } catch (e) { n = /找不到原文/.test(e.message) ? -1 : 1; }
    ok(n > 0, name + (n > 0 ? '：红 ' + n + ' 条' : n < 0 ? '：锚点找不到' : '：没红'));
  }
  // wxml 反证：提交条条件回到只看 showForm，入口态必亮
  for (const w of ['pages/add/index.wxml', 'pages/add-tool/index.wxml']) {   // 两页 wxml 原文把提交条条件换回旧样，入口态（运维 showForm 真、formSeen 假）必亮
    const t = fs.readFileSync(path.join(ROOT, w), 'utf8'), from = '<view class="dock" wx:if="{{showForm && formSeen}}"';
    const mt = t.indexOf(from) < 0 ? null : t.replace(from, '<view class="dock" wx:if="{{showForm}}"'), mm = mt && /<view class="dock" wx:if="\{\{([^}]*)\}\}"/.exec(mt);
    ok(!!mm && lit(mm[1], { showForm: true, isSalesView: true, formSeen: false }), 'X9 ' + w + ' 提交条条件换回只看 showForm：入口态会亮（旧毛病复现）' + (mm ? '' : '——锚点找不到'));
  }
  console.log(bad ? '✗ d5980 红 ' + bad + ' 条' : '✅ d5980 全过（两页条件＋运维根因＋四态＋三岗＋老基础库＋离页＋反证 10 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
