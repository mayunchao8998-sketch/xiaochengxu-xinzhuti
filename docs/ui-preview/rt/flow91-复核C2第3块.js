// 渲染复核 C2 第 3 块（设计 2026-09-24）：客户现货接进 stock 槽。真代码，假数据按 pg-spot / customer 的 data 新造。
// 用法：ISO_SPOT=1 REAL_ED=1 node render2.js out.html ./flow91-复核C2第3块.js
const clone = o => JSON.parse(JSON.stringify(o));
const pub = require('./pubcfg.js');
const spot = {
  loading: false, error: '', gx: 0, gy: 0, total: '1,286.400', kinds: 5, lockedTotal: '48.000', kw: '', asOf: '09-24 09:30',
  broadcasts: [
    { id: 'b1', tone: 'up', title: '测试钢厂出厂价 · Φ12–Φ25', chgArrow: '↑', chgSign: '+', chgDigits: ['2', '0'] },
    { id: 'b2', tone: 'down', title: '测试盘螺 Φ8', chgArrow: '↓', chgSign: '−', chgDigits: ['1', '0'] },
  ],
  shown: [
    { s: 'a', sshort: 'Φ12×9米', bar: 92, leftText: '412.600', pieces: 1318 },
    { s: 'b', sshort: 'Φ16×12米', bar: 64, leftText: '286.100', pieces: 702 },
    { s: 'c', sshort: 'Φ20×12米', bar: 48, leftText: '214.900', pieces: 548 },
    { s: 'd', sshort: 'Φ25×12米', bar: 22, leftText: '98.400', pieces: 196 },
    { s: 'e', sshort: '盘螺 Φ8', bar: 9, leftText: '41.200', pieces: 0 },
  ],
  dq: { dateText: '09-24', region: '运城市盐湖区', frText: '含运费', cats: [
    { k: '螺纹', rows: [{ s: 'Φ12', p1: '3,440', chg: '+20', up: true, p2: '3,470' }, { s: 'Φ16', p1: '3,410', chg: '', up: false, p2: '3,440' }] },
    { k: '盘螺', rows: [{ s: 'Φ8', p1: '3,520', chg: '-10', up: false, p2: '3,550' }] }] },
  dqCat: 0, dqRegions: ['运城市盐湖区'], dqRegionIdx: 0,
  qOpen: false, qIdx: -1, profReq: null, mineText: '测试甲建设 · 2 个规格 · 36.000 吨', mineDot: false,
};
const prof = Object.assign(clone(spot), { profReq: { text: '公司资料待补', actText: '去补' } });
// stock 外壳：客户视角 pin = 'spotmode'；核准前 pin = 'preready'
const shell = (pin, comp, extra) => ({ nav: '现货一览', tabHide: true, scroll: 0,
  data: Object.assign({ pin, spotMode: pin === 'spotmode', loading: pin === 'preready', gx: 0, gy: 0 }, extra || {}),
  comp: comp ? { 'pg-spot': comp } : null });
const orig = (d) => ({ nav: '现货一览', tabHide: true, scroll: 0, data: d });

const cfg = { title: '渲染复核 C2 第 3 块', intro: '<div class="x-intro"><h1>C2 第 3 块 · 客户现货接进 stock 槽</h1><p>左：原 customer 页；右：stock 槽里的 pg-spot。同一套假数据，底栏不画，只比内容区。</p></div>', rows: [] };
const add = (key, role, label, sub, frames) => { cfg[key] = { todo: 0 }; frames.forEach(([k, v]) => cfg[key][k] = v); cfg.rows.push([label, sub, key, frames.map(([k, , c]) => [k, c])]); };
add('g1', 'guest', '一 资料齐全 · 像素比对', '', [['customer#a', orig(spot), '原 customer 页'], ['stock#a', shell('spotmode', spot), 'stock 槽 · pg-spot']]);
add('g2', 'guest', '二 缺资料老客户 · 补资料提示条', '', [['customer#p', orig(prof), '原 customer 页'], ['stock#p', shell('spotmode', prof), 'stock 槽 · pg-spot']]);
add('g4', 'guest', '一b 资料齐全 · 往下滚', '', [['customer#s1', Object.assign(orig(spot), { scroll: 700 }), '原 · 滚 700'], ['stock#s1', Object.assign(shell('spotmode', spot), { scroll: 700 }), '槽 · 滚 700'], ['customer#s2', Object.assign(orig(spot), { scroll: 1600 }), '原 · 滚到底'], ['stock#s2', Object.assign(shell('spotmode', spot), { scroll: 1600 }), '槽 · 滚到底']]);
add('g3', 'guest', '三 冷启动首帧 B-2 · 身份核准前', '', [['stock#r', shell('preready', null), 'preready：只许标题 + brandload']]);
// 内部岗：看板照原样（pin 为空、spotMode false）
const kb = clone(pub.keeper.stock); kb.data = Object.assign({}, kb.data, { pin: '', spotMode: false }); kb.tabHide = true;
kb.scroll = 0; const kb6 = Object.assign(clone(kb), { scroll: 600 });
add('k1', 'keeper', '四 内部岗 · 看板（spot-host 空着）', '', [['stock#k', kb, '库管看板 · 首屏'], ['stock#k6', kb6, '库管看板 · 滚 600']]);
module.exports = cfg;
