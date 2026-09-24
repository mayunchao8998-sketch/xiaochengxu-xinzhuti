// 第 8 组 · 归档页（binder）+ 收发存报表弹层（2026-09-19 把整页 pages/sfc 并进来）
//   cd docs/ui-preview/rt && node render2.js ../20260920-第8组-归档与收发存.html ./flow35-第8组.js
// 怎么打开的：归档页是从「我的 → 装订清单」navigateTo 进来的**二级页**（有返回箭头、无页签条）；
//   收发存是页底那张卡点开的**本页弹层**，入口那个 `›` 已删（不跳走了，留着是骗人）。
const OUT  = { n: 38, ok: 38, missStamp: 0, missPhoto: 0, miss: 0, marked: false, hasNew: false, markedCount: 0, markedBy: '' };
const PICK = { n: 36, ok: 36, miss: 0, marked: false, hasNew: false, markedCount: 0, markedBy: '' };
const OUT2 = { n: 41, ok: 35, missStamp: 4, missPhoto: 2, miss: 6, marked: false, hasNew: false, markedCount: 0, markedBy: '' };
const PICK2= { n: 39, ok: 33, miss: 6, marked: false, hasNew: false, markedCount: 0, markedBy: '' };
const OUT3 = { n: 38, ok: 38, missStamp: 0, missPhoto: 0, miss: 0, marked: true, hasNew: false, markedCount: 38, markedBy: '马超 09-19' };

const base = { gx: 0, gy: 0, canUse: true, canMark: true, helpOpen: false,
  ym: '2026-09', ymText: '2026 年 9 月', thisMonth: '2026-09', quick: 'this',
  busy: '', marking: '', loading: false, err: '', stat: { out: OUT, pickup: PICK },
  sfcOpen: false, sfcBusy: false, sfcStart: '2026-09-01', sfcEnd: '2026-09-20', calcOpen: false };
const pg = (o, sheetScroll) => ({ nav: '装订清单', back: true, scroll: 0,
  data: Object.assign({}, base, o), sheetScroll: sheetScroll || 0 });

module.exports = {
  title: '第 8 组 · 归档页 + 收发存报表弹层',
  intro: '<div class="x-intro"><h1>第 8 组：归档（装订清单）+ <b>收发存报表收成本页弹层</b></h1>'
    + '<p><b>怎么打开的</b>：归档页是「我的 → 装订清单」<code>navigateTo</code> 进来的<b>二级页</b>'
    + '（左上角有返回箭头、底下没有页签条）；收发存是页底那张卡点开的<b>本页弹层</b>，'
    + '<b>入口那个 <code>›</code> 已删</b>——不跳走了还留箭头是骗人。</p>'
    + '<p>验四件：① <b>纸质拟物还在不在</b>（归档类允许：印章、票据边——skill §1）；'
    + '② 月份选完，<b>弹层的起止日期跟不跟着那个月走</b>；③ <b>生成中按钮不亮</b>；'
    + '④ <b>「报表怎么算」那 6 条一个字没删</b>，只是收起来了。</p></div>',
  rows: [['库管', '归档页本体 / 弹层选月份 / 生成中 / 算法展开', 'keeper',
    [['binder', '① 归档页：都齐了（印章「已齐」）'],
     ['binder#miss', '②之二 缺件：印章不出，红数字'],
     ['binder#marked', '②之三 已装订：印章「已装订」'],
     ['binder#sfc', '② 弹层：起止跟着 9 月'],
     ['binder#busy', '③ 生成中：按钮不亮'],
     ['binder#calc', '④「报表怎么算」展开：6 条都在']]]],
  keeper: {
    todo: 4,
    binder:          pg({}),
    'binder#miss':   pg({ stat: { out: OUT2, pickup: PICK2 } }),
    'binder#marked': pg({ stat: { out: OUT3, pickup: PICK } }),
    'binder#sfc':    pg({ sfcOpen: true }),
    'binder#busy':   pg({ sfcOpen: true, sfcBusy: true }),
    'binder#calc':   pg({ sfcOpen: true, calcOpen: true }, 260),
  },
};
