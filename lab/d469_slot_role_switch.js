// d469 · 2026-09-29 代码：体验版真机两件（审核 09-29 派 ①②）
//   ① 业务经理「计划」页签挂成库管的计划出库原页：外壳页挂哪个界面只在 onLoad 定一次，切视图后这一格还活着就沿用旧界面。
//      修法 a：mine 切视图确认后一律 reLaunch 到新岗位第一个页签；修法 b：slothost onShow 重算，和 this._mod 不一样就重开本页。
//      演练：先以库管加载 planexport（原页），再切业务经理，onShow 必须 reLaunch 本页；重开后挂 pg-salesplan（有「录入计划」）。
//   ② planexport、pickup-tool 两页：doneList 有内容时不出大插画，只出一行 .ptip「没有在办的计划」；doneList 也空时照旧出插画。
// 反证（临时副本上把修复撤掉，子进程重跑，本仓文件不动）：R1 撤 slothost 自愈 → ① 回到这一格不重开（旧实例接着挂库管原页）必须红；R2 撤 mine 一律跳 → ①a 必须红；R3 撤 ptip、插画回旧条件 → ② 必须红。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const CHILD = process.env.D469_CHILD === '1';
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');

async function main() {
  const { mkPage } = require('./mpload');
  const SLOT = require(path.join(MP, 'utils', 'slot.js'));
  const { tabsOf } = require(path.join(MP, 'utils', 'role.js'));
  const relaunches = [];
  wx.reLaunch = o => { relaunches.push(o.url); };
  const flush = () => new Promise(r => setTimeout(r, 0));
  const H = { call: async () => ({ list: [], rows: [], plans: [] }) };

  console.log('\n══ ① 库管加载「计划出库」→ 切业务经理 → 这一格重开成业务经理的「计划」══');
  wx.setStorageSync('user_role', 'keeper');
  const p = mkPage('pages/planexport/index.js', H);
  p.onLoad({}); p.onShow(); await flush();
  ok('k0', !p.data.modKey && p._mod === '', '库管：挂本岗原页（modKey 空）');
  ok('k1', relaunches.length === 0, '库管自己 onShow 不重开');
  wx.setStorageSync('user_role', 'sales');   // 切页签视图 / 同一台手机换账号：本机岗位变了，这一格实例还活着
  p.onHide(); p.onShow(); await flush();
  ok('b1', relaunches.length === 1 && relaunches[0] === '/pages/planexport/index', '★ 切成业务经理后回到这一格：onShow 重开本页（得 ' + JSON.stringify(relaunches) + '）');
  const p2 = mkPage('pages/planexport/index.js', H);
  p2.onLoad({}); p2.onShow(); await flush();
  ok('b2', p2.data.modKey === 'salesplan', '★ 重开后挂 pg-salesplan（得 modKey=' + p2.data.modKey + '）');
  ok('b3', relaunches.length === 1, '重开后不再连环重开');
  const W = fs.readFileSync(path.join(MP, 'pages', 'planexport', 'index.wxml'), 'utf8');
  const SW = fs.readFileSync(path.join(MP, 'pages', 'pickup-tool', 'pg-salesplan', 'index.wxml'), 'utf8');
  ok('b4', /<pg-salesplan id="mod" wx:if="\{\{modKey === 'salesplan'\}\}"/.test(W) && /录入计划/.test(SW), 'pg-salesplan 这一格有「录入计划」');

  console.log('\n══ ①a 运维在「我的」切视图：确认后一律 reLaunch 到新岗位第一个页签 ══');
  wx.setStorageSync('user_role', 'admin');
  const m = mkPage('pages/mine/index.js', Object.assign({}, H, { modal: o => o.success && o.success({ confirm: true }) }));
  m.setData({ isAdmin: true, role: 'admin' });
  relaunches.length = 0;
  m.pickRole({ currentTarget: { dataset: { r: 'sales' } } }); await flush();
  const want = SLOT.slotOf((tabsOf('sales')[0] || {}).path, 'sales');
  ok('a1', relaunches.length === 1 && relaunches[0] === want, '★ 切业务经理：reLaunch 到第一个页签 ' + want + '（得 ' + JSON.stringify(relaunches) + '）');
  ok('a2', wx.getStorageSync('user_role') === 'sales', '本机岗位已换成业务经理');
  wx.removeStorageSync('role_preview');

  console.log('\n══ ② 空态：有已办完的就不出大插画，只出一行 ══');
  const expr = (src, re) => { const x = src.match(re); return x ? x[1] : 'false'; };
  const ev = (e, d) => Function('d', 'with (d) { return !!(' + e + '); }')(d);
  ['planexport', 'pickup-tool'].forEach(pg => {
    const src = fs.readFileSync(path.join(MP, 'pages', pg, 'index.wxml'), 'utf8');
    const eDraw = expr(src, /<emptydraw[^>]*? show="\{\{([^}]*)\}\}" text="没有在办的计划"/);
    const eTip = expr(src, /<view class="ptip" wx:if="\{\{([^}]*)\}\}">没有在办的计划<\/view>/);
    const base = { loading: false, error: '', list: [], lockedList: [] };
    const withDone = Object.assign({}, base, { doneList: [{ _id: 'd1' }] }), noDone = Object.assign({}, base, { doneList: [] });
    ok(pg + 'x', !ev(eDraw, withDone) && ev(eTip, withDone), '★ ' + pg + '：有已办完的 → 不出插画、出一行「没有在办的计划」');
    ok(pg + 'y', ev(eDraw, noDone) && !ev(eTip, noDone), '　' + pg + '：已办完的也空 → 照旧出插画、不出那一行');
    ok(pg + 'z', !ev(eDraw, Object.assign({}, withDone, { error: '网络' })) && !ev(eTip, Object.assign({}, withDone, { error: '网络' })), '　' + pg + '：出错时两样都不出（走查 V8）');
  });
}

const MUTS = {
  R1: { want: ['b1'], files: { 'miniprogram/utils/slothost.js': s => { const a = s.indexOf("    if ((mods[SLOT.logicalOf(phys, R.getRole())] || '') !== this._mod) {"); const b = s.indexOf('    }\n', a) + 6; if (a < 0) throw new Error('R1 没找到'); return s.slice(0, a) + s.slice(b); } } },
  R2: { want: ['a1'], files: { 'miniprogram/pages/mine/index.js': s => { const a = "if (first) { go('reLaunch'"; if (s.indexOf(a) < 0) throw new Error('R2 没找到'); return s.replace(a, "if (false) { go('reLaunch'"); } } },
  R3: { want: ['planexportx', 'pickup-toolx'], files: ['planexport', 'pickup-tool'].reduce((o, pg) => { o['miniprogram/pages/' + pg + '/index.wxml'] = s => {
    const t = s.replace(/\s*<view class="ptip" wx:if="\{\{[^}]*\}\}">没有在办的计划<\/view>/, '').replace(' && doneList.length === 0}}" text="没有在办的计划"', '}}" text="没有在办的计划"');
    if (t === s) throw new Error('R3 没改动'); return t; }; return o; }, {}) }
};
function mutate(key) {
  const M = MUTS[key], src = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd469-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  fs.readdirSync(__dirname).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));
  fs.cpSync(path.join(src, 'miniprogram'), path.join(tmp, 'miniprogram'), { recursive: true });
  Object.keys(M.files).forEach(f => { const fp = path.join(tmp, f); fs.writeFileSync(fp, M.files[f](fs.readFileSync(fp, 'utf8'))); });
  const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D469_CHILD: '1' }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  const red = M.want.filter(id => (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0);
  return { red: red, out: r.stdout || '', err: r.stderr || '' };
}

(async () => {
  console.log('\n【d469】切视图后外壳页重挂 + 空态一行');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：撤掉修复，目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）' + (x.red.length ? '' : ' 子进程末行：' + (x.out + x.err).trim().split('\n').slice(-2).join(' | ')));
  });
  console.log(bad ? `\n❌ d469 有 ${bad} 处不对` : '\n✅ d469 全部通过');
  process.exit(bad ? 1 : 0);
})();
