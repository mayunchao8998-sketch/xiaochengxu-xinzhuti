// render_ja · J04/J06 实渲：真服务端答案（候选、局限）→ 真页面 shape → 真 wxml/wxss（普通＋lite）。
// 用法：node lab/render_ja.js [输出目录]   产出 ja-{j04,j04b,j06g,j06t}[-lite].html/png；截图沿用 e5b_cdp
const path = require('path'), fs = require('fs'), cp = require('child_process');
const K = require('./d1950_common');
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/jar'; fs.mkdirSync(OUT, { recursive: true });
const src = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.js'), 'utf8');
const shape = new Function(src.match(/function shapeSell\(sh\) \{[\s\S]*?\n\}\n/)[0] + src.match(/function shape\(d\) \{[\s\S]*?\n\}\n/)[0] + 'return shape;')();
const aiText = require('../miniprogram/pages/aiask/aiText.js');
const msg = (d, id, extra) => { const s = shape(d); const pr = aiText.parse(d.text); return Object.assign({ id, who: 'ai', kind: 'answer', text: d.text, blocks: pr.blocks, options: pr.options, files: [], pick: null, cfm: null, links: [], tsig: '', ttl: '', title: '', sug: [], form: null, draft: null, lines: [], cands: d.cands || [], lim: d.lim || '', long: false, tbl: d.table || [], grid: s.grid, rows: s.rows, sh: s.sh, done: true, foot: true,
  used: d.used || '' }, extra || {}); };
(async () => {
  const ai = K.mkFake([['getOutbound', { party: '张二三', from: K.sh(-30), to: K.today }]]);
  const j04 = (await K.ask(ai, 's', '张二三 这月提了多少')).data;
  const j04b = (await K.ask(K.mkFake([['getOutbound', { party: 'FAKE_张二', from: K.sh(-30), to: K.today }]]), 's', 'FAKE_张二')).data;
  const j06t = (await K.ask(K.mkFake([['getStock', {}]]), 'b', '库存')).data;
  K.seed(); K.as(K.U.b._openid);
  const j06g = (await K.mkAi().main({ action: 'assistant', quick: 'stock' })).data;
  console.log('J04 cands=', j04.cands, 'text=', j04.text, '| J06 lim=', j06t.lim, '|', j06g.lim, '| tbl', (j06t.table || []).length, 'grid', (j06g.table || []).length);
  const U = (id, t) => ({ id, who: 'me', text: t, idk: id });
  const sets = { j04: [U('u1', '张二三 这月提了多少'), msg(j04, 'a1')],
    j04b: [U('u1', '张二三 这月提了多少'), msg(j04, 'a1', { picked: 'FAKE_张二' }), U('u2', 'FAKE_张二'), msg(j04b, 'a2')],
    j06g: [U('u1', '库存'), msg(j06g, 'a1', { used: '库存' })], j06t: [U('u1', '库存明细'), msg(j06t, 'a1', { used: '库存' })] };
  const jobs = [];
  for (const lite of [false, true]) for (const k of Object.keys(sets)) {
    const f = path.join(OUT, 'ja-' + k + (lite ? '-lite' : ''));
    fs.writeFileSync(f + '.html', pageHtml('pages/aiask/index', { lite, live: false, srcSheet: null, quicks: [], welcome: [], small: false, on: true, ready: true, msgs: sets[k] }, false));
    jobs.push(f + '.html', f + '.png');
  }
  cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1500' }) });
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
