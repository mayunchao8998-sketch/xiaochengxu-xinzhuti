// d866 · 2026-10-04 审核派：流水每行三格（件数、业务日期、录入时间）（预览 docs/设计/五页预览-20261005/流水-录入时间与最近录入.png）
//   录入时间＝服务端 createTime，北京时间 MM-DD HH:mm；旧记录没有 createTime 显示「—」，不伪造、不回填（实施计划 3.9）。
// 反证（临时副本，子进程重跑）：F1 没有 createTime 时拿「现在」顶上（伪造）→ e3 必须红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const CHILD = process.env.D866_CHILD === '1';
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const tick = () => new Promise(r => setTimeout(r, 5));
// 流水页接真云函数（桩库）：运维身份，本月 2026-10
async function flowPage(orders) {
  const { load, S, as } = require('./load');
  const api = load('cloudfunctions/api/index.js');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true }];
  S.orders = orders;
  ['plans', 'requests', 'counters', 'oplogs', 'prices', 'diffCases', 'diff_cases', 'reqResults'].forEach(k => { S[k] = S[k] || []; });
  const { mkPage } = require('./mpload');
  globalThis.wx._store = { user_role: 'admin' };
  const pg = mkPage('pages/list/index.js', { call: async (a, d) => { as('o-a'); const r = await api.main(Object.assign({ action: a }, d || {})); if (!r || !r.ok) throw new Error((r && r.msg) || a + ' 失败'); return r.data; } });
  pg.onLoad();
  pg.setData({ ym: '2026-10', ymLabel: '2026-10', ymTouched: true, view: 'flow' });
  pg.settle = async () => { for (let i = 0; i < 400; i++) { await tick(); if (!pg.data.loading) { await tick(); if (!pg.data.loading) return; } } };
  pg.reload(); await pg.settle();
  return pg;
}
const O = (id, date, ct, x) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: date, party: '建龙集团', truck: '晋A12345', totalWeight: 32.5, totalPieces: 12, items: [{ spec: 'Φ16' }], settleStatus: 'settled' }, ct ? { createTime: new Date(ct) } : {}, x || {});

async function main() {
  const pg = await flowPage([
    O('n1', '2026-10-03', '2026-10-04T06:32:00Z', { totalPieces: 12 }),   // 北京 10-04 14:32
    O('n2', '2026-10-03', '2026-10-03T16:05:00Z', { totalPieces: 8 }),    // 北京 10-04 00:05（跨日）
    O('old', '2026-10-01', null, { totalPieces: 6 })
  ]);
  const row = id => pg.data.list.find(x => x._id === id) || {};
  ok('e0', pg.data.list.length === 3, '流水加载 3 单（得 ' + pg.data.list.length + '）');
  ok('e1', row('n1').ctime === '10-04 14:32' && row('n1').pieces === 12 && row('n1').dateShort === '10-03', '★ 三格：件数 12、业务日期 10-03、录入时间 10-04 14:32（得 ' + [row('n1').pieces, row('n1').dateShort, row('n1').ctime].join(' / ') + '）');
  ok('e2', row('n2').ctime === '10-04 00:05', '录入时间按北京时间（UTC 16:05 → 10-04 00:05，得 ' + row('n2').ctime + '）');
  ok('e3', row('old').ctime === '—' && row('old').cts === 0 && row('old').cday === '', '★ 旧单没有 createTime：显示「—」，不伪造（得 ' + row('old').ctime + '）');
  ok('e4', (pg.data.days || []).map(d => d.label).join('|') === '10-03|10-01', '默认仍按业务日期分组（得 ' + (pg.data.days || []).map(d => d.label).join('|') + '）');
  const wx = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/list/index.wxml'), 'utf8');
  // 问106-7：bl-ng 现有 wx:if（有金额的三格）与 wx:else（件数／业务日期／录入时间）两块，改锚到 wx:else 那块，断言不放宽。
  const g = wx.indexOf('class="bl-ng" wx:else');
  const seg = g >= 0 ? wx.slice(g, g + 600) : '';
  ok('e5', /件数[\s\S]*item\.pieces[\s\S]*业务日期[\s\S]*item\.dateShort[\s\S]*录入时间[\s\S]*item\.ctime/.test(seg) && !/\{\{item\.pieces\}\} 件/.test(wx), '行下三格依次件数、业务日期、录入时间；上一行不再串「· N 件」');
}

const MUTS = { F1: { want: ['e3'], files: { 'miniprogram/pages/list/index.js': s => { const a = "    ctime: stampShort(o.createTime) || '—',\n"; if (s.indexOf(a) < 0) throw new Error('F1 没找到'); return s.rg(a, "    ctime: stampShort(o.createTime || new Date()) || '—',\n"); } } } };

function mutate(key) {
  const M = MUTS[key], src = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd866-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  fs.readdirSync(__dirname).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));
  fs.symlinkSync(fs.realpathSync(path.join(__dirname, 'node_modules')), path.join(tmp, 'lab', 'node_modules'));
  // 2026-10-10 B路：load.js 引的是 ./stubs/wx-server-sdk.js（4f522f53 起），临时目录漏带 lab/stubs 会报 Cannot find module
  fs.cpSync(path.join(__dirname, 'stubs'), path.join(tmp, 'lab', 'stubs'), { recursive: true });
  fs.mkdirSync(path.join(tmp, 'lab', 'vendor'));
  fs.symlinkSync(fs.realpathSync(path.join(__dirname, 'vendor', 'node_modules')), path.join(tmp, 'lab', 'vendor', 'node_modules'));
  fs.cpSync(path.join(src, 'miniprogram'), path.join(tmp, 'miniprogram'), { recursive: true });
  fs.cpSync(path.join(src, 'cloudfunctions'), path.join(tmp, 'cloudfunctions'), { recursive: true });
  Object.keys(M.files).forEach(f => { const fp = path.join(tmp, f); fs.writeFileSync(fp, M.files[f](fs.readFileSync(fp, 'utf8'))); });
  const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D866_CHILD: '1' }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  return { red: M.want.filter(id => (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0), out: r.stdout || '', err: r.stderr || '' };
}

(async () => {
  console.log('\n【d866】流水录入时间与旧单「—」');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：撤掉修复，目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）' + (x.red.length ? '' : ' 子进程末行：' + (x.out + x.err).trim().split('\n').slice(-2).join(' | ')));
  });
  console.log(bad ? `\n❌ d866 有 ${bad} 处不对` : '\n✅ d866 全部通过');
  process.exit(bad ? 1 : 0);
})();
