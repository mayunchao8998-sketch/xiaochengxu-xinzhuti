// d477 · 2026-09-29 代码：每日指导价·报价——自提价减 90 运费（用户 09-29 19:48 令，审核派 docs/派活-报价自提价减90运费-20260929.md）
// 新口径：自提价 = 建龙价 − 90 + 加价（默认 15）；送货价 = 建龙价 + 加价 + 地区运费。验收数：Φ12 建龙 3225 → 自提 3150、太原 3240、大同 3289。
// 覆盖：算法（两份镜像）、客户「今日报价」（服务端算好只给结果）、看板真本（含调加价、点规格看走势）、涨跌口径不变。
// 反证（临时副本上改坏，子进程重跑）：M1 两份镜像都撤回「+加价」老式 → a、c、b 红；M2 只撤云函数那份（镜像漂移）→ 客户侧 c 红；M3 撤看板走势那处 → t 红。
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const CHILD = process.env.D477_CHILD === '1';
let bad = 0; const R = {};
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const bj = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);

async function main() {
  const DQ = require('../miniprogram/utils/dailyquote.js');
  const { FREIGHT } = require('../miniprogram/utils/freight.js');
  const H = require('../miniprogram/utils/holiday.js');
  const TY = FREIGHT.find(x => x.label === '太原市区'), DT = FREIGHT.find(x => x.label === '大同市 城区');

  console.log('\n① 算法（utils/dailyquote.js）');
  const P = (date, dia, mill) => ({ date, category: '螺纹钢', diameter: dia, mill });
  const info = DQ.latest([P('2026-09-28', 12, 3205), P('2026-09-29', 12, 3225)], '2026-09-29');
  const at = fr => DQ.rows(info, '螺纹钢', null, fr)[0];
  ok('a', DQ.DEFAULT_SELF_PICK_DEDUCT === 90 && at(0).p1 === 3150 && at(TY.v).p2 === 3240 && at(DT.v).p2 === 3289 && at(DT.v).p1 === 3150,
    'Φ12 建龙 3225：自提 ' + at(0).p1 + '、太原 ' + at(TY.v).p2 + '、大同 ' + at(DT.v).p2 + '（大同运费 ' + DT.v + '）');
  ok('a2', at(0).chg === 20 && at(DT.v).chg === 20, '涨跌口径不变：较昨日 +' + at(0).chg);
  const r30 = DQ.rows(info, '螺纹钢', () => 30, DT.v)[0];
  ok('a3', r30.p1 === 3165 && r30.p2 === 3304, '加价调成 30：自提 ' + r30.p1 + '、大同送货 ' + r30.p2 + '（两个一起动）');

  console.log('\n② 客户「今日报价」：服务端算好只给结果');
  const { load, S, as } = require('./load');
  const api = load('cloudfunctions/api/index.js');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const today = bj();
  const w0 = H.isWorkday(today) === false ? H.prevWorkday(today) : today;
  const w1 = H.prevWorkday((() => { const d = new Date(w0 + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() - 1); return d.toISOString().slice(0, 10); })());
  S.users = [
    { _id: 'g1', _openid: 'o-g1', name: '太原客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练太原公司', companyKey: '演练太原公司' },
    { _id: 'g2', _openid: 'o-g2', name: '大同客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练大同公司', companyKey: '演练大同公司' },
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }
  ];
  S.orders = [{ _id: 'i1', mode: 'in', voided: false, date: w1, items: [{ spec: 'Φ12×9000', weight: 30 }] }];
  S.prices = [{ _id: 'p1', date: w1, spread: 30, items: [{ category: '螺纹钢', diameter: 12, mill: 3205 }] },
              { _id: 'p2', date: w0, spread: 30, items: [{ category: '螺纹钢', diameter: 12, mill: 3225 }] }];
  S.plans = [{ _id: 'pl1', _openid: 'o-g1', address: '山西省太原市小店区演练工地', createTime: new Date(), rows: [] },
             { _id: 'pl2', _openid: 'o-g2', address: '山西省大同市城区演练工地', createTime: new Date(), rows: [] }];
  as('o-g1'); const q1 = await api.main({ action: 'qGuestQuotes' });
  as('o-g2'); const q2 = await api.main({ action: 'qGuestQuotes' });
  const c1 = ((q1.data && q1.data.dq) || { cats: [{ rows: [{}] }] }).cats[0].rows[0], c2 = ((q2.data && q2.data.dq) || { cats: [{ rows: [{}] }] }).cats[0].rows[0];
  ok('c', c1.p1 === '3,150' && c1.p2 === '3,240' && c2.p1 === '3,150' && c2.p2 === '3,289' && c1.chg === '+20',
    '太原客户：自提 ' + c1.p1 + '、送货 ' + c1.p2 + '；大同客户：自提 ' + c2.p1 + '、送货 ' + c2.p2 + '（地区 ' + q2.data.dq.region + '）；涨跌 ' + c1.chg);
  const js = JSON.stringify([q1.data.dq, q2.data.dq]);
  ok('c2', !/"(mill|add|base|spread)"/.test(js) && js.indexOf('3225') < 0 && js.indexOf('3,225') < 0, '★ 客户下发里仍没有建龙价、加价（3225 不出现）');

  console.log('\n③ 看板真本（领导）：表格、调加价、走势');
  const { mkPage } = require('./mpload');
  const W = globalThis.wx; const store = {};
  W.getStorageSync = k => (k === 'user_role' ? 'boss' : store[k]);
  W.setStorageSync = (k, v) => { store[k] = v; };
  W.removeStorageSync = k => { delete store[k]; };
  W.pageScrollTo = () => {};
  W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => cb([null]) }), fields: () => ({ exec: cb => cb([null]) }) }) });
  const call = async a => (a === 'qBoot' ? { orders: [], prices: S.prices } : []);
  const b = mkPage('pages/stock/index.js', { call, alert: () => {}, askNotice: async () => true });
  b.onLoad && b.onLoad({}); b.onShow && b.onShow(); await sleep(120);
  const row12 = () => ((b.data.dp && b.data.dp.rows) || []).find(x => x.dia === 12) || {};
  const pick = lab => { b.onDpRegion({ detail: { value: FREIGHT.findIndex(x => x.label === lab) } }); };
  pick('太原市区'); await sleep(10); const t0 = Object.assign({}, row12());
  pick('大同市 城区'); await sleep(10); const d0 = Object.assign({}, row12());
  ok('b', t0.base === '3,225' && t0.add === '+15' && t0.p1 === '3,150' && t0.p2 === '3,240' && d0.p1 === '3,150' && d0.p2 === '3,289',
    '指导价 ' + t0.base + '、加价 ' + t0.add + '、自提 ' + t0.p1 + '、太原送货 ' + t0.p2 + '、大同送货 ' + d0.p2);
  b.openDpAdd(); b.onDpCatAdd({ currentTarget: { dataset: { i: 0 } }, detail: { value: '30' } }); b.applyDpAdd(); await sleep(10);
  const d30 = row12();
  ok('b2', d30.add === '+30' && d30.p1 === '3,165' && d30.p2 === '3,304', '调加价 +30：自提 ' + d30.p1 + '、大同送货 ' + d30.p2);
  b.onDpAct(); await sleep(10);
  b.openDpTrend({ currentTarget: { dataset: { dia: 12 } } }); await sleep(10);
  const tr = ((b.data.dpTrend && b.data.dpTrend.rows) || [])[0] || {};
  ok('t', tr.mill === '3,225' && tr.p1 === '3,150', '点 Φ12 看走势：最新一期建龙 ' + tr.mill + '、自提 ' + tr.p1 + '（同表格口径）');
}

const OLD = '    out.push({ dia, mill: x.mill, add: addV, p1: x.mill - DEFAULT_SELF_PICK_DEDUCT + addV, p2: x.mill + addV + fr,';
const OLDTO = '    const p1 = x.mill + addV;\n    out.push({ dia, mill: x.mill, add: addV, p1: p1, p2: p1 + fr,';
const rev = s => { if (s.indexOf(OLD) < 0) throw new Error('没找到 rows 那行'); return s.replace(OLD, OLDTO); };
const MUTS = {
  M1: { want: ['a', 'c', 'b'], files: { 'miniprogram/utils/dailyquote.js': rev, 'cloudfunctions/api/dailyquote.js': rev } },
  M2: { want: ['c'], files: { 'cloudfunctions/api/dailyquote.js': rev } },
  M3: { want: ['t'], files: { 'miniprogram/pages/stock/index.js': s => { const a = 'p1: DQ.money(pts[d] - DQ.DEFAULT_SELF_PICK_DEDUCT + add)';
    if (s.indexOf(a) < 0) throw new Error('M3 没找到'); return s.replace(a, 'p1: DQ.money(pts[d] + add)'); } } }
};
function mutate(key) {
  const M = MUTS[key], src = path.join(__dirname, '..'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd477-'));
  fs.mkdirSync(path.join(tmp, 'lab'));
  fs.readdirSync(__dirname).filter(f => /\.js$/.test(f)).forEach(f => fs.copyFileSync(path.join(__dirname, f), path.join(tmp, 'lab', f)));
  ['node_modules', 'vendor', 'stubs'].forEach(d => { if (fs.existsSync(path.join(__dirname, d))) fs.symlinkSync(path.join(__dirname, d), path.join(tmp, 'lab', d)); });
  fs.cpSync(path.join(src, 'cloudfunctions/api'), path.join(tmp, 'cloudfunctions/api'), { recursive: true });
  fs.cpSync(path.join(src, 'miniprogram'), path.join(tmp, 'miniprogram'), { recursive: true });
  Object.keys(M.files).forEach(f => { const fp = path.join(tmp, f); fs.writeFileSync(fp, M.files[f](fs.readFileSync(fp, 'utf8'))); });
  const r = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename))], { env: Object.assign({}, process.env, { D477_CHILD: '1' }), encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(tmp, { recursive: true, force: true });
  const out = r.stdout || '';
  return { red: M.want.filter(id => out.indexOf('RESULT ' + id + '=0') >= 0), other: Object.keys(R).filter(id => M.want.indexOf(id) < 0 && out.indexOf('RESULT ' + id + '=0') >= 0), tail: (out + (r.stderr || '')).trim().split('\n').slice(-2).join(' | ') };
}

(async () => {
  console.log('\n【d477】报价自提价减 90 运费');
  try { await main(); } catch (e) { console.error(e); bad++; }
  if (CHILD) { Object.keys(R).forEach(k => console.log('RESULT ' + k + '=' + (R[k] ? 1 : 0))); process.exit(0); }
  console.log('\n══ 反证：改坏后目标项必须报红 ══');
  Object.keys(MUTS).forEach(k => {
    const x = mutate(k);
    ok('m' + k, x.red.length === MUTS[k].want.length, k + ' 报红 ' + x.red.length + '/' + MUTS[k].want.length + '（' + MUTS[k].want.join('、') + '）；其余项红 ' + (x.other.join('、') || '无') + (x.red.length ? '' : ' 子进程末行：' + x.tail));
  });
  console.log(bad ? `\n❌ d477 有 ${bad} 处不对` : '\n✅ d477 全部通过');
  process.exit(bad ? 1 : 0);
})();
