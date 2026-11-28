// -*- coding: utf-8 -*-
// d8012 · 问1131 热点新闻（只后端）：expertIngest 收 kind:"news" 入 market_news（问1133：cat 必填 热点|政策）；marketBrief read 额外带回 news（热点：48 小时、倒序、≤8）和 policy（政策：7 天、倒序、≤5），六字段、全员同一份。
// 纯内存桩，不连云。每项判据都带撤修反证（把对应实现改回去，该项必红）。运行：export UNITSTOCK_LEGACY_NEW=1; node lab/d8012_q1131_news.js
'use strict';
const fs = require('fs'), path = require('path');
const { load } = require('./load');
const NOW = Date.UTC(2026, 10, 17, 0, 0, 0);   // 北京 08:00，2026-11-17
const KEY = 'k-test', H = 3600000;
const ING = 'cloudfunctions/expertIngest/core.js', BRF = 'cloudfunctions/marketBrief/brief.js';

function mkDb() {
  const S = {};
  return { S, collection(n) { S[n] = S[n] || {}; return { doc(id) { return {
    async get() { if (!S[n][id]) { const e = new Error('document not exist'); e.errCode = -1; throw e; } return { data: S[n][id] }; },
    async set(o) { S[n][id] = o.data; return {}; } }; } }; } };
}
const ev = (body, key) => ({ httpMethod: 'POST', headers: key === null ? {} : { 'X-Ingest-Key': key === undefined ? KEY : key }, body: JSON.stringify(body) });
const N = o => Object.assign({ kind: 'news', cat: '热点', mill: '建龙', title: '建龙二号高炉检修', summary: '建龙集团二号高炉于本周起检修，预计十天。', publishedAt: '2026-11-16', source: '山西新闻网', url: 'https://example.com/n1?from=x' }, o);

function mkBrief(rows, opts) {
  const S = { market_briefs: [], expert_views: [], prices: [], orders: [], users: [] };
  const users = ['boss', 'admin', 'sales', 'purchase', 'keeper', 'guest', 'wenxi'].map(r => ({ _id: r, _openid: 'o-' + r, role: r, status: 'active', phoneVerified: true }));
  S.users = users;
  if (opts && opts.withDoc) S.market_briefs.push({ _id: '2026-11-17', day: '2026-11-17', title: '今日分析', body: '正文', claims: [], basis: {}, updatedAt: NOW });
  const deps = openid => ({
    now: NOW, openid: openid || '', readAll: async c => (S[c] || []).slice(),
    getDoc: async () => null, setDoc: async () => {},
    latest: async (c, before) => (S[c] || []).filter(x => x.day < before).sort((a, b) => b.day.localeCompare(a.day))[0] || null,
    findUsers: async id => S.users.filter(u => u._openid === id && u.status === 'active'),
    news: (opts && opts.newsThrows) ? (async () => { throw new Error('集合没建'); }) : (async (cat, since, max) => rows.filter(x => x.pubAtMs >= since)),   // 桩故意不按 cat 筛、不排序不限条数，逼 newsPart 自己做（真库查询另有 where／orderBy／limit）
  });
  return { S, run: (e, o) => B_.handle(e, deps(o)) };
}
let B_;

// 返回失败项名单；quiet 时不打印（反证用）
async function suite(core, brief, quiet) {
  const fails = [];
  const ok = (c, m) => { if (!quiet) console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) fails.push(m); };
  B_ = brief;
  const run = async (db, body, key) => { const r = await core.handle(ev(body, key), { db, hy: async () => { throw new Error('news 不许走混元'); }, key: KEY, now: NOW }); return { code: r.statusCode, b: JSON.parse(r.body) }; };

  if (!quiet) console.log('— expertIngest kind:"news" 收下');
  let db = mkDb(), r = await run(db, N());
  ok(r.code === 200 && r.b.ok && r.b.kind === 'news', '合法新闻收下');
  let rows = Object.values(db.S.market_news || {});
  ok(rows.length === 1 && rows[0].mill === '建龙' && rows[0].pubAt === '2026-11-16' && rows[0].url === 'https://example.com/n1?from=x' && rows[0].pubAtMs === Date.UTC(2026, 10, 16) - 8 * H, '原样入 market_news（含 pubAtMs）');
  ok(!db.S.expert_views && !db.S.expert_rejected && !db.S.expert_ingest_cnt && !db.S.market_data, '不碰观点三个集合和 market_data、不占每日限额、不走混元');
  r = await run(db, N({ summary: '改了字也算重复' }));
  ok(r.code === 200 && r.b.duplicate === true && Object.keys(db.S.market_news).length === 1, '同 url＋title 回 duplicate:true、不新增');
  r = await run(db, N({ title: '同一链接另一标题' }));
  ok(r.code === 200 && !r.b.duplicate && Object.keys(db.S.market_news).length === 2, '同 url 不同 title 不算重复');
  r = await run(db, N({ url: 'https://example.com/n2' }));
  ok(!r.b.duplicate && Object.keys(db.S.market_news).length === 3, '同 title 不同 url 不算重复');
  r = await run(db, N({ cat: '政策', mill: '国家发展改革委', title: '关于钢铁行业的通知（发改〔2026〕1号）', summary: '字'.repeat(120), url: 'https://www.ndrc.gov.cn/a1' }));
  ok(r.code === 200 && r.b.ok && r.b.cat === '政策', '政策类收下（要点 120 字、mill＝发文单位）');
  rows = Object.values(db.S.market_news);
  ok(rows.filter(x => x.cat === '政策').length === 1 && rows.filter(x => x.cat === '热点').length === 3 && rows.every(x => x.cat), '入库带 cat，热点 3 条＋政策 1 条');
  r = await run(db, N({ publishedAt: '2026-11-17T06:30:00+08:00', url: 'https://example.com/n3' }));
  ok(r.code === 200 && r.b.ok, 'pubAt 认带时区 ISO');

  if (!quiet) console.log('— expertIngest kind:"news" 拒收');
  db = mkDb();
  r = await run(db, N(), null); ok(r.code === 401, '没钥匙 401');
  r = await run(db, N(), 'wrong'); ok(r.code === 401 && !db.S.market_news, '钥匙错 401、不写');
  for (const k of ['cat', 'mill', 'title', 'summary', 'publishedAt', 'source', 'url']) {
    const x = await run(db, N({ [k]: '' }));
    ok(x.code === 400 && x.b.error.indexOf(k) >= 0 && !db.S.market_news, '缺 ' + k + ' → 400 且原因点名 ' + k);
  }
  r = await run(db, N({ mill: undefined, source: undefined })); ok(r.code === 400 && /mill/.test(r.b.error) && /source/.test(r.b.error), '缺多项一并点名');
  r = await run(db, N({ url: 'http://example.com/a' })); ok(r.code === 400 && /url/.test(r.b.error), 'url 不是 https → 400');
  r = await run(db, N({ summary: '字'.repeat(81) })); ok(r.code === 400 && /summary/.test(r.b.error) && !db.S.market_news, 'summary 81 字 → 400、不截断');
  r = await run(db, N({ summary: '字'.repeat(80) })); ok(r.code === 200 && r.b.ok, 'summary 80 字收下');
  for (const c of ['新闻', '热点 ', 'policy', '政策类']) { const x = await run(db, N({ cat: c, url: 'https://example.com/c' + c.length })); if (c === '热点 ') ok(x.code === 200, 'cat 首尾空格容错（热点 ）'); else ok(x.code === 400 && /cat/.test(x.b.error), 'cat=' + c + ' → 400 点名 cat'); }
  r = await run(db, N({ cat: '政策', summary: '字'.repeat(121), url: 'https://example.com/p121' })); ok(r.code === 400 && /summary/.test(r.b.error), '政策 summary 121 字 → 400');
  r = await run(db, N({ cat: '政策', summary: '字'.repeat(81), url: 'https://example.com/p81' })); ok(r.code === 200 && r.b.ok, '政策 summary 81 字可收（上限 120，热点仍 80）');
  r = await run(db, N({ cat: '热点', summary: '字'.repeat(81), url: 'https://example.com/h81' })); ok(r.code === 400, '热点 summary 81 字仍 400');
  const nOld = Object.keys(db.S.market_news || {}).length;
  r = await run(db, Object.assign(N({ url: 'https://example.com/old' }), { publishedAt: undefined, pubAt: '2026-11-16' })); ok(r.code === 400 && /publishedAt/.test(r.b.error) && nOld === Object.keys(db.S.market_news || {}).length, '问1141：旧字段名 pubAt 不再认（对外只一套名 publishedAt）→ 400 点名 publishedAt');
  r = await run(db, N({ publishedAt: '昨天', url: 'https://example.com/z' })); ok(r.code === 400 && /publishedAt/.test(r.b.error), 'pubAt 认不出 → 400');
  r = await run(db, N({ publishedAt: '2026-11-20', url: 'https://example.com/y' })); ok(r.code === 400 && /publishedAt/.test(r.b.error), 'pubAt 晚于收到时间 → 400');
  r = await run(db, N({ url: 'https://example.com/ok2' }));
  ok(Object.keys(db.S.market_news).length === 4, '拒收的一条都没写（只有合法的：80 字热点、空格容错热点、政策 81 字、ok2）');

  if (!quiet) console.log('— marketBrief read 带 news');
  const mk = (pubAtMs, i, extra) => Object.assign({ cat: '热点', _id: 'n' + i, mill: '建龙', title: '新闻' + i, summary: '要点' + i, pubAt: 'p' + i, source: 's', url: 'https://e.com/' + i, pubAtMs, createdAt: NOW - i, secret: 'x' }, extra || {});
  const rowsAll = [mk(NOW - 1 * H, 1), mk(NOW - 47 * H, 2), mk(NOW - 49 * H, 3), mk(NOW - 10 * H, 4), mk(NOW - 30 * H, 5)];
  let m = mkBrief(rowsAll);
  let g = await m.run({ action: 'read' }, 'o-boss');
  ok(g.ok && Array.isArray(g.news), 'read 带 news 数组（无当日分析时也带）');
  const gd = await mkBrief(rowsAll, { withDoc: true }).run({ action: 'read' }, 'o-boss');
  ok(gd.ok && gd.brief && gd.brief.title === '今日分析' && gd.news.length === 4, '有当日分析时 news 与 brief 并存，brief 原样');
  ok(g.news.map(x => x.title).join() === '新闻1,新闻4,新闻5,新闻2', '48 小时截断（49 小时的不要）＋按 pubAt 倒序');
  ok(g.news.every(x => Object.keys(x).sort().join() === 'mill,pubAt,source,summary,title,url'), '只给 mill/title/summary/pubAt/source/url 六个字段');
  const many = Array.from({ length: 12 }, (_, i) => mk(NOW - (i + 1) * H, 100 + i));
  m = mkBrief(many); g = await m.run({ action: 'read' }, 'o-boss');
  ok(g.news.length === 8 && g.news[0].title === '新闻100' && g.news[7].title === '新闻107', '最多 8 条，取最新 8 条');
  const tie = [mk(NOW - 5 * H, 1, { createdAt: NOW - 9000 }), mk(NOW - 2 * H, 2, { createdAt: NOW - 5000 }), mk(NOW - 8 * H, 3, { createdAt: NOW - 100 })];
  m = mkBrief(tie); g = await m.run({ action: 'read' }, 'o-boss');
  ok(g.news.map(x => x.title).join() === '新闻2,新闻1,新闻3', 'pubAt 倒序不被入库先后带偏');
  const same = ['boss', 'admin', 'sales', 'purchase', 'keeper'];
  m = mkBrief(rowsAll); const outs = [];
  for (const r of same) outs.push(JSON.stringify((await m.run({ action: 'read' }, 'o-' + r)).news));
  ok(outs.every(x => x === outs[0]) && outs[0].length > 10, '五个可读岗位看到同一份、不隔离');
  const rej = [];
  for (const o of ['o-guest', 'o-wenxi', 'o-nobody']) rej.push(await m.run({ action: 'read' }, o));
  ok(rej.every(x => !x.ok && x.code === 'deny' && x.news === undefined), '客户、闻喜库、不认识的人照旧被拒，拿不到 news');
  m = mkBrief(rowsAll, { newsThrows: true }); g = await m.run({ action: 'read' }, 'o-boss');
  ok(g.ok && Array.isArray(g.news) && g.news.length === 0, '新闻集合读不出（没建）不拖垮 read，news 回空数组');
  ok(brief.newsPart(rowsAll, NOW).length === 4, 'newsPart 纯函数口径同上');
  const D = 24 * H, pol = (ms, i, extra) => mk(ms, i, Object.assign({ cat: '政策', title: '政策' + i, mill: '发改委' }, extra || {}));
  const mixed = rowsAll.concat([pol(NOW - 1 * D, 201), pol(NOW - 6 * D, 202), pol(NOW - 8 * D, 203), pol(NOW - 3 * D, 204)]);
  m = mkBrief(mixed); g = await m.run({ action: 'read' }, 'o-boss');
  ok(Array.isArray(g.policy) && g.policy.map(x => x.title).join() === '政策201,政策204,政策202', '政策组：7 天截断（8 天的不要）＋倒序，6 天前的仍在');
  ok(g.news.length === 4 && g.news.every(x => /^新闻/.test(x.title)), '热点组不混进政策');
  ok(g.policy.every(x => Object.keys(x).sort().join() === 'mill,pubAt,source,summary,title,url'), '政策也只六字段（mill＝发文单位）');
  const polMany = Array.from({ length: 9 }, (_, i) => pol(NOW - (i + 1) * 5 * H, 300 + i));
  m = mkBrief(polMany.concat(rowsAll)); g = await m.run({ action: 'read' }, 'o-boss');
  ok(g.policy.length === 5 && g.policy[0].title === '政策300' && g.policy[4].title === '政策304', '政策最多 5 条，取最新 5 条');
  ok(g.news.length === 4, '政策条数不挤占热点（热点仍 ≤8 按自己的）');
  const hotOnly = await mkBrief(many).run({ action: 'read' }, 'o-boss');
  ok(hotOnly.policy && hotOnly.policy.length === 0, '没有政策时 policy 回空数组');
  const polMiss = await mkBrief(mixed, { withDoc: true }).run({ action: 'read' }, 'o-keeper');
  ok(polMiss.policy.length === 3 && polMiss.brief, '有当日分析时 policy 与 news、brief 并存');
  m = mkBrief(mixed, { newsThrows: true }); g = await m.run({ action: 'read' }, 'o-boss');
  ok(g.ok && Array.isArray(g.policy) && g.policy.length === 0, '政策读不出也不拖垮 read');
  ok(brief.newsPart(mixed, NOW, '政策').length === 3 && brief.newsPart(mixed, NOW, '热点').length === 4, 'newsPart 按 cat 取组');
  const pouts = []; for (const r of same) pouts.push(JSON.stringify((await mkBrief(mixed).run({ action: 'read' }, 'o-' + r)).policy));
  ok(pouts.every(x => x === pouts[0]) && pouts[0].length > 10, '政策五个岗位同一份');

  return fails;
}

(async () => {
  const real = { core: load(ING), brief: load(BRF) };
  const fails = await suite(real.core, real.brief, false);
  let bad = fails.length;

  console.log('— 静态守卫');
  const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  const root = path.join(__dirname, '..'), rd = p => fs.readFileSync(path.join(root, p), 'utf8');
  ok(/market_news/.test(rd('cloudfunctions/marketBrief/index.js')) && /news: async/.test(rd('cloudfunctions/marketBrief/index.js')), 'marketBrief/index.js 把 market_news 接成 deps.news');
  ok(!/hy\(/.test(rd(ING).slice(rd(ING).indexOf('async function handleNews'), rd(ING).indexOf('// event：云开发'))), 'handleNews 里没有混元调用');
  ok(!/news/i.test(rd('cloudfunctions/marketBrief/brief.js').slice(rd('cloudfunctions/marketBrief/brief.js').indexOf('async function handleHttp'), rd('cloudfunctions/marketBrief/brief.js').indexOf('module.exports'))), 'HTTP 入口一字未碰新闻（read 仍只走小程序端）');

  console.log('— 撤修反证（每条把实现改回去，对应项必红）');
  const REV = [
    ['不拦缺字段', ING, "if (miss.length) return bad('缺字段：' + miss.join('、'));\n  const link = String(b.url", "const link = String(b.url", 'core'],
    ['去重失效', ING, "if (hit) return res(200, { ok: true, duplicate: true });\n  await EC.withCol(db, NEWS", "await EC.withCol(db, NEWS", 'core'],
    ['去重只看 url', ING, "sha1(normUrl(link) + '|' + title)", "sha1(normUrl(link))", 'core'],
    ['summary 不限字数', ING, 'if (len(summary) > sMax) return bad(', 'if (false) return bad(', 'core'],
    ['接受未来日期', ING, 'if (pubAtMs > now + 600000)', 'if (false)', 'core'],
    ['不拦认不出的日期', ING, "if (!pubAtMs) return bad(", "if (false) return bad(", 'core'],
    ['不截 48 小时', BRF, 'Number(r.pubAtMs) >= since', 'Number(r.pubAtMs) >= 0', 'brief'],
    ['不限条数（热点 8、政策 5）', BRF, '.slice(0, max)', '.slice(0, 99)', 'brief'],
    ['政策也限 8 条', BRF, "cat === '政策' ? POLICY_MAX : NEWS_MAX;\n  const since", "NEWS_MAX;\n  const since", 'brief'],
    ['政策也只留 48 小时', BRF, "const hours = cat === '政策' ? POLICY_DAYS * 24 : NEWS_HOURS, max = cat === '政策' ? POLICY_MAX : NEWS_MAX;\n  const since", "const hours = NEWS_HOURS, max = cat === '政策' ? POLICY_MAX : NEWS_MAX;\n  const since", 'brief'],
    ['两组不分 cat', BRF, '&& r.cat === cat &&', '&&', 'brief'],
    ['收下不校验 cat', ING, "if (NEWS_CATS.indexOf(cat) < 0) return bad(", "if (false) return bad(", 'core'],
    ['政策 summary 也卡 80', ING, "cat === '政策' ? POLICY_SUMMARY_MAX : NEWS_SUMMARY_MAX", "NEWS_SUMMARY_MAX", 'core'],
    ['不存 cat', ING, "set({ data: Object.assign({ cat, mill, title,", "set({ data: Object.assign({ mill, title,", 'core'],
    ['不按 pubAt 倒序', BRF, '(Number(y.pubAtMs) - Number(x.pubAtMs)) ||', '', 'brief'],
    ['多漏字段', BRF, 'Object.assign({ mill: r.mill,', 'Object.assign({ secret: r.secret, _id: r._id, mill: r.mill,', 'brief'],   // 问1253 起行改成 Object.assign 形（img／docNo 可选字段），锚点重钉
    ['read 不带 news', BRF, 'return ok({ today, news, policy, day: doc.day', 'return ok({ today, policy, day: doc.day', 'brief'],
    ['客户也放行', BRF, "if (d.openid && !(await roleOk(d, d.openid))) return no('没有权限', 'deny');", '', 'brief'],
    ['read 不带 policy', BRF, 'return ok({ today, news, policy, day: doc.day', 'return ok({ today, news, day: doc.day', 'brief'],
    ['读新闻失败拖垮 read', BRF, "now, cat) : []; } catch (e) { return []; }", "now, cat) : []; } catch (e) { throw e; }", 'brief'],
  ];
  for (const [name, file, from, to, which] of REV) {
    let cn, bf;
    try { const v = load(file, { replace: [{ from, to }] }); cn = which === 'core' ? v : real.core; bf = which === 'brief' ? v : real.brief; }
    catch (e) { ok(false, '反证「' + name + '」锚点失效：' + String(e.message).slice(0, 60)); continue; }
    let f; try { f = await suite(cn, bf, true); } catch (e) { f = ['抛错：' + e.message]; }
    ok(f.length > 0, '反证「' + name + '」→ 红 ' + f.length + ' 项');
  }
  console.log(bad ? '❌ d8012 有 ' + bad + ' 项没过' : '✅ d8012 全部通过（含反证）');
  process.exit(bad ? 1 : 0);
})();
