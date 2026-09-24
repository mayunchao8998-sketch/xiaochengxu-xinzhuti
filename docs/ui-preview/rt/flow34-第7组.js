// 第 7 组 · 库存页「对清单批量查」弹层（pages/inventory，2026-09-20 由整页 pages/lookup 收成弹层）
//   cd docs/ui-preview/rt && node render2.js ../20260920-第7组-对清单批量查.html ./flow34-第7组.js
// 怎么打开的：库存页是从看板 navigateTo 进来的**二级页**（有返回箭头、没有页签条），
//   入口是搜索行右边那颗「对清单批量查」→ openLookup() → 本页弹层，**不再跳 pages/lookup 整页**。
const base = { gx: 0, gy: 0, loading: false, error: '', filtered: false, kw: '',
  total: { weight: '1,302.640', amount: '4,918,260.00', noPrice: 0, estBatch: 2 }, kinds: 11,
  list: [], rows: [], groups: [], batchOpen: false, batchTitle: '', salePrice: '',
  // 额度卡：不给这些，卡上就只剩「万元」两个字，图上看着像"额度没加载出来"——
  // 那是 mock 没喂，不是页面的毛病。喂真实形状的数，别让图自己制造缺陷。
  cap: { leftWan: '214.0', leftNeg: false, pctText: '61%', barPct: 61, over: false, warn: false,
         limitWan: '550.0', usedWan: '336.0', stock: '4,918,260.00', hasDirect: false, direct: '',
         state: '额度充足' },
  houses: [{ name: '闻喜承岳库', weight: '1,302.640', amount: '4,918,260.00', open: false, specs: [] }],
  lkOpen: true, lkDone: false, lkBusy: false, lkError: '', lkAiTip: '',
  lkFileName: '', lkTotal: 0, lkHit: 0, lkRows: [] };

const ROWS_OK = [
  { label: 'Φ12×9',  has: true,  stock: '96.300', hasOther: false, others: [] },
  { label: 'Φ14×12', has: true,  stock: '38.420', hasOther: false, others: [] },
  { label: 'Φ16×12', has: true,  stock: '27.300', hasOther: false, others: [] },
];
const ROWS_MIX = [
  { label: 'Φ12×9',  has: true,  stock: '96.300', hasOther: false, others: [] },
  { label: 'Φ14×12', has: true,  stock: '38.420', hasOther: false, others: [] },
  { label: 'Φ18×12', has: false, stock: '', hasOther: true,
    others: [{ spec: 'Φ18×9', weight: '22.140' }, { spec: 'Φ18×6', weight: '8.600' }] },
  { label: 'Φ22×12', has: false, stock: '', hasOther: false, others: [] },
  { label: 'Φ25×12', has: true,  stock: '33.400', hasOther: false, others: [] },
];
const pg = (o) => ({ nav: '库存', back: true, scroll: 0, data: Object.assign({}, base, o) });

module.exports = {
  title: '第 7 组 · 对清单批量查弹层',
  intro: '<div class="x-intro"><h1>第 7 组：库存页「对清单批量查」—— <b>整页收成弹层</b></h1>'
    + '<p><b>这一页是怎么打开的</b>：库存页本身是从看板 <code>navigateTo</code> 进来的<b>二级页</b>'
    + '（<b>左上角有返回箭头、底下没有页签条</b>）；弹层是页内的，<b>不再跳 <code>pages/lookup</code> 整页</b>'
    + '（整页保留备回退）。入口本来就没有 <code>›</code>，不用删。</p>'
    + '<p>验四件：① 粘贴前<b>两个来源说得清</b>（Excel / 图片）；② 查完<b>一眼看出几项有货</b>；'
    + '③ <b>没货的要说清「同直径其他定尺还有什么」</b>——这是他改单的依据，不是装饰；'
    + '④ <b>没认出规格 / 解析失败要有出路</b>，不能停在那儿。</p></div>',
  rows: [['库管', '粘贴前 / 查完全有货 / 有对不上的 / 没认出来', 'keeper',
    [['inventory', '① 粘贴前：两个来源'],
     ['inventory#ok', '② 查完：3 项全有货'],
     ['inventory#mix', '③ 有对不上的：无货 + 同直径其他定尺'],
     ['inventory#err', '④ 没认出规格：给了出路']]]],
  keeper: {
    todo: 4,
    inventory:        pg({}),
    'inventory#ok':   pg({ lkDone: true, lkFileName: '台头化工要货清单.xlsx', lkTotal: 3, lkHit: 3, lkRows: ROWS_OK }),
    'inventory#mix':  pg({ lkDone: true, lkFileName: '台头化工要货清单.xlsx', lkTotal: 5, lkHit: 3, lkRows: ROWS_MIX }),
    'inventory#err':  pg({ lkError: '清单里没认出规格，换一份或拍清楚一点',
                           lkAiTip: '常见原因：截图太糊、规格写成「12 螺纹」这类口语写法。可以把那一列单独拍一张。' }),
  },
};
