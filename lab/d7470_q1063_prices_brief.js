// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7470 问1063～1066 行情分析前端：只照字段读。反证一：字段缺失＝页面上没有那一格；反证二：v=0 照显示 0。只许加严。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
const B = require(path.join(MP, 'utils/marketbrief.js'));
let bad = 0;
function ok(c, m) { if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } }
const base = () => ({ day: '2026-11-14', title: '下周螺纹钢偏弱', body: '正文里写了 3300 和 5%，不许被解析', advice: { text: '先少补' },
  claims: [{ id: 'c1', text: '库存升到 999 万吨', why: '因', sources: [{ type: 'self' }] }], conclusion: { text: 'x', refs: ['c1'] } });

// —— 反证一：缺字段整格不出 ——
let p = B.build(base());
ok(p && p.cells.length === 0 && p.layers.length === 0 && p.chart === null, '无 view／layers／series：没有数格、没有层、没有走势线');
ok(!/3300|999|5%/.test(JSON.stringify(p.cells) + JSON.stringify(p.chart)), '不从 body、claims 的文字里解析数');
let b = base(); b.view = { range: '', mid: null, delta: undefined, conf: 'abc' };
p = B.build(b); ok(p.cells.length === 0, 'view 各字段为空串／null／undefined／非数：一格都不出');
b = base(); b.view = { mid: 3300 }; p = B.build(b);
ok(p.cells.length === 1 && p.cells[0].k === '最可能（元/吨）' && p.cells[0].v === '3300', '只有 mid：只出「最可能」一格（元/吨不加千分位）');
b = base(); b.layers = [{ n: 1, name: '成本', head: 'h', cells: [{ k: '焦炭', v: null, u: '元/吨' }, { k: '矿', u: '元/吨' }, { k: '煤', v: 'x', u: '元' }, { k: '钢', v: 12, u: '元/吨' }] }];
p = B.build(b); ok(p.layers[0].cells.length === 1 && p.layers[0].cells[0].k === '钢（元/吨）', '层内 v 为 null／缺／非数的格整格不出');
b = base(); b.series = [{ name: 'a', u: '元/吨', points: [{ d: '2026-11-10', v: 3300 }] }]; ok(B.build(b).chart === null, '只有一个点：不画线');
b = base(); b.series = [{ name: 'a', u: '元/吨', points: [{ d: '2026-11-10', v: 3300 }, { d: '2026-11-11', v: null }, { d: '2026-11-12' }] }]; ok(B.build(b).chart === null, '点缺 v：不补 0，不够两点就不画');
b = base(); b.series = [{ name: 'a', u: '元/吨', points: [{ d: '2026-11-10', v: 3300 }, { d: '2026-11-11', v: 3310 }] }];
let ch = B.build(b).chart; ok(ch && ch.pts.length === 2 && !ch.pts.some(x => x.k === '下周最可能'), '无 mid：不画预测段、不出「下周最可能」标注');
ok(B.build(null) === null && B.build({}) === null, '没有稿子：整块不出');

// —— 反证二：v=0 照显示 0 ——
b = base(); b.view = { mid: 3300, delta: 0, conf: 0 }; p = B.build(b);
ok(p.cells.some(c => c.k === '比现在（元/吨）' && c.v === '0') && p.cells.some(c => c.k === '可能性（%）' && c.v === '0'), 'delta=0、conf=0：显示 0，不丢格');
b = base(); b.layers = [{ n: 2, name: '库存', head: '', cells: [{ k: '较上周', v: 0, u: '万吨' }, { k: '社库', v: 0, u: '万吨' }] }];
p = B.build(b); ok(p.layers[0].cells.length === 2 && p.layers[0].cells.every(c => c.v === '0'), '层内 v=0：两格都在、都显示 0（含带「较」的涨跌格不加 +）');
b = base(); b.series = [{ name: 'a', u: '元/吨', points: [{ d: '2026-11-10', v: 0 }, { d: '2026-11-11', v: 5 }] }];
ch = B.build(b).chart; ok(ch && ch.pts[0].v === '0', 'series 点 v=0：画出、标注为 0');
ok(B.fmt(0) === '0' && B.fmt(0, true) === '0' && B.fmt(-5, true) === '−5' && B.fmt(5, true) === '+5' && B.fmt(1234.5) === '1234.5' && B.fmt(12345.5) === '12,345.5' && B.fmt(NaN) === '' && B.fmt('7') === '', 'fmt：0→0、符号、千分位、非数→空');

// —— 问1080：涨跌色只看字段正负，缺 delta 不染、delta=0 不染 ——
b = base(); b.view = { mid: 2995, delta: -10 }; p = B.build(b);
ok(p.cells.find(c => c.k === '比现在（元/吨）').cls === 'dn' && p.cells.find(c => c.k === '最可能（元/吨）').cls === 'big', 'delta<0 染跌色、最可能是主数字');
b.view.delta = 10; ok(B.build(b).cells.find(c => c.k === '比现在（元/吨）').cls === 'up', 'delta>0 染涨色');
b.view.delta = 0; ok(B.build(b).cells.find(c => c.k === '比现在（元/吨）').cls === '', 'delta=0 不染');
b.view = { mid: 2995 }; ok(!B.build(b).cells.some(c => c.cls === 'dn' || c.cls === 'up'), '缺 delta：没有涨跌色');

// —— 预览对齐（审核裁定）：a 同层涨跌格小数位对齐（+53.0）；b 1 万以下不加千分位；c 把握整五写「五成五」——字段都是数，反证各带 ——
b = base(); b.layers = [{ n: 2, name: '原料', head: '', cells: [{ k: '铁矿石涨跌', v: -1.5, u: '元/吨' }, { k: '焦炭涨跌', v: 42.5, u: '元/吨' }, { k: '焦煤涨跌', v: 53, u: '元/吨' }] }, { n: 1, name: '期货', head: '', cells: [{ k: '较前结算涨跌', v: 4, u: '元/吨' }, { k: '前 20 名多头', v: 1067259, u: '手' }] }];
p = B.build(b);
ok(p.layers[0].cells.map(c => c.v).join('|') === '−1.5|+42.5|+53.0', 'a 焦煤涨跌 53 显示 +53.0（同层最多一位小数）');
ok(p.layers[1].cells[0].v === '+4', 'a 反证：同层涨跌格全是整数，不凭空加小数（+4）');
b = base(); b.layers = [{ n: 3, name: '库存', head: '', cells: [{ k: '五大材总库存', v: 1379.82, u: '万吨' }, { k: '周消费', v: 829.85, u: '万吨' }, { k: '多头', v: 1067259, u: '手' }, { k: '三千', v: 3185, u: '元/吨' }] }];
p = B.build(b); ok(p.layers[0].cells.map(c => c.v).join('|') === '1379.82|829.85|1,067,259|3185', 'b 总库存 1379.82 不加千分位；反证：1,067,259 照加');
b = base(); b.view = { conf: 55 }; ok(B.build(b).cells[0].v === '55' && B.build(b).cells[0].k === '可能性（%）', '可能性 55 写数字 55，标签「可能性（%）」（v3 对齐，不再写「五成五」）');
b.view = { conf: 60 }; ok(B.build(b).cells[0].v === '60' && !/成/.test(B.build(b).cells[0].v), '反证：60 不写「六成」');
b.view = { conf: 57 }; ok(B.build(b).cells[0].v === '57' && B.build(b).cells[0].k === '可能性（%）', '可能性 57 照数字');
b.view = { conf: 0 }; ok(B.build(b).cells[0].v === '0', 'c 反证：conf=0 仍显示 0');

// —— 静态：页面接线 ——
const wx = rd('pages/prices/index.wxml'), js = rd('pages/prices/index.js'), bj = rd('utils/marketbrief.js');
// 问1139-02：无稿但有新闻时 mb 为 noBrief 壳——黄板改判 mb && !mb.noBrief，旧两块在「有稿」时让位（旧 pin：wx:if="{{mb}}"／!mb）
ok(/wx:if="\{\{mb && !mb\.noBrief\}\}"/.test(wx) && /wx:if="\{\{bd && \(!mb \|\| mb\.noBrief\)\}\}"/.test(wx) && /wx:if="\{\{ex\.length && \(!mb \|\| mb\.noBrief\)\}\}"/.test(wx), 'wxml：行情分析块有稿才出，旧两块在有稿时让位');
ok(/MB\.load\(\)/.test(js) && /require\('\.\.\/\.\.\/utils\/marketbrief\.js'\)/.test(js), 'index.js：经 utils/marketbrief.js 只读 marketBrief');
ok(!/action:\s*'(?!read')/.test(bj.replace(/data:\s*\{\s*action:\s*'read'\s*\}/, '')), 'brief.js：只用 read');
ok(!/\.body\b|match\(|parseFloat|parseInt/.test(bj.replace(/\/\/.*$/gm, '')), 'brief.js：不碰 body、不用正则抽数');
ok(!/marketBrief/.test(rd('pages/wxtask/index.js')), '闻喜库不沾 marketBrief');

// —— 问1080 v3 预览涨跌色原值（行情分析卡范围内；全站 --up／--down 不动）——
{
  const W = rd('pages/prices/index.wxss'), BJ = rd('utils/marketbrief.js');
  ok(/--mb-up:#CE2C31;--mb-dn:#218358;/.test(W) && /\.mb-v\.mb-dn\{color:var\(--mb-dn\);\}/.test(W) && /\.mb-v\.mb-up\{color:var\(--mb-up\);\}/.test(W), '价格页涨跌色＝预览原值 #CE2C31／#218358');
  ok(!/\.mb-v\.(dn|up)\{color:var\(--(down|up)\)/.test(W), '反证：写回全站 --up／--down 就红');
  const bb = base(); bb.view = { mid: 3300 }; bb.series = [{ name: 'a', u: '元/吨', points: [{ d: '2026-11-10', v: 3400 }, { d: '2026-11-11', v: 3350 }] }];
  const dec = Buffer.from(B.build(bb).chart.src.split(',')[1], 'base64').toString();
  ok(/stroke="#218358" stroke-width="1.5" stroke-dasharray/.test(dec) && !/#436E4D|#B24A38/.test(BJ), '预测段下行＝#218358，brief.js 不再出现旧 token 色');
  bb.view = { mid: 3500 }; ok(/stroke="#CE2C31" stroke-width="1.5" stroke-dasharray/.test(Buffer.from(B.build(bb).chart.src.split(',')[1], 'base64').toString()), '预测段上行＝#CE2C31');
}

// —— v3 对齐：标题方向词染色、扇形、减号拆画 ——
{
  const fs = require('fs'), W = fs.readFileSync(__dirname + '/../miniprogram/pages/prices/index.wxml', 'utf8'), C = fs.readFileSync(__dirname + '/../miniprogram/pages/prices/index.wxss', 'utf8');
  let bb = base(); bb.title = '下周可能小跌'; bb.view = { dir: '跌', range: '2965～3015', mid: 2990, delta: -15, conf: 60 }; let pp = B.build(bb);
  ok(JSON.stringify(pp.conclP) === JSON.stringify([{ t: '下周可能', c: '' }, { t: '小跌', c: 'dn' }]), '1 dir=跌：「小跌」染绿（dn）');
  bb.title = '下周可能小涨'; bb.view = { dir: '涨' }; pp = B.build(bb); ok(pp.conclP.some(x => x.t === '小涨' && x.c === 'up'), '1 dir=涨：「小涨」染红（up）');
  bb.view = { dir: '持平' }; pp = B.build(bb); ok(pp.conclP.length === 1 && !pp.conclP[0].c, '1 反证：持平不染');
  bb.title = '下周价格走势不明'; bb.view = { dir: '跌' }; pp = B.build(bb); ok(pp.conclP.every(x => !x.c), '1 反证：标题里没有方向字就整句不染');
  bb.title = '下周可能小跌'; bb.view = {}; pp = B.build(bb); ok(pp.conclP.every(x => !x.c), '1 反证：无 dir 不染');
  ok(/\.mb-cd\.mb-dn\{color:var\(--mb-dn\)/.test(C) && /\.mb-cd\.mb-up\{color:var\(--mb-up\)/.test(C) && /mb-cd \{\{item\.c \? 'mb-' \+ item\.c : ''\}\}/.test(W), '1 样式走卡内变量、模板按 conclP 画');
  bb = base(); bb.view = { range: '2965～3015', mid: 2990 }; bb.series = [{ name: 'x', u: '元/吨', points: [{ d: '2026-10-20', v: 3065 }, { d: '2026-11-10', v: 3035 }, { d: '2026-11-13', v: 3005 }] }];
  const svg = c => Buffer.from(c.chart.src.split(',')[1], 'base64').toString();
  ok(/<polygon [^>]*fill-opacity="\.22"/.test(svg(B.build(bb))), '4 有 range 与 mid：画淡色扇形（只用透明度）');
  bb.view = { range: '不明', mid: 2990 }; ok(!/<polygon/.test(svg(B.build(bb))), '4 反证：range 读不出两个数不画扇形');
  bb.view = { range: '2965～3015' }; ok(!/<polygon/.test(svg(B.build(bb))), '4 反证：无 mid 不画扇形');
  bb.view = { mid: 2990 }; ok(!/<polygon/.test(svg(B.build(bb))), '4 反证：无 range 不画扇形');
  bb = base(); bb.view = { delta: -15 }; pp = B.build(bb); ok(pp.cells[0].v === '−15' && pp.cells[0].neg === undefined, '5 减号用真减号 U+2212 紧贴数字，不拆（拆画反而留出宽度）');
  ok(!/口径/.test(W) && (W.match(/'出处：'/g) || []).length === 2 && /\{\{s\.caliber \? '　' \+ s\.caliber : ''\}\}/.test(W), '③ 来源面板照 v3：一行「出处：站点　标题　口径」文字（顶部卡与层内各一处），无「口径」标签');
  ok(!/>出处<\/view>/.test(W) && !/class="mb-k"[^>]*>出处/.test(W), '③ 反证：没有单独的「出处」小标签数格');
  ok(/index \? '；' : '出处：'/.test(W), '③ 多条来源用「；」接成一行');
  ok(!/mb-mn/.test(W + C), '5 反证：没有拆画减号的元素与样式');
  const bare = (l, w) => l.split('mb-' + w).join('');   // 去掉带前缀的类名，剩下的才是裸类名
  const PC = fs.readFileSync(__dirname + '/../miniprogram/pages/prices/index.wxss', 'utf8');
  ok(/(^|\n)\.dn\{[^}]*margin-left/.test(PC) && !W.split('\n').filter(l => /mb-/.test(l)).some(l => /(^|[\s"'])dn([\s"']|$)/.test(bare(l, 'dn'))), '5 根因：本页全局 .dn{margin-left:16rpx;小灰字} 会串到行情分析卡，卡内一律用 mb-dn／mb-up，模板里不出现裸 dn／up');
  ok(!W.split('\n').filter(l => /mb-/.test(l)).some(l => /(^|[\s"'])up([\s"']|$)/.test(bare(l, 'up'))), '5 反证：模板里没有裸 up');
}
console.log(bad ? '✗ 共 ' + bad + ' 条' : '✅ 全部通过');

// —— v3 对齐 2／6：副句取 conclusion.text；层内说明句取 layers[].refs → claims[id] ——
{
  const fs = require('fs'), W = fs.readFileSync(__dirname + '/../miniprogram/pages/prices/index.wxml', 'utf8'), J = fs.readFileSync(__dirname + '/../miniprogram/pages/prices/index.js', 'utf8');
  let b2 = base(); b2.conclusion = { text: '涨不上去，最可能 2990。', refs: ['c0'] };
  b2.claims = [{ id: 'c0', text: '期货涨不动', why: '因为……', sources: [{ type: 'self' }] }, { id: 'c1', text: '原料在降价', why: '因为原料', sources: [{ type: 'web', site: '某网', title: 't', url: 'u' }] }];
  b2.layers = [{ n: 1, name: '期货', head: 'h1', cells: [], refs: ['c0', 'c1'] }, { n: 2, name: '成本', head: 'h2', cells: [], refs: ['zz'] }, { n: 3, name: '库存', head: 'h3', cells: [] }, { n: 4, name: '区域', head: 'h4', cells: [], refs: [] }, { n: 5, name: '我们', head: 'h5', cells: [], refs: ['c1', 'zz'] }];
  let q = B.build(b2);
  ok(q.sub === '涨不上去，最可能 2990。', '2 副句＝conclusion.text 整句');
  const b3 = base(); delete b3.conclusion; ok(B.build(b3).sub === '', '2 反证：没有 conclusion.text 副句为空（整行不出）');
  ok(q.layers[0].say.length === 2 && q.layers[0].say[0].text === '期货涨不动' && q.layers[0].say[1].srcs[0].url === 'u' && q.layers[0].say[0].open === false, '6 refs 取到 claims 的说明句，带来源和为什么');
  ok(q.layers[1].say.length === 0, '6 反证：refs 指向不存在的 id 不出');
  ok(q.layers[2].say.length === 0 && q.layers[3].say.length === 0, '6 反证：refs 缺、空都不出');
  ok(q.layers[4].say.length === 1 && q.layers[4].say[0].id === 'c1', '6 refs 一半不存在：只出存在的，不编');
  ok(q.layers[0].say[0] !== q.say[0], '6 说明句是副本，开合不连动顶部结论');
  ok(/mb-sub/.test(W) && /wx:if="\{\{mb\.sub\}\}"/.test(W), '2 模板：副句缺则不出');
  ok(/L\.say/.test(W) && /bindtap="mbLc"/.test(W) && /mbLc\(e\)/.test(J), '6 模板与点开处理');
  ok(!/\.body\b/.test(fs.readFileSync(__dirname + '/../miniprogram/utils/marketbrief.js', 'utf8').replace(/\/\/.*$/gm, '')), '2 反证：前端不读 body');
}
process.exit(bad ? 1 : 0);
