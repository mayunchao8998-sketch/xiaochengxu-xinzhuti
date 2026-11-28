// d465 · 2026-09-28 代码：C3 补演练 d（审核 09-28 派）——重复进入不连跳、不丢状态（六页，真生命周期，栈用 navsim）
//   ① 350ms 跳转窗口内 onShow 再来一次：只进一次；返回后滚一次（scroll=1）、focus 是那一单；
//   ② 窗口内又点了一次同一条通知（旧实例卸载、新实例重开）：navs=1，栈 [父列表, 详情]；
//   ③ 窗口内 navigateTo 去了别的页：定时器到点不跳，回程钥匙也没落；
//   ④ onShow 连着两次（进来时、返回时各一次）：进来只进一次；返回不跳，focus 还是那一单（六页硬断言）；
//   ⑤ 进了详情又点同一条通知、从详情返回后再从通知进：各只进一次；
//   ⑥ 返回后切了状态（分段 / 筛选 / 展开卡），再连着两次 onShow：状态还在、不跳；
//   ⑦ planapprove、planexport、approve 返回后用户下拉刷新：高亮照清（守 09-20「用户刷新清旧高亮」口径）。
// 反证（在临时副本上把代码改坏，子进程重跑，报红几项；本仓文件不动）：
//   R1 删掉 openAfterFocus 的栈顶判断 → ②③ 必须红；R2 dropLocate 挪回定时器外 → ① 必须红；
//   R3 三页 load 复位 focusCode 改回无条件 → ④ 必须红；R4 三页下拉刷新里清 focusCode 那句删掉 → ⑦ 必须红；
//   另在 wx 存储层做三条：S1 钥匙取完不删、S2 回程钥匙带 open、S3 回程钥匙丢了 → ④ 必须红。
// 已知边界（和改前一样，不算失败）：getCurrentPages 拿不到时照旧跳；350ms 内离开又回到同一个实例，照旧跳一次（本来就该进的那一单）；
//   navigateTo 失败时回程钥匙留在本机，下次进这一页多高亮一次。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const CHILD = process.env.D465_CHILD === '1';
const L = require('./c3life');
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const parent = pg => '/pages/' + pg + '/index';
const show = () => '[' + L.sim.stack.map(s => s.url).join(', ') + ']';
const once = (pg, from) => L.navs(from).length === 1 && L.sim.stack.length === 2 && L.sim.stack[0].url === parent(pg) && L.sim.stack[1].url === L.want(pg);
const noJump = (pg, from) => !L.navs(from).length && L.sim.routes().join() === parent(pg);
const focusScroll = () => L.scrolls.filter(s => s === '.todofocus-wrap').length;
const KEY = () => { try { return globalThis.wx.getStorageSync('todoLocate'); } catch (e) { return ''; } };
const THREE = ['planapprove', 'planexport', 'approve'];
function relaunch(pg, old) {   // 微信从通知重开这一页：栈换成新的一格，新实例 onLoad + onShow
  if (old) L.stop(old);
  L.sim.stack = [{ route: parent(pg).slice(1), url: parent(pg), uid: -Math.random() }];
  const p = L.open(pg); p.onLoad({ locate: encodeURIComponent(L.CODE) }); p.onShow();
  return p;
}
function fresh(pg) { L.reset(); const p = L.open(pg); L.sim.set([parent(pg)]); p.onLoad({ locate: encodeURIComponent(L.CODE) }); p.onShow(); return p; }
const settle = async ms => { await L.wait(ms); await L.sim.settle(); };
const STATE = {
  approve: { set: p => p.setData({ tab: 'todo' }), get: p => 'tab=' + p.data.tab },
  salesplan: { set: p => p.togglePool({ currentTarget: { dataset: { id: 'p1' } } }), get: p => '展开=' + (p.data.pool || []).filter(x => x.open).map(x => x._id).join('、') },
  myplan: { set: p => p.setData({ seg: 'live', shown: (p.data.plans || []).filter(x => x.live) }), get: p => 'seg=' + p.data.seg + ' 显示=' + (p.data.shown || []).map(x => x.code).join('、') }
};
async function doubleShow(pg) {
  const p = fresh(pg); L.sim.log.length; p.onShow(); await settle(450);
  const first = once(pg);
  L.scrolls.length = 0; const n0 = L.sim.log.length;
  L.sim.stack.pop(); p.onShow(); p.onShow(); await settle(450);
  const r = { first: first, back: noJump(pg, n0), focus: p.data.focusCode, scroll: focusScroll() }; L.stop(p); return r;
}
const dsOk = d => d.first && d.back && d.focus === L.CODE && d.scroll >= 1;

async function main() {
  for (const pg of Object.keys(L.PAGES)) {
    console.log('\n· ' + pg);
    // ① 窗口内 onShow 再来一次
    L.reset(); let p = fresh(pg); await L.wait(120); p.onShow(); await settle(500);
    const f1 = once(pg); L.scrolls.length = 0; let n0 = L.sim.log.length; L.sim.stack.pop(); p.onShow(); await settle(450);
    ok('w1:' + pg, f1 && noJump(pg, n0) && focusScroll() === 1 && p.data.focusCode === L.CODE,
      '① 窗口内 onShow 再来一次：只进一次（' + f1 + '）；返回 scroll=' + focusScroll() + '、focus=' + (p.data.focusCode || '（空）')); L.stop(p);
    // ② 窗口内再点一次通知
    L.reset(); p = fresh(pg); await L.wait(150); let q = relaunch(pg, p); await settle(600);
    ok('w2:' + pg, once(pg), '② 窗口内又点一次通知：navs=' + L.navs().length + '，栈 ' + show()); L.stop(q);
    // ③ 窗口内 navigateTo 去了别的页
    L.reset(); p = fresh(pg); await L.wait(150); globalThis.wx.navigateTo({ url: '/pages/other/index' }); await settle(600);
    const dn = L.navs().filter(r => /detail/.test(r.url || (r.o && r.o.url) || JSON.stringify(r))).length, k3 = KEY();
    ok('w3:' + pg, !dn && L.sim.stack[L.sim.stack.length - 1].url === '/pages/other/index' && !k3,
      '③ 窗口内去了别的页：到点不跳（进详情 ' + dn + ' 次，栈 ' + show() + '），回程钥匙' + (k3 ? '落了' : '没落')); L.stop(p);
    // ④ onShow 连着两次
    const d = await doubleShow(pg);
    ok('ds:' + pg, dsOk(d), '④ onShow 连着两次：进来只进一次、返回不跳、focus 是那一单（' + JSON.stringify(d) + '）');
    // ⑤ 进了详情又点一次 / 返回后再从通知进
    L.reset(); p = await L.launch(pg); n0 = L.sim.log.length; q = relaunch(pg, p); await settle(450);
    ok('re1:' + pg, once(pg, n0), '⑤ 进了详情又点一次同一条通知：只再进一次 ' + show()); L.stop(q);
    L.reset(); p = await L.launch(pg); await L.back(p); n0 = L.sim.log.length; q = relaunch(pg, p); await settle(450);
    ok('re2:' + pg, once(pg, n0), '⑤ 从详情返回后再从通知进一次：只进一次 ' + show()); L.stop(q);
    // ⑥ 返回后切状态，再两次 onShow
    if (STATE[pg]) {
      L.reset(); p = await L.launch(pg); await L.back(p);
      STATE[pg].set(p); const want = STATE[pg].get(p); n0 = L.sim.log.length;
      p.onShow(); p.onShow(); await settle(450);
      ok('st:' + pg, STATE[pg].get(p) === want && noJump(pg, n0), '⑥ 返回后切了状态（' + want + '），再两次 onShow：状态还在、不跳'); L.stop(p);
    }
    // ⑦ 三页：返回后用户下拉刷新，高亮照清
    if (THREE.indexOf(pg) >= 0) {
      L.reset(); p = await L.launch(pg); await L.back(p); const before = p.data.focusCode;
      p.onPullDownRefresh(); await settle(300);
      ok('pr:' + pg, before === L.CODE && p.data.focusCode === '', '⑦ 返回后下拉刷新：高亮照清（刷新前 ' + (before || '（空）') + '，刷新后 ' + (p.data.focusCode || '（空）') + '）'); L.stop(p);
    }
  }
}

// 反证：临时副本（lab/*.js + miniprogram）上改坏，子进程跑，数目标项红几项
const TL_TOP = "    if (top && now[now.length - 1] !== top) return;";
const TL_DROP = "    dropLocate(go, [{ code: code }], 1);   // 回程钥匙跳之前才落";
const MUTS = {
  R1: { what: '删掉栈顶判断', want: ['w2', 'w3'], files: { 'miniprogram/utils/todolocate.js': s => cut(s, TL_TOP + s.split(TL_TOP)[1].split('\n')[0] + '\n', '') } },
  R2: { what: 'dropLocate 挪回定时器外', want: ['w1'], files: { 'miniprogram/utils/todolocate.js': s => {
    const line = TL_DROP + s.split(TL_DROP)[1].split('\n')[0] + '\n';
    return cut(cut(s, line, ''), "  var ps = typeof getCurrentPages", "  dropLocate(go, [{ code: code }], 1);\n  var ps = typeof getCurrentPages"); } } },
  R3: { what: '三页 load 复位 focusCode 改回无条件', want: ['ds'], files: {
    'miniprogram/pages/planapprove/logic.js': s => cut(s, 'list: list, done: hist,', "list: list, done: hist, focusCode: '',"),   // 2026-10-10 B路：f0ff5baa 把该行改成 `list: list, done: hist, rpGone: …`，原锚点（以 `});` 结尾）失效；改前缀锚点，仍在 done 后插入 focusCode 复位
    'miniprogram/pages/planexport/index.js': s => cut(s, '        locN: 0\n      });', "        locN: 0, focusCode: ''\n      });"),
    'miniprogram/pages/approve/index.js': s => cut(s, '          loading: false, loadErr: false\n', "          loading: false, loadErr: false, focusCode: ''\n") } },
  R4: { what: '三页下拉刷新里清 focusCode 那句删掉', want: ['pr'], files: {
    'miniprogram/pages/planapprove/logic.js': s => cut(s, "onPullDownRefresh() { this.setData({ focusCode: '' }); ", 'onPullDownRefresh() { '),
    'miniprogram/pages/planexport/index.js': s => cut(s, "onPullDownRefresh() { this.setData({ focusCode: '' }); ", 'onPullDownRefresh() { '),
    'miniprogram/pages/approve/index.js': s => cut(s, "onPullDownRefresh() { this.setData({ focusCode: '', focusId: '' }); ", 'onPullDownRefresh() { ') } }
};
function cut(s, a, b) { if (s.split(a).length !== 2) throw new Error('反证改坏点没对上：' + a.slice(0, 50)); return s.replace(a, b); }
function mutant(key) {
  const M = MUTS[key], src = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd465-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  // 问584-①10：只拷本演练用到的四个 lab 文件（原先拷全部 2343 个），判据不动
  NEED.forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));
  fs.cpSync(path.join(src, 'miniprogram'), path.join(tmp, 'miniprogram'), { recursive: true });
  Object.keys(M.files).forEach(f => { const fp = path.join(tmp, f); fs.writeFileSync(fp, M.files[f](fs.readFileSync(fp, 'utf8'))); });
  // 问584-①10：四个反证子进程并行跑（原先串行 4×44 秒贴着 300 秒限时），每个子进程照旧整套跑完
  return new Promise(done => {
    const c = cp.spawn(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D465_CHILD: '1' }) });
    let out = ''; c.stdout.on('data', b => { out += b; }); c.stderr.on('data', () => {});
    c.on('close', () => { fs.rmSync(tmp, { recursive: true, force: true }); const m = /@@D465@@(.*)$/m.exec(out); done(m ? JSON.parse(m[1]) : null); });
  });
}
const NEED = [path.basename(__filename), 'c3life.js', 'mpload.js', 'navsim.js', '_tmpclean.js', '_tmpclean_wd.js'];   // 问1090-03：演练头部新增 require('./_tmpclean.js')，副本须一并带上（锚点漂移）
async function storageMut(tag, patch) {   // S1～S3：wx 存储层
  const W = globalThis.wx, keep = { set: W.setStorageSync, rm: W.removeStorageSync };
  let red = 0;
  for (const pg of Object.keys(L.PAGES)) { patch(W, keep); L.reset(); const d = await doubleShow(pg); W.setStorageSync = keep.set; W.removeStorageSync = keep.rm; if (!dsOk(d)) red++; }
  return red;
}

(async function () {
  console.log('\n【d465】C3 d：重复进入 不连跳、不丢状态');
  await main();
  if (CHILD) { console.log('@@D465@@' + JSON.stringify(R)); process.exit(0); }
  console.log('\n【反证】临时副本上改坏、子进程重跑（本仓文件不动）；做完副本即删');
  const keys = Object.keys(MUTS), all = await Promise.all(keys.map(mutant));
  for (const [i, k] of keys.entries()) {
    const res = all[i], M = MUTS[k];
    if (!res) { ok('mut:' + k, false, k + ' ' + M.what + '：子进程没跑出结果'); continue; }
    M.want.forEach(w => {
      const ids = Object.keys(res).filter(id => id.split(':')[0] === w), red = ids.filter(id => !res[id]);
      ok('mut:' + k + ':' + w, red.length > 0, k + ' ' + M.what + ' → ' + w + ' 红 ' + red.length + '/' + ids.length + '（' + red.map(id => id.split(':')[1]).join('、') + '）');
    });
    const other = Object.keys(res).filter(id => M.want.indexOf(id.split(':')[0]) < 0 && !res[id]);
    console.log('     （其余项红 ' + other.length + '：' + (other.join('、') || '无') + '）');
  }
  let frozen = null;
  let red = await storageMut('S1', (W, k) => { frozen = null;
    W.setStorageSync = function (key, v) { if (key === 'todoLocate') { if (frozen) return; frozen = v; } return k.set.apply(this, arguments); };
    W.removeStorageSync = function (key) { if (key === 'todoLocate') return; return k.rm.apply(this, arguments); }; });
  ok('S1', red > 0, 'S1 钥匙取完不删 → ④ 红 ' + red + '/7');
  red = await storageMut('S2', (W, k) => { W.setStorageSync = function (key, v) { if (key === 'todoLocate' && v) v = Object.assign({}, v, { open: 1 }); return k.set.call(this, key, v); }; });
  ok('S2', red > 0, 'S2 回程钥匙带 open → ④ 红 ' + red + '/7');
  red = await storageMut('S3', (W, k) => { let n = 0; W.setStorageSync = function (key) { if (key === 'todoLocate' && n++ > 0) return; return k.set.apply(this, arguments); }; });
  ok('S3', red > 0, 'S3 回程钥匙丢了 → ④ 红 ' + red + '/7');
  console.log('\n' + (bad ? '❌ d465 失败 ' + bad + ' 项' : '✅ d465 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
