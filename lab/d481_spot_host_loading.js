// d481 · 2026-09-29 代码：审核急件——运维「切换页签视图」成客户，现货一直挂「正在载入库存…」
//   根因：stock 槽客户视角下，看板自己的载入层（brandload show=loading）和开场章（opening show=opening）初值都是 true、
//   看板这一支永不取数所以永远不会收；原来只靠 wxss `.page.spotmode > brandload / opening` 标签选择器藏——自定义组件标签选择器真机不保证生效。
//   修法：decide 判成客户视角时当场 loading:false、opening:false，不再依赖 wxss。内部岗照旧（首帧载入层在，取数回来才收）。
// 反证（临时副本撤修复，子进程重跑，本仓不动）：R1 撤 loading/opening 两项 → s1 必须红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const CHILD = process.env.D481_CHILD === '1';
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

async function main() {
  const { mkPage } = require('./mpload');
  const relaunches = [];
  wx.reLaunch = o => { relaunches.push(o.url); };
  const flush = () => new Promise(r => setTimeout(r, 0));
  const H = { call: async () => ({}) };

  console.log('\n══ ① 运维预览成客户：stock 槽 → 客户视角，看板载入层、开场章当场收 ══');
  wx.setStorageSync('user_role', 'guest'); wx.setStorageSync('role_preview', true);
  const p = mkPage('pages/stock/index.js', Object.assign({}, H, { me: { role: 'admin', status: 'active', _openid: 'o-admin' } }));
  p.onLoad({}); p.onShow(); await flush();
  ok('s0', p.data.spotMode === true && /spotmode/.test(p.data.pin), '判成客户视角（spotMode、pin=' + p.data.pin + '）');
  ok('s1', p.data.loading === false && p.data.opening === false, '★ 看板载入层、开场章已收（loading=' + p.data.loading + ' opening=' + p.data.opening + '）');
  ok('s2', relaunches.length === 0, '不重开页面（得 ' + JSON.stringify(relaunches) + '）');

  console.log('\n══ ② 真客户同一条路 ══');
  wx.removeStorageSync('role_preview');
  const g = mkPage('pages/stock/index.js', Object.assign({}, H, { me: { role: 'guest', status: 'active', _openid: 'o-g' } }));
  g.onLoad({}); g.onShow(); await flush();
  ok('g1', g.data.spotMode === true && g.data.loading === false && g.data.opening === false, '★ 客户：载入层、开场章已收');

  console.log('\n══ ③ 内部岗不受影响 ══');
  wx.setStorageSync('user_role', 'keeper');
  const k = mkPage('pages/stock/index.js', Object.assign({}, H, { me: { role: 'keeper', status: 'active', _openid: 'o-k' } }));
  k.onLoad({}); await flush();
  ok('k1', k.data.spotMode === false && !/spotmode/.test(k.data.pin), '库管：看板原样（非客户视角）');
}

const MUTS = { R1: { want: ['s1', 'g1'], files: { 'miniprogram/pages/stock/index.js': s => { const a = "spotMode: true, loading: false, opening: false, pin"; if (s.indexOf(a) < 0) throw new Error('R1 没找到'); return s.rg(a, 'spotMode: true, pin'); } } } };
function mutate(key) {
  const M = MUTS[key], src = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd481-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  fs.readdirSync(__dirname).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));
  fs.cpSync(path.join(src, 'miniprogram'), path.join(tmp, 'miniprogram'), { recursive: true });
  Object.keys(M.files).forEach(f => { const fp = path.join(tmp, f); fs.writeFileSync(fp, M.files[f](fs.readFileSync(fp, 'utf8'))); });
  const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D481_CHILD: '1' }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  return { red: M.want.filter(id => (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0), out: r.stdout || '', err: r.stderr || '' };
}

(async () => {
  console.log('\n【d481】stock 槽客户视角：看板载入层 / 开场章不挂在现货上');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：撤掉修复，目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）' + (x.red.length ? '' : ' 子进程末行：' + (x.out + x.err).trim().split('\n').slice(-2).join(' | ')));
  });
  console.log(bad ? `\n❌ d481 有 ${bad} 处不对` : '\n✅ d481 全部通过');
  process.exit(bad ? 1 : 0);
})();
