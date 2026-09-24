// customer 现货页行情条一行式改造 + market 行情详情页清死标记（2026-09-19）。
//   cd docs/ui-preview/rt && node render2.js ../20260919-客户行情去价.html ./flow27.js
// 撤客户侧绝对挂牌价(sub/mill)，只留品类直径 + 涨跌幅度翻牌。验：一行式版面、不空、幅度当主角。
const base = { gx: 0, gy: 0 };
const bc = [
  { id: 'p1', tone: 'up',   title: '螺纹钢 Φ20', chgArrow: '▲', chgSign: '+', chgDigits: ['3','0'] },
  { id: 'p2', tone: 'down', title: '盘螺 Φ8',    chgArrow: '▼', chgSign: '−', chgDigits: ['1','0'] },
  { id: 'p3', tone: 'up',   title: '圆钢 Φ16',   chgArrow: '▲', chgSign: '+', chgDigits: ['2','0'] },
];
const customer = { nav: '现货', data: Object.assign({}, base, {
  loading: false, total: '1,286.400', kinds: 7, lockedTotal: '120.000',
  broadcasts: bc, asOf: '09-19 09:30',
  shown: [], plans: [], bound: true,
}) };
// 单条(只有一个规格涨跌)也渲一版，看 wx:else 分支
const customer1 = { nav: '现货', data: Object.assign({}, base, {
  loading: false, total: '540.000', kinds: 3, lockedTotal: '0.000',
  broadcasts: [bc[0]], asOf: '09-19 09:30', shown: [], plans: [], bound: true,
}) };
const market = { nav: '行情详情', data: Object.assign({}, base, {
  b: { title: '螺纹钢 Φ20' }, tone: 'up', hasChg: true,
  chgArrow: '▲', chgSign: '+', chgDigits: ['3','0'],
  judge: '近一周区间震荡，幅度不大', error: '',
}) };
module.exports = {
  title: '客户行情去绝对价',
  intro: '<div class="x-intro"><h1>客户侧行情：去绝对挂牌价</h1><p>建龙挂牌价=我方入库价锚，不给客户看（用户 09-19 定）；涨跌是公开差值、保留。现货页行情条从「品类+挂牌价 两行 + 右翻牌」改成「品类直径 + ▲幅度 元/吨」一行式，行高 112→84rpx。行情详情页删死标记 b.mill。</p></div>',
  rows: [
    ['customer', '现货页行情条：一行式（3 条播报 + 单条）', 'guest', [['customer', '多条播报'], ['customer#one', '单条播报']]],
    ['market', '行情详情页：删绝对价后 hero', 'guest', [['market', 'hero 不塌']]],
  ],
  guest: { todo: 0, customer, 'customer#one': customer1, market },
};
