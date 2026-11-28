// -*- coding: utf-8 -*-
// d6964 · 问981／问1155 后台：expertIngest 钥匙／限流／去重／Muse 自带摘要机构方向（不调混元）／程序校验／expert_views／expert_rejected／下架只认运维
// 钥匙用桩值（演练内造的字符串，不是任何真钥匙）。问1155：混元已从观点路由拿掉，hy 桩一旦被调用就红。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
let n = 0; const ok = (c, m) => { n++; if (!c) { console.log('FAIL ' + m); process.exitCode = 1; throw new Error(m); } };
const C = require('../cloudfunctions/expertIngest/core.js'), X = require('../cloudfunctions/ai/expert.js');
const NOW = Date.UTC(2026, 10, 11, 4), day = 24 * 3600 * 1000, KEY = 'stub-key-for-drill';
const mem = () => { const t = {}; const col = c => (t[c] = t[c] || {}); return { t, collection: c => ({
  orderBy: (f, dir) => ({ limit: k => ({ get: async () => ({ data: Object.keys(col(c)).map(id => Object.assign({ _id: id }, col(c)[id])).sort((a, b) => dir === 'desc' ? Number(b[f]) - Number(a[f]) : Number(a[f]) - Number(b[f])).slice(0, k) }) }) }),
  limit: k => ({ get: async () => ({ data: Object.keys(col(c)).map(k => Object.assign({ _id: k }, col(c)[k])).slice(0, k) }) }),
  doc: id => ({ get: async () => { if (!col(c)[id]) throw new Error('not found'); return { data: Object.assign({ _id: id }, col(c)[id]) }; },
    set: async o => { col(c)[id] = Object.assign({}, o.data); }, update: async o => { col(c)[id] = Object.assign({}, col(c)[id], o.data); }, remove: async () => { delete col(c)[id]; } }) }) }; };
const good = { summary: '库存连降，现货价或小幅走强', org: '某研究院', publishedAt: '2026-11-10', direction: '涨' };
const body = (o) => JSON.stringify(Object.assign({ url: 'https://example.com/a?x=1', siteName: '我的钢铁网', title: '螺纹钢周评', text: '本周螺纹钢社会库存下降 5.2%，现货价或小幅走强。', author: '' }, good, o || {}));
const ev = (b, h, m) => ({ httpMethod: m || 'POST', headers: h || { 'X-Ingest-Key': KEY }, body: b === undefined ? body() : b });
let hyCalls = 0; const hyStub = async () => { hyCalls++; throw new Error('观点路由不该再调混元'); };   // 问1155：被调用就记数；core 不会调，调了断言红
const rows = d => Object.keys(d.t.expert_views || {}).length, rejs = d => Object.keys(d.t.expert_rejected || {}).length;
const run = async (db, e, now, core) => { const r = await (core || C).handle(e, { db, hy: hyStub, key: KEY, now: now || NOW }); return Object.assign({ code: r.statusCode }, JSON.parse(r.body)); };
(async () => {
  console.log('\n【d6964】问981／问1155 专家观点接收（Muse 研判好再推）');
  let db = mem();
  // 钥匙
  ok((await run(db, ev(undefined, {}))).code === 401, '没带钥匙 401');
  ok((await run(db, ev(undefined, { 'X-Ingest-Key': 'wrong' }))).code === 401, '钥匙错 401');
  ok((await C.handle(ev(), { db, hy: hyStub, key: '', now: NOW })).statusCode === 401, '环境变量没设一律 401');
  ok(rows(db) === 0, '钥匙不对时什么都没写');
  ok((await run(db, ev(undefined, { 'x-ingest-key': KEY }))).code === 200, '请求头名不分大小写');
  // 问1154：钥匙放请求体 ingestKey（网关日志不记请求体）；对的 200、错的 401、不落库；反证：请求头旧写法仍认
  const bd = Object.assign({}, JSON.parse(JSON.stringify(typeof body() === 'string' ? JSON.parse(body()) : body())), { ingestKey: KEY });
  const bodyEv = k => ({ httpMethod: 'POST', headers: {}, body: JSON.stringify(Object.assign({}, bd, { ingestKey: k })) });
  ok((await run(db, bodyEv(KEY))).code === 200, '问1154：钥匙放请求体 ingestKey，无请求头也收');
  ok((await run(db, bodyEv('wrong'))).code === 401, '问1154：请求体钥匙错 401');
  ok((await run(db, { httpMethod: 'POST', headers: {}, body: JSON.stringify(Object.assign({}, bd, { ingestKey: undefined })) })).code === 401, '问1154：请求头、请求体都没钥匙 401');
  ok((await run(db, ev(undefined, null, 'GET'))).code === 405, '只收 POST');
  ok((await run(db, ev('不是json'))).code === 400, '非 JSON 400');
  ok((await run(db, ev(body({ text: '' })))).code === 400 && (await run(db, ev(body({ url: 'http://a.com/x' })))).code === 400, '缺字段／非 https 400');
  // 问1155：七项必填，缺哪项 400 写明哪项，不写库、不退回表、不占额度
  for (const k of ['siteName', 'title', 'text', 'summary', 'org', 'direction', 'publishedAt']) {
    const d0 = mem(); const x = await run(d0, ev(body({ url: 'https://example.com/m' + k, [k]: '' })));
    ok(x.code === 400 && x.ok === false && String(x.error).indexOf('缺字段') === 0 && String(x.error).indexOf(k) > 0, '问1155：缺 ' + k + ' → 400 写明缺哪项（实得 ' + JSON.stringify(x) + '）');
    ok(rows(d0) === 0 && rejs(d0) === 0 && !d0.t.expert_ingest_cnt, '问1155：缺 ' + k + ' 不写库、不占额度');
  }
  { const o = JSON.parse(body()); delete o.summary; const x = await run(mem(), ev(JSON.stringify(o)));
    ok(x.code === 400 && /summary/.test(x.error), '问1155：请求体根本没有 summary 字段也是 400'); }
  { const o = JSON.parse(body()); delete o.url; ok((await run(mem(), ev(JSON.stringify(o)))).code === 400, '缺 url 400'); }
  // 去重：参数不同、同一篇
  db = mem();
  let r = await run(db, ev(body({ url: 'https://example.com/a?x=1' })));
  ok(r.ok && r.status === '在架' && rows(db) === 1, '首次上架');
  r = await run(db, ev(body({ url: 'https://EXAMPLE.com/a/?y=2#z' })));
  ok(r.code === 200 && r.duplicate === true && rows(db) === 1, '去参数后重复：200 duplicate，不再入库');
  const row = Object.values(db.t.expert_views)[0];
  ok(row.status === '在架' && row.kind === '网页' && row.summary === good.summary && row.org === good.org && row.direction === '涨' && row.source === '我的钢铁网' && row.by === 'Muse' && row.publishedAt === Date.UTC(2026, 10, 9, 16) && row.excerpt.length <= 500 && !('text' in row), '字段齐（摘要、机构、方向来自 Muse）、by＝Muse、正文只留 excerpt');
  // 问1155／问1156：direction 必填，只收涨／跌／持平／不明，缺或别的值 400 不写库；source 给了用给的，没给用站点名
  {
    const dd = mem(); const o = JSON.parse(body({ url: 'https://example.com/dir1' })); delete o.direction;
    const x1 = await run(dd, ev(JSON.stringify(o))); ok(x1.code === 400 && /direction/.test(x1.error) && rows(dd) === 0 && rejs(dd) === 0, '问1156：direction 字段没有 → 400');
    const d2 = mem(); const x2 = await run(d2, ev(body({ url: 'https://example.com/dir2', direction: '大涨' }))); ok(x2.code === 400 && /涨／跌／持平／不明/.test(x2.error) && rows(d2) === 0 && rejs(d2) === 0, '问1156：direction 不在四个值里 → 400');
    for (const dv of ['涨', '跌', '持平', '不明']) { const d3 = mem(); await run(d3, ev(body({ url: 'https://example.com/dv' + dv, direction: dv }))); ok(Object.values(d3.t.expert_views)[0].direction === dv, '问1155：direction ' + dv + ' 原样收');}
    const d4 = mem(); await run(d4, ev(body({ url: 'https://example.com/src1', source: '某券商研报' }))); ok(Object.values(d4.t.expert_views)[0].source === '某券商研报', '问1155：给了 source 用 source');
  }
  // 正文截断与长摘录
  db = mem();
  await run(db, ev(body({ text: '字'.repeat(25000), summary: '短' })));
  ok(Object.values(db.t.expert_views)[0].excerpt.length === 500, '只留前 500 字');
  // 限流：每天 30 条，第 31 条 429；重复不占额度
  db = mem();
  for (let i = 0; i < 30; i++) { r = await run(db, ev(body({ url: 'https://example.com/p' + i }))); ok(r.code === 200, '第 ' + (i + 1) + ' 条收下'); }
  r = await run(db, ev(body({ url: 'https://example.com/p99' })));
  ok(r.code === 429 && rows(db) === 30, '第 31 条 429，没入库');
  r = await run(db, ev(body({ url: 'https://example.com/p3' })));
  ok(r.code === 200 && r.duplicate, '满额后重复仍回 duplicate');
  r = await run(db, ev(body({ url: 'https://example.com/p99' })), NOW + day);
  ok(r.code === 200 && r.ok, '次日额度重置');
  // 校验：七条里请求走得到的（1 是 check 自身的兜底，下面单测）
  const rej = async (b, why, rule, now) => {
    const d = mem(); const x = await run(d, ev(body(b)), now);
    ok(x.rejected === true && x.rule === rule, why + '：退回第 ' + rule + ' 条（实得 ' + JSON.stringify(x) + '）');
    ok(rows(d) === 0 && rejs(d) === 1 && d.t.expert_rejected[Object.keys(d.t.expert_rejected)[0]].reason, why + '：不上架、进 rejected 带原因');
  };
  await rej({ summary: '字'.repeat(41) }, '41 字', 2);
  ok((await run(mem(), ev(body({ summary: '字'.repeat(40) })))).status === '在架', '40 字可上架');
  await rej({ publishedAt: '2026-11-03' }, '8 天前', 3);
  await rej({ publishedAt: '2026-11-12' }, '晚于收到时间', 3);
  await rej({ publishedAt: '十一月十日' }, 'Muse 给的发布时间格式认不出', 4);
  ok((await run(mem(), ev(body({ publishedAt: '2026-11-10T08:30:00+08:00' })))).status === '在架', 'Muse 给 ISO 含时区可上架');
  await rej({ summary: '库存降 8.8%，价格走强' }, '数字对不上', 5);
  ok((await run(mem(), ev(body({ summary: '库存降 5.2%，价格走强' })))).status === '在架', '数字原样在正文则过');
  {   // rule 1 是 check() 自身的兜底：请求层必填已挡在前面，这里直接对 check 断言它没松
    const v = C.check({ publishedAt: '2026-11-10', siteName: '站', url: 'https://example.com/x', text: '正文' }, { summary: '', org: '某研究院', source: '站' }, NOW);
    ok(v.ok === false && v.rule === 1 && /summary/.test(v.reason), 'check() 兜底：summary 空 → rule 1');
    ok(C.check({ publishedAt: '2026-11-10', siteName: '站', url: 'https://example.com/x', text: '正文' }, { summary: '摘', org: '', source: '站' }, NOW).rule === 1, 'check() 兜底：org 空 → rule 1');
  }
  // kind
  let d = mem(); await run(d, ev(body({ url: 'https://mp.weixin.qq.com/s/abc' })));
  ok(Object.values(d.t.expert_views)[0].kind === '公众号', 'mp.weixin.qq.com 是公众号');
  d = mem(); await run(d, ev(body({ url: 'https://www.mysteel.com/a' })));
  ok(Object.values(d.t.expert_views)[0].kind === '网页', '其余是网页');
  ok(C.kindOf('https://mp.weixin.qq.com.evil.com/x') === '网页', '仿冒域名不算公众号');
  // 展示与下架
  d = mem(); await run(d, ev(body())); await run(d, ev(body({ url: 'https://mp.weixin.qq.com/s/b' })));
  const admin = { role: 'admin', _id: 'a' }, boss = { role: 'boss' }, sales = { role: 'sales' }, keeper = { role: 'keeper' }, guest = { role: 'guest' };
  const D = { db: d, now: NOW };
  let l = await X.list(sales, {}, D);
  ok(l.items.length === 2 && l.items.every(i => i.text && i.source && i.org && i.pubText && 'left' in i), '前端读在架两条');
  ok((await X.list(keeper, {}, D)).refused && (await X.list(guest, {}, D)).refused, '库管、客户读不到');
  ok((await X.list(sales, {}, { db: d, now: NOW + 8 * day })).items.length === 0, '过 7 天前端不出');
  const id = l.items[0].id;
  ok((await X.off(boss, { id }, D)).refused && (await X.off(sales, { id }, D)).refused && (await X.off(keeper, { id }, D)).refused && (await X.off(null, { id }, D)).refused, '非运维下架被拒（含公司领导）');
  ok((await X.adminList(boss, {}, D)).refused, '非运维看不到运维列表');
  ok((await X.off(admin, { id: 'zzz' }, D)).bad, '假编号没找到');
  ok((await X.off(admin, { id }, D)).ok, '运维下架');
  ok((await X.list(sales, {}, D)).items.length === 1, '下架后前端不出');
  ok(d.t.expert_views[id].status === '已下架' && d.t.expert_views[id].offBy === 'a' && d.t.expert_views[id].offAt === NOW, '记下架人和时间、不删');
  l = await X.adminList(admin, {}, D);
  ok(l.live.length === 1 && l.expired.length === 0, '运维列表：在架 1、已下架不列');
  l = await X.adminList(admin, {}, { db: d, now: NOW + 8 * day });
  ok(l.live.length === 0 && l.expired.length === 1, '过 7 天进已过期组');
  ok((await X.adminList(admin, {}, D)).live[0].left === 6, '还剩 N 天');
  // 问984：库里超过 200 条时，最新发布的（写在最后）也要读得到——先按发布时间倒序再取
  {
    const dd = mem(); dd.t.expert_views = {};
    for (let i = 0; i < 205; i++) dd.t.expert_views['v' + i] = { status: '在架', summary: '观点' + i, source: '站', org: '所', kind: '网页', url: 'https://example.com/v' + i, publishedAt: NOW - 6 * day + i * 60000 };
    const newest = (await X.list(sales, {}, { db: dd, now: NOW })).items.map(i => i.id);
    ok(newest.indexOf('v204') === 0 && newest.indexOf('v203') === 1, '问984：超 200 条时最新两条排在最前、没被截掉');
    const al = await X.adminList(admin, {}, { db: dd, now: NOW });
    ok(al.live.some(i => i.id === 'v204'), '问984：运维列表也读得到最新一条');
  }
  // 问985：被拒记录只挡当天（北京时间），次日同一 url 可重推；在架的永远算重复；挡与不挡都不多占额度
  {
    const dd = mem();
    let rr = await run(dd, ev(body({ url: 'https://example.com/rj', summary: '字'.repeat(60) })));
    ok(rr.rejected, '问985：先被拒一次');
    rr = await run(dd, ev(body({ url: 'https://example.com/rj' })), NOW + 2 * 3600000);
    ok(rr.duplicate && rows(dd) === 0, '问985：同一天再推被拒记录仍挡');
    rr = await run(dd, ev(body({ url: 'https://example.com/rj' })), NOW + day);
    ok(!rr.duplicate && rr.status === '在架' && rows(dd) === 1, '问985：次日同一 url 可重推并上架');
    rr = await run(dd, ev(body({ url: 'https://example.com/rj' })), NOW + 3 * day);
    ok(rr.duplicate, '问985：在架的永远算重复');
  }
  // 问1019：集合还没建的新环境——首次写库前自动建；建不成功回 500 写明原因，不当成功
  {
    const noCol = (failCreate) => { const t = {}, made = []; const absentErr = () => { const e = new Error('collection not exist'); e.errCode = -502005; return e; };
      const dbx = { t, made, createCollection: async nm => { if (failCreate) throw new Error('no permission'); made.push(nm); t[nm] = {}; },
        collection: nm => ({ doc: id => ({ get: async () => { if (!t[nm]) throw absentErr(); if (!t[nm][id]) throw new Error('not found'); return { data: t[nm][id] }; },
          set: async o => { if (!t[nm]) throw absentErr(); t[nm][id] = Object.assign({}, o.data); } }) }) };
      return dbx; };
    let dx = noCol(false);
    let rr = await run(dx, ev(body({ url: 'https://example.com/nc1' })));
    ok(rr.code === 200 && rr.status === '在架', '问1019：集合都不存在时自动建好并上架');
    ok(dx.made.indexOf('expert_ingest_cnt') >= 0 && dx.made.indexOf('expert_views') >= 0 && !!Object.keys(dx.t.expert_views || {}).length, '问1019：计数表、观点表已建且已写入');
    dx = noCol(false);
    rr = await run(dx, ev(body({ url: 'https://example.com/nc2', summary: '字'.repeat(60) })));
    ok(rr.code === 200 && rr.rejected && dx.made.indexOf('expert_rejected') >= 0 && Object.keys(dx.t.expert_rejected).length === 1, '问1019：退回表不存在也自动建并写入');
    dx = noCol(true);
    rr = await run(dx, ev(body({ url: 'https://example.com/nc3' })));
    ok(rr.code === 500 && rr.ok === false && /自动创建失败/.test(String(rr.error)) && !Object.keys(dx.t).length, '问1019：建集合失败回 500 写明原因，不当成功、不写数据');
  }
  // 静态：钥匙只从环境变量读、不含任何钥匙值；不访问第三方站点；角色表／免额度／写闸；问1155：观点路由不碰混元
  const idx = fs.readFileSync(path.join(ROOT, 'cloudfunctions/expertIngest/index.js'), 'utf8'), core = fs.readFileSync(path.join(ROOT, 'cloudfunctions/expertIngest/core.js'), 'utf8');
  ok(/process\.env\.EXPERT_INGEST_KEY/.test(idx) && !/EXPERT_INGEST_KEY\s*=/.test(idx + core), '钥匙只读环境变量');
  ok(!/require\(['"](https?|axios|node-fetch|request)['"]\)|fetch\(|http\.get|https\.get/.test(idx + core), '不主动访问任何第三方站点');
  ok(!/cloud\.ai\(|\.hy\b|\bhy\(|createModel|generateText/.test(idx + core), '问1155：expertIngest 里没有混元调用');
  const ai = fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/index.js'), 'utf8');
  ok(/expertOff:\s*\['admin'\]/.test(ai) && /expertAdminList:\s*\['admin'\]/.test(ai) && !/expertSave|expertDel/.test(ai), '下架与运维列表只认运维，旧录入动作已撤');
  ok(/NO_QUOTA = \[[^\]]*'expertOff'/.test(ai), '不占 AI 额度');
  ['ai', 'api', 'export', 'settle', 'aitrade/runtime'].forEach(c => ok(/expertOff: 'safe'/.test(fs.readFileSync(path.join(ROOT, 'cloudfunctions', c, 'writegate.js'), 'utf8')), c + ' 写闸登记'));
  // 问1156：去掉混元后观点路由不再有 502「提炼没成功」——各种输入扫一遍没有一个回 502；反证＝把成功回执改成 502，扫描必抓到
  const sweep = async (core) => {
    const bads = [undefined, null, '', 'x', 0, 1, [], {}, '字'.repeat(300), '2026-11-10', 'abc', '涨', '大涨'];
    const fields = ['url', 'siteName', 'title', 'text', 'summary', 'org', 'direction', 'publishedAt', 'source', 'author', 'kind'];
    let seen = [];
    for (const f of fields) for (const v of bads) { const o = JSON.parse(body({ url: 'https://example.com/sw' + f + String(n) })); o[f] = v; const x = await run(mem(), ev(JSON.stringify(o)), NOW, core); seen.push(x.code); }
    for (const raw of ['{}', '[]', 'null', '"s"', '不是json']) seen.push((await run(mem(), ev(raw), NOW, core)).code);
    seen.push((await run(mem(), ev(body()), NOW, core)).code);
    return seen;
  };
  {
    const codes = await sweep(); ok(codes.length > 100 && codes.indexOf(502) < 0 && codes.indexOf(500) < 0, '问1156：观点路由任何输入都不回 502（也无 500）');
    ok(!/502|提炼没成功/.test(core.replace(/\/\/[^\n]*/g, '')), '问1156：core 里没有 502／提炼没成功的回执');
  }
  ok(hyCalls === 0, '问1155：整场演练 hy 桩一次都没被调用（Muse 带了摘要，不该再去问混元）');
  // 问1155 反证：把混元调用加回去 → hy 桩被调用；去掉 summary 必填 → 缺 summary 不再 400；去掉 by:Muse → 行里没有 by。三条断言都会红
  {
    const srcP = path.join(ROOT, 'cloudfunctions', 'expertIngest', 'core.js'), mutP = path.join(ROOT, 'cloudfunctions', 'expertIngest', 'core_mut1155.js');
    const src = fs.readFileSync(srcP, 'utf8');
    const mut = (from, to) => { const s2 = src.replace(from, to); ok(s2 !== src, '问1155：反证替换命中 ' + from.slice(0, 24)); fs.writeFileSync(mutP, s2); delete require.cache[mutP]; return require(mutP); };
    try {
      let CM = mut("return res(200, { ok: true, status: '在架' });", "return res(502, { ok: false, error: '提炼没成功' });");
      ok((await sweep(CM)).indexOf(502) >= 0, '问1156：反证（上架回执改成 502）→ 扫描抓到 502，上面断言会红');
      CM = mut('const v = check(r, got, now);', 'if (d.hy) { try { await d.hy([]); } catch (e) {} } const v = check(r, got, now);');
      const before = hyCalls; await run(mem(), ev(body()), NOW, CM);
      ok(hyCalls > before, '问1155：反证（把混元调用加回观点路由）→ hy 桩被调用，上面「hy 一次没调」会红'); hyCalls = before;
      CM = mut("['siteName', 'title', 'text', 'summary', 'org', 'publishedAt']", "['siteName', 'title', 'text', 'org', 'publishedAt']");
      const o = JSON.parse(body({ url: 'https://example.com/mut2' })); delete o.summary;
      ok((await run(mem(), ev(JSON.stringify(o)), NOW, CM)).code !== 400, '问1155：反证（去掉 summary 必填）→ 缺 summary 不再 400，上面断言会红');
      CM = mut(", by: 'Muse'", '');
      const dm = mem(); await run(dm, ev(body()), NOW, CM);
      ok(!('by' in Object.values(dm.t.expert_views)[0]), '问1155：反证（去掉 by）→ 行里没有 by，上面断言会红');
    } finally { try { fs.unlinkSync(mutP); } catch (e) {} }
  }
  console.log('通过 ' + n + ' 项');
})().catch(e => { console.log('异常', e && e.message); process.exitCode = 1; });
