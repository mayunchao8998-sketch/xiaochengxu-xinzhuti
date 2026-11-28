// d2119 · A17（N17 改）：G09 盈亏注意点原先在页内「展开一条」；N17 起整块搬进顶部 AI 建议，
// 有「卖还是压」测算的那条以卡上「看测算」按钮承接（去 AI 助手）
// 2026-11-05 问583：问566／569（858a79c04）起看测算要带卡上数据自动发问，末条反向重钉，没有测算的不出按钮；页内不再有 itToggle／itOpen
const run = require('./_a7lib');
const load = t => { const m = { exports: {} }; new Function('module', 'exports', t)(m, m.exports); return m.exports; };
run('d2119 G09 条目承接（N17 取代页内展开）', (rd, ok) => {
  const x = rd('pages/report/index.wxml'), j = rd('pages/report/index.js'), AC = load(rd('pages/report/aicards.js'));
  const c = AC.build({ rk: { nItems: 2, items: [
    { k: 'a', title: '有测算', sub: 's', how: 'h', source: 'src', cells: [{ k: '现在卖', v: '1', c: '' }, { k: '压30天', v: '2', c: '' }, { k: '压60天', v: '3', c: '' }] },
    { k: 'b', title: '无测算', sub: 's', how: 'h', source: 'src' }] } });
  ok(c.length === 2 && c[0].act === 'ask' && c[0].label === '看测算' && c[0].cells.length === 3, 'A17 有测算的条目：三数格＋看测算按钮');
  ok(c[1].act === '' && c[1].cells.length === 0, 'A17 没有测算的条目：不出数格不出按钮');
  ok(!/itToggle|itOpen|itLater/.test(x) && !/itToggle\(e\)|itLater\(\)|itOpen/.test(j), 'A17 页内展开逻辑已由顶部卡片取代，不留死代码');
  // 2026-11-05 问583：原钉「rkAsk() 只 navigateTo AI 页」与问566／569 用户口径冲突，照口径反向重钉。
  //   口径出处：台账问566（11-04）「点击后问 AI 要自动生成文字并回答，而不是只是跳到问 AI 去」、问569「但凡点了问 AI 必须到 AI 页面里自动生成文字并回答」，落地提交 858a79c04。
  //   判据同样严且实跑：看测算仍进 AI 助手（ASKGO.go 的 what＝'AI 助手'），不得再有不带问题的裸跳；问题必须由这张卡的标题和三数格现拼。
  const body = (j.match(/\n  rkAsk\(src\) \{[\s\S]*?\n  \},/) || [''])[0];
  let asked = null;
  try {
    const AG = load(rd('utils/askgo.js'));
    const stub = { cellsText: AG.cellsText, go: (q, what) => { asked = { q: q, what: what }; return true; } };
    const fn = new Function('ASKGO', 'go', 'return {' + body.replace(/^\n/, '').replace(/,\s*$/, '') + '};')(stub, () => { asked = { bare: true }; });
    fn.rkAsk(c[0]);
  } catch (e) { asked = { err: String(e) }; }
  ok(/else if \(c\.act === 'ask'\) this\.rkAsk\(c\);/.test(j) && !!body && !/go\('navigateTo'/.test(body) && !!asked && asked.what === 'AI 助手' && /有测算/.test(asked.q || '') && /现在卖 1/.test(asked.q || '') && /压30天 2/.test(asked.q || '') && /压60天 3/.test(asked.q || ''), 'A17 看测算进 AI 助手并带上卡上标题和三数格自动发问（问566／569）');
}, [
  { name: '无测算也给按钮', fn: (f, t) => f === 'pages/report/aicards.js' ? t.replace("act: x.cells ? 'ask' : ''", "act: 'ask'") : t },
  { name: '展开逻辑放回', fn: (f, t) => f === 'pages/report/index.js' ? t + '\nitToggle(e){}' : t },
  { name: '看测算退回裸跳', fn: (f, t) => f === 'pages/report/index.js' ? t.replace("ASKGO.go(q, 'AI 助手');\n  },", "go('navigateTo', '/pages/aiask/index', { what: 'AI 助手', hard: true });\n  },") : t },
  { name: '看测算不传卡', fn: (f, t) => f === 'pages/report/index.js' ? t.replace("else if (c.act === 'ask') this.rkAsk(c);", "else if (c.act === 'ask') this.rkAsk();") : t },
]);
