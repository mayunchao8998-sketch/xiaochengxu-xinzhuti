// d512 · 2026-10-03 V1-3 甲①：分公司 / 科室领导敏感汇总只给已封存的上一完整自然周快照（api qUnitWeek ＋ ucweek.js）
//   ① lastFullWeek 纯函数（周一、周三、周日三种今天）
//   ② 集采领导取到上周快照：FIFO 成本、销售、区间采购额按手算；本周的单（进、出）不进快照；别单位的钱不进
//   ③ 封存后不重算：往那一周补一张单再取，数和 sealedAt 都不变；库里只有一份
//   ④ 并发两次只封一份
//   ⑦ qUnitCost 切快照：钱只认封存周（时点 / 区间 / 额度已用 / 分批），别的时点只给吨；kpi、board 不出
//   ⑤ 快照库读不出 → 待周结；⑥ 公司领导、业务、库管拒；下发里没有单号、客户、车牌、逐行
//   反证（子进程现场改一刀）：K1 去掉「已有就不重封」且撞主键不回读 → ③ 红（只去前一道时撞主键回读兜住，仍不重算）；K2 week 模式不截周日 → u1 额度已用红；K3 失败拿实时数顶 → e1 红
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D512_MUT ? JSON.parse(process.env.D512_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f, enc) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !f.replace(/\\/g, '/').endsWith(MUT.file)) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到'); process.exit(3); }
    let u = t.split(MUT.from).join(MUT.to);
    if (MUT.from2) { if (u.indexOf(MUT.from2) < 0) { console.log('反证锚点 2 没找到'); process.exit(3); } u = u.split(MUT.from2).join(MUT.to2); }
    if (MUT.from3) { if (u.indexOf(MUT.from3) < 0) { console.log('反证锚点 3 没找到'); process.exit(3); } u = u.split(MUT.from3).join(MUT.to3); }
    return enc ? u : Buffer.from(u);
  };
}
const { load, S, as } = require('./load');
const ROOTP = path.join(__dirname, '..');
const UCW = require(path.join(ROOTP, 'cloudfunctions/api/ucweek.js'));
let bad = 0; const R = {}; let uSnap = () => null;
const ok = (id, c, m) => { R[id] = !!c; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };

const sh = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const dow = d => new Date(Date.parse(d + 'T00:00:00Z')).getUTCDay();
const mon = sh(today, -((dow(today) + 6) % 7)), lm = sh(mon, -7), ls = sh(mon, -1);
const E = '集采分公司';
const U = {
  bT: { _id: 'bT', _openid: 'o-bT', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  bE: { _id: 'bE', _openid: 'o-bE', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  sE: { _id: 'sE', _openid: 'o-sE', name: '集采业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
  k: { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true }
};
const inn = (id, date, w, cp0) => ({ _id: id, code: 'RK-' + id, mode: 'in', voided: false, date: date, stockOwner: E, party: '建龙供应商甲', truck: '晋M12345', createTime: new Date(),
  items: [{ spec: 'Φ16×9000', weight: w, pieces: 1, settled: true, costPrice: cp0, costAmount: w * cp0, truck: '晋M12345' }] });
const out = (id, date, unit, w, sp) => ({ _id: id, code: 'SJTH-' + id, mode: 'out', voided: false, date: date, party: '客户' + id, customerName: '客户' + id, truck: '晋A' + id,
  salesOpenid: 'o-sE', orgUnit: unit, stockOwner: unit, exported: true, payStatus: 'paid', wenxiBills: [], logs: [], createTime: new Date(),
  items: [{ spec: 'Φ16×9000', weight: w, pieces: 1, salePrice: sp, saleAmount: w * sp, truck: '晋A' + id }] });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  S.orders = [
    inn('i1', sh(lm, -3), 100, 3000),          // 上周之前
    inn('i2', sh(lm, 1), 50, 3600),            // 上周二
    Object.assign(out('oE', sh(lm, 3), E, 120, 4000), { wxStatus: 'done' }),        // 上周四 电商：先进先出 100×3000＋20×3600＝372,000
    Object.assign(out('oT', sh(lm, 4), '物资贸易总部', 10, 4000), { wxStatus: 'done' }),   // 上周五 天津：钱不进电商
    inn('i3', today, 40, 9999),                // 本周：不进快照
    out('oE2', today, E, 30, 5000)             // 本周：不进快照
  ];
  S.prices = [{ _id: 'p1', date: sh(lm, -30), spread: 0, items: [{ diameter: 16, category: '螺纹钢', mill: 4100, price: 4100 }], createTime: new Date() }];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'plans', 'uc_week_snap'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
const api = load('cloudfunctions/api/index.js');
const call = async (who, a, d) => { as(U[who]._openid); return await api.main(Object.assign({ action: a }, d || {})); };

async function main() {
  console.log('① lastFullWeek');
  ok('w1', JSON.stringify(UCW.lastFullWeek('2026-10-05')) === '["2026-09-28","2026-10-04"]', '周一 10-05 → 9-28～10-04');
  ok('w2', JSON.stringify(UCW.lastFullWeek('2026-10-07')) === '["2026-09-28","2026-10-04"]', '周三 10-07 → 9-28～10-04');
  ok('w3', JSON.stringify(UCW.lastFullWeek('2026-10-04')) === '["2026-09-21","2026-09-27"]', '周日 10-04 没过完 → 9-21～9-27');
  ok('w4', UCW.lastFullWeek('2026-02-30') === null, '假日期不认');

  console.log('② 集采领导取上周快照（手算）');
  seed();
  const r = await call('bE', 'qUnitWeek');
  const v = r && r.ok ? r.data : {};
  ok('s1', v.ready === true && v.weekFrom === lm && v.weekTo === ls && v.asOf === ls && v.ver === 1, '上周 ' + lm + '～' + ls + '、v1、截至周日（实得 ' + JSON.stringify([v.ready, v.weekFrom, v.weekTo, v.ver]) + '）');
  ok('s2', v.fifo && v.fifo.cogs === 372000 && v.fifo.okSale === 480000, 'FIFO 成本 372,000、销售 480,000 只算电商（实得 ' + JSON.stringify(v.fifo && [v.fifo.cogs, v.fifo.okSale]) + '）');
  ok('s3', v.win && v.win.inAmt === 180000, '上周采购额 50×3600＝180,000（实得 ' + (v.win && v.win.inAmt) + '）');
  const remW = v.rem && v.rem[Object.keys(v.rem)[0]];
  ok('s4', remW && remW.weight === 30, '截至周日在库（集采账）150−120＝30 吨，本周进的 40 吨不算；本部那 10 吨是另一本账，不减集采（实得 ' + (remW && remW.weight) + '）');
  const PRICE = require(path.join(ROOTP, 'miniprogram/utils/price.js'));
  const k1 = n => Math.round((Number(n) || 0) / 1000) * 1000;
  uSnap = () => uSun;
  const uSun = k1(PRICE.fundUsed(S.orders.filter(o => o.date <= ls), S.prices)), uNow = k1(PRICE.fundUsed(S.orders, S.prices));
  ok('u1', !Object.prototype.hasOwnProperty.call(v, 'used') && !Object.prototype.hasOwnProperty.call(v, 'fb'), '10-04额度收口：单位领导不下发已用及批次');
  ok('s5', typeof v.basis === 'string' && v.basis.indexOf('先进先出') >= 0 && !!v.sealedAt, '带口径、封存时间');
  const txt = JSON.stringify(v);
  ok('s6', !/RK-|SJTH-|建龙|晋A|晋M|客户o|"items"|"costPrice"/.test(txt), '没有单号、供应商、客户、车牌、逐行');

  console.log('③ 封存后不重算');
  S.orders.push(out('oE3', sh(lm, 5), E, 5, 4500));   // 上周六补一张
  const r2 = await call('bE', 'qUnitWeek');
  const v2 = r2 && r2.ok ? r2.data : {};
  ok('f1', v2.fifo && v2.fifo.okSale === 480000 && new Date(v2.sealedAt).getTime() === new Date(v.sealedAt).getTime(), '补单后仍是封存的数（okSale ' + (v2.fifo && v2.fifo.okSale) + '，封存时间 ' + String(v.sealedAt) + ' / ' + String(v2.sealedAt) + '）');
  ok('f2', (S.uc_week_snap || []).length === 1, '库里只有一份快照（' + (S.uc_week_snap || []).length + '）');

  console.log('④ 并发两次只封一份');
  seed();
  const [p1, p2] = await Promise.all([call('bE', 'qUnitWeek'), call('bE', 'qUnitWeek')]);
  ok('c1', p1.ok && p2.ok && p1.data.ready && p2.data.ready && (S.uc_week_snap || []).length === 1, '两次都回快照、库里 1 份（' + (S.uc_week_snap || []).length + '）');

  console.log('⑤ 快照库读不出（集合没建）→ 待周结，不拿实时数顶');
  seed(); S.__missing = ['uc_week_snap'];
  const e1 = await call('bE', 'qUnitWeek'); S.__missing = [];
  const ev = e1 && e1.ok ? e1.data : {};
  ok('e1', ev.ready === false && ev.state === '待周结' && ev.weekFrom === lm && !('fifo' in ev) && !('avg' in ev) && !('used' in ev), '回「待周结」、只带周起止（实得 ' + JSON.stringify(ev) + '）');

  console.log('⑦ qUnitCost 切快照：钱只认封存周，别的时点只给吨');
  seed();
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000, fundBatches: [{ id: 'fb1', date: sh(lm, -10), amount: 1000000 }, { id: 'fb2', date: today, amount: 500000 }] }];
  const pm1 = sh(today.slice(0, 8) + '01', -1).slice(0, 8) + '01', pmE = sh(today.slice(0, 8) + '01', -1);   // 上个整月
  const q = await call('bE', 'qUnitCost', { dates: [today, ls], wins: [[lm, ls], [pm1, pmE]], kpi: true, board: true, fb: true, hold: true });
  const qd = q && q.ok ? q.data : {};
  const kT = (qd.snap && qd.snap.dates && qd.snap.dates[today]) || today, kW = lm + '|' + ls;
  const rT = (qd.rem || {})[kT] || {}, rT0 = rT[Object.keys(rT)[0]] || {};
  ok('q1', rT0.weight === 70 && rT0.cost === null && !((qd.avg || {})[kT]) && !/物资贸易总部/.test(JSON.stringify(qd)), '今天：结存 70 吨（手算：集采账入 100＋50＋今天 40（业务日≤今天计入，stockCutDay）＝190，减闻喜库已填出库 oE 120，今天 oE2 30 吨无 wxStatus:done 不计；oT 10 吨在本部另一本账不减；190−120＝70；回包里不出现物资贸易总部）成本 null、均价不给（实得 ' + JSON.stringify(rT0) + '）');
  const rS = (qd.rem || {})[ls] || {}, rS0 = rS[Object.keys(rS)[0]] || {};
  ok('q2', rS0.weight === 30 && typeof rS0.cost === 'number' && (qd.avg || {})[ls], '封存周日：结存 30 吨（集采账 150−120）、成本、均价都给');
  ok('q3', qd.fifo && qd.fifo[kW] && qd.fifo[kW].cogs === 372000 && Object.keys(qd.fifo).length === 1, '先进先出只给封存周一个区间（' + JSON.stringify(Object.keys(qd.fifo || {})) + '）');
  const wOther = Object.keys(qd.win || {}).filter(k => k !== kW).map(k => qd.win[k]);
  ok('q4', qd.win && qd.win[kW] && qd.win[kW].inAmt === 180000 && wOther.length >= 1 && wOther.every(w => w.inAmt === null), '采购额只封存周有，上个整月 null（吨、车照给；实得 ' + JSON.stringify(wOther) + '）');
  ok('q5', !('used' in qd) && !('kpi' in qd) && !('board' in qd), '单位领导额度已用、本月利润、看板块不下发');
  ok('q6', !('fb' in qd), '单位领导即使主动请求fb也不下发分批');
  ok('q7', qd.week && qd.week.ready === true && qd.week.asOf === ls && qd.week.ver === 1, '带截至、版本');
  S.__missing = ['uc_week_snap'];
  const qn = await call('bE', 'qUnitCost', { dates: [ls], wins: [[lm, ls]], fb: true }); S.__missing = [];
  const qnd = qn && qn.ok ? qn.data : {};
  const rN = (qnd.rem || {})[(qnd.snap && qnd.snap.dates && qnd.snap.dates[ls]) || ls] || {}, rN0 = rN[Object.keys(rN)[0]] || {};
  ok('q8', qnd.week && qnd.week.state === '待周结' && rN0.weight > 0 && rN0.cost === null && !('used' in qnd) && !(qnd.fifo && Object.keys(qnd.fifo).length) && !('fb' in qnd), '快照没有：钱一律不给、待周结，不拿实时数顶');
  const qb = await call('bT', 'qUnitCost', { dates: [today] });
  ok('q9', qb && !qb.ok, '公司领导不走 qUnitCost（照旧拒）');

  console.log('⑥ 别的岗位拒');
  seed();
  for (const who of ['bT', 'sE', 'k']) { const x = await call(who, 'qUnitWeek'); ok('p_' + who, x && !x.ok, who + ' 拒'); }
}

const CASES = [
  { id: 'K1', file: 'cloudfunctions/api/index.js', from: '  const have = await ucWeekGet(unit, week);\n  if (have) return have;', to: '  const have = null;', from2: 'if (!(err && Number(err.errCode) === -502001)) throw err; return await ucWeekGet(unit, week);', to2: 'if (!(err && Number(err.errCode) === -502001)) throw err; return doc;', want: ['f1'] },
  // 周日截止有all和upto两道防线，反证须一起撤，不能把冗余保护当失效。
  // 2026-10-10 G2（b7e730f3 未来单不算在库）给 rem[时点] 加了第三道：remOf 按该时点截止（stockCutDay(asOf)）——三道一起撤。
  { id: 'K2', file: 'cloudfunctions/api/index.js', from: "const all = week ? all0.filter(function (x) { return String(x.date || '') <= week[1]; }) : (today !== today0 ? all0.filter(function (x) { return String(x.date || '') <= today; }) : all0);", to: 'const all = all0;', from2: "const upto = function (d) { return all.filter(function (x) { return String(x.date || '') <= d; }); };", to2: 'const upto = function (d) { return all; };', from3: 'res.rem[d] = remOf(upto(d), false, d);', to3: 'res.rem[d] = remOf(upto(d), false);', want: ['s4'] },
  { id: 'K4', file: 'cloudfunctions/api/ucweek.js', from: "    out.rem[d] = (doc && d === sun) ? doc.rem : noCost(L.rem[d]);", to: "    out.rem[d] = (doc && d === sun) ? doc.rem : L.rem[d];", want: ['q1'] },
  { id: 'K5', file: 'cloudfunctions/api/ucweek.js', from: "Object.assign({}, L.win[k], { inAmt: null })", to: 'L.win[k]', want: ['q4'] },
  { id: 'K3', file: 'cloudfunctions/api/index.js', from: "catch (err) { console.error('ucWeekSeal', err && err.message); doc = null; }", to: "catch (err) { doc = UCW.shapeSnap(await unitCostCalc(me, {}), unit, week, 0, new Date()); }", want: ['e1'] }
];
if (process.env.D512_CHILD) {
  main().then(() => { console.log('RES ' + JSON.stringify(R)); process.exit(0); }, e => { console.log('ERR ' + e.message); process.exit(2); });
} else {
  main().then(() => {
    console.log('\n反证');
    for (const c of CASES) {
      const o = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D512_CHILD: '1', D512_MUT: JSON.stringify(c) }), encoding: 'utf8' });
      const m = /RES (.*)/.exec(o.stdout || '');
      const res = m ? JSON.parse(m[1]) : null;
      const red = !!res && c.want.every(k => res[k] === false);
      console.log((red ? '  ✅ ' : '  ❌ ') + c.id + ' → ' + c.want.join('、') + ' 红' + (res ? '' : '（子进程没跑完：' + String(o.stdout).slice(-200) + '）'));
      if (!red) bad++;
    }
    console.log(bad ? '\n❌=' + bad : '\n全部通过 ❌=0');
    process.exit(bad ? 1 : 0);
  }, e => { console.log('ERR ' + (e && e.stack)); process.exit(2); });
}
