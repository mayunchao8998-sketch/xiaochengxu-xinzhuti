// d868 · 2026-10-04 审核派：流水筛选条加「最近录入」（预览 docs/设计/五页预览-20261005/流水-录入时间与最近录入.png 第 2 帧）
//   按 createTime 倒序、按录入日分组，组标签「10-04 录入」；不改业务日期含义、不筛单；没有 createTime 的旧单归最后一组「—」。
// 反证（临时副本，子进程重跑）：R1 排序改成正序 → r2、r3 必须红。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const CHILD = process.env.D868_CHILD === '1';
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
    O('a', '2026-10-03', '2026-10-03T09:05:00Z'),    // 北京 10-03 17:05
    O('old', '2026-10-01', null),
    O('b', '2026-10-03', '2026-10-04T06:32:00Z'),    // 北京 10-04 14:32
    O('c', '2026-10-02', '2026-10-04T01:00:00Z'),    // 北京 10-04 09:00（业务日期更早、录入更晚）
    O('d', '2026-10-04', '2026-10-02T03:00:00Z')     // 北京 10-02 11:00（业务日期最晚、录入最早）
  ]);
  const shape = () => (pg.data.days || []).map(d => d.label + ':' + d.items.map(x => x._id).join(',')).join(' | ');
  const before = shape();
  const calls0 = pg.data.page;
  pg.pickFlt({ currentTarget: { dataset: { f: 'recent' } } }); await pg.settle();
  const got = shape();
  ok('r1', pg.data.flt === 'recent', '选「最近录入」');
  ok('r2', (pg.data.days || []).map(d => d.label).join('|') === '10-04 录入|10-03 录入|10-02 录入|—', '★ 按录入日分组、日倒序，旧单在最后「—」（得 ' + (pg.data.days || []).map(d => d.label).join('|') + '）');
  ok('r3', got === '10-04 录入:b,c | 10-03 录入:a | 10-02 录入:d | —:old', '★ 组内按录入时间倒序（得 ' + got + '）');
  ok('r4', (pg.data.days || []).reduce((s, d) => s + d.items.length, 0) === 5, '不筛单：5 单都在');
  ok('r5', pg.data.page === calls0, '「最近录入」不额外拉整月（qFlow 本来按 createTime 倒序分页）');
  pg.pickFlt({ currentTarget: { dataset: { f: 'all' } } });
  ok('r6', shape() === before && /^10-04$/.test((pg.data.days[0] || {}).label || ''), '切回「全部」：照旧按业务日期分组（得 ' + shape() + '）');
  const wx = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/list/index.wxml'), 'utf8');
  ok('r7', /data-f="all"[^\n]*全部[\s\S]*data-f="settle"[^\n]*未结算[\s\S]*data-f="invoice"[^\n]*未开票[\s\S]*data-f="recent"[^\n]*最近录入/.test(wx), '筛选条四项：全部、未结算、未开票、最近录入');
}

const MUTS = { R1: { want: ['r2', 'r3'], files: { 'miniprogram/pages/list/index.js': s => { const a = 'return (b.cts - a.cts) ||'; if (s.indexOf(a) < 0) throw new Error('R1 没找到'); return s.replace(a, 'return (a.cts - b.cts) ||'); } } } };

function mutate(key) {
  const M = MUTS[key], src = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd868-'));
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
  const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D868_CHILD: '1' }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  return { red: M.want.filter(id => (r.stdout || '').indexOf('RESULT ' + id + '=0') >= 0), out: r.stdout || '', err: r.stderr || '' };
}

(async () => {
  console.log('\n【d868】流水「最近录入」排序与分组');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：撤掉修复，目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）' + (x.red.length ? '' : ' 子进程末行：' + (x.out + x.err).trim().split('\n').slice(-2).join(' | ')));
  });
  console.log(bad ? `\n❌ d868 有 ${bad} 处不对` : '\n✅ d868 全部通过');
  process.exit(bad ? 1 : 0);
})();
