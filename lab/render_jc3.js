// render_jc3 · C02 三个数字格（在库／待出库／本周计划）用真实工具的返回形状：getStock＋getMyPlans 真跑，csrc 走真 cellSources，
// 前端 shape() 从 pages/aiask/index.js 原文取出来跑（不手工同时塞 grid 和 tbv）。产出 c03-ans[-lite].png
const path = require('path'), fs = require('fs'), cp = require('child_process');
const K = require('./d1900_common'); const { U } = K; const SS = require('./load').S;
const { pageHtml } = require('./e5b_expand');
const aiText = require('../miniprogram/pages/aiask/aiText.js');
const OUT = process.argv[2] || '/tmp/jbr'; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  K.seed();
  const mk = (id, code, op, st, w) => ({ _id: id, schemeCode: code, _openid: op, status: st, totalWeight: w, planDate: K.today, byRole: 'boss', createTime: new Date() });
  SS.plans.push(mk('pl1', 'JH-1', U.b._openid, 'approved', 8, 0), mk('pl2', 'JH-2', U.b._openid, 'locked', 2), mk('pl3', 'JH-3', U.b._openid, 'pending', 4));
  const a = K.mkAsst(), dat = K.load('cloudfunctions/ai/data.js'), me = Object.assign({}, U.b);
  const env = { asOf: () => '', orders: () => dat.orders(), ownOrders: () => dat.scopedOrders(me), prices: () => dat.prices(), plans: () => dat.scopedPlans(me) };
  K.as(me._openid);
  const r1 = await a.answer(me, 'stock', {}, K.today, env), r2 = await a.answer(me, 'myPlans', {}, K.today, env);
  const outs = [{ tool: 'getStock', result: r1 }, { tool: 'getMyPlans', result: r2 }];
  const vis = { order: new Set((await a.ownOrdersOf(env, me)).map(o => String(o._id))), plan: new Set(await a.ownPlanIds(env, me)) };
  const gcells = []; outs.forEach(o => ((o.result.data && o.result.data.cells) || []).forEach(c => gcells.push({ k: String(c.k), v: String(c.v) })));
  const d = { table: r2.table, cells: gcells, csrc: a.cellSources(r2.table, outs, vis), steps: [{ tool: 'getStock' }, { tool: 'getMyPlans' }], intent: 'myPlans', text: 'FAKE_华澳 在库 ' + gcells[0].v + ' 吨，待出库 ' + gcells[1].v + ' 吨，本周计划 ' + gcells[2].v + ' 单。' };
  const js = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.js'), 'utf8');
  const cut = (from) => { const i = js.indexOf(from); return js.slice(i, js.indexOf('\n}\n', i) + 3); };
  const shape = new Function('aiText', js.slice(js.indexOf('function shapeSell'), js.indexOf('function progOf'))   /* 问1127：shape 现在连着 shapePc／parsePre／fmtCell／morningOf，整段连续切，不再逐个点名 */ + '; return shape;')(aiText);
  const s = shape(d);
  console.log('cells', JSON.stringify(s.grid.map(g => ({ k: g.k, v: g.v, n: (g.src || []).length }))), 'tbv', s.tbv && s.tbv.rows.length);
  const common = { on: true, ready: true, live: false, quicks: [], welcome: [], small: false, chips: [], incog: false, actsId: 'a1' };
  const jobs = [];
  const ai = { id: 'a1', who: 'ai', kind: 'answer', text: d.text, blocks: [{ t: 'p', segs: [{ s: d.text, b: true }] }], options: [], tbl: d.table, tbv: s.tbv, origin: aiText.originOf(d.steps, d.intent), grid: s.grid, rows: s.rows, files: {}, pick: null, cfm: null, form: null, sh: null, wk: null, long: false, done: true, foot: true, tsig: 'x', ttl: '', used: '库存、我的计划', readAt: '09:41' };
  for (const lite of [false, true]) {
    const sfx = lite ? '-lite' : '', f = path.join(OUT, 'c03-ans' + sfx + '.html');
    fs.writeFileSync(f, pageHtml('pages/aiask/index', Object.assign({ lite }, common, { msgs: [{ id: 'u1', who: 'me', text: 'FAKE_华澳 在库、待出库和本周计划' }, ai] }), true));
    jobs.push(f, path.join(OUT, 'c03-ans' + sfx + '.png'));
  }
  cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1000' }) });
  process.exit(0);
})();
