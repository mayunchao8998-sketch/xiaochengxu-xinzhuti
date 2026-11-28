// d483 · 2026-09-29 代码：审核急件——运维切客户视图，现货页上看板的闻喜库头、在库合计、品牌封面全露出来和客户现货叠在一起。
//   根因：app.js 给每个页签页 onShow 前调 utils/motion.js enter()，它把 pin 先写 '' 再写 'pagein'——stock 槽靠 pin 上的 spotmode / preready 类藏看板，
//   身份已缓存（从「我的」切视图）时 stock 在 onLoad 当场定成 spotmode，紧接着这道转场就把类抹了。
//   修法：enter() 对有 _pinOf 的页面经它拼 pin（保留模式类）。
// 演练按 app.js 的真顺序：页面 onLoad → MOTION.enter（app 包的 onShow 头上）→ 页面自己的 onShow → nextTick。
// 反证（临时副本撤修复，子进程重跑）：R1 enter 回到直接写 '' / 'pagein' → s1、s2、p1 必须红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const CHILD = process.env.D483_CHILD === '1';
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');

async function main() {
  const { mkPage } = require('./mpload');
  const MOTION = require(path.join(MP, 'utils', 'motion.js'));
  const flush = () => new Promise(r => setTimeout(r, 0));
  const H = { call: async () => ({}) };
  const show = async p => { MOTION.enter(p, 'pages/stock/index'); p.onShow(); await flush(); };

  console.log('\n══ ① 运维（身份已缓存）切成客户 → stock 槽：转场后 pin 仍带 spotmode ══');
  wx.setStorageSync('user_role', 'guest'); wx.setStorageSync('role_preview', true);
  const p = mkPage('pages/stock/index.js', Object.assign({}, H, { me: { role: 'admin', status: 'active', _openid: 'o-a' } }));
  p.onLoad({}); await show(p);
  ok('s1', /(^| )spotmode( |$)/.test(p.data.pin), '★ 首次进页转场后 pin 带 spotmode（得「' + p.data.pin + '」）');
  ok('s1b', /pagein/.test(p.data.pin), '转场动画类照样挂上（pagein）');
  p.onHide(); await show(p);
  ok('s2', /(^| )spotmode( |$)/.test(p.data.pin), '★ 切走再切回（switchTab）pin 仍带 spotmode（得「' + p.data.pin + '」）');

  console.log('\n══ ② 真客户同一条路 ══');
  wx.removeStorageSync('role_preview');
  const g = mkPage('pages/stock/index.js', Object.assign({}, H, { me: { role: 'guest', status: 'active', _openid: 'o-g' } }));
  g.onLoad({}); await show(g);
  ok('g1', /(^| )spotmode( |$)/.test(g.data.pin), '客户：pin 带 spotmode（得「' + g.data.pin + '」）');

  console.log('\n══ ③ 身份没核准（preready）时转场不抹掉 preready ══');
  wx.setStorageSync('user_role', 'keeper');
  const q = mkPage('pages/stock/index.js', Object.assign({}, H, { me: null }));
  q._mode = 'preready'; q.setData({ pin: 'preready' });
  MOTION.enter(q, 'pages/stock/index'); await flush();
  ok('p1', /(^| )preready( |$)/.test(q.data.pin), '★ preready 保留（得「' + q.data.pin + '」）');

  console.log('\n══ ④ 没有 _pinOf 的页签页照旧 ══');
  const fake = { data: {}, setData(d) { Object.assign(this.data, d); } };
  MOTION.enter(fake, 'pages/mine/index');
  ok('o1', fake.data.pin === 'pagein', '「我的」页 pin = pagein（得「' + fake.data.pin + '」）');
}

const MUTS = { R1: { want: ['s1', 's2', 'p1'], files: { 'miniprogram/utils/motion.js': s => { const a = "const pinOf = function (a) { return typeof page._pinOf === 'function' ? page._pinOf(a) : a; };"; if (s.indexOf(a) < 0) throw new Error('R1 没找到'); return s.rg(a, 'const pinOf = function (a) { return a; };'); } } } };
function mutate(key) {
  const M = MUTS[key], src = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd483-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  fs.readdirSync(__dirname).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));
  fs.cpSync(path.join(src, 'miniprogram'), path.join(tmp, 'miniprogram'), { recursive: true });
  Object.keys(M.files).forEach(f => { const fp = path.join(tmp, f); fs.writeFileSync(fp, M.files[f](fs.readFileSync(fp, 'utf8'))); });
  const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D483_CHILD: '1' }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  return { red: M.want.filter(id => (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0), out: r.stdout || '', err: r.stderr || '' };
}

(async () => {
  console.log('\n【d483】页签转场不抹掉 stock 槽的模式类（spotmode / preready）');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：撤掉修复，目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）' + (x.red.length ? '' : ' 子进程末行：' + (x.out + x.err).trim().split('\n').slice(-2).join(' | ')));
  });
  console.log(bad ? `\n❌ d483 有 ${bad} 处不对` : '\n✅ d483 全部通过');
  process.exit(bad ? 1 : 0);
})();
