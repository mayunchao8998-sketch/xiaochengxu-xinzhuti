// -*- coding: utf-8 -*-
// d3440 · 问088 L193 动态挑示范：只改选哪几条，条数不加。（写好未跑）
// 反证：nocat 同类加分去掉、noprev 上一轮加分去掉、nopeek 防偷看去掉、notype 类型可重复、noflag 开关不看、nocount 条数放宽。
const L = require('./lib_d313x');
const SP = 'cloudfunctions/ai/shotpick.js', GD = 'cloudfunctions/ai/guide.js';
const MUTS = {
  nocat: [SP, 'cat * CAT_W', '0'],
  noprev: [SP, '(c.prev ? jac(pb, bi(e[\'问题\'])) * PREV_W : 0)', '0'],
  nopeek: [SP, '.filter(x => x.sq < 0.6 && !x.e[\'仅参考\'])', ".filter(x => !x.e['仅参考'])"],
  notype: [SP, 'if (types.has(x.e[\'类型\'])) continue;', ''],
  noflag: [SP, "if (!(ext && ext.on)) return G.guideBlock(me, q);", ''],
  nocount: [SP, 'Math.min(3, Math.max(2, (opt && opt.n) || 2))', 'Math.min(9, Math.max(2, (opt && opt.n) || 9))']
};
L.mutate(MUTS);
process.env.NODE_PATH = require('path').join(__dirname, 'node_modules'); require('module').Module._initPaths();
require('./clock_after_launch');
const S = require('../cloudfunctions/ai/shotpick.js'), G = require('../cloudfunctions/ai/guide.js');
const mk = (q, role, type, ref) => ({ '问题': q, '岗位': role, '类型': type, '标准回答': '甲', '工具返回': {}, '仅参考': !!ref });
const lib = [
  mk('螺纹钢保本价是多少', '公司领导', 'A'), mk('螺纹钢保本价怎么算的', '公司领导', 'A'), mk('这批货赔不赔', '公司领导', 'B'),
  mk('客户额度还剩多少', '公司领导', 'C'), mk('压货亏损大不大', '公司领导', 'D'), mk('库存压了多少天', '公司领导', 'E', true)
];
const r = S.select({ role: '公司领导', q: '盘螺保本价多少', prev: '' }, { lib, n: 2 });
L.ok(r.items.length === 2, '1 只注入 2 条，条数不加');
L.ok(new Set(r.items.map(e => e['类型'])).size === r.items.length, '2 类型不重复');
L.ok(!r.items.some(e => e['仅参考']), '3 仅参考的不注入');
const peek = S.select({ role: '公司领导', q: '螺纹钢保本价是多少', prev: '' }, { lib, n: 2 });
L.ok(!peek.items.some(e => e['问题'] === '螺纹钢保本价是多少'), '4 与当前问题几乎一样的不选（防偷看）');
const lib2 = [mk('客户额度还剩多少', '公司领导', 'C'), mk('压货亏损大不大', '公司领导', 'D'), mk('库存周转怎么样', '公司领导', 'F')];
const a = S.select({ role: '公司领导', q: '那这个呢', prev: '' }, { lib: lib2, n: 2 }), b = S.select({ role: '公司领导', q: '那这个呢', prev: '压货亏损大不大' }, { lib: lib2, n: 2 });
L.ok(b.items[0]['问题'] === '压货亏损大不大', '5 追问时上一轮问句把相关示范顶到前面 ' + b.items[0]['问题']);
const lib3 = [mk('甲甲甲甲', '公司领导', 'X'), mk('毛利多少', '公司领导', 'Y')];
const c3 = S.select({ role: '公司领导', q: '本月毛利是多少', prev: '' }, { lib: lib3, n: 2 });
L.ok(c3.items[0]['问题'] === '毛利多少', '6 同一类问题的示范排前面（分类加分）');
// 同类加分真起作用：字面略像但不同类的示范，要排在同类示范后面（去掉分类加分就会反过来）
const lib4 = [mk('大不了重来一次吧各位', '公司领导', 'X'), mk('客户额度还剩多少', '公司领导', 'Y')];
const c4 = S.select({ role: '公司领导', q: '压货亏损大不大', prev: '' }, { lib: lib4, n: 2 });
L.ok(c4.items[0]['问题'] === '客户额度还剩多少', '6b 同类（共有「盈利」类）的示范排在字面略像但不同类的前面 ' + c4.items[0]['问题']);
// 条数夹在 2～3：不给条数＝2，要 9 条也只给 3
const lib5 = ['A', 'B', 'C', 'D', 'E'].map((t, i) => mk('第' + '甲乙丙丁戊'[i] + '题目不同', '公司领导', t));
L.ok(S.select({ role: '公司领导', q: '毛利多少', prev: '' }, { lib: lib5 }).items.length === 2 && S.select({ role: '公司领导', q: '毛利多少', prev: '' }, { lib: lib5, n: 9 }).items.length === 3, '6c 条数不给＝2、要 9 条也只给 3（条数不加）');
L.ok(S.prevOf([{ role: 'user', content: '甲' }, { role: 'assistant', content: '乙' }, { role: 'user', content: '丙' }, { role: 'assistant', content: '丁' }]) === '丙', '7 上一轮用户句取最近一条');
// 开关关：guideBlock 与原选法一致
const me = { role: 'boss', orgUnit: '公司领导' };
L.ok(G.guideBlock(me, '25 螺纹保本价多少') === S.guideBlock(me, '25 螺纹保本价多少', { on: false, history: [] }), '8 开关关：输出与原来逐字一致');
const onTxt = S.guideBlock(me, '25 螺纹保本价多少', { on: true, history: [] });
L.ok((onTxt.match(/示范 \d/g) || []).length <= 2, '9 开关开：示范仍不超过 2 条');
L.done(__filename, MUTS);
