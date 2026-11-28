// -*- coding: utf-8 -*-
// d7443 · 问1065 marketBrief 的 HTTP 入口：钥匙 401、HTTP 不许 read、by 字段、先到为准（云端后到不覆盖 mac）。纯内存桩。
const B = require('../cloudfunctions/marketBrief/brief.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NOW = Date.parse('2026-11-14T04:00:00Z'), TODAY = '2026-11-14', KEY = 'k-test-only';
function mk() {
  const S = { market_briefs: [], expert_views: [], prices: [], orders: [], plans: [], market_data: [], users: [{ _id: 'b', _openid: 'o-boss', role: 'boss', status: 'active', phoneVerified: true }] };
  const logs = [];
  const deps = (openid) => ({ now: NOW, openid: openid || '', key: KEY,
    readAll: async c => (S[c] || []).slice(),
    getDoc: async (c, id) => (S[c] || []).find(x => x._id === id) || null,
    setDoc: async (c, id, data) => { const i = S[c].findIndex(x => x._id === id); const row = Object.assign({ _id: id }, data); if (i >= 0) S[c][i] = row; else S[c].push(row); },
    latest: async (c, before) => (S[c] || []).filter(x => x.day < before).sort((a, b) => b.day.localeCompare(a.day))[0] || null,
    findUsers: async id => S.users.filter(u => u._openid === id && u.status === 'active') });
  return { S, logs, cli: (ev, openid) => B.handle(ev, Object.assign(deps(openid), { by: 'mac' })), http: (body, key, method) => B.handleHttp({ httpMethod: method || 'POST', headers: key === null ? {} : { 'X-Ingest-Key': key === undefined ? KEY : key }, body: JSON.stringify(body) }, deps('')) };
}
const W = (extra) => Object.assign({ action: 'write', day: TODAY, title: '螺纹钢窄幅震荡', body: '建龙挂牌价近一周持稳，专家观点偏稳，三家合计在库够卖十几周，建议按需补货不追高。', view: { dir: '持平', range: '3180～3260 元/吨' }, claims: [{ id: 'c1', text: '建龙挂牌价近期持平', sources: [{ type: 'self', title: '建龙近 20 期挂牌价（我们自己的价表）', caliber: '按每期公布的挂牌价取，采购价＝指导价−103' }], nums: [], why: '把近几期的挂牌价排在一起看，数没变，所以说持平。' }], conclusion: { text: '价格暂时稳', refs: ['c1'] }, advice: { text: '按需补货，不追高', refs: ['c1'] } }, extra || {});
const J = r => JSON.parse(r.body);
(async () => {
  console.log('— 钥匙：没有、错的一律 401，什么都不做');
  { const m = mk();
    for (const [k, why] of [[null, '没带钥匙'], ['wrong', '钥匙错'], ['', '钥匙为空']]) { const r = await m.http(W(), k); ok(r.statusCode === 401 && m.S.market_briefs.length === 0, why + '：write 401，库里没写'); }
    ok((await m.http({ action: 'prep' }, 'wrong')).statusCode === 401, '钥匙错：prep 也 401');
    ok((await m.http({ action: 'read' }, null)).statusCode === 401, '没钥匙：read 先 401');
    const noEnv = await B.handleHttp({ httpMethod: 'POST', headers: { 'x-ingest-key': KEY }, body: JSON.stringify(W()) }, Object.assign({}, { now: NOW, key: '' }));
    ok(noEnv.statusCode === 401, '环境变量没设（key 为空）：任何钥匙都不认');
    ok((await m.http(W(), KEY, 'GET')).statusCode === 405, 'GET 405'); }
  console.log('— HTTP 只开 prep、write；read 一律拒');
  { const m = mk();
    const rr = await m.http({ action: 'read' });
    ok(rr.statusCode === 403 && !J(rr).brief, '钥匙对也不许 read：403 且不带内容');
    ok((await m.http({ action: 'zzz' })).statusCode === 403, '别的 action 一并 403');
    const p = await m.http({ action: 'prep' });
    ok(p.statusCode === 200 && J(p).ok && J(p).today === TODAY, 'prep 钥匙对：200');
    const w = await m.http(W());
    ok(w.statusCode === 200 && J(w).ok && J(w).by === 'cloud' && m.S.market_briefs[0].by === 'cloud', 'write 钥匙对：200，记 by=cloud');
    ok((await m.http(W({ title: '' }))).statusCode === 400, '字段不合格：400'); }
  console.log('— 小程序端带 OPENID 仍只能 read（即便夹带 HTTP 字段也过不了 handle）');
  { const m = mk();
    const r = await m.cli(Object.assign(W(), { httpMethod: 'POST', headers: { 'x-ingest-key': KEY } }), 'o-boss');
    ok(!r.ok && r.code === 'deny' && m.S.market_briefs.length === 0, '带 OPENID 写被拒，库里没写'); }
  console.log('— 两条路写同一天：先到为准');
  { const m = mk();
    await m.cli(W({ title: 'mac 写的' }));
    ok(m.S.market_briefs.length === 1 && m.S.market_briefs[0].by === 'mac', 'mac 先写：by=mac');
    const r = await m.http(W({ title: '云端后到' }));
    ok(r.statusCode === 200 && J(r).skipped === true && J(r).keptBy === 'mac' && m.S.market_briefs.length === 1 && m.S.market_briefs[0].title === 'mac 写的', '云端后到：不覆盖，库里仍是 mac 那份、仍 1 条');
    const logged = []; const old = console.log; console.log = (...a) => logged.push(a.join(' '));
    await m.http(W({ title: '云端再来' })); console.log = old;
    ok(logged.filter(x => /marketBrief 跳过/.test(x)).length === 1, '后到的只记一行日志');
    await m.cli(W({ title: 'mac 自己改写' }));
    ok(m.S.market_briefs.length === 1 && m.S.market_briefs[0].title === 'mac 自己改写' && m.S.market_briefs[0].by === 'mac', '同一来源重写自己那份：覆盖，仍 1 条（保持 问1064 同日覆盖不新增）'); }
  { const m = mk();
    await m.http(W({ title: '云端先写' }));
    const r = await m.cli(W({ title: 'mac 后到' }));
    ok(r.ok && r.skipped === true && m.S.market_briefs[0].title === '云端先写' && m.S.market_briefs[0].by === 'cloud', '云端先到、mac 后到：同样不覆盖（先到为准，对称）');
    await m.cli(W({ day: '2026-11-13', title: '昨天' }));
    ok(m.S.market_briefs.length === 2, '换一天才新增'); }
  { const m = mk(); m.S.market_briefs.push({ _id: TODAY, day: TODAY, title: '老数据', by: undefined, createdAt: 1 });
    const r = await m.http(W());
    ok(J(r).skipped === true, '没有 by 的旧记录按 mac 算，云端后到不覆盖'); }
  console.log(bad ? '❌ d7443 有 ' + bad + ' 项没过' : '全部通过 · d7443 marketBrief HTTP');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(1); });
