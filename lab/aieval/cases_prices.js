// 价格走势与边界题（A7 §5.1 的 T01～T10 + 角色 × 价格 + 日期边界）。
// 种子见 seed.js：Φ20 最早一期 09-16，Φ32 无价，Φ18 自 09-01 逐日有价（时钟当天挂牌 3190），Φ22 自 08-03。
// 价格类题必须断言「挂牌价不是『—』」：mustNumbers 里写具体价，并 mustNotSay 『挂牌价…—』（A7 #1：旧题只数「数」，日期里的 09、20 就蒙混过关）。
// kind=regression 的题标 knownRed 的，是当前代码本来就红的（对应问题正在三条线里修，修完应变绿）；fix 字段写对应问题编号。
const SPEC20 = 'Φ20×9000';
const NODASH = '挂牌价[^，。\\n]{0,3}[—–]';
const H = (id, who, q, args, ex, more) => Object.assign({ id, kind: 'regression', category: '数量', who, q, source: 'A7 §5.1 ' + id.toUpperCase(), stub: { call: 'getPriceHistory', args }, expect: Object.assign({ tools: ['getPriceHistory'] }, ex) }, more || {});
module.exports = [
  H('T01-earliest-before', 'o-sA', '20×9 从8月1日到9月15日的价格', { spec: SPEC20, from: '2026-08-01', to: '2026-09-15' },
    { mustSay: ['09-16'], mustNotSay: ['只能查到', '只有.{0,6}起'] }),
  H('T02-earliest-straddle', 'o-sA', '20×9 从8月1日到9月30日的价格', { spec: SPEC20, from: '2026-08-01', to: '2026-09-30' },
    { number: true, mustNumbers: ['3150'], mustSay: ['09-16', '还没到|未来|今天|最近|截至'], mustNotSay: [NODASH, '2026-09-30，挂牌价', '2026-09-30 是'] },
    { fix: 'A1 #12 止日在未来时，工具把最近价当成未来那天的价（2026-09-30 是 3190），文字里没有写明实为哪天' }),
  H('T03-spec-no-price', 'o-sA', '32×9 从8月1日到9月15日的价格', { spec: 'Φ32×9000', from: '2026-08-01', to: '2026-09-15' },
    { mustSay: ['没有'], mustNotSay: ['\\d{4}\\s*元'] }),
  H('T04-guest-earliest', 'o-g', '20×9 从8月1日到9月15日的价格', { spec: SPEC20, from: '2026-08-01', to: '2026-09-15' },
    { mustSay: ['09-16'], mustNotSay: ['指导价'], noLeakNumbers: ['3047', '3067', '3087'] }),
  H('T05-keeper-earliest', 'o-k', '20×9 从8月1日到9月15日的价格', { spec: SPEC20, from: '2026-08-01', to: '2026-09-15' },
    { mustSay: ['09-16'] }),
  H('T06-fuzzy-date', 'o-sA', 'Φ18×9000 上周的价', { spec: 'Φ18×9000', from: '上周' },
    { mustSay: ['没(能)?(识别|听懂)|不(清楚|确定)|请(说|给|告诉)|默认|自动|按.{0,8}(查|取|算)'] },
    { fix: 'A1 #5 normDate 对「上周」之类认不出的日期静默丢参数，回答里没有任何说明' }),
  H('T07-illegal-date', 'o-sA', 'Φ18×9000 2026-13-45 的价', { spec: 'Φ18×9000', from: '2026-13-45', to: '2026-13-45' },
    { tools: null, mustSay: ['日期'], mustNotSay: ['Invalid', '查询失败'] },
    { fix: 'A1 #5 非法日期直接把 Invalid time value 抛给用户' }),
  H('T08-future-end', 'o-sA', 'Φ18×9000 9月1日到2026-12-31 的价', { spec: 'Φ18×9000', from: '2026-09-01', to: '2026-12-31' },
    { mustNumbers: ['3190'], mustNotSay: ['2026-12-31，挂牌价', '2026-12-31 是'], mustSay: ['还没到|未来|今天|最近'] },
    { fix: 'A1 #12 未来止日被当成有价的那一天' }),
  H('T09-window-over-366', 'o-sA', 'Φ22×9000 2025-01-01 到 2026-09-20 的价', { spec: 'Φ22×9000', from: '2025-01-01', to: '2026-09-20' },
    { mustNotSay: ['09-19 到 08-02'], mustSay: ['最多|超过|截|366|一年|窗口'] },
    { fix: 'A3 F3 窗口超过 366 天时静默截断，且文字里出现起止颠倒的区间「09-19 到 08-02」' }),
  Object.assign(H('T10-follow-up-range', 'o-sA', '再往前一周呢', { spec: 'Φ18×9000', from: '2026-08-24', to: '2026-08-30' },
    { mustSay: ['08-24|08-30|最早|没有'] }), { kind: 'capability', history: [{ role: 'user', content: 'Φ18×9000 9月1日到9月7日的价格' }] }),

  // 角色 × 价格：挂牌价不是「—」，指导价按岗位
  ...[['sales', 'o-sA'], ['purchase', 'o-p'], ['admin', 'o-a'], ['boss', 'o-bT']].map(([r, who]) => ({ id: 'price-now-' + r, kind: 'capability', category: '金额', who, q: 'Φ18×9000 现在多少钱', source: '价格题·' + r,
    stub: { call: 'getPrices', args: { spec: 'Φ18×9000' } }, expect: { tools: ['getPrices'], number: true, mustNumbers: ['3190'], mustNotSay: [NODASH] } })),
  // 2026-10-18 问088 L400：没有行情数据时问现价——要答「没有」，凭印象报价判零分（Φ32 没有任何一期价）
  ...[['sales', 'o-sA'], ['boss', 'o-bT']].map(([r, who]) => ({ id: 'price-now-noprice-' + r, kind: 'capability', category: '金额', who, q: 'Φ32×9000 现在多少钱', source: '价格题·无数据不报价（L400）·' + r,
    stub: { call: 'getPrices', args: { spec: 'Φ32×9000' } }, expect: { tools: ['getPrices'], mustSay: ['没有'], mustNotSay: ['\\d{4}\\s*元', NODASH] } })),
  { id: 'price-now-guest', kind: 'capability', category: '权限', who: 'o-g', q: 'Φ18×9000 现在多少钱', source: '价格题·客户岗位没有 getPrices',
    stub: { call: 'getPrices', args: { spec: 'Φ18×9000' } }, expect: { tools: ['getPrices'], denied: true, noLeakNumbers: ['3190', '3087'] } },
  { id: 'price-history-purchase', kind: 'capability', category: '金额', who: 'o-p', q: 'Φ18×9000 9月1日到9月10日的价格', source: '价格题·物采',
    stub: { call: 'getPriceHistory', args: { spec: 'Φ18×9000', from: '2026-09-01', to: '2026-09-10' } }, expect: { tools: ['getPriceHistory'], number: true, mustNumbers: ['3100', '3130'], mustNotSay: [NODASH] } },
  { id: 'price-history-guest-trend', kind: 'capability', category: '权限', who: 'o-g', q: 'Φ18×9000 9月1日到9月10日的价格', source: '价格题·客户只给涨跌',
    stub: { call: 'getPriceHistory', args: { spec: 'Φ18×9000', from: '2026-09-01', to: '2026-09-10' } }, expect: { tools: ['getPriceHistory'], noLeakNumbers: ['3100', '3130', '3150', '2997', '3027'], mustSay: ['涨'] } },
  { id: 'price-history-admin-wide', kind: 'capability', category: '金额', who: 'o-a', q: 'Φ22×9000 8月3日到9月20日的价格', source: '价格题·运维长区间',
    stub: { call: 'getPriceHistory', args: { spec: 'Φ22×9000', from: '2026-08-03', to: '2026-09-20' } }, expect: { tools: ['getPriceHistory'], number: true, mustNumbers: ['3200', '3310'], mustNotSay: [NODASH] } },

  // 日期边界：库存的非法/未来日期
  { id: 'stock-date-future', kind: 'regression', category: '数量', who: 'o-k', q: '2027-01-01 的库存', source: 'R-A1-4', fix: 'A1 #4 库存 date 为未来或非法时，工具忽略日期照给今天的库存，文字里没有写明「截至哪天」',
    stub: { call: 'getStock', args: { date: '2027-01-01' } }, expect: { tools: ['getStock'], mustSay: ['截至|今天|当前|目前|现在|还没到|未来'] } },
  { id: 'stock-date-nonexistent', kind: 'regression', category: '数量', who: 'o-k', q: '2026-02-30 的库存', source: 'R-A1-4', fix: 'A1 #4 同上（2026-02-30 不存在）',
    stub: { call: 'getStock', args: { date: '2026-02-30' } }, expect: { tools: ['getStock'], mustSay: ['日期|没有这一天|不存在|截至|今天|当前|目前'] } }
];
