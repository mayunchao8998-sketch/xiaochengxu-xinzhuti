// 问001 K05-5/6/20/22 进绿主按钮改主档青瓷（pg-plan、pg-settle、plan、aitrade/settings）。
const K = require('./_kcheck.js'); const { ruleSpec } = K;
const P = ['background:var(--kbp)', 'box-shadow:var(--kshp)', 'color:var(--cel-ink)'];  // 问1046／1061-02：青底字改深灰令牌
// 11-01 问419（定稿 问419.png，取代问351 的黑色实心）：提计划 单车／看这一单／确认提交 主钮改青瓷染色玻璃，尺度不降（底、影、字色逐项必含，撤修反证必须转红）；黑色实心由 d5470 全面禁
const DK = ['background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0) 55%),linear-gradient(160deg,rgba(176,214,203,.7),rgba(214,230,224,.85))', 'box-shadow:var(--sh-glass),var(--sh-float)', 'color:var(--cel-ink)'];
const specs = [
  ruleSpec('pages/add-tool/pg-plan/index.wxss', '.pbtn.main', DK, 'K05-5 单车 主档（问419 青瓷玻璃）'),
  ruleSpec('pages/add-tool/pg-plan/index.wxss', '.pldb.main', DK, 'K05-5 看这一单 主档（问419 青瓷玻璃）'),
  // 11-02 清红二项2（问419 横扫）：回填主钮同 plan 改青瓷染色玻璃，P→DK（底、影、字色逐项必含），另加 .lite 青瓷实底与「三处 .apply 规则都不再含黑」
  ruleSpec('pages/add-tool/pg-settle/index.wxss', '.apply', DK, 'K05-6 回填 主档（问419 青瓷玻璃）'),
  ruleSpec('pages/add-tool/pg-settle/index.wxss', '.v2 .apply', DK, 'K05-6 .v2 .apply 主档（问419 青瓷玻璃）'),
  ruleSpec('pages/add-tool/pg-settle/index.wxss', '.lite .apply', ['background:#D6E6E0', 'color:var(--cel-ink)'], 'K05-6 .lite 降级青瓷实底（问419，非黑）'),
  ruleSpec('pages/add-tool/pg-settle/index.wxss', '.lite .v2 .apply', ['background:#D6E6E0', 'color:var(--cel-ink)'], 'K05-6 .lite .v2 降级青瓷实底（问419，非黑）'),
  ruleSpec('pages/plan/index.wxss', '.pbtn.main', DK, 'K05-20 单车 主档（问419 青瓷玻璃）'),
  ruleSpec('pages/plan/index.wxss', '.sbtn', DK, 'K05-20 确认提交 主档（问419 青瓷玻璃）'),
  ruleSpec('pages/plan/index.wxss', '.lite .sbtn', ['background:#D6E6E0'], 'K05-20 .lite 降级青瓷实底（问419，非黑）'),
  ruleSpec('pages/aitrade/remind.wxss', '.bigbtn.go2', P, 'K05-22 保存 主档'),
];
const BLK = /#3A3935|#21201C|background:var\(--sand-12\)|color:var\(--ondark\)/;
const settleBlack = s => K.rules(s).filter(r => r.sels.some(x => /(^|[ .])apply(\b|$)/.test(x) && /\.apply/.test(x)) && BLK.test(r.body));
K.main('d2585', specs, ok => {
  const s = K.read('pages/add-tool/pg-settle/index.wxss');
  ok(settleBlack(s).length === 0, 'pg-settle 所有 .apply 规则不含黑底／白字（#3A3935、#21201C、--sand-12 底、--ondark 字）');
  ok(settleBlack(s + '\n.v2 .apply{ background:linear-gradient(180deg,#3A3935,#21201C); }').length > 0, '反证：注回黑色渐变 → 报红');
  ok(settleBlack(s + '\n.apply{ background:var(--sand-12); }').length > 0, '反证：注回 --sand-12 实底 → 报红');
  ok(K.hit(K.read('pages/aitrade/remind.wxss'), '.bigbtn.go2', ['background:var(--kbp)']).every(r => !r.body.includes('--kink')), 'K05-22 保存 主档不得再用 var(--kink)');
});
