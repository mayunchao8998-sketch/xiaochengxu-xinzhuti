// d2201 · N17：经营报告 AI 建议置顶——卡的组装（真实数据、没数据不出）、收起默认态、展开收起、.lite、权限、旧块搬走
const run = require('./_a7lib');
const load = t => { const m = { exports: {} }; new Function('module', 'exports', t)(m, m.exports); return m.exports; };
run('d2201 N17 AI 建议置顶', (rd, ok) => {
  const x = rd('pages/report/index.wxml'), j = rd('pages/report/index.js'), w = rd('pages/report/index.wxss'), AC = load(rd('pages/report/aicards.js'));
  const calc = { costFen: 12160000, dayFen: 5625, accFen: 129375, markFen: 91000, perFen: 97280, diffFen: -6280, tons: '125', idleDays: 23, slowDays: 20, stockFen: 14010000, stockPct: 87 };
  const full = {
    ai: { line: '本周毛利走高', full: '本周毛利走高。', can: true, stale: false },
    sl: { cells: [], hit: { spec: 'P20', title: 'P20 已 23 天没出过一吨', cells: [{ label: '没出货', v: '23 天' }, { label: '在库', v: '125 吨' }], src: '出库单 最近一笔 10-08', btn: '看测算', calc: calc } },
    rk: { asOf: '10-12', nRows: 1, rows: [{ k: 'a', rank: 1, spec: 'H20', tons: '30', band: '60 天', floatYuan: '-4,100' }], nItems: 1, items: [{ k: 'x', title: '这批货压着', sub: 's', how: 'h', source: 'src', cells: [{ k: '现在卖', v: '1', c: '' }] }],
      sp: { title: '价差', cells: [], strip: [{ id: 'g12', title: '价差在收窄', cells: [{ l: '差', n: '3', cls: '' }], label: '价格库', act: '看测算' }] } },
    rt: { secs: [{ id: 'g22', title: '压价排行', alert: { title: '有客户压价', cells: [{ k: '差', v: '9', hot: true }], source: '成交', action: '去看' } }, { id: 'g27', title: '毛利率', alert: null }] }
  };
  const c = AC.build(full);
  ok(c.map(a => a.kind).join(',') === 'slow,spread,ai,loss,item,alert', '1 五类按顺序出卡：滞销、价差、研判、亏损、盈亏注意点、周报提醒（实得 ' + c.map(a => a.kind).join(',') + '）');
  ok(c[0].act === 'calc' && c[0].calc && c[0].cells[0].n === '125', '2 滞销卡「看测算」走半屏，带 calc');
  ok(c[3].title === 'H20' && c[3].cells.length === 3, '3 亏损卡取亏损风险规格第一行，三数格');
  ok(AC.build({}).length === 0, '4 一类数据都没有不出任何卡');
  const nb = AC.build({ ai: { line: '数据不全，暂不研判', can: false } });
  ok(nb.length === 1 && nb[0].kind === 'ai' && nb[0].title === '数据不全，暂不研判' && !nb[0].act && !nb[0].label, '5 研判不可用：研判卡照出，卡内是「数据不全，暂不研判」，没有按钮');
  ok(AC.build({ ai: { line: '', can: false } }).length === 0, '5b 没有研判句子才不出卡');
  ok(AC.build({ rk: { rows: [], nRows: 0, items: [], nItems: 0, sp: null } }).length === 0, '6 亏损风险、盈亏注意点空了不出卡');
  ok(AC.build({ sl: { cells: [], hit: null } }).length === 0, '7 滞销没命中门槛不出卡');
  ok(AC.build({ sl: { cells: [], hit: { title: 't', cells: [], src: '', btn: '看测算', calc: null } } })[0].act === 'prio', '8 滞销没有 calc 时按钮回落去优先级页');
  const cc = AC.calcCells(calc);
  ok(cc.cells[0].v === '12.160 万' && cc.cells[1].v === '56 元' && cc.cells[2].v === '1,294 元', '9 半屏上排：占库存资金 / 每天占用 / 累计约（实得 ' + cc.cells.map(a => a.v).join(' | ') + '）');
  ok(cc.cells2[0].v === '910.00' && cc.cells2[1].v === '972.80' && cc.cells2[2].v === '-62.80' && cc.cells2[2].c === 'dn', '10 半屏下排（问085 乙改钉：元两位小数加千分位）：挂牌价 / 在库成本 / 挂牌高于成本（实得 ' + cc.cells2.map(a => a.v).join(' | ') + '）');
  ok(AC.calcCells({ costFen: null, dayFen: 1, accFen: 1, markFen: null, perFen: null, diffFen: null, idleDays: 1, tons: '1' }).cells[0].v === '暂不可用', '11 取不到的数写暂不可用');
  // 2026-10-17 审核：962106ab N22 三段式把滞销卡的主数／圆环／细条换成 ≤3 数格（问题句已说天数，数格去掉重复的门槛）；9b～9g 按现行口径改
  const sc = c[0];
  ok(!sc.main && !sc.ring && !sc.stockBar, '9b N22 滞销卡不再出主数、圆环、细条');
  ok(sc.cells.map(a => a.l + '=' + a.n).join('|') === '在库（吨）=125|占库存资金（万元）=12.160|每天占用（元）=56.25', '9c 滞销卡三数格：在库／占库存资金／每天占用（实得 ' + sc.cells.map(a => a.l + '=' + a.n).join('|') + '）');
  const noDay = JSON.parse(JSON.stringify(full)); noDay.sl.hit.calc.dayFen = null;
  ok(AC.build(noDay)[0].cells.map(a => a.l).join('|') === '在库（吨）|占库存资金（万元）', '9d 每天占用取不到就不出那一格，不编');
  const noCost = JSON.parse(JSON.stringify(full)); noCost.sl.hit.calc.costFen = null;
  ok(AC.build(noCost)[0].cells.map(a => a.l + '=' + a.n).join('|') === '没出货=23 天|在库=125 吨', '9e 占库存资金取不到：退回原有数格，不编（实得 ' + AC.build(noCost)[0].cells.map(a => a.l + '=' + a.n).join('|') + '）');
  const thr = JSON.parse(JSON.stringify(noCost)); thr.sl.hit.cells.push({ label: '门槛', v: '20 天' });
  ok(AC.build(thr)[0].cells.every(a => !/门槛/.test(a.l)), '9f 退回原有数格时也去掉门槛格');
  ok(sc.opts && sc.opts.map(o => o.t).join('|') === '看卖还是压|看这个规格的出库', '9g 下一步胶囊：看卖还是压、看这个规格的出库');
  // 结构
  ok(/class="aiwrap \{\{cardsOpen \? 'open' : ''\}\} \{\{lite \? 'lite' : ''\}\}" wx:if="\{\{aiCards\.length\}\}"/.test(x), '12 AI 建议区并在「该定的三件事」里，有卡才渲染');
  // 2026-10-17 审核：055d495a N22 卡栈挪到期间栏印记（标签行）之下、结论卡之上；9468ee99 收起态露出各层标签标题，去掉「1 / N　展开」药丸；ecf8b830 滞销块头加「上周」标；cardAct 按 act（含 force）分派
  ok(x.indexOf('<ai-entry') < x.indexOf('class="stamps" wx:if="{{v.stamps.verOdd') && x.indexOf('class="stamps" wx:if="{{v.stamps.verOdd') < x.indexOf('class="card con"') && x.indexOf('class="card con"') < x.indexOf('该定的三件事') && x.indexOf('该定的三件事') < x.indexOf('class="aiwrap') && x.indexOf('class="aiwrap') < x.indexOf('<block wx:if="{{v.specs}}">'), '13 位置（问094-8-08 问105）：ai-entry → 期间栏印记 → 结论卡 → 该定的三件事内的 AI 建议 → 按规格');
  ok(/wx:if="\{\{cardsOpen \|\| index === 0\}\}"/.test(x), '14 收起只渲染第一张，展开渲染全部');
  ok(/wx:if="\{\{!cardsOpen && aiCards\.length > 2\}\}"/.test(x) && /wx:if="\{\{!cardsOpen && aiCards\.length > 1\}\}"/.test(x), '15 收起叠三层（条数不够不凑层）');
  // 2026-10-27 问150／问094-6 两审存疑：[^>]* 收严为精确 aria-role="button"
  ok(/class="aplw" wx:if="\{\{!cardsOpen && aiCards\.length > 1\}\}" bindtap="cardsToggle" aria-role="button"><text class="apl">1\/\{\{aiCards\.length\}\} 展开 ⌄<\/text>/.test(x) && /wx:if="\{\{cardsOpen && aiCards\.length > 1\}\}" bindtap="cardsToggle" aria-role="button">收起 ⌃</.test(x) && /<text class="stb">\{\{aiCards\[1\]\.tag\}\}<\/text>\{\{aiCards\[1\]\.title\}\}/.test(x), '16 收起态叠层露出标签与标题（点开），折叠态右侧药丸「1/N 展开 ⌄」（问085 乙，照 N17-v3 定稿改钉），展开后才有「收起 ⌃」');
  ok(/bindtap="\{\{cardsOpen \? '' : 'cardsToggle'\}\}"/.test(x) && /catchtap="cardAct"/.test(x), '17 点叠放区展开；卡上按钮不冒泡');
  ok(/cardsOpen: false/.test(j) && (j.match(/cardsOpen: false/g) || []).length >= 2, '18 data 与 load() 都把展开置为 false（每次进页收起、不跨页记忆）');
  ok(!/setStorage|getStorage/.test(j.slice(j.indexOf('cardsToggle'), j.indexOf('cardsToggle') + 400)), '19 展开状态不写本地存储');
  ok(/style="animation-delay:\{\{index \* 0\.03\}\}s"/.test(x) && /\.aic\.nx\{\s*animation:aiIn \.35s/.test(w), '20 钱包式滑开 0.35 秒，依次间隔 0.03 秒');
  ok(/\.aiwrap\.lite \.aic[^{]*\{[^}]*animation:none/.test(w) && /@media \(prefers-reduced-motion: reduce\)\{ \.aic\.nx\{ animation:none; \} \}/.test(w), '21 .lite 与减弱动态效果直接切换，不做动画');
  ok(/\.aiwrap\.lite \.aic[^{]*\{[^}]*background:#FAF8F4;[^}]*backdrop-filter:none[^}]*border:1rpx solid var\(--sand-6\)/.test(w) && /\.aiwrap\.lite \.stk\{[^}]*backdrop-filter:none/.test(w), '22 .lite：实色细线，无模糊');
  ok(!/\.aic[^{]*\{[^}]*border:[^;}]*(rgb\((2[0-9]{2}),|#[a-f0-9]{6})/i.test(w.slice(w.indexOf('N17 AI 建议置顶'), w.indexOf('.lite') > 0 ? w.length : w.length).split('.aiwrap.lite')[0]), '23 非 .lite 卡不加彩框（边线只用白玻璃色）');
  // 旧块搬走
  ok(!/AI 研判 · /.test(x) && !/class="lr ai /.test(x), '24 结论卡不再有研判行');
  ok(!/<remind-strip/.test(x), '25 G05 的提醒条移走');
  ok(!/class="slh"/.test(x) && /<view class="bh"><text>滞销规格<\/text>(<text class="ch gy"[^>]*>上周<\/text>)?<\/view>/.test(x), '26 滞销规格只留标题和数格，琥珀卡移走');
  ok(!/<text>盈亏注意点<\/text>/.test(x) && !/rk\.items/.test(x), '27 盈亏注意点整块（含标题）移走，空了也不留标题');
  ok(!/wx:if="\{\{item\.alert\}\}"/.test(x) && /<block wx:for="\{\{rt\.secs\}\}"/.test(x), '28 G22～G29 提醒移走，节内数格数据行留');
  // 2026-11-05 问583：ai-entry 原钉 for="boss" 与问353「运维全部功能全部单位全部角色」冲突；问563（605af3e6c，台账 1074 行）照问353 加 admin。改钉恰好 for="boss,admin"（多一岗少一岗都红），其余留原位判据不动
  ok(!/data-k="rksec"/.test(x) /* 问565-569：亏损风险标题「出处 ›」按用户令去掉 */ && /bindtap="rkToggle"/.test(x) && /bindtap="rkPlanSheet" aria-role="button">去提计划/.test(x) && /bindtap="rkAskSheet" aria-role="button">问 AI/.test(x) && /show="\{\{rkShow\}\}"/.test(x) && /class="alert" wx:if="\{\{!v\.pe\}\}" wx:for="\{\{v\.alerts\}\}"/.test(x) && /wx:if="\{\{lossN\}\}"/.test(x) && x.indexOf('noMoney') < 0 && /<ai-entry for="boss,admin" \/>/.test(x), '29 留原位的：ai-entry、数据告警条、待确认亏损单、亏损风险规格列表（问094-6-18 改半屏：点开半屏、去提计划、问 AI）');
  ok(/<view class="stamps" id="rksec">/.test(x) && /selector: '#rksec'/.test(j), '30 亏损卡「看规格」滚到亏损风险规格列表');
  // 半屏
  ok(/<sheet neutral="\{\{true\}\}" lite="\{\{lite\}\}" show="\{\{calcShow\}\}"[^>]*has-foot="\{\{true\}\}"[^>]*bind:close="calcClose"/.test(x) && /bindtap="calcGo"[^>]*>去优先级页</.test(x), '31 「看测算」半屏：玻璃半屏壳（带右上 ✕、背后遮罩模糊），底部「去优先级页」');
  ok(/calcGo\(\) \{ this\.setData\(\{ calcShow: false \}\); this\.slowGo\(\); \}/.test(j) && /if \(act === 'calc'\) \{ const v = AC\.calcCells/.test(j), '32 点看测算只开半屏不跳页；底部钮才跳优先级页');
  // 权限
  ok(/riskLoad\(seq\) \{\s*if \(!this\.data\.full\) return;/.test(j) && /slowLoad\(seq\) \{\s*if \(!this\.data\.full\) return;/.test(j) && /rtLoad\(seq\) \{\s*if \(!this\.data\.full\) return;/.test(j), '33 滞销／价差／亏损／盈亏／周报提醒的取数只有公司领导与运维（full），别的岗位这些卡自然没有');
  ok(/if \(r !== 'boss' && r !== 'admin'\)/.test(j), '34 经营报告页本身仍只给领导与运维');
  ok(/AI\.askFull\('qRemind'/.test(j) && /AI\.askFull\('qLossRisk'/.test(j) && /AI\.askFull\('qRemindTrend'/.test(j), '35 数据源未换（沿用现有云函数动作）');
}, [
  { name: '展开不写 open 类', fn: (f, t) => f === 'pages/report/index.wxml' ? t.replace("{{cardsOpen ? 'open' : ''}}", '') : t },
  { name: '收起也渲染全部', fn: (f, t) => f === 'pages/report/index.wxml' ? t.replace('wx:if="{{cardsOpen || index === 0}}"', '') : t },
  { name: '不重置展开', fn: (f, t) => f === 'pages/report/index.js' ? t.split('cardsOpen: false').join('cardsOpen: true') : t },
  { name: '动画间隔改掉', fn: (f, t) => f === 'pages/report/index.wxml' ? t.replace('index * 0.03', 'index * 0.3') : t },
  { name: '.lite 仍播动画', fn: (f, t) => f === 'pages/report/index.wxss' ? t.replace('border:1rpx solid var(--sand-6);box-shadow:none;animation:none;}', 'border:1rpx solid var(--sand-6);box-shadow:none;}') : t },
  { name: '研判行放回结论卡', fn: (f, t) => f === 'pages/report/index.wxml' ? t.replace('<view class="card list" wx:if="{{!v.pe}}">\n      <view class="lr" hover-class="press" data-k="ledger" bindtap="dtOpen"><text class="lk">扣资金', '<view class="card list" wx:if="{{!v.pe}}">\n      <view class="lr ai"><text class="ail">AI 研判 · </text></view>\n      <view class="lr" hover-class="press" data-k="ledger" bindtap="dtOpen"><text class="lk">扣资金') : t },
  { name: '琥珀卡放回', fn: (f, t) => f === 'pages/report/index.wxml' ? t.replace(`<view class="bh"><text>滞销规格</text><text class="ch gy" wx:if="{{kind === 'week' || kind === 'month'}}">上周</text></view>`, `<view class="bh"><text>滞销规格</text><text class="ch gy" wx:if="{{kind === 'week' || kind === 'month'}}">上周</text></view><view class="slh"></view>`) : t },
  { name: '空标题放回', fn: (f, t) => f === 'pages/report/index.wxml' ? t.replace('<!-- 2026-10-16 G22', '<view class="bh"><text>盈亏注意点</text></view><!-- 2026-10-16 G22') : t },
  { name: '周报提醒放回节里', fn: (f, t) => f === 'pages/report/index.wxml' ? t.replace('<!-- 2026-10-16 G22', '<view wx:if="{{item.alert}}"></view><!-- 2026-10-16 G22') : t },
  { name: '不认 full', fn: (f, t) => f === 'pages/report/index.js' ? t.replace(/slowLoad\(seq\) \{\s*if \(!this\.data\.full\) return;/, 'slowLoad(seq) {') : t },
  { name: '研判不可用不出卡', fn: (f, t) => f === 'pages/report/aicards.js' ? t.replace('if (ai && ai.line) {', 'if (ai && ai.can && ai.line) {') : t },
  { name: '不换三段式数格', fn: (f, t) => f === 'pages/report/aicards.js' ? t.replace("if (k && num(k.costFen)) {", "if (false) {") : t },
  { name: '每天占用缺也出', fn: (f, t) => f === 'pages/report/aicards.js' ? t.replace('if (num(k.dayFen)) card.cells.push', 'card.cells.push') : t },
  { name: '门槛格不去', fn: (f, t) => f === 'pages/report/aicards.js' ? t.replace("filter(c => !/门槛/.test(String(c.label)))", "filter(c => c)") : t },
  { name: '金额回一位小数', fn: (f, t) => f === 'pages/report/aicards.js' ? t.replace("(fen / 1000000).toFixed(3)", "(Math.round(fen / 100000) / 10).toFixed(3)") : t },
  { name: '收起态叠层不露标签', fn: (f, t) => f === 'pages/report/index.wxml' ? t.replace('<text class="stb">{{aiCards[1].tag}}</text>', '') : t },
  { name: '半屏改成跳页', fn: (f, t) => f === 'pages/report/index.js' ? t.replace("if (act === 'calc') {", "if (act === 'calc') { this.slowGo(); return;") : t },
  { name: '收起药丸去掉', fn: (f, t) => f === 'pages/report/index.wxml' ? t.replace('aria-role="button">收起 ⌃</view>', 'aria-role="button"></view>') : t }
]);
