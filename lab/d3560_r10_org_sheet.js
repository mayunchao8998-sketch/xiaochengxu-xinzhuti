// d3560 · 问092-7 R10：所属单位整页改半屏（定稿预览 docs/设计/编号预览-20261023-问092-7/R10-所属单位半屏.png，用户 10-23「通过」）
// 前端真 require：components/orgsheet、utils/orgask.js、pages/register/index.js（wx、api、submitFlow 打桩）；界面结构静态核。
// 反证：D3560_MUT=Mx 在加载时把源码改坏，对应断言必须红（主进程起子进程逐个验）。
const path = require('path'), fs = require('fs'), cp = require('child_process'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const MP = path.join(__dirname, '..', 'miniprogram');
const MUT = process.env.D3560_MUT || '';
const MUTS = {
  M1: ['pages/register/orgsheet/index.js', "const UNITS = REG_UNITS.filter(function (u) { return u !== WUMAO_UNIT; });", "const UNITS = ['贸易分公司', '随便造的单位'];"],
  M2: ['pages/register/orgsheet/index.js', "submitFlow('applyOrgProfile', {", "submitFlow('applyProfile', {"],
  M3: ['utils/orgask.js', "pg.openOrgSheet()) return;", "pg.openOrgSheet() && false) return;"],
  M4: ['pages/register/index.js', "if (!d.editMode || d.orgMode || !d.internalRole) return false;", "if (!d.editMode || d.orgMode) return false;"],
  M5: ['pages/register/orgsheet/index.wxml', 'mask-close="{{!dirty}}"', 'mask-close="{{true}}"'],
  M6: ['pages/register/orgsheet/index.js', "if (d.pending) { wx.showToast({ title: '已有申请在审批中', icon: 'none' }); return; }", ""],
  M7: ['pages/mine/index.js', "['sales', 'purchase', 'keeper', 'boss'].indexOf(me.role) < 0", "false"]
};
function patch(rel, t) { const m = MUTS[MUT]; if (!m || m[0] !== rel) return t; if (t.indexOf(m[1]) < 0) throw new Error('反证锚点没找到 ' + MUT); return t.replace(m[1], m[2]); }
const rd = rel => patch(rel, fs.readFileSync(path.join(MP, rel), 'utf8'));
const origCompile = Module.prototype._compile;
Module.prototype._compile = function (content, filename) {
  if (filename.indexOf(MP + path.sep) === 0) content = patch(path.relative(MP, filename).split(path.sep).join('/'), content);
  return origCompile.call(this, content, filename);
};

let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };

// —— 打桩 ——
const toasts = [], modals = [], alerts = [], navs = [], flows = [];
let flowFail = null;
globalThis.wx = { _s: {}, getStorageSync(k) { return this._s[k] || ''; }, setStorageSync(k, v) { this._s[k] = v; }, showToast(o) { toasts.push(o.title); },
  navigateTo(o) { navs.push(o.url); }, setNavigationBarTitle() {}, getSystemInfoSync() { return {}; }, cloud: { callFunction() {} } };
const stub = (rel, exp) => { const p = path.join(MP, rel); require.cache[p] = { id: p, filename: p, loaded: true, exports: exp }; };
stub('utils/api.js', { call: async () => ({}), modal: o => modals.push(o), alert: (t, e) => alerts.push(t), askNotice: async () => true, verifyModal() {} });
stub('utils/submitFlow.js', { submitFlow: (a, d) => { flows.push([a, d]); return flowFail ? Promise.reject(flowFail) : Promise.resolve({ id: 'rq1' }); } });
stub('utils/go.js', { go: (fn, url) => { navs.push(url); } });
const ORG = require(path.join(MP, 'utils/orgunits.js'));

// 组件小壳：Component({...}) 捕获，手动跑 observers
let compOpt = null; globalThis.Component = o => { compOpt = o; };
require(path.join(MP, 'pages/register/orgsheet/index.js'));
function mk(props) {
  const inst = { data: Object.assign({}, compOpt.data), events: [] };
  Object.keys(compOpt.properties).forEach(k => { inst.data[k] = compOpt.properties[k].value; });
  Object.assign(inst.data, props || {});
  inst.setData = function (o) {
    const before = Object.assign({}, inst.data); Object.assign(inst.data, o);
    ['sel, pending, saving', 'show'].forEach(k => {
      const ks = k.split(', ');
      if (ks.some(x => before[x] !== inst.data[x])) compOpt.observers[k].apply(inst, ks.map(x => inst.data[x]));
    });
  };
  inst.triggerEvent = (n, d) => inst.events.push([n, d]);
  Object.keys(compOpt.methods).forEach(k => { inst[k] = compOpt.methods[k].bind(inst); });
  return inst;
}
const tick = () => new Promise(r => setTimeout(r, 5));
const meK = { role: 'keeper', company: ORG.INTERNAL_COMPANY, orgUnit: '', needsOrgProfile: true, orgProfileBlocked: false };

(async function () {
  console.log('\n【d3560】R10 所属单位半屏');

  console.log('\n① 单位清单：取仓里现有那份');
  const c = mk({ me: meK });
  ok('a1', c.data.units.length > 0 && c.data.units.every(u => ORG.REG_UNITS.indexOf(u) >= 0), '半屏单位全部来自 utils/orgunits.js 的 REG_UNITS（' + c.data.units.length + ' 项），没有另造');
  ok('a2', c.data.units.indexOf('贸易分公司') >= 0 && c.data.units.indexOf(ORG.WUMAO_UNIT) < 0 && c.data.units.length === ORG.REG_UNITS.length - 1, '清单只去掉提交必被拦的「' + ORG.WUMAO_UNIT + '」，其余与注册页一致');
  ok('a3', !/\[\s*'贸易分公司'/.test(rd('pages/register/orgsheet/index.js')), '组件源码里没有手写单位名清单');

  console.log('\n② 半屏出现与选中');
  const wx_ = rd('pages/register/orgsheet/index.wxml');
  ok('b1', /<sheet [^>]*show="\{\{show\}\}" title="所属单位"/.test(wx_) && /wx:for="\{\{units\}\}"/.test(wx_), '用 sheet 壳升起，标题「所属单位」，行来自 units');
  const c2 = mk({ me: Object.assign({}, meK, { orgUnit: '贸易分公司' }) });
  c2.setData({ show: true });
  ok('b2', c2.data.sel === '贸易分公司' && c2.data.dirty === false, '打开时预选当前单位，没动不算改');
  c2.pick({ currentTarget: { dataset: { u: '集采分公司' } } });
  ok('b3', c2.data.sel === '集采分公司' && c2.data.dirty === true && c2.data.canSubmit === true, '换选后算有已选内容');
  ok('b4', /mask-close="\{\{!dirty\}\}"/.test(wx_) && /confirm-close="\{\{dirty\}\}"/.test(wx_), '有已选内容：点遮罩不关、点 ✕ 先问一句（照 sheet 壳现成做法），不静默丢');
  const shW = rd('components/sheet/index.wxml');
  ok('b5', /sheet-mask[^>]*catchtouchmove="noop"/.test(shW), '遮罩 catchtouchmove="noop"（sheet 壳）');

  console.log('\n③ 提交走原接口');
  const c3 = mk({ me: meK, show: true });
  c3.setData({ show: true });
  c3.submit();
  ok('c1', flows.length === 0 && toasts.indexOf(ORG.ORG_MSG) >= 0, '没选单位：报「' + ORG.ORG_MSG + '」，不发请求');
  c3.pick({ currentTarget: { dataset: { u: '贸易分公司' } } });
  c3.submit(); await tick();
  ok('c2', flows.length === 1 && flows[0][0] === 'applyOrgProfile' && flows[0][1].orgUnit === '贸易分公司' && flows[0][1].company === ORG.INTERNAL_COMPANY, '提交走 applyOrgProfile，带 orgUnit 与公司全称（同补全表单）');
  ok('c3', c3.events.some(e => e[0] === 'done') && c3.events.some(e => e[0] === 'close') && modals.length === 1 && modals[0].title === '已提交' && /等领导批/.test(modals[0].content), '成功：通知宿主、关半屏、弹「已提交，等领导批」');
  // 被锁新注册话术分支
  modals.length = 0;
  const c3b = mk({ me: Object.assign({}, meK, { orgProfileBlocked: true }) }); c3b.setData({ show: true }); c3b.pick({ currentTarget: { dataset: { u: '贸易分公司' } } }); c3b.submit(); await tick();
  ok('c4', modals.length === 1 && modals[0].title === '已提交审批', '被锁的新注册：话术同补全表单「已提交审批」');
  // 已有待审
  flows.length = 0;
  const c3c = mk({ me: meK, pending: true }); c3c.setData({ show: true }); c3c.pick({ currentTarget: { dataset: { u: '贸易分公司' } } });
  ok('c5', c3c.data.canSubmit === false, '已有申请在等批：按钮置灰');
  c3c.submit();
  ok('c6', flows.length === 0 && toasts.indexOf('已有申请在审批中') >= 0, '点了说「已有申请在审批中」，不发请求（旧的待审按原口径，撤回走原入口）');
  // 单位没改
  toasts.length = 0;
  const c3d = mk({ me: Object.assign({}, meK, { orgUnit: '贸易分公司', needsOrgProfile: false }) }); c3d.setData({ show: true }); c3d.submit();
  ok('c7', flows.length === 0 && toasts.indexOf('所属单位没有改动') >= 0, '资料已齐、单位没换：「所属单位没有改动」');
  // 失败
  flowFail = new Error('服务端拒'); alerts.length = 0;
  const c3e = mk({ me: meK }); c3e.setData({ show: true }); c3e.pick({ currentTarget: { dataset: { u: '贸易分公司' } } }); c3e.submit(); await tick();
  ok('c8', alerts.indexOf('提交失败') >= 0 && c3e.data.saving === false && !c3e.events.some(e => e[0] === 'close'), '服务端拒：弹「提交失败」，半屏不关、选的不丢');
  flowFail = null;
  ok('c9', !fs.readdirSync(path.join(MP, '..')).includes('x') && !/cloudfunctions/.test(cp.execSync('git diff --name-only HEAD -- cloudfunctions', { cwd: path.join(MP, '..'), encoding: 'utf8' })), '服务端（cloudfunctions）零改动，口径不变');

  console.log('\n④ 驳回重填、去补全入口');
  const OA = require(path.join(MP, 'utils/orgask.js'));
  const b = OA.bar(meK, { rejected: { _id: 'rj1', reviewNote: '选错了' } });
  ok('d1', b && b.state === 'rejected' && b.act === 'redo' && b.actText === '重新填 ›', '驳回提示条文案、动作不变');
  const c4 = mk({ me: meK }); flows.length = 0; c4.setData({ show: true }); c4.pick({ currentTarget: { dataset: { u: '贸易分公司' } } }); c4.submit(); await tick();
  ok('d2', flows.length === 1, '被驳回（needsOrgProfile 仍真）后可原样重填再提交');
  let cur = null; globalThis.getCurrentPages = () => (cur ? [cur] : []);
  navs.length = 0; let opened = 0;
  cur = { openOrgSheet() { opened++; return true; } }; OA.goFix();
  ok('d3', opened === 1 && navs.length === 0, 'goFix：当前页能升半屏就在原页升，不跳页');
  cur = { openOrgSheet() { return false; } }; OA.goFix();
  ok('d4', navs[navs.length - 1] === OA.FIX_URL, 'goFix：宿主说不开（客户岗）就照旧整页跳（走 go.js）');
  cur = null; navs.length = 0; OA.goFix();
  ok('d5', navs[0] === OA.FIX_URL, 'goFix：当前页没挂半屏照旧整页跳');
  ok('d6', /go\('navigateTo', FIX_URL, \{ what: '补全资料', hard: true \}\)/.test(rd('utils/orgask.js')) && !/wx\.navigateTo/.test(rd('utils/orgask.js')), '跳转走 utils/go.js，没有裸 wx.navigateTo');

  console.log('\n⑤ 账号资料页与我的页宿主；客户岗不受影响');
  let pg = null; globalThis.Page = o => { pg = o; }; globalThis.getApp = () => ({ globalData: {} });
  require(path.join(MP, 'pages/register/index.js'));
  const host = Object.assign({}, pg, { data: Object.assign({}, pg.data), setData(o) { Object.assign(this.data, o); } });
  host.data.editMode = true; host.data.orgMode = false; host.data.internalRole = true;
  navs.length = 0;
  host.editOrg();
  ok('e1', host.data.orgShow === true && navs.length === 0, '账号资料页：内部岗点「所属单位」在本页升半屏，不跳页');
  host.data.orgShow = false; host.data.internalRole = false; host.editOrg();
  ok('e2', !host.data.orgShow && navs.length === 1 && /mode=edit&org=1/.test(navs[0]), '非内部岗（客户）：照旧整页跳补全表单，不升半屏');
  host.data.orgShow = false; host.data.internalRole = true; host.data.editMode = false; navs.length = 0; host.editOrg();
  ok('e3', !host.data.orgShow && navs.length === 1, '被锁新注册的「补全资料」钮（非编辑态）：照旧整页');
  host.data.editMode = true; host.orgDone({ detail: { id: 'rq9' } });
  ok('e4', host.data.profReq && host.data.profReq.type === 'org' && host.data.profReq._id === 'rq9', '提交后账号资料页记下待审申请（按钮置灰、可就地撤回）');
  const rw = rd('pages/register/index.wxml');
  ok('e5', /<orgsheet [^>]*show="\{\{orgShow\}\}"[^>]*pending="\{\{!!profReq\}\}"/.test(rw) && /wx:if="\{\{!orgMode && internalRole\}\}" bindtap="editOrg"/.test(rw) && /bindtap="editOrg"/.test(rw), '账号资料页挂了半屏，所属单位两处入口仍走 editOrg');
  ok('e6', /orgMode && \(role === 'guest' \|\| role === 'sales'/.test(rw) === false && /orgMode && role === 'guest' && !me\.company/.test(rw), '补资料表单里客户的「公司全称」输入仍在，未改');
  const mj = rd('pages/mine/index.js'), mw = rd('pages/mine/index.wxml'), mjson = rd('pages/mine/index.json');
  ok('e7', /openOrgSheet\(\) \{[\s\S]*?\['sales', 'purchase', 'keeper', 'boss'\]\.indexOf\(me\.role\) < 0\) return false;[\s\S]*?orgShow: true/.test(mj) && /<orgsheet [^>]*show="\{\{orgShow\}\}"/.test(mw) && /register\/orgsheet\/index/.test(mjson), '我的页：只内部四岗开半屏，客户返回 false；已挂组件');
  ok('e8', /orgDone\(\) \{ this\.loadProfReq\(\); \}/.test(mj), '我的页：提交后重读资料状态条');
  ok('e9', /else orgask\.goFix\(\);/.test(mj), '我的页「去补全／重新填」仍走 orgask.goFix');

  console.log('\n⑥ 界面规矩（样式静态核）');
  const ws = rd('pages/register/orgsheet/index.wxss');
  ok('f1', /\.os-sub\{[^}]*linear-gradient[^}]*backdrop-filter:blur/.test(ws) && !/\.os-sub\{[^}]*background:#/.test(ws), '提交钮：染色玻璃，非实心色');
  ok('f2', /\.os-r\.on\{[^}]*rgba\(150,186,166/.test(ws), '选中行：青绿染色玻璃');
  ok('f3', /\.os-r\{[^}]*min-height:88rpx/.test(ws) && /\.os-sub\{[^}]*height:96rpx/.test(ws), '热区：行 88rpx、按钮 96rpx，≥88rpx');
  const px = (ws.match(/(\d+)rpx/g) || []).map(x => parseInt(x)).filter(n => n > 4);
  ok('f4', px.every(n => n % 8 === 0), 'rpx 数值除线宽外全是 8 的倍数（' + Array.from(new Set(px)).join(',') + '）');
  ok('f5', /sheet-act\{[^}]*safe-area-inset-bottom/.test(fs.readFileSync(path.join(MP, 'components/sheet/index.wxss'), 'utf8')), '底部固定条让出安全区（sheet 壳）');
  ok('f6', !/<text[^>]*class="[^"]*(tip|hint|desc)/.test(wx_) && !/请选择|说明/.test(wx_.replace(/<!--[\s\S]*?-->/g, '')), '没有说明性灰字');
  ok('f7', !/card/.test(wx_ + ws), '不套卡');
  ok('f8', /\.os-sub\.lite\{[^}]*backdrop-filter:none/.test(ws) && /\.os-r\.on\.lite/.test(ws), '有降级帧');

  if (!MUT) {
    console.log('\n反证（子进程，各改坏一处，对应断言必须红）');
    [['M1', 'a1'], ['M2', 'c2'], ['M3', 'd3'], ['M4', 'e2'], ['M5', 'b4'], ['M6', 'c6'], ['M7', 'e7']].forEach(([m, id]) => {
      const r = cp.spawnSync('node', [__filename], { env: Object.assign({}, process.env, { D3560_MUT: m }), encoding: 'utf8' });
      const red = (r.stdout.match(/❌ ([a-f]\d)/g) || []).map(x => x.slice(2));
      ok(m, red.indexOf(id) >= 0, m + ' 改坏后红了 ' + (red.join(',') || (r.stderr || '').split('\n')[0]) + '，应含 ' + id);
    });
    console.log(bad ? '\n❌ d3560 有 ' + bad + ' 项不过' : '\n✅ d3560 全部通过');
    process.exit(bad ? 1 : 0);
  }
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
