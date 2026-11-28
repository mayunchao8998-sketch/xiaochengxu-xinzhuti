// d3704 · 2026-10-25 问108-24（问093-6-02 做偏之一）：看板「用价对账」块 A 的资金成本合计＝逐层不舍入求和，最后只舍入一次（定稿预览 F1 gen093 的算法）
//   旧做法：每规格先取 layerBreakeven 的每吨资金成本（已舍入到分）再乘吨数累加，吨数大时合计差几十元。
//   手算（运维看，三层同规格，单价同 3000）：111.111 吨 3 天前、777.777 吨 13 天前、55.555 吨 29 天前
//     不舍入逐层和 ＝ 0.45×(111.111×3 ＋ 777.777×13 ＋ 55.555×29) ＝ 5,424.99 元（舍入一次）
//     旧做法（每吨先舍入）＝ 5,421.10 元——两数不同，本例能分辨新旧
//   断言：recon.tot.fund＝5424.99；与同一份 stockShape 的货值、吨数不受影响；规格行的保本价、差额仍到分（取共用原语，不动）
//   反证（子进程内存替换）：把合计改回「每吨已舍入 × 吨数」必红；改成每层各自舍入后求和也必红
// 用法：node lab/d3704_q108_recon_fund_sum.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D3704_MUT ? JSON.parse(process.env.D3704_MUT) : null;
{
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    const fp = typeof f === 'string' ? f.replace(/\\/g, '/') : '';
    const hit = fp && MUT ? MUT.list.filter(m => fp.endsWith(m.file)) : [];
    if (!hit.length) return s;
    let t = String(s);
    for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file + ' ' + m.from.slice(0, 60)); process.exit(3); } t = t.split(m.from).join(m.to); }
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  if (MUT) {
    const M = require('module'), js = M._extensions['.js'];
    M._extensions['.js'] = function (mod, filename) {
      const fp = filename.replace(/\\/g, '/'), hit = MUT.list.filter(m => fp.endsWith(m.file));
      if (!hit.length) return js(mod, filename);
      let t = orig.call(fs, filename, 'utf8');
      for (const m of hit) { if (t.indexOf(m.from) < 0) { console.log('反证锚点没找到：' + m.file); process.exit(3); } t = t.split(m.from).join(m.to); }
      mod._compile(t, filename);
    };
  }
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load');
const { load, S, as } = L;
const R = {}; let bad = 0;
const ok = (id, c, m) => { if (R[id] === undefined) R[id] = true; R[id] = R[id] && !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = n => new Date(Date.parse(today + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const U = { a: { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' } };
const SPEC = 'Φ12×9000';
const LAYERS = [[111.111, 3], [777.777, 13], [55.555, 29]];
function seed() {
  const T0 = new Date();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [Object.assign({}, U.a)];
  const base = { voided: false, party: '建龙供应商甲', truck: '晋M12345', createTime: T0, warehouse: '一号库' };
  S.orders = LAYERS.map((l, i) => Object.assign({ _id: 'i' + i, code: 'RK-i' + i, mode: 'in', date: sh(-l[1]), totalWeight: l[0], totalPieces: 1,
    items: [{ spec: SPEC, weight: l[0], pieces: 1, settled: true, costPrice: 3000, costAmount: 3000 * l[0] }] }, base));
  S.prices = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const r2 = v => Math.round(v * 100) / 100;
async function main() {
  const api = load('cloudfunctions/api/index.js');
  seed(); as(U.a._openid);
  const x = await api.main({ action: 'qBoot', recon: 1 });
  const rec = x && x.data && x.data.recon || (x && x.recon);
  ok('S.有数', !!(x && x.ok) && rec && rec.rows && rec.rows.length === 1, 'qBoot 带 recon，1 个规格行' + (x && !x.ok ? '：' + x.msg : ''));
  const want = r2(LAYERS.reduce((a, l) => a + l[0] * 0.45 * l[1], 0));
  const T = LAYERS.reduce((a, l) => a + l[0], 0), age = LAYERS.reduce((a, l) => a + l[0] * l[1], 0) / T;
  const old = r2(T * r2(0.45 * age));
  ok('D.例能分辨', want === 5424.99 && old !== want, '手算不舍入逐层和 ' + want + '，旧做法 ' + old + '，两数不同');
  ok('F.合计不舍入求和', rec && rec.tot && rec.tot.fund === want, 'recon.tot.fund＝' + (rec && rec.tot && rec.tot.fund) + '，应为 ' + want);
  const row = rec && rec.rows[0] || {};
  ok('F.规格行到分', row.diff === undefined && row.bz === undefined && row.avg === undefined, '问770：规格行不再给差额、保本价、均价（' + row.diff + '／' + row.bz + '／' + row.avg + '）');
  ok('F.货值吨数不变', rec && Math.abs(rec.tot.val - r2(T * 3000)) < 0.011 && Math.abs(row.tons - T) < 0.0005, '货值 ' + (rec && rec.tot.val) + '，吨 ' + row.tons);
  console.log('RESULT ' + JSON.stringify(R));
  if (MUT) process.exit(0);
  const A = 'cloudfunctions/api/index.js';
  const CASES = [
    { id: 'Y1 合计改回每吨已舍入×吨数', list: [{ file: A, from: 'fund += reconFundRaw(pool.specs[k].layers, todayNo);', to: 'fund += be.pricedMilli / 1000 * be.fund;' }], want: ['F.合计不舍入求和'] },
    { id: 'Y2 每层各自舍入后求和', list: [{ file: A, from: 'f += m * rate * Math.max(0, todayNo - l.dayNo);', to: 'f += Math.round(m * rate * Math.max(0, todayNo - l.dayNo) / 100000) * 100000;' }], want: ['F.合计不舍入求和'] },
    { id: 'Y3 库龄多算一天', list: [{ file: A, from: 'Math.max(0, todayNo - l.dayNo);', to: 'Math.max(0, todayNo - l.dayNo + 1);' }], want: ['F.合计不舍入求和'] },
    { id: 'Y4 无价层也计入', list: [{ file: A, from: "if (l.leftFen === null || l.leftFen === undefined || !Number.isSafeInteger(l.leftFen)) return;\n    if (!l.date || !Number.isFinite(l.dayNo) || !Number.isFinite(todayNo)) return;\n    f +=", to: "f +=" }], want: [] }
  ].slice(0, 3);
  for (const c of CASES) {
    const env = Object.assign({}, process.env, { D3704_MUT: JSON.stringify({ list: c.list }) });
    const o = cp.spawnSync(process.execPath, [__filename], { env, encoding: 'utf8', maxBuffer: 64 << 20 });
    const m = /RESULT (\{.*\})/.exec(o.stdout || ''), got = m ? JSON.parse(m[1]) : null, red = got ? Object.keys(got).filter(k => !got[k]) : [];
    ok(c.id, got && c.want.every(k => red.indexOf(k) >= 0), '反证应红 ' + c.want.join('、') + '，实红 ' + (red.join('、') || (got ? '无' : '子进程没跑完：' + String(o.stdout || o.stderr).slice(-300))));
  }
  console.log(bad ? '❌ d3704 ' + bad + ' 项不过' : '✅ d3704 全过（资金成本合计＝逐层不舍入求和再舍入一次＋反证 ' + CASES.length + ' 条）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); console.log('RESULT ' + JSON.stringify(R)); process.exit(1); });
