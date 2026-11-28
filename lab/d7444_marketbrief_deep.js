// -*- coding: utf-8 -*-
// d7444 · 问1066-2：marketBrief prep 的深材料——行情数据 20 个工作日、近 4 周均售价／FIFO 采购价／毛利、库龄、已批准未出货、未来单、指导价与采购价。
// 纯内存桩；运行：export UNITSTOCK_LEGACY_NEW=1; node lab/d7444_marketbrief_deep.js
'use strict';
const B = require('../cloudfunctions/marketBrief/brief.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NOW = Date.parse('2026-11-14T04:00:00Z'), TODAY = '2026-11-14';
const SP = 'Φ25×12000';
const j = x => JSON.stringify(x);

function mk(seed) {
  const S = Object.assign({ market_briefs: [], expert_views: [], prices: [], orders: [], plans: [], market_data: [] }, seed || {});
  const calls = { set: 0 };
  const deps = {
    now: NOW, openid: '',
    readAll: async c => (S[c] || []).slice(),
    getDoc: async () => null, setDoc: async () => { calls.set++; }, latest: async () => null, findUsers: async () => [],
  };
  return { S, calls, prep: () => B.handle({ action: 'prep' }, deps) };
}
const inO = (id, date, w, cp, extra) => Object.assign({ _id: id, code: id, mode: 'in', date, items: [{ spec: SP, weight: w, settled: true, costPrice: cp, costAmount: w * cp }] }, extra || {});
const outO = (id, date, w, sale, extra) => Object.assign({ _id: id, code: id, mode: 'out', date, wxStatus: 'done', items: [{ spec: SP, weight: w, saleAmount: w * sale }] }, extra || {});

(async () => {
  console.log('— 行情数据：近 20 个工作日内的进、外的不进');
  { const md = (d, m, v) => ({ _id: m + d, metric: m, region: '全国', spec: '主力', value: v, unit: '元/吨', asOf: d, source: '上期所', url: 'https://example.com/' + d });
    const m = mk({ market_data: [md('2026-11-13', 'rb_futures_close', 3120), md('2026-10-20', 'rb_futures_close', 3000), md('2026-10-16', 'rb_futures_close', 2990), md('2026-09-01', 'rb_futures_close', 2800), md('2026-11-20', 'rb_futures_close', 9999), md('2026-11-12', 'coke', 1800)] });
    const r = await m.prep();
    const got = r.行情数据.map(x => x.metric + x.asOf).join();
    ok(r.ok && Array.isArray(r.行情数据), 'prep 带行情数据');
    ok(got.indexOf('rb_futures_close2026-11-13') >= 0 && got.indexOf('coke2026-11-12') >= 0, '近期的数据点在里面');
    ok(got.indexOf('2026-09-01') < 0 && got.indexOf('2026-10-16') < 0, '20 个工作日以前的不在（10-20 起算，10-16 出局）');
    ok(got.indexOf('2026-10-20') >= 0, '边界日 10-20 在里面');
    ok(got.indexOf('2026-11-20') < 0, '晚于今天的不在');
    ok(Object.keys(r.行情数据[0]).sort().join() === 'asOf,metric,region,source,spec,unit,url,value', '只给约定的 8 个字段，不带库内部字段');
    ok(m.calls.set === 0 && m.S.market_data.length === 6, 'prep 只读：没写任何东西、库里原样'); }

  console.log('— 自营账：均售价、FIFO 采购价、毛利（手算核）');
  { // 入：9-20 40 吨@3000，10-20 100 吨@3100，11-12 30 吨@3200；出：11-05 出 30 吨，售价 3400。
    // FIFO：30 吨全取最老那层 3000 → 采购价 3000，毛利 30×(3400-3000)=12000，毛利率 12000/102000=11.76%
    const m = mk({ orders: [inO('RK1', '2026-09-20', 40, 3000), inO('RK2', '2026-10-20', 100, 3100), inO('RK3', '2026-11-12', 30, 3200), outO('CK1', '2026-11-05', 30, 3400), outO('CK2', '2026-11-20', 8, 3400)],
      plans: [{ _id: 'p1', status: 'approved', rows: [{ spec: SP, weight: 12 }] }, { _id: 'p2', status: 'pending', rows: [{ spec: SP, weight: 7 }] }, { _id: 'p3', status: 'approved', stockOwner: '集采分公司', rows: [{ spec: SP, weight: 5 }] }] });
    const r = await m.prep(), d = r.经营与库龄, s = d.分家[0].近4周经营;
    ok(d.分家.length === 3 && d.分家[0].name === '山晋', '三家各一份，山晋在前');
    ok(s.可算 === true && s.售出吨 === 30 && s.均售价_元每吨 === 3400, '近 4 周均售价 3400、售出 30 吨');
    ok(s.FIFO采购价_元每吨 === 3000 && s.吨毛利_元 === 400 && s.毛利_元 === 12000 && s.毛利率_百分比 === 11.76, 'FIFO 采购价 3000（取最老层）、吨毛利 400、毛利 12000、毛利率 11.76');
    const a = d.分家[0].在库库龄吨;
    ok(a['≤2周'] === 30 && a['2～4周'] === 100 && a['>4周'] === 10, '库龄：30 / 100 / 10（出库先扣最老层，9-20 那批剩 10 吨）');
    ok(d.分家[0].已批准未出货吨 === 12, '已批准未出货：只数 approved（pending 的 7 吨不算，集采的 5 吨不进自营）');
    ok(d.分家[0].未来单吨 === 8, '未来单 8 吨单列');
    ok(a['≤2周'] + a['2～4周'] + a['>4周'] === 140, '未来单不算在库：在库合计＝入 170－出 30＝140，库龄三档加起来 140');
    ok(d.分家[1].已批准未出货吨 === 5 && d.分家[1].未来单吨 === 0, '集采那份只有它自己的计划吨');
    ok(d.三家合计.已批准未出货吨 === 17 && d.三家合计.未来单吨 === 8, '三家合计＝分别算之和（12＋5＋0＝17；8）');
    ok(m.calls.set === 0, 'prep 仍只读'); }

  console.log('— 寄存账：只认闻喜库填完的出库；三家合计＝分别之和');
  { const own = (id, owner, date, w, cp) => inO(id, date, w, cp, { stockOwner: owner });
    const ownOut = (id, owner, date, w, sale, st) => outO(id, date, w, sale, { stockOwner: owner, wxStatus: st });
    const m = mk({ orders: [
      inO('A1', '2026-10-01', 50, 3000), outO('A2', '2026-11-01', 10, 3300),
      own('J1', '集采分公司', '2026-10-25', 60, 3100), ownOut('J2', '集采分公司', '2026-11-03', 20, 3500, 'done'), ownOut('J3', '集采分公司', '2026-11-04', 15, 3500, 'pending'),
      own('B1', '物资贸易总部', '2026-11-10', 30, 3200), own('X1', '外部某单位', '2026-11-10', 999, 3000),
    ] });
    const r = await m.prep(), d = r.经营与库龄, [a, b, c] = d.分家;
    ok(a.近4周经营.售出吨 === 10 && a.近4周经营.毛利_元 === 3000, '自营：10 吨×(3300-3000)＝3000');
    ok(b.近4周经营.售出吨 === 20 && b.近4周经营.均售价_元每吨 === 3500 && b.近4周经营.FIFO采购价_元每吨 === 3100 && b.近4周经营.毛利_元 === 8000, '集采：只数闻喜库填完的 20 吨，毛利 20×400＝8000，没填完的 15 吨不算');
    ok(b.在库库龄吨['>4周'] === 0 && b.在库库龄吨['2～4周'] === 40 && b.在库库龄吨['≤2周'] === 0, '集采在库 60－20＝40 吨，都在 2～4 周（10-25 入库，19 天）');
    ok(c.在库库龄吨['≤2周'] === 30 && c.近4周经营.售出吨 === 0 && c.近4周经营.毛利_元 === 0, '本部：30 吨 4 天内入库，没卖出');
    const S = f => a.在库库龄吨[f] + b.在库库龄吨[f] + c.在库库龄吨[f];
    ok(['≤2周', '2～4周', '>4周'].every(f => Math.abs(d.三家合计.在库库龄吨[f] - S(f)) < 1e-9), '三家合计库龄＝三家分别之和（外部寄存的 999 吨不在里面）'); }

  console.log('— FIFO 认不了的账：不编数');
  { const m = mk({ orders: [inO('RK1', '2026-10-20', 10, 3000), outO('CK1', '2026-11-05', 30, 3400)] });
    const s = (await m.prep()).经营与库龄.分家[0].近4周经营;
    ok(s.可算 === true && s.售出吨 === 30 && s.待核吨 === 20 && s.计毛利吨 === 10 && s.毛利_元 === 4000 && s.均售价_元每吨 === 3400 && s.FIFO采购价_元每吨 === 3000, '卖超（出 30 吨、入只有 10 吨）：候选 FIFO（问820）先配上入库的 10 吨，只算这 10 吨毛利 10×400＝4000，超出的 20 吨记待核，不编假毛利');
    const bad = mk({ orders: [{ _id: 'x', mode: 'out', wxStatus: 'done', date: '2026-11-05', items: [{ spec: SP, weight: 5, saleAmount: 1 }] }] });
    const t = (await bad.prep()).经营与库龄.分家[0].近4周经营;
    ok(t.可算 === false && t.原因 && t.毛利_元 === undefined, '单据引擎认不了：可算＝false 带原因，没有毛利数');
    // 口径（10-25 出库以闻喜库填的数为准）：没填完（无 wxStatus:'done'）的出库单不计入，售出吨＝0、毛利率为 null
    const nf = mk({ orders: [{ _id: 'y', mode: 'out', date: '2026-11-05', items: [{ spec: SP, weight: 5, saleAmount: 1 }] }] });
    const u = (await nf.prep()).经营与库龄.分家[0].近4周经营;
    ok(u.售出吨 === 0 && u.待核吨 === 0 && u.计毛利吨 === 0 && u.毛利_元 === 0 && u.毛利率_百分比 === null, '闻喜库没填完的出库单不计入：售出吨＝0、毛利 0、毛利率为 null（实 ' + JSON.stringify(u) + '）'); }


  console.log('— 指导价与采购价（指导价−103），近 20 期');
  { const wd = []; for (let d = Date.parse('2026-09-28T00:00:00Z'); d <= Date.parse('2026-11-13T00:00:00Z'); d += 86400000) { const g = new Date(d).getUTCDay(); if (g >= 1 && g <= 5) wd.push(new Date(d).toISOString().slice(0, 10)); }
    const prices = wd.map((d, i) => ({ _id: 'p' + i, date: d, items: [{ diameter: 25, category: '螺纹钢', mill: 3000 + i }] }));
    const r = await mk({ prices }).prep();
    const ser = r.挂牌价[0].近20个工作日建龙挂牌价;
    ok(ser.length === 20 && ser.every(x => x.采购价 === x.mill - 103), '20 期，每期 采购价＝指导价−103');
    ok(ser[19].date === '2026-11-13' && ser[19].mill === 3000 + wd.length - 1, '最后一期是 11-13、值对得上'); }

  console.log('— 空库不炸');
  { const r = await mk().prep();
    ok(r.ok && r.行情数据.length === 0 && r.经营与库龄.三家合计.未来单吨 === 0 && r.经营与库龄.分家.length === 3, '什么数据都没有：照常返回，全为 0／空'); }

  console.log(bad ? '\n❌ 失败 ' + bad + ' 项' : '\n✅ d7444 全绿');
  process.exit(bad ? 1 : 0);
})();
