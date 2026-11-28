// -*- coding: utf-8 -*-
// d7440 · 问1064 行情分析云函数 marketBrief：写入只认后台调用、读按岗位、三家合计、同日覆盖。纯内存桩，不连云。
const B = require('../cloudfunctions/marketBrief/brief.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NOW = Date.parse('2026-11-14T04:00:00Z');   // 北京 12:00，2026-11-14
const TODAY = '2026-11-14';
const j = x => JSON.stringify(x);

function mk(seed) {
  const S = Object.assign({ market_briefs: [], expert_views: [], prices: [], orders: [], users: [] }, seed || {});
  const calls = { set: 0 };
  const deps = openid => ({
    now: NOW, openid: openid || '',
    readAll: async c => (S[c] || []).slice(),
    getDoc: async (c, id) => (S[c] || []).find(x => x._id === id) || null,
    setDoc: async (c, id, data) => { calls.set++; const i = S[c].findIndex(x => x._id === id); const row = Object.assign({ _id: id }, data); if (i >= 0) S[c][i] = row; else S[c].push(row); },
    latest: async (c, before) => (S[c] || []).filter(x => x.day < before).sort((a, b) => b.day.localeCompare(a.day))[0] || null,
    findUsers: async id => (S.users || []).filter(u => u._openid === id && u.status === 'active'),
  });
  return { S, calls, run: (ev, openid) => B.handle(ev, deps(openid)) };
}
const W = (extra) => Object.assign({ action: 'write', day: TODAY, title: '螺纹钢窄幅震荡', body: '建龙挂牌价近一周持稳，专家观点偏稳，三家合计在库够卖十几周，建议按需补货不追高。', view: { dir: '持平', range: '3180～3260 元/吨' }, claims: [{ id: 'c1', text: '建龙挂牌价近期持平', sources: [{ type: 'self', title: '建龙近 20 期挂牌价（我们自己的价表）', caliber: '按每期公布的挂牌价取，采购价＝指导价−103' }], nums: [], why: '把近几期的挂牌价排在一起看，数没变，所以说持平。' }], conclusion: { text: '价格暂时稳', refs: ['c1'] }, advice: { text: '按需补货，不追高', refs: ['c1'] } }, extra || {});

(async () => {
  console.log('— 写入只认后台调用');
  { const m = mk();
    const r1 = await m.run(W(), 'o-boss');
    ok(!r1.ok && r1.code === 'deny' && m.S.market_briefs.length === 0 && m.calls.set === 0, '带 OPENID 调 write 被拒，库里没写（反证）');
    const r1b = await m.run({ action: 'prep' }, 'o-boss');
    ok(!r1b.ok && r1b.code === 'deny', '带 OPENID 调 prep 被拒');
    const r2 = await m.run(W());
    ok(r2.ok && m.S.market_briefs.length === 1 && m.S.market_briefs[0]._id === TODAY, '无 OPENID 调 write 成功，_id＝day');
    const bads = [W({ day: '2026-13-40' }), W({ day: '2026-11-20' }), W({ title: '' }), W({ title: 'x'.repeat(41) }), W({ body: '短' }), W({ body: 'x'.repeat(4001) }),
      W({ view: { dir: '大涨', range: 'a' } }), W({ view: { dir: '涨', range: '' } }), W({ claims: [] }), W({ claims: 'x' }), W({ conclusion: undefined }), W({ advice: { text: 'x', refs: [] } }), { action: 'write' }];
    let allRej = true; for (const b of bads) { const r = await m.run(b); if (r.ok) allRej = false; }
    ok(allRej && m.S.market_briefs.length === 1, '字段缺、越界、day 非法／太晚、dir 不在四选一，一律退回，库里仍只有 1 条');
    ok(!(await m.run({ action: 'zzz' })).ok, '不认识的 action 退回'); }

  console.log('— 同一天覆盖，不新增条目');
  { const m = mk();
    await m.run(W());
    const c0 = m.S.market_briefs[0].createdAt;
    await m.run(W({ title: '改写后的标题' }));
    ok(m.S.market_briefs.length === 1 && m.S.market_briefs[0].title === '改写后的标题', '同 day 再写：仍 1 条，内容已换');
    ok(m.S.market_briefs[0].createdAt === c0 && m.S.market_briefs[0].updatedAt === NOW, '覆盖保留 createdAt');
    await m.run(W({ day: '2026-11-13' }));
    ok(m.S.market_briefs.length === 2, '换一天才新增条目'); }

  console.log('— read：客户、闻喜库拒；其余岗位同一份');
  { const U = (role, extra) => Object.assign({ _id: role, _openid: 'o-' + role, role, status: 'active', phoneVerified: true }, extra || {});
    const m = mk({ users: [U('boss'), U('admin', { phoneVerified: false }), U('sales'), U('purchase'), U('keeper'), U('guest'), U('wenxi'), U('boss', { _id: 'out', _openid: 'o-out', loggedOut: true }), U('sales', { _id: 'nop', _openid: 'o-nop', phoneVerified: false }), U('settle', { _id: 'st', _openid: 'o-settle' })] });
    await m.run(W()); await m.run(W({ day: '2026-11-13', title: '昨天的' }));
    const got = {};
    for (const r of ['boss', 'admin', 'sales', 'purchase', 'keeper']) got[r] = await m.run({ action: 'read' }, 'o-' + r);
    ok(['boss', 'admin', 'sales', 'purchase', 'keeper'].every(r => got[r].ok && got[r].day === TODAY && got[r].isToday), '领导、运维、业务经理、物采、库管都拿到当天这份');
    ok(new Set(['boss', 'admin', 'sales', 'purchase', 'keeper'].map(r => j(got[r]))).size === 1, '业务经理与单位用户拿到的完全是同一份（逐字相同）');
    const rej = [];
    for (const o of ['o-guest', 'o-wenxi', 'o-out', 'o-nop', 'o-settle', 'o-nobody']) rej.push(await m.run({ action: 'read' }, o));
    ok(rej.every(r => !r.ok && r.code === 'deny' && !r.brief), '客户、闻喜库、已退出、没验手机、不认识的岗位、没账号：read 全拒且不带内容');
    m.S.market_briefs = m.S.market_briefs.filter(x => x.day !== TODAY);
    const old = await m.run({ action: 'read' }, 'o-sales');
    ok(old.ok && old.day === '2026-11-13' && old.isToday === false && old.brief.title === '昨天的', '没有当天的：返回最近一份并带 day、isToday=false');
    m.S.market_briefs.push({ _id: '2026-11-16', day: '2026-11-16', title: '未来', body: 'x', view: {}, claims: [] });
    ok((await m.run({ action: 'read' }, 'o-sales')).day === '2026-11-13', '未来日期的不返回');
    const none = mk(); const e = await none.run({ action: 'read' }, null);
    ok(e.ok && e.brief === null, '一份都没有：ok 且 brief 为空'); }

  console.log('— prep：三家合计＝分别算出来之和');
  { const wd = []; for (let d = Date.parse('2026-10-12T00:00:00Z'); d <= Date.parse('2026-11-13T00:00:00Z'); d += 86400000) { const g = new Date(d).getUTCDay(); if (g >= 1 && g <= 5) wd.push(new Date(d).toISOString().slice(0, 10)); }
    const prices = wd.map((d, i) => ({ _id: 'p' + i, date: d, items: [{ diameter: 25, category: '螺纹钢', mill: 3000 + i }] }));
    prices.push({ _id: 'pm', date: '2026-11-13', mirrorOf: 'p1', items: [{ diameter: 25, category: '螺纹钢', mill: 9999 }] });
    const SP = 'Φ25×12000';
    const it = (w) => [{ spec: SP, weight: w, price: 3000 }];
    const orders = [
      { _id: 'a-in', code: 'RK1', mode: 'in', date: '2026-10-20', items: it(100) },
      { _id: 'a-out', code: 'CK1', mode: 'out', date: '2026-11-05', items: it(20), wxStatus: 'done' },
      { _id: 'j-in', code: 'RK2', mode: 'in', date: '2026-10-20', stockOwner: '集采分公司', items: it(50) },
      { _id: 'j-out', code: 'CK2', mode: 'out', date: '2026-11-06', stockOwner: '集采分公司', items: it(10), wxStatus: 'done' },
      { _id: 'j-out2', code: 'CK3', mode: 'out', date: '2026-11-07', stockOwner: '集采分公司', items: it(5), wxStatus: 'pending' },   // 闻喜库没填完：不算出库
      { _id: 'b-in', code: 'RK3', mode: 'in', date: '2026-10-21', stockOwner: '物资贸易总部', items: it(30) },
      { _id: 'x-in', code: 'RK4', mode: 'in', date: '2026-10-21', stockOwner: '外部某单位', stockHost: '某', items: it(999) },   // 外部寄存不在三家里
      { _id: 'f-in', code: 'RK5', mode: 'in', date: '2026-11-20', items: it(777) },   // 未来单不算在库
      { _id: 'v-in', code: 'RK6', mode: 'in', date: '2026-10-22', voided: true, items: it(555) },
    ];
    const DAY = 86400000;
    const views = [
      { _id: 'v1', status: '在架', summary: '北方库存回落', org: 'Mysteel', source: '早报', publishedAt: NOW - DAY, direction: '涨', excerpt: '摘录一' },
      { _id: 'v2', status: '在架', summary: '太旧', org: 'X', source: 'Y', publishedAt: NOW - 8 * DAY, direction: '跌', excerpt: '旧' },
      { _id: 'v3', status: '下架', summary: '已下架', org: 'X', source: 'Y', publishedAt: NOW - DAY, direction: '跌', excerpt: '下' } ];
    const m = mk({ prices, orders, expert_views: views });
    const r = await m.run({ action: 'prep' });
    ok(r.ok && r.today === TODAY, 'prep 无 OPENID 调用成功');
    const t = r.库存出货.total.find(x => x.spec === 'Φ25×12000'), bk = r.库存出货.books;
    const bal = n => ((bk.find(b => b.name === n).在库吨.find(x => x.spec === 'Φ25×12000')) || { t: 0 }).t;
    const out = n => ((bk.find(b => b.name === n).近4周出库吨.find(x => x.spec === 'Φ25×12000')) || { t: 0 }).t;
    ok(bk.length === 3 && bal('山晋') === 80 && bal('集采分公司') === 40 && bal('物资贸易总部') === 30, '三家各自在库：自营 80、集采 40、本部 30（外部寄存、未来单、作废单都不进）');
    ok(t && t.在库吨 === bal('山晋') + bal('集采分公司') + bal('物资贸易总部') && t.在库吨 === 150, '合计在库 150.000＝三家之和');
    ok(t.近4周出库吨 === out('山晋') + out('集采分公司') + out('物资贸易总部') && t.近4周出库吨 === 30, '合计近 4 周出库 30＝三家之和（集采没填完的 5 吨不算）');
    ok(t.够卖周 === 20, '够卖周＝150÷(30÷4)＝20.0');
    const ser = r.挂牌价.find(x => x.spec === '螺纹钢Φ25').近20个工作日建龙挂牌价;
    ok(ser.length === 20 && ser[19].date === '2026-11-13' && ser[19].mill === 3000 + wd.length - 1 && ser.every(x => x.mill !== 9999), '挂牌价近 20 个工作日、跳过 mirrorOf（9999 没进）');
    ok(r.观点.length === 1 && r.观点[0].summary === '北方库存回落' && r.观点[0].publishedAt === '2026-11-13' && r.观点[0].excerpt === '摘录一', '观点只给 7 天内在架的，字段齐');
    const before = j(m.S);
    await m.run({ action: 'prep' });
    ok(j(m.S) === before && m.calls.set === 0, 'prep 全只读：库没变、没有写调用'); }

  console.log(bad ? '❌ d7440 有 ' + bad + ' 项没过' : '全部通过 · d7440 marketBrief');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(1); });
