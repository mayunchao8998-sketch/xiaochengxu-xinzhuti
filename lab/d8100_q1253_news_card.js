// -*- coding: utf-8 -*-
// d8100 · 问1253 热点／政策新闻大卡片与详情页：配图只认真 https 图（接收→简报→页面），点开半屏卡、查看详情交接、阅读原文只给公众号链接、没图不出图区。
// 反证：D8100_MUT=1 把「图只认 https」「观点帧仍进价格页」「没图不出图区」「阅读原文只给公众号」四处改坏，演练必须红。
const fs = require('fs'), path = require('path'), Module = require('module');
const ROOT = path.join(__dirname, '..'), MUT = !!process.env.D8100_MUT;
let n = 0; const ok = (c, m) => { n++; if (!c) { console.log('FAIL ' + m); process.exitCode = 1; throw new Error(m); } };
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const load = (f, muts) => { let s = rd(f); if (MUT) (muts || []).forEach(p => { if (!s.includes(p[0])) throw new Error('反证位置没找到：' + p[0]); s = s.replace(p[0], p[1]); });
  const m = new Module(path.join(ROOT, f), null); m.filename = path.join(ROOT, f); m.paths = Module._nodeModulePaths(path.dirname(m.filename)); m._compile(s, m.filename); return m.exports; };
const C = load('cloudfunctions/expertIngest/core.js', [["if (imgRaw && (!/^https:\\/\\/[^\\s/]+/i.test(imgRaw)", "if (false && (!/^https:\\/\\/[^\\s/]+/i.test(imgRaw)"]]);
const B = load('cloudfunctions/marketBrief/brief.js', [["/^https:\\/\\//.test(String(r.img || '')) ? { img: r.img } : {}", "r.img ? { img: r.img } : {}"]]);
const M = load('miniprogram/utils/marketbrief.js', [["img: /^https:\\/\\//.test(String(r.img || '')) ? String(r.img) : ''", "img: r.img ? String(r.img) : ''"]]);
const mem = () => { const t = {}; const col = c => (t[c] = t[c] || {}); return { t, collection: c => ({ doc: id => ({ get: async () => { if (!col(c)[id]) throw new Error('not found'); return { data: col(c)[id] }; }, set: async o => { col(c)[id] = Object.assign({}, o.data); } }) }) }; };
const KEY = 'stub-key-for-drill', NOW = Date.UTC(2026, 10, 21, 4);
const nb = o => JSON.stringify(Object.assign({ kind: 'news', ingestKey: KEY, cat: '热点', mill: '建龙', title: '建龙下调12月螺纹钢出厂价60元/吨', summary: '即日起12月螺纹钢挂牌价下调', publishedAt: '2026-11-20', source: '钢厂通知', url: 'https://mp.weixin.qq.com/s/abc' }, o));
const push = async (db, o) => { const r = await C.handle({ httpMethod: 'POST', headers: {}, body: nb(o) }, { db, key: KEY, now: NOW, hy: async () => { throw new Error('不调混元'); } }); return { code: r.statusCode, body: JSON.parse(r.body || '{}') }; };
(async () => {
  console.log('\n【d8100】问1253 新闻大卡片');
  // ① 接收：img 选填，只收 https；非 https／带空白引号一律 400 不落库；没传不存 img 字段
  let db = mem();
  ok((await push(db, { img: 'https://img.example.com/a.jpg' })).code === 200, '带 https 图 200');
  ok(Object.values(db.t.market_news).every(r => r.img === 'https://img.example.com/a.jpg'), '真图地址原样存');
  db = mem(); ok((await push(db, {})).code === 200 && !Object.values(db.t.market_news)[0].hasOwnProperty('img'), '不带图：200 且不存 img 字段（不放占位）');
  for (const bad of ['http://x.com/a.jpg', 'data:image/png;base64,AAAA', '/local/a.jpg', 'https://x.com/a b.jpg']) {
    db = mem(); const r = await push(db, { img: bad });
    ok(r.code === 400 && !db.t.market_news, '假图／非 https 拒收：' + bad.slice(0, 20));
  }
  // ② 简报读侧：只有 https 真图往外带
  const row = o => Object.assign({ cat: '热点', mill: '建龙', title: 'T', summary: 'S', pubAt: '2026-11-20', pubAtMs: NOW - 3600000, createdAt: 1, source: '钢厂通知', url: 'https://mp.weixin.qq.com/s/a' }, o);
  const out = B.newsPart([row({ img: 'https://i.x.com/a.jpg' }), row({ title: 'T2', pubAtMs: NOW - 7200000, img: 'http://i.x.com/b.jpg' }), row({ title: 'T3', pubAtMs: NOW - 9000000 })], NOW, '热点');
  ok(out[0].img === 'https://i.x.com/a.jpg' && !('img' in out[1]) && !('img' in out[2]), '简报只带 https 图，其余不带 img 键');
  // ③ 页面数据：newsView／newsTick
  const v = M.newsView([{ mill: '建龙', title: 'T', summary: 'S', pubAt: '2026-11-20', source: '钢厂通知', url: 'https://mp.weixin.qq.com/s/a', img: 'https://i.x.com/a.jpg' }, { mill: '晋钢', title: 'T2', img: 'http://i.x.com/b.jpg', url: 'https://example.com/x' }, { mill: '太钢', title: 'T3', img: 'data:image/png;base64,AA' }]);
  ok(v[0].img === 'https://i.x.com/a.jpg' && v[1].img === '' && v[2].img === '', 'newsView：只认 https 图，其余空串（空＝不出图区）');
  ok(v[0].oa === true && v[1].oa === false, '公众号链接 oa=true，其他 false');
  const tk = M.newsTick([{ mill: '建龙', title: 'T', url: 'https://mp.weixin.qq.com/s/a' }], '政策');
  ok(tk[0].nw && tk[0].nw.cat === '政策' && tk[0].ni === 0 && tk[0].ly === -200, 'newsTick 帧带整条 nw（含 cat）供大卡片');
  // ④ 首页点滚动条帧
  let s = rd('miniprogram/pages/stock/index.js');
  if (MUT) s = s.replace("if (it && it.nw) {", "if (false && it && it.nw) {");
  const st = { setData(o) { Object.assign(this.data, o); }, data: { tk: { i: 0, list: [{ ly: -100, nw: { cat: '热点', k: 0, title: 'T' } }, { ly: 3 }] }, nc: null }, _tkStop() { this.stopped = 1; }, _tkRun() { this.ran = 1; } };
  const gone = [];
  const pg = {}; const sandbox = new Function('Page', 'go', 'getApp', 'wx', 'require', 'module', 'exports', s.replace(/^[\s\S]*?(?=Page\()/, m => ''));
  let def = null; try { sandbox(o => { def = o; }, u => gone.push(u), () => ({ globalData: {} }), {}, () => ({}), {}, {}); } catch (e) { def = null; }
  if (def) {
    Object.assign(st, { onTk: def.onTk, onNcClose: def.onNcClose, onNcMore: def.onNcMore });
    st.onTk(); ok(st.data.nc && st.data.nc.cat === '热点' && !gone.length && st.stopped, '热点帧：开半屏卡、暂停滚动、不跳页');
    st.data.nc = null; st.data.tk.i = 1; st.onTk(); ok(gone.length === 1 && gone[0].startsWith('/pages/prices/index?ly=') && !st.data.nc, '观点／分析层帧：仍进价格页，不开卡');
  } else {
    ok(/if \(it && it\.nw\) \{ this\._tkStop\(\); this\.setData\(\{ nc: it\.nw \}\); return; \}/.test(s) && /go\('\/pages\/prices\/index\?ly=' \+ it\.ly\)/.test(s), 'onTk：有 nw 开卡、否则进价格页（源码核）');
  }
  ok(/onNcMore/.test(s) && /globalData\.newsDet = \{ list: list, i:/.test(s) && /go\('\/pages\/prices\/news'\)/.test(s), '查看详情：同类条目交 globalData.newsDet 再跳详情页');
  ok(/"newscard": "\/components\/newscard\/index"/.test(rd('miniprogram/pages/stock/index.json')) && /<newscard/.test(rd('miniprogram/pages/stock/index.wxml')), '首页注册并挂载 newscard');
  ok(JSON.parse(rd('miniprogram/app.json')).subpackages.some(p => /prices/.test(p.root) && p.pages.includes('news')), '详情页登记在 prices 分包');
  // ⑤ 图区、阅读原文
  let w = rd('miniprogram/components/newscard/index.wxml'); if (MUT) w = w.replace('wx:if="{{item.img}}" src', 'src');
  ok(/<image class="nc-img" wx:if="\{\{item\.img\}\}"/.test(w), '大卡片：图区只在有真图时出');
  let dw = rd('miniprogram/pages/prices/news.wxml'); if (MUT) dw = dw.replace(/wx:if="\{\{it\.oa\}\}"/g, '');
  ok(/wx:if="\{\{[^}]*\bimg\b[^}]*\}\}"/.test(dw), '详情页：图区带 wx:if 真图');
  ok(/阅读原文/.test(dw) && /wx:if="\{\{[^}]*oa[^}]*\}\}"[^>]*>[^<]*阅读原文|阅读原文[\s\S]{0,0}/.test(dw) && /<[^>]*wx:if="\{\{[^}]*oa[^}]*\}\}"[^>]*>阅读原文/.test(dw), '详情页：阅读原文只在公众号链接（oa）时出');
  ok(!/placeholder|default-img|占位图/.test((w + dw).replace(/<!--[\s\S]*?-->/g, "")), '没有占位图／默认图');
  console.log(`\n共 ${n} 项，通过 ${n}，失败 0`);
})().catch(e => { console.log('❌ d8100 ' + e.message); process.exit(1); });
