// 问001 K03-1 当前步、K03-2 候选项、K04-1 去办主按钮、K04-10 今天先办卡「去办」、K06-2 日期段、K08-1 库存卡、问002（pages/aiask）。
const K = require('./_kcheck.js'); const { ruleSpec, textSpec } = K;
const F = 'pages/aiask/index.wxss';
const specs = [
  ruleSpec(F, '.page.v8 .tst.st-stuck', ['background:var(--kbs)', 'box-shadow:var(--ksht)', 'ksheen .6s'], 'K03-1 当前步去黄框黄底，选中档玻璃'),
  ruleSpec(F, '.page.v8 .st-stuck .tsd', ['border-color:var(--kink)'], 'K03-1 步骤圈改墨青'),
  // 问168（10-29 开工）候选项换成 .cand2 青瓷胶囊：选中档＝青瓷光环（不是黄框）；lite 降级无黄 outline
  ruleSpec(F, '.cand2.on', ['0 0 0 3rpx rgba(62,148,132,.6)'], 'K03-2(问168) 候选项 .cand2 选中档青瓷光环（去黄框）'),
  ruleSpec(F, '.cand2', ['rgba(62,148,132,.26)', 'min-height:88rpx', 'backdrop-filter:blur(16px)'], 'K03-2(问168) 候选项 .cand2 青瓷染色玻璃、热区 88rpx'),
  ruleSpec(F, '.page.v8.lite .cand2', ['box-shadow:none', 'border:0.5px solid #D9D5CC'], 'K03-2(问168) .lite 降级 .cand2 无黄色 outline'),
  { msg: 'K03-2(问168) .cand2 各规则不写 outline', f: F, test: s => !K.rules(s).some(r => r.sels.some(x => /\.cand2/.test(x)) && /outline\s*:\s*[^;]*[1-9]/.test(r.body)), mut: s => s + '\n.cand2.on{ outline:4rpx solid #E6B800; }' },
  ruleSpec(F, '.page.v8 .tbtn', ['background:var(--kbp)', 'box-shadow:var(--kshp)', 'color:var(--kink)'], 'K04-1 去办主按钮主档'),
  // 问164（原则 4「一件事一个动作，整行可点，不另放『去办』胶囊」）：今天先办卡的满宽「去办」胶囊 .bt2 已删，改整行点开
  { msg: 'K04-10(问164) 今天先办不再有「去办」胶囊 .bt2（wxml 无、wxss 无规则）', f: 'pages/aiask/index.wxml', test: s => !/class="[^"]*\bbt2\b/.test(s) && !K.rules(K.read(F)).some(r => r.sels.some(x => /\.bt2\b/.test(x))), mut: s => s + '<view class="bt2"></view>' },
  textSpec('pages/aiask/index.wxml', /<view class="q tn-\{\{item\.v\.tone\}\}"[^>]*bindtap="deckRow"/, 'K04-10(问164) 今天先办整行可点 bindtap=deckRow'),
  ruleSpec(F, '.q', ['background:transparent', 'min-height:112rpx'], 'K04-10(问164) 今天先办行无底、行高 ≥112rpx'),
  ruleSpec(F, '.page.v8 .fcd .nmv.fp', ['white-space:nowrap'], 'K06-2 日期段单行不折'),
  ruleSpec(F, '.page.v8 .fcd .nmg .nmc:first-child', ['flex:1.9'], 'K06-2 首列加宽'),
  // 问1000 尾：依据 问439／440 去「我的数」，样式随功能删除；以下 4 条旧判据原文留作注释，新判据＝这些类在 aiask wxss 里不得存在（只许更严）
  // 旧判据原文：// 问164（二、我的数）叠卡 .stk/.sc 改分组列表：库存行不再有米黄卡面，.sc-sand 只剩色点变量 --dc，卡内数格 .scg 无底
  // 旧判据原文：{ msg: 'K08-1(问164) 库存行 .sc／.sc-sand 无卡面（无 background、box-shadow）', f: F, test: s => { const rs = K.rules(s).filter(r => r.sels.some(x => x === '.sc' || x === '.sc-sand')); return rs.length >= 2 && rs.every(r => !/background|box-shadow/.test(r.body)); }, mut: s => s + '\n.sc-sand{ background:#FBF3DC; }' },
  // 旧判据原文：// 2026-11-02 问469-8：sc-* 只留青瓷与中性灰两阶，.sc-sand 色点改青瓷 66,146,150；旧米黄 200,160,72 与其他阶的彩色不得回来
  // 旧判据原文：ruleSpec(F, '.sc-sand', ['--dc:66,146,150'], 'K08-1(问164) 库存行色点变量 .sc-sand 在位（问469 改青瓷）'),
  // 旧判据原文：{ msg: 'K08-1(问469) sc-* 色点只剩青瓷与中性灰两阶', f: F, test: s => { const rs = K.rules(s).filter(r => r.sels.some(x => /^\.sc-(sand|sage|lilac|sky|rose|cel)$/.test(x))); const ds = rs.map(r => (r.body.match(/--dc:\s*([\d,]+)/) || [])[1]); return rs.length >= 6 && ds.every(d => d === '66,146,150' || d === '95,99,104') && !/200,160,72/.test(s.replace(/\/\*[\s\S]*?\*\//g, '')); }, mut: s => s + '\n.sc-rose{ --dc:200,100,100; }' },
  // 旧判据原文：{ msg: 'K08-1(问164) 卡内数格 .scg 无底无框', f: F, test: s => { const rs = K.rules(s).filter(r => r.sels.includes('.scg')); return rs.length > 0 && rs.every(r => !/background|box-shadow|border/.test(r.body)); }, mut: s => s + '\n.scg{ background:rgba(255,255,255,.46); }' },
  // 问1000 尾 ④：「我的数」遗留类（.stk／.sc／.sc-*／.sch／.scd／.scm／.scg／.scc／.sck／.scv／.say*／.wgs／.wg*）不得再在 aiask wxss 里有任何选择器
  { msg: 'K08-1(问1000尾) 「我的数」死类 .stk／.sc／.sc-*／.sch／.scd／.scm／.scg／.scc／.sck／.scv 在 aiask wxss 里不得存在（取代旧 K08-1 四条）', f: F, test: s => !K.rules(s).some(r => r.sels.some(x => /\.(stk|sc|sc-(sand|sage|lilac|sky|rose|cel)|sch|scd|scm|scg|scc|sck|scv)(?![\w-])/.test(x))), mut: s => s + '\n.sc-sand{ --dc:66,146,150; }' },
  { msg: 'K08-1(问1000尾) 反证：加回 .scg 规则即红', f: F, test: s => !K.rules(s).some(r => r.sels.some(x => /\.scg(?![\w-])/.test(x))), mut: s => s + '\n.scg{ display:flex; }' },
  { msg: 'K08-1(问1000尾) 反证：加回 .page.v8 .mnv .stk 规则即红', f: F, test: s => !K.rules(s).some(r => r.sels.some(x => /\.stk(?![\w-])/.test(x))), mut: s => s + '\n.page.v8 .mnv .stk{ margin-top:32rpx; }' },
  { msg: 'K08-1(问1000尾) 「AI 说／小组件」死类 .say／.sayo／.sayq／.wgs／.wg／.wgg／.wgc／.wgn 不得存在', f: F, test: s => !K.rules(s).some(r => r.sels.some(x => /\.(say|sayo|sayq|sayk|sayst|wgs|wg|wgg|wgc|wgn)(?![\w-])/.test(x))), mut: s => s + '\n@media (max-width:340px){ .wgs .wgn{ font-size:32rpx; } }' },
];
K.main('d2582', specs, ok => {
  // 问002：n 缺失时按钮显示「导出 N 张」，不出 undefined
  const wxml = K.read('pages/aiask/index.wxml');
  const m = wxml.match(/\{\{item\.pick\.busy \? '生成中' : (.*?)\}\}/);
  ok(!!m, '问002 导出按钮表达式在位');
  const ev = pick => { const item = { pick }; return eval(m[1]); };
  ok(ev({ items: [1, 2] }) === '导出 2 张', '问002 n 缺失、两项 → 「导出 2 张」');
  ok(ev({ n: 2, items: [1, 2] }) === '导出 2 张', '问002 n=2 → 「导出 2 张」');
  ok(ev({ items: [] }) === '导出 0 张', '问002 空项 → 「导出 0 张」');
  ok(!/undefined/.test(ev({ items: [1, 2] })), '问002 输出无 undefined');
  // 撤修：去掉兜底后必须出 undefined
  const naive = "'导出 ' + item.pick.n + ' 张'"; const item = { pick: { items: [1, 2] } };
  ok(/undefined/.test(eval(naive)), '反证：无兜底时复现「导出 undefined 张」');
});
