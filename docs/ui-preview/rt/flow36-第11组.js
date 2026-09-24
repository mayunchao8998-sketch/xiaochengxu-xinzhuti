// 第 11 组 · 一键导入（pages/import）三张落地卡（2026-09-19 撤自动跳之后的样子）
//   cd docs/ui-preview/rt && node render2.js ../20260920-第11组-导入落地卡.html ./flow36-第11组.js
// 怎么打开的：`import` 是二级页（从「出入库 → 一键导入」navigateTo 进来），**有返回箭头、没有页签条**。
// 这三张卡是「传错了类型」时的落地态：不再 700ms 自动甩人走，留在原地给一张卡 + 一个明确的下一步。
const base = { gx: 0, gy: 0, fileName: '', step: 'pick', busy: false, error: '', kind: '',
  rows: [], stat: null, aiKindTip: '', cfShow: false, cfFields: [], cfFile: '',
  seOpen: false, seWrite: false, seFile: '', seName: '' };
const pg = (o) => ({ nav: '一键导入', back: true, scroll: 0, data: Object.assign({}, base, o) });

module.exports = {
  title: '第 11 组 · 一键导入三张落地卡',
  intro: '<div class="x-intro"><h1>第 11 组：一键导入 —— <b>传错类型时的三张落地卡</b></h1>'
    + '<p><b>怎么打开的</b>：`import` 是<b>二级页</b>（出入库 → 一键导入），返回箭头在、页签条不在。</p>'
    + '<p>2026-09-19 撤掉了「识别出来 700ms 后自动把人甩走」（用户原话：<b>「给人一种莫名奇妙就弹出一个页面的感觉」</b>）。'
    + '改成<b>留在原地</b>，卡上说清认出来是什么 + 一个他自己点的下一步。</p>'
    + '<p>验三件：① 三张卡<b>一句话说清这是什么、为什么不在这儿导</b>；'
    + '② <b>按钮上的 <code>›</code> 只能出现在真跳走的那张卡上</b>（总则第 4 条）；'
    + '③ 认不出类型时<b>给得出出路</b>，不是停在那儿。</p></div>',
  rows: [['库管 / 物采', '传成结算单 / 收发存 / 提货计划 / 认不出来', 'keeper',
    [['import', '① 这是一张钢厂结算单（文案和箭头已改）'],
     ['import#se', '①之二 点「现在对结算」：弹层就在这一页上'],
     ['import#sfc', '② 这是一张收发存报表'],
     ['import#plan', '③ 这是一张提货计划'],
     ['import#err', '④ 认不出来：给了出路']]]],
  keeper: {
    todo: 4,
    import:        pg({ kind: 'settlement', fileName: '建龙结算单_0917.xlsx' }),
    // 点「现在对结算」→ goSettle() 不跳页，就地把 settle-sheet 开在这一页上（import/index.js:592-598）
    'import#se':   Object.assign(pg({ kind: 'settlement', fileName: '建龙结算单_0917.xlsx',
                     seOpen: true, seWrite: true, seFile: 'cloud://x', seName: '建龙结算单_0917.xlsx' }),
                   { tabHide: true, comp: { 'settle-sheet': { canWrite: true, inline: false,
                     fileName: '建龙结算单_0917.xlsx',
                     stat: { matched: 11, diff: 1, missing: 1, extra: 1, redPaired: 0, redAlone: 0 },
                     diffGroups: [{ key: 'd1', truck: '晋M·A3721', date: '09-17', project: '闻喜承岳库',
                       rows: [{ sshort: 'Φ12', qty: '30.260', ourQty: '30.100', diffText: '+0.160 吨' }] }],
                     missGroups: [], extraList: [], okGroups: [], showOk: false } } }),
    'import#sfc':  pg({ kind: 'sfc', fileName: '收发存报表_202609.xlsx' }),
    'import#plan': pg({ kind: 'plan', fileName: '台头化工提货计划.xlsx' }),
    'import#err':  pg({ error: '这份表认不出是什么，换一份或拍清楚一点',
                        aiKindTip: '常见原因：表头被合并单元格盖住、或者是扫描件。可以把表头那几行单独拍一张。' }),
  },
};
