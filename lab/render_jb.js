// render_jb · J10 周报来源单号实渲：真服务端答案（含对不上的待核态）→ 真页面 mkWk → 真 wxml/wxss（普通＋lite）。
// 用法：node lab/render_jb.js [输出目录=/tmp/jbr]   产出 j10-{ok,hold,sheet}[-lite].html/png；截图沿用 e5b_cdp
const path = require('path'), fs = require('fs'), cp = require('child_process');
const K = require('./d1900_common');
const { pageHtml } = require('./e5b_expand');
const OUT = process.argv[2] || '/tmp/jbr'; fs.mkdirSync(OUT, { recursive: true });
const src = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.js'), 'utf8');
const mkWk = new Function(src.match(/const fix1 =[^\n]*\n/)[0] + src.match(/function mkWk\(w\) \{[\s\S]*?\n\}\n/)[0] + 'return mkWk;')();
const BREAK = { from: 'core.verifyBiz(r, allB)', to: 'core.verifyBiz(Object.assign({}, r, { trace: { in: r.trace.in, out: r.trace.out.map((x, i) => i ? x : Object.assign({}, x, { milli: x.milli + 1000 })) } }), allB)' };
async function ans(rep) {
  K.seed(); const me = Object.assign({}, K.U.b), a = K.mkAsst(rep), dat = K.load('cloudfunctions/ai/data.js');
  const env = { asOf: () => '', orders: () => dat.orders(), ownOrders: () => dat.scopedOrders(me), prices: () => dat.prices(), plans: () => dat.scopedPlans(me) };
  K.as(me._openid);
  const r = await a.answer(me, 'bizSummary', { period: 'week' }, K.today, env), d = r.data;
  return { text: r.text, wk: { label: d.label, from: d.from, to: d.to, inW: d.inW, saleW: d.saleW, gross: d.gross, src: d.src, hold: d.hold, bad: d.bad } };
}
(async () => {
  const okA = await ans(), holdA = await ans([BREAK]);
  const jobs = [];
  const mk = (a, sheet) => {
    const wk = mkWk(a.wk);
    return { on: true, ready: true, msgs: [{ id: 'u1', who: 'me', text: '这周的周报', idk: 'x' }, { id: 'a1', who: 'ai', kind: 'answer', text: a.text, blocks: [], options: [], tbl: [], grid: [], rows: [], wk, done: true, foot: true }], srcSheet: sheet || null };
  };
  const sheet = a => { const w = mkWk(a.wk); return { title: '出库 ' + w.cells[1].v + ' 吨 的来源', rows: w.src.out.map(x => ({ code: x.code, id: x.id, v: x.t.toFixed(1) })), sel: 0 }; };
  for (const lite of [false, true]) {
    const sfx = lite ? '-lite' : '';
    [['ok', mk(okA)], ['hold', mk(holdA)], ['sheet', mk(okA, sheet(okA))]].forEach(([n, d]) => {
      fs.writeFileSync(path.join(OUT, 'j10-' + n + sfx + '.html'), pageHtml('pages/aiask/index', Object.assign({ lite, live: false, srcSheet: null, quicks: [], welcome: [], small: false }, d), true));
      jobs.push(path.join(OUT, 'j10-' + n + sfx + '.html'), path.join(OUT, 'j10-' + n + sfx + '.png'));
    });
  }
  console.log('hold=', JSON.stringify(holdA.wk.hold), ' strip=', mkWk(holdA.wk).strip);
  cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1500' }) });
  process.exit(0);
})().catch(e => { console.error(e); process.exit(2); });
