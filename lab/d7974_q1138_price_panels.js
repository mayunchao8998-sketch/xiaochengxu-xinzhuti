// 演练 d7974 · 问1138／1139／1139-01 价格页三板块染色玻璃＋新闻层次＋依据层倾向色（预览 q1139__价格页-三板块新闻层次，用户 11-17「预览通过」）。
// 每条：断言照预览写；反证＝在内存里把被测文本改回旧样子，同一断言必须变红（本仓不动）。
const { rd, ok } = require('./d2590_lib');
const t = (name, f, txt, undo) => { ok(!!f(txt), name); ok(!f(undo(txt)), name + ' · 反证：撤修后变红'); };
const nm = x => x.replace(/>\s+</g, '><').replace(/\n\s*/g, ' ');
const w = nm(rd('pages/prices/index.wxml')), c = rd('pages/prices/index.wxss'), u = rd('utils/marketbrief.js');
const MB = require('../miniprogram/utils/marketbrief.js');

t('三块：行情分析 p-yel、热点 p-hot、政策 p-pol，各一块 mb-panel', s => /<view class="mb-panel p-yel" wx:if="\{\{mb && !mb\.noBrief\}\}">/.test(s) && /<view class="mb-panel p-hot" wx:if="\{\{mb && mb\.hot\.length\}\}">/.test(s) && /<view class="mb-panel p-pol" wx:if="\{\{mb && mb\.pol\.length\}\}">/.test(s), w, s => s.replace('mb-panel p-pol', 'mb-panel p-hot'));
t('三块染色玻璃各不同色（黄 245,190,40／珊瑚 236,98,70／靛蓝 86,112,224），仍是液态玻璃渐变不是实心', s => ['p-yel{background:linear-gradient(160deg,rgba(245,190,40,', 'p-hot{background:linear-gradient(160deg,rgba(236,98,70,', 'p-pol{background:linear-gradient(160deg,rgba(86,112,224,'].every(k => s.indexOf(k) > 0), c, s => s.replace('rgba(86,112,224,.20)', 'rgba(236,98,70,.20)').replace('p-pol{background:linear-gradient(160deg,rgba(86,112,224,', 'p-pol{background:linear-gradient(160deg,rgba(236,98,70,'));
// 问1159-02（11-17 落地核退回）：站点日期 color 由 var(--nw-me)（#8A908E 更浅）改 var(--nw-dg)（#4A4F4E，预览深灰）；旧断言 /\.nw-m\{…color:var\(--nw-me\)/ 留此注释，新断言多钉令牌值
t('条目层次：来源（板块主色 600 小号 --fs-1）／标题（600 --fs-3 深色）／要点 --fs-2／站点日期 --fs-1 弱化／复制链接板块主色；字号走令牌、字重只 400／600（问113 守卫）', s => /\.nw-src\{font-size:var\(--fs-1\);font-weight:600[^}]*color:var\(--nw-c\)/.test(s) && /\.nw-t\{font-size:var\(--fs-3\);font-weight:600[^}]*color:var\(--nw-ti\)/.test(s) && /\.nw-g\{font-size:var\(--fs-2\)[^}]*color:var\(--nw-gi\)/.test(s) && /\.nw-m\{font-size:var\(--fs-1\)[^}]*color:var\(--nw-dg\)/.test(s) && /--nw-dg:#4A4F4E;/.test(s) && /\.nw-cp\{[^}]*min-height:88rpx[^}]*color:var\(--nw-c\)/.test(s) && !/font-weight:700/.test(s.slice(s.indexOf('问1138'))), c, s => s.replace('.nw-t{font-size:var(--fs-3);font-weight:600', '.nw-t{font-size:var(--fs-3);font-weight:700'));
t('热点来源色 #C2412B、政策 #3B4FC4（板块主色变量）', s => /p-hot\{[^}]*--nw-c:#C2412B/.test(s) && /p-pol\{[^}]*--nw-c:#3B4FC4/.test(s), c, s => s.replace('--nw-c:#3B4FC4', '--nw-c:#C2412B'));
t('条目结构：来源／标题／要点／站点日期（问1159：公众号条目行尾加 ›）／复制链接，复制走 catchtap mbCopy（问1253-02：整条点开大卡片，复制不冒泡）', s => /class="nw-src">\{\{item\.src\}\}.*?class="nw-t">\{\{item\.title\}\}<\/view><view class="nw-g"[^>]*>\{\{item\.gist\}\}<\/view><view class="nw-m[^"]*"[^>]*><text>\{\{item\.meta\}\}<\/text>.*?<view class="nw-cp"[^>]*catchtap="mbCopy"/.test(s), w, s => s.split('catchtap="mbCopy"').join('catchtap="x"'));
t('无说明性灰字：热点／政策块里只有标题行、共 N 条、条目，没有提示语', s => { const i = s.indexOf('class="mb-panel p-hot"'), j = s.indexOf('价格走势预判'); const b = s.slice(i, j); return !/提示|说明|注：|仅供/.test(b); }, w, s => s.replace('<text class="mb-t">热点</text>', '<text class="mb-t">热点</text><text class="mb-tip">说明：仅供参考</text>'));
t('依据层：序号层名默认黄板主色（--nw-ly #9A6A00），偏跌绿（--nw-dn #1F8A4C）、偏涨红（--nw-up #D13B30）（t-dn／t-up 来自层倾向字段）', s => /p-yel \.mb-layers \.mb-n,\.mb-panel\.p-yel \.mb-layers \.mb-nm\{color:var\(--nw-ly\)/.test(s) && /t-dn \.mb-n,[^{]*t-dn \.mb-nm\{color:var\(--nw-dn\)/.test(s) && /t-up \.mb-n,[^{]*t-up \.mb-nm\{color:var\(--nw-up\)/.test(s) && /class="mb-ly \{\{L\.tone \? 't-' \+ L\.tone : ''\}\}"/.test(nm(rd('pages/prices/index.wxml'))), c, s => s.replace('--nw-dn)', '--nw-ly)'));
t('板块标题与数格沿用 --cel-ink（#4A4F4E）（问1028），涨跌色在板块内不上色', s => /\.mb-panel \.mb-t,[^{]*\.mb-v\b[^{]*\{color:var\(--cel-ink\);\}/.test(s) && /\.mb-panel \.mb-v\.mb-dn,[^{]*\{color:var\(--cel-ink\);\}/.test(s), c, s => s.split('{color:var(--cel-ink);}').join('{color:red;}'));

// 数据层：newsView／层倾向只照字段读，不编
const rows = [{ mill: '建龙', title: '下调螺纹钢挂牌价', summary: '要点一句', pubAt: '2026-11-16', source: '某站', url: 'https://x/1' }, { title: '' }, null];
const v = MB.newsView(rows);
ok(v.length === 1 && v[0].src === '建龙' && v[0].gist === '要点一句' && v[0].meta === '某站　11-16' && v[0].url === 'https://x/1' && v[0].no === '', '新闻行：来源／要点／站点＋日期（11-16）／链接；没标题的条目丢掉');
ok(MB.newsView(undefined).length === 0 && MB.newsView([{ title: 'a' }])[0].meta === '', '没有新闻字段：整组空，缺字段不编（站点日期为空）');
ok(MB.newsView([{ title: 'a', docNo: '工信部联原〔2026〕1 号' }])[0].no === '工信部联原〔2026〕1 号', '政策有 docNo 才带文号');
const b = MB.build({ title: 'T', day: '2026-11-17', view: {}, layers: [{ n: 1, name: '期货', tone: 'dn' }, { n: 3, name: '库存', tone: 'up' }, { n: 2, name: '成本' }, { n: 4, name: '区域', tone: '乱写' }] });
ok(b.layers.map(L => L.tone).join() === 'dn,up,,', '层倾向：只认 up／dn，缺或乱写＝空（不着倾向色）');
// 问1139-02：旧写法 mb.hot = newsView(x.news)；新写法先算 hot／pol 再挂，判据不变
ok(/hot = newsView\(x && x\.news\)/.test(u) && /pol = newsView\(x && x\.policy\)/.test(u), 'load：热点取 news、政策取 policy');
ok(!(/hot = newsView\(x && x\.news\)/.test(u.replace('newsView(x && x.news)', '[]'))), 'load 反证：撤掉 news 接入则断言变红');
// ── 问1139-02：新闻与行情分析稿解耦、docNo／tone 透传 ──
global.wx = { cloud: { callFunction: async o => ({ result: { ok: true, brief: null, news: [{ mill: '建龙', title: '降价', summary: '要点', pubAt: '2026-11-16', source: '站', url: 'https://a.b/c' }], policy: [{ mill: '工信部', title: '通知', summary: '要点', pubAt: '2026-11-15', source: '站', url: 'https://a.b/d', docNo: '工信部联原〔2026〕1 号' }] } }) } };
const noBrief = require('../miniprogram/utils/marketbrief.js');
(async () => {
  const m = await noBrief.load();
  ok(m && m.noBrief === true && m.hot.length === 1 && m.pol.length === 1 && m.layers.length === 0, '无行情分析稿、有新闻／政策：照常出热点、政策（noBrief 壳）');
  ok(m.pol[0].no === '工信部联原〔2026〕1 号', '政策 docNo 透传到页面文号');
  global.wx.cloud.callFunction = async () => ({ result: { ok: true, brief: null, news: [], policy: [] } });
  ok((await noBrief.load()) === null, '反证：稿子和新闻都没有＝整块不出（null）');
  t('无稿时行情分析黄板不出（noBrief），热点／政策板用 mb.hot／mb.pol 不依赖稿', s => /p-yel" wx:if="\{\{mb && !mb\.noBrief\}\}"/.test(s) && /p-hot" wx:if="\{\{mb && mb\.hot\.length\}\}"/.test(s), w, s => s.replace('mb && !mb.noBrief', 'mb'));
  const BR = require('../cloudfunctions/marketBrief/brief.js');
  const row = { cat: '政策', mill: '工信部', title: 't', summary: 's', pubAt: '2026-11-17', pubAtMs: Date.now() - 1000, source: 'x', url: 'https://a.b/1' };
  ok(BR.newsPart([Object.assign({ docNo: '文号 1' }, row)], Date.now(), '政策')[0].docNo === '文号 1', 'marketBrief read：docNo 有就带出');
  ok(!('docNo' in BR.newsPart([row], Date.now(), '政策')[0]), '反证：没有 docNo 不带、不报错');
  const ns = BR.normStruct({ layers: [{ n: 1, name: '期货', head: '头', cells: [], tone: 'dn' }, { n: 2, name: '成本', head: '头', cells: [], tone: '乱写' }, { n: 3, name: '库存', head: '头', cells: [] }] });
  ok(!ns.err && ns.out.layers[0].tone === 'dn' && !('tone' in ns.out.layers[1]) && !('tone' in ns.out.layers[2]), '层 tone：up／dn 存，乱写或缺＝不存、不报错');
  const src = require('fs').readFileSync(__dirname + '/../cloudfunctions/expertIngest/core.js', 'utf8');
  ok(/const docNo = clean\(b\.docNo, 60\)/.test(src) && /docNo \? \{ docNo \} : \{\}/.test(src), 'expertIngest：docNo 选填，有就入库、没有不报错');
  ok(!/缺字段：docNo|\['docNo', docNo\]/.test(src), '反证：docNo 不在必填清单');
  require('./d2590_lib').done('d7974');
})();
