// 问001 K03-3/4/5 选中项去黄（aitrade/remind（J05 自设置页迁来）、list、remindcfg）；K08-3 因 pages/stock 属看板首屏冻结，未改。
const K = require('./_kcheck.js'); const { ruleSpec } = K;
const specs = [
  ruleSpec('pages/aitrade/remind.wxss', '.chip.on', ['background:var(--kbs)', 'box-shadow:var(--ksht)', 'color:var(--cel-ink)'], 'K03-3 规格选中档（问1046／1061：青底字改深灰令牌）'),
  ruleSpec('pages/aitrade/remind.wxss', '.lite .chip.on', ['background:var(--kbs)'], 'K03-3 .lite'),
  ruleSpec('pages/list/index.wxss', '.fchip.on', ['background:var(--kbs)', 'box-shadow:var(--ksht)'], 'K03-4 筛选胶囊选中档'),
  ruleSpec('pages/list/index.wxss', '.lite .fchip.on', ['background:var(--kbs)'], 'K03-4 .lite'),
  ruleSpec('pages/remindcfg/index.wxss', '.row.sel', ['background:var(--kbs)', 'box-shadow:var(--ksht)'], 'K03-5 选中行选中档'),
  ruleSpec('pages/remindcfg/index.wxss', '.lite .row.sel', ['background:var(--kbs)'], 'K03-5 .lite'),
];
K.main('d2583', specs, ok => {
  // 加严：选中档青底字不得再回 --kink（问1046／问1061-02 改 var(--cel-ink)）
  ok(K.hit(K.read('pages/aitrade/remind.wxss'), '.chip.on', ['background:var(--kbs)']).every(r => !r.body.includes('--kink')), 'K03-3 规格选中档不得再用 var(--kink)');
});
