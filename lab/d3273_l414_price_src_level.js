// d3273 · 问088 L414 价格行情来源分级：每个价标来源级别（钢厂指导价＞协会或交易所＞媒体转载），高级排前；点级别出明细多一列取价时间
// 反证：撤掉任一处（排序、未登记按最低级、外网不许冒充指导价、被拒结果不收、客户不给、前端挂接、降级帧），对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  sort: ['cloudfunctions/ai/cards88.js', 'a.r - b.r || b.p - a.p', 'b.p - a.p'],
  dflt: ['cloudfunctions/ai/cards88.js', "let hit = 'media', best = 9;", "let hit = 'assoc', best = 9;"],
  nomill: ['cloudfunctions/ai/cards88.js', '/^\\s*(assoc|media)\\s*=', '/^\\s*(mill|assoc|media)\\s*='],
  denied: ['cloudfunctions/ai/cards88.js', 'o && !o.denied && o.result', 'o && o.result'],
  guest: ['cloudfunctions/ai/index.js', "c88: guest ? undefined : require('./cards88.js').collect(outs),", "c88: require('./cards88.js').collect(outs),"],
  front: ['miniprogram/pages/aiask/index.js', "c88: c88f('shape', d.c88),", ''],
  lite: ['miniprogram/pages/aiask/index.wxss', '.page.v8.lite .c88t.cer', '.page.v8 .c88t.cerx'],
  hook: ['cloudfunctions/ai/assistant.js', "c88: s ? { lvl: require('./cards88.js').guideLvl(ps, s, today, rows[0] && rows[0]['指导价（元/吨）']) } : undefined", 'c88: undefined']
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js'), C = require('../cloudfunctions/ai/cards88.js');
const F = require('../miniprogram/pages/aiask/c88.js');
const day = '2026-10-19', spec = 'Φ25×9m';
const prices = [
  { diameter: 25, category: '螺纹钢', mill: 4100, date: '2026-10-16', createTime: '2026-10-16T00:20:00Z' },
  { diameter: 25, category: '螺纹钢', mill: 4120, date: '2026-10-19', createTime: '2026-10-19T00:30:00Z' }
];
const env = { orders: async () => [], plans: async () => [], prices: async () => prices };
(async () => {
  const r = await A.answer({ role: 'purchase', name: '采' }, 'guidePrice', { spec: spec }, day, env);
  const g = r.c88 && r.c88.lvl;
  L.ok(g && g.rows.length === 1 && g.rows[0].lvl === '钢厂指导价' && g.rows[0].cls === 'cer' && g.rows[0].price === '4,120.00', '1 指导价回答带来源级别：钢厂指导价 4,120.00（元两位、千分位）');
  L.ok(g && g.rows[0].at === '10-19 08:30', '2 取价时间＝当期录入时刻（北京）：' + (g && g.rows[0].at));
  const r2 = await A.answer({ role: 'purchase', name: '采' }, 'guidePrice', {}, day, env);
  L.ok(!r2.c88, '3 没问单个规格（全部规格）不出来源级别表');
  L.ok(C.hostLevel('www.steelassoc.cn', 'assoc=steelassoc.cn') === 'assoc' && C.hostLevel('news.example.com', 'assoc=steelassoc.cn') === 'media', '4 来源域名登记了才升到协会或交易所；没登记一律媒体转载');
  L.ok(C.hostLevel('mill.example.cn', 'mill=mill.example.cn') === 'media', '5 外网来源不许登记成「钢厂指导价」（只给我方建龙指导价）');
  L.ok(C.hostLevel('fakesteelassoc.cn', 'assoc=steelassoc.cn') === 'media', '6 域名按整段后缀比，不认半截相同');
  const mk = C.marketLvl([{ spec: spec, price: 4130, source: 'news.example.com', fetchedAt: Date.parse('2026-10-18T09:40:00Z') }, { spec: spec, price: 4085, source: 'www.steelassoc.cn', fetchedAt: Date.parse('2026-10-19T01:00:00Z') }], spec);
  process.env.MARKET_SRC_LEVELS = 'assoc=steelassoc.cn';
  const mk2 = C.marketLvl([{ spec: spec, price: 4130, source: 'news.example.com', fetchedAt: Date.parse('2026-10-18T09:40:00Z') }, { spec: spec, price: 4085, source: 'www.steelassoc.cn', fetchedAt: Date.parse('2026-10-19T01:00:00Z') }], spec);
  delete process.env.MARKET_SRC_LEVELS;
  L.ok(mk.rows.every(x => x.key === 'media'), '7 没配置分级：外网两条都按媒体转载');
  const outs = [{ tool: 'getMarketRef', result: { c88: { lvl: mk2 } } }, { tool: 'getPrices', result: { c88: { lvl: g } } }];
  const all = C.collect(outs);
  L.ok(all && all.lvl.rows.map(x => x.lvl).join() === '钢厂指导价,协会或交易所,媒体转载', '8 合并后高级排前（媒体价更高也排在后）：' + (all && all.lvl.rows.map(x => x.lvl).join()));
  L.ok(all && all.lvl.rows.length === 3 && all.lvl.rows[2].at === '10-18 17:40' && all.lvl.rows[1].price === '4,085.00', '9 外网行的取价时间＝抓取时刻（北京）、价两位千分位');
  L.ok(!C.collect([{ tool: 'getPrices', denied: true, result: { c88: { lvl: g } } }]) && !C.collect([{ tool: 'getPrices', result: { error: 'x', c88: { lvl: g } } }]), '10 被拒、出错的工具结果不收');
  L.ok(!C.collect([{ tool: 'getPrices', result: { refused: true, c88: { lvl: g } } }]), '11 拒答结果不收');
  const rg = await A.answer({ role: 'guest', name: '客' }, 'guidePrice', { spec: spec }, day, env);
  L.ok(!rg.c88, '12 客户问指导价：拒答，不带来源级别');
  L.ok(/c88: guest \? undefined : require\('\.\/cards88\.js'\)\.collect\(outs\)/.test(L.src('cloudfunctions/ai/index.js')), '13 回答汇总处：客户岗不交回 c88');
  const fs0 = F.shape(all);
  L.ok(fs0 && fs0.lvl.rows.length === 3 && !F.shape({ lvl: { rows: [{ lvl: 'x', cls: 'red', price: '1' }] } }), '14 前端只认三种级别样式，别的不画');
  const sh = F.lvlSheet(fs0);
  L.ok(sh && sh.title === '来源明细　' + spec && sh.rows[0].at === '10-19 08:30', '15 点级别：抽屉标题「来源明细　规格」，带取价时间');
  // ws 只取 c88 块本身（起止注释之间）：其后别的单（问149／164／723 等）追加的样式各有各的演练
  const js = L.src('miniprogram/pages/aiask/index.js'), wx = L.src('miniprogram/pages/aiask/index.wxml'), ws = ((L.src('miniprogram/pages/aiask/index.wxss').split('问088 GH 组回答卡（c88）起')[1] || '').split('问088 GH 组回答卡（c88）止')[0]), tp = L.src('miniprogram/pages/aiask/c88.wxml');
  L.ok(/c88: c88f\('shape', d\.c88\),/.test(js) && /const C88 = require\('\.\/c88\.js'\);/.test(js) && /onC88Lvl\(e\) \{[^\n]*c88f\('lvlSheet', m\.c88\)/.test(js) && /closeC88\(\)/.test(js), '16 前端回答带上 c88，点级别开抽屉、可关');
  L.ok(/<import src="c88\.wxml" \/>/.test(wx) && /template is="c88lvl"/.test(wx) && /template is="c88sheet"/.test(wx), '17 页面挂上表和抽屉模板、样式');
  L.ok(/来源级别/.test(tp) && /价格（元\/吨）/.test(tp) && /取价时间/.test(tp) && !/·/.test(tp), '18 表头照定稿：来源级别／来源／价格（元/吨），抽屉多取价时间；不用「·」串数');
  L.ok(/\.page\.v8\.lite \.c88t\.cer/.test(ws) && /\.page\.v8\.lite \.c88t\.blu/.test(ws) && /\.page\.v8\.lite \.c88t\.gry/.test(ws), '19 降级帧三种级别都落平涂浅底');
  L.ok(/rgba\(92,170,172,\.30\)/.test(ws) && !/\.c88t\.cer\{[^}]*background:#/.test(ws.replace(/\.page\.v8\.lite[^}]*\}/g, '')), '20 级别标签做染色玻璃（渐变带透明），常态不做实心色块');
  // 2026-10-31 问199 乙收口：热区居中伪元素「top:50%＋height:88rpx＋min-height:88rpx＋margin-top:-44rpx」里的 -44 是 88 的一半（居中偏移、不是间距），
  // 与 d3764（问183）同一条放行写法，只认这一种精确形态；其余非 8 倍数照旧报出，下面带两条反证
  const badOf = (css) => {
    const out = [];
    for (const rule of css.split('}')) {
      const body = rule.slice(rule.indexOf('{') + 1);
      const centerHot = /top:\s*50%/.test(body) && /(^|[;\s])height:\s*88rpx/.test(body) && /min-height:\s*88rpx/.test(body);
      for (const m of (body.match(/(?:padding|margin|height|width|min-height|min-width)(?:-[a-z]+)?:[^;}]*/g) || [])) {
        const isCenterOff = /^margin-top:\s*-44rpx$/.test(m.trim()) && centerHot;
        if (isCenterOff) continue;
        for (const x of (m.match(/(\d+)rpx/g) || [])) { const v = parseInt(x, 10); if (v > 2 && v % 8 !== 0) out.push(v); }
      }
    }
    return out;
  };
  const rpxN = (ws.match(/(?:padding|margin|height|width|min-height|min-width)(?:-[a-z]+)?:[^;}]*/g) || []).join(' ').match(/(\d+)rpx/g) || [];
  const bad = badOf(ws);
  L.ok(rpxN.length > 5 && !bad.length, '21 间距、尺寸取 8 的倍数（细线 1～2rpx 除外；热区居中偏移 -44 除外）：' + bad.join(','));
  L.ok(badOf('.zz{ position:absolute; top:50%; height:88rpx; min-height:88rpx; margin-top:-20rpx; }').length === 1 && badOf('.zz{ height:88rpx; margin-top:-44rpx; }').length === 1 && badOf('.zz{ padding:0 12rpx; }').length === 1, '21 反证：居中偏移不是 88 的一半、缺 top:50%、普通 12rpx 间距，照旧报出');
  L.done(__filename, { sort: 1, dflt: 1, nomill: 1, denied: 1, guest: 1, front: 1, lite: 1, hook: 1 });
})();
