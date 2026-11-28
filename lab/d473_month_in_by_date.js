// d473 · 2026-09-29 代码：「本月经手」入库吨按入库日期（审核 09-29 退回 ③ 口径）
//   撤「核实到货」后，领导面板「入库（吨）」按入库日期在本月算：入库日期＝单据 date（YYYY-MM-DD），不是登记时间 createTime。
//   上月日期、本月才登记的入库单不计入本月；本月日期的核没核实都算；作废不算。
//   查询 date 两头都有界：≥ 本月 1 日、< 下月 1 日（审核 09-29 存疑补上界）。
// 反证（临时副本上改坏，子进程重跑，本仓文件不动）：C1 查询改回 createTime → 「上月日期本月登记不算」必须红；C2 撤本月过滤并撤查询上界（两道都撤）→ 「下月日期不算」必须红；C3 撤查询上界 → 「查询带上界」必须红。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const CHILD = process.env.D473_CHILD === '1';
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const bj = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const V = (st, k) => ((st || []).find(x => x.k === k) || {}).v;

async function main() {
  const { load, S, as } = require('./load');
  const cmd = require('wx-server-sdk').database().command, lts = [], lt0 = cmd.lt;
  cmd.lt = function (v) { lts.push(v); return lt0.apply(this, arguments); };
  const api = load('cloudfunctions/api/index.js');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const today = bj(), d0 = today.slice(0, 8) + '01';
  const lastMonth = new Date(Date.parse(d0 + 'T00:00:00Z') - 5 * 86400000).toISOString().slice(0, 10);
  const nextMonth = new Date(Date.parse(d0 + 'T00:00:00Z') + 40 * 86400000).toISOString().slice(0, 8) + '02';
  const now = new Date(), old = new Date(Date.parse(lastMonth + 'T12:00:00+08:00'));
  S.users = [{ _id: 'b', _openid: 'o-b', name: '总领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }];
  const O = (id, date, w, x) => Object.assign({ _id: id, code: id, mode: 'in', date, voided: false, totalWeight: w, items: [{ spec: 'Φ12×9000', weight: w }], logs: [] }, x || {});
  const base = [O('iThis', today, 10, { createTime: now }), O('iThisOldReg', d0, 2.5, { createTime: old }), O('iVoid', today, 99, { createTime: now, voided: true })];
  const run = async orders => { S.orders = orders; as('o-b'); const r = await api.main({ action: 'qMonthStats' }); return V(r && r.data && r.data.stats, '入库（吨）'); };

  console.log('\n① 本月日期的入库单算（登记时间在上月也算），作废不算');
  let v = await run(base.slice());
  ok('a1', v === '12.500', '入库 ' + v + '（本月日期 10 + 2.5；作废 99 不算）');

  console.log('\n② ★ 上月日期、本月才登记的不计入本月');
  v = await run(base.concat([O('iLateReg', lastMonth, 7, { createTime: now })]));
  ok('b1', v === '12.500', '加一张 date 在上月、createTime 在本月的 7 吨 → 仍 ' + v);

  console.log('\n③ 下月日期的不计入本月');
  v = await run(base.concat([O('iNext', nextMonth, 3, { createTime: now })]));
  ok('c1', v === '12.500', '加一张 date 在下月的 3 吨 → 仍 ' + v);
  const d1 = new Date(Date.parse(d0 + 'T00:00:00Z') + 32 * 86400000).toISOString().slice(0, 8) + '01';
  lts.length = 0; await run(base.slice());
  ok('c2', lts.indexOf(d1) >= 0, '查询 date 带上界 < ' + d1 + '（lt 收到：' + (lts.join('、') || '无') + '）');

  console.log('\n④ 注释写明口径');
  const js = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
  ok('n1', /入库日期＝单据 date[^\n]*不是登记时间 createTime/.test(js), 'api 注释：入库日期＝单据 date，不是登记时间');
}

const MUTS = {
  C1: { want: ['b1'], f: s => { const a = "mode: 'in', date: _.and(_.gte(d0), _.lt(d1)) });\n      const inW = ins.filter(function (o) { return String(o.date || '').slice(0, 7) === d0.slice(0, 7); })";
    if (s.indexOf(a) < 0) throw new Error('C1 没找到'); return s.replace(a, "mode: 'in', createTime: _.gte(t0) });\n      const inW = ins"); } },
  C2: { want: ['c1'], f: s => { const a = ".filter(function (o) { return String(o.date || '').slice(0, 7) === d0.slice(0, 7); })";
    if (s.indexOf(a) < 0 || s.indexOf('date: _.and(_.gte(d0), _.lt(d1)) });') < 0) throw new Error('C2 没找到'); return s.replace(a, '').replace('date: _.and(_.gte(d0), _.lt(d1)) });', 'date: _.gte(d0) });'); } },
  C3: { want: ['c2'], f: s => { const a = "date: _.and(_.gte(d0), _.lt(d1)) });";
    if (s.indexOf(a) < 0) throw new Error('C3 没找到'); return s.replace(a, 'date: _.gte(d0) });'); } }
};
function mutate(key) {
  const M = MUTS[key], src = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd473-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  fs.readdirSync(__dirname).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));
  ['node_modules', 'vendor', 'stubs'].forEach(d => { if (fs.existsSync(path.join(__dirname, d))) fs.symlinkSync(path.join(__dirname, d), path.join(tmp, 'lab', d)); });
  fs.cpSync(path.join(src, 'cloudfunctions/api'), path.join(tmp, 'cloudfunctions/api'), { recursive: true });
  const fp = path.join(tmp, 'cloudfunctions/api/index.js');
  fs.writeFileSync(fp, M.f(fs.readFileSync(fp, 'utf8')));
  const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D473_CHILD: '1' }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  const red = M.want.filter(id => (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0);
  const other = Object.keys(R).filter(id => M.want.indexOf(id) < 0 && (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0);
  return { red, other, out: r.stdout || '', err: r.stderr || '' };
}

(async () => {
  console.log('\n【d473】本月入库吨按入库日期（单据 date）');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：改坏后目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）；其余项红 ' + (x.other.join('、') || '无') + (x.red.length ? '' : ' 子进程末行：' + (x.out + x.err).trim().split('\n').slice(-2).join(' | ')));
  });
  console.log(bad ? `\n❌ d473 有 ${bad} 处不对` : '\n✅ d473 全部通过');
  process.exit(bad ? 1 : 0);
})();
