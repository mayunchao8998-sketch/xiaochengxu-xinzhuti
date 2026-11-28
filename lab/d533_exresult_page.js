// d533 · 执行结果块（22 §8，预览 22-AI贸易执行结果 10 帧）：合并口径、列表页接线、版面与 .lite。10-04 待办 T07
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');
const reg = (rel, exp) => { const p = require.resolve(path.join(MP, rel)); require.cache[p] = { id: p, filename: p, loaded: true, exports: exp }; };
console.log('【d533】执行结果块');
const R = require(path.join(MP, 'pages/aitrade/aiTradeResults.js'));
const resB = r => ({ ok: true, data: { myResults: [], summary: r === undefined ? {} : { results: r } } });

console.log('\n① 领导（帧 1～4、10）');
let v = R.boss(resB({ tasks: 4, quantityMilli: 186400, pendingMilli: 0, grossFen: 2866000, paymentStage: 'unknown' }));
ok(v.state === 'ok' && v.rows[0].map(c => c.k + c.v).join() === '任务数（个）4,数量合计（吨）186.400,未出库合计（吨）0.000' && v.rows[1][0].k === '毛利合计（万元）' && v.rows[1][0].v === '+2.866' && v.rows[1][0].u === undefined, '帧 1：任务数／数量合计／待核合计，毛利合计 分→万元 +2.866');
ok(v.rows[1][1].k === '回款阶段' && v.rows[1][1].v === '未知' && v.rows[1][1].gray === true, '回款阶段一律「未知」中灰');
ok(!v.rows[0][2].warm, '待核 0：不转暖色');
v = R.boss(resB({ tasks: 4, quantityMilli: 186400, pendingMilli: 12000, grossFen: 2866000 }));
ok(v.rows[0][2].v === '12.000' && v.rows[0][2].warm === true, '帧 2：待核合计大于 0 转暖色');
ok(R.boss(resB({ unavailable: true })).state === 'unavailable', '帧 3：unavailable 整块暂不可用');
ok(R.boss({ ok: false, code: 'NET' }).state === 'unavailable' && R.boss(null).state === 'unavailable', '读失败也是暂不可用，不当 0、不当「没有」');
ok(R.boss(resB({ tasks: 'x', quantityMilli: 1, pendingMilli: 1 })).state === 'unavailable', '字段不是整数：暂不可用，不拼出数');
ok(R.boss(resB(undefined)).state === 'empty', '帧 4：权威空汇总对象 → 暂无执行结果');
ok(R.boss({ ok: true, data: { summary: null } }).state === 'unavailable', '汇总未下发/不适用不能冒充没有结果');
v = R.boss(resB({ tasks: 4, quantityMilli: 186400, pendingMilli: 0, grossFen: null }));
ok(v.state === 'ok' && v.rows[1][0].v === '—' && v.rows[1][0].k === '毛利合计（万元）' && v.rows[1][0].u === undefined && v.rows[0][1].v === '186.400', '帧 10：grossFen 为 null → 毛利合计「—」，不写 0，其余照常');
ok(R.boss(resB({ tasks: 1, quantityMilli: 1000, pendingMilli: 0, grossFen: 0 })).rows[1][0].v === '0.000', 'grossFen 真为 0：写 0.000（和 null 分开）');
ok(R.boss(resB({ tasks: 1, quantityMilli: 1000, pendingMilli: 0, grossFen: -1500000 })).rows[1][0].v === '-1.500', '亏损为负数');

console.log('\n② 业务经理／物采／库管（帧 5～8）');
const mr = a => ({ ok: true, data: { myResults: a, summary: null } });
v = R.mine(mr([{ taskId: 't1', title: '山西某建设 Φ25 补货', quantityMilli: 40000, pendingMilli: 0, partial: false, paymentStage: 'unknown' }, { taskId: 't2', title: '晋城某工程 Φ18 交期', quantityMilli: 12000, pendingMilli: 8000, partial: true, grossFen: 99 }]));
ok(v.state === 'ok' && v.items.length === 2 && v.items[0].grid.map(c => c.k + c.v).join() === '数量（吨）40.000,未出库数量（吨）0.000,回款阶段未知', '帧 5：每个任务一条，数量／待核数量／回款阶段');
ok(!v.items[0].partial && v.items[1].partial === true && v.items[1].grid[1].warm === true, '帧 6：待核大于 0 加「部分」，待核数暖色');
ok(JSON.stringify(v).indexOf('grossFen') < 0 && JSON.stringify(v).indexOf('99') < 0, '不出金额、不出成本');
v = R.mine(mr([{ taskId: 't1', title: '山西某建设 Φ25 补货', quantityMilli: 1, pendingMilli: 0 }, { taskId: 't3', title: '太原某工程 Φ20 提货', unavailable: true }, { taskId: 'tNoTitle', unavailable: true }, { taskId: 'tNo2', title: '', quantityMilli: 5, pendingMilli: 0 }]));
ok(v.items.length === 2 && v.items[1].unavailable === true && v.items[1].title === '太原某工程 Φ20 提货' && !v.items[1].grid, '帧 7：单条暂不可用＝标题＋暂不可用，其余照常');
ok(!JSON.stringify(v).includes('tNo'), '没有标题的整条不出，不写编号');
ok(R.mine(mr([])).state === 'empty', '帧 8：权威空数组 → 暂无执行结果');
ok(R.mine(mr(undefined)).state === 'unavailable', '本人结果数组未下发不能冒充没有结果');
ok(R.mine({ ok: false }).state === 'unavailable', '读失败：暂不可用，不当「没有」');
ok(R.mine(mr([{ taskId: 'a', title: 'x', quantityMilli: 1, pendingMilli: 0 }, { taskId: 'a', title: 'x', quantityMilli: 2, pendingMilli: 0 }])).items.length === 1, '同一任务不重复出');
ok(R.showKind('boss') === 'boss' && ['sales', 'purchase', 'keeper'].every(r => R.showKind(r) === 'mine') && ['guest', 'admin', 'wenxi', '', undefined].every(r => !R.showKind(r)), '只给领导、业务经理、物采、库管；客户、运维、闻喜库不出');
ok(R.milli(12000) === '12.000' && R.milli(1234567) === '1,234.567' && R.milli(5) === '0.005' && R.milli(null) === '—', '数量千分整数运算');

console.log('\n③ 列表页接线');
const tick = () => new Promise(r => setImmediate(r));
(async () => {
  let def = null; global.Page = d => { def = d; };
  global.wx = { getDeviceInfo: () => ({ benchmarkLevel: 50 }) };
  let calls = [], cfgRole = 'boss', resp = null, hold = null;
  reg('utils/aiTrade.js', { TYPE_NAME: {}, read: (a, d) => { calls.push({ a, d }); if (a === 'tradeConfig') return Promise.resolve({ ok: true, data: { role: cfgRole, scopeLabel: 'x' } }); if (a === 'tradeList') return Promise.resolve({ ok: true, data: { items: [], counts: {} } }); if (a === 'tradeResults') return hold ? hold.then(() => resp) : Promise.resolve(resp); return Promise.resolve({ ok: false }); } });
  reg('utils/aiTradeNav.js', { toDetail() {} }); reg('utils/aiTradeUnk.js', { has: () => false });
  delete require.cache[require.resolve(path.join(MP, 'pages/aitrade/list.js'))];
  require(path.join(MP, 'pages/aitrade/list.js'));
  const mk = () => Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(x) { Object.assign(this.data, x); } });
  let pg = mk(); resp = resB({ tasks: 2, quantityMilli: 5000, pendingMilli: 0, grossFen: 1000000 });
  await pg.reload(); await tick(); await tick();
  const rc = calls.filter(c => c.a === 'tradeResults');
  ok(rc.length === 1 && !('caseId' in (rc[0].d || {})), '读一次，不传 caseId（按岗位整表）');
  ok(pg.data.exr && pg.data.exr.kind === 'boss' && pg.data.exr.state === 'ok' && /^\d\d-\d\d \d\d:\d\d$/.test(pg.data.exr.at), '领导：exr 写入，带「截至」时刻');
  calls = []; resp = { ok: false, code: 'NET' }; await pg.reload(); await tick(); await tick();
  ok(pg.data.exr.state === 'unavailable', '读失败：整块暂不可用（不是 0）');
  cfgRole = 'guest'; calls = []; pg = mk(); await pg.reload(); await tick();
  ok(!calls.some(c => c.a === 'tradeResults') && pg.data.exr === null, '客户：不读不出');
  cfgRole = 'sales'; resp = mr([{ taskId: 't1', title: '老库存找销路', quantityMilli: 1000, pendingMilli: 0 }]); calls = []; pg = mk(); await pg.reload(); await tick(); await tick();
  ok(pg.data.exr.kind === 'mine' && pg.data.exr.items.length === 1, '业务经理：读本人任务');
  // 换岗：慢回包落地前身份变了，不写
  cfgRole = 'boss'; let rel; hold = new Promise(r => { rel = r; }); resp = resB({ tasks: 9, quantityMilli: 9000, pendingMilli: 0, grossFen: 1 });
  pg = mk(); const p1 = pg.reload(); await tick(); await tick(); cfgRole = 'sales'; resp = mr([]); hold = null; const p2 = pg.reload(); rel(); await p1; await p2; await tick(); await tick();
  ok(pg.data.exr && pg.data.exr.kind === 'mine' && pg.data.exr.state === 'empty', '连刷两次、旧的回得慢：以后一次为准，不串岗');
  { cfgRole = 'boss'; resp = resB({ tasks: 9, quantityMilli: 9000, pendingMilli: 0, grossFen: 1 }); const q = mk(); q._seq = 5; q.data.role = 'boss'; q.data.exr = null; let r2; hold = new Promise(r => { r2 = r; });
    const pr = q.loadResults(5); await tick(); q._seq = 6; r2(); hold = null; await pr; await tick(); ok(q.data.exr === null, '旧一轮的回包落地时页面已进入新一轮：丢弃，不写'); }
  { cfgRole = 'boss'; resp = resB({ tasks: 3, quantityMilli: 3000, pendingMilli: 0, grossFen: 5 }); const z = mk(); await z.reload(); await tick(); await tick();
    ok(z.data.exr && z.data.exr.state === 'ok', '（前置）领导 A 的汇总在页上');
    let rel3; hold = new Promise(r => { rel3 = r; }); resp = resB({ tasks: 7, quantityMilli: 7000, pendingMilli: 0, grossFen: 9 });
    const pz = z.reload(); await tick(); await tick(); await tick();
    ok(z.data.exr === null, '同岗位换人：首包没回时页面不留上一个人的数'); rel3(); hold = null; await pz; await tick(); await tick();
    ok(z.data.exr && z.data.exr.rows[0][0].v === '7', '新结果回来后落地');
    const y = mk(); await y.reload(); await tick(); await tick(); ok(!!y.data.exr, '（前置）有旧块');
    const keep = global.__keep = 1; y.data.items = [{ taskId: 'x' }]; y.data.state = 'ok'; y.fail('fail', ''); ok(y.data.exr === null, '加载失败（有旧列表）：旧执行结果也清掉'); }
  pg.pickTab({ currentTarget: { dataset: { i: 0 } } }); // 同页签不重取
  calls = []; cfgRole = 'boss'; resp = resB(undefined); pg = mk(); await pg.reload(); await tick(); await tick(); calls = [];
  pg.pickTab({ currentTarget: { dataset: { i: 1 } } }); await tick(); await tick(); await tick();
  ok(calls.filter(c => c.a === 'tradeResults').length === 1, '切页签：重取一次');

  console.log('\n④ 版面与降级（静态）');
  const w = rd('pages/aitrade/list.wxml'), ss = rd('pages/aitrade/list.wxss'), js = rd('pages/aitrade/list.js');
  ok(w.indexOf('class="ex"') > 0 && w.indexOf('class="ex"') < w.indexOf('class="seg segt"') && w.indexOf('class="ex"') > w.indexOf('class="head"'), '落点：标题下、页签上');
  ok(/执行结果<\/text><text class="exat">截至 \{\{exr\.at\}\}/.test(w), '分区标题「执行结果」＋右侧「截至 时间」');
  ok(/暂无执行结果/.test(w) && /暂不可用/.test(w) && />部分</.test(w) && /公司汇总/.test(w), '字样：暂无执行结果／暂不可用／部分／公司汇总');
  ok(/<view class="exc">/.test(w) && !/exc[^>]*>\s*<view class="card/.test(w), '只一张玻璃卡，不套卡');
  // 2026-10-25 红基线：致红 09398767 问113-C 字号地板 24rpx（22→24），标签仍须灰、仍须是固定档位，不放宽。
  ok(!/(?<!\.lite )\.exc\{[^}]*(?:backdrop-filter|background|border|box-shadow)/.test(ss) && /\.xk\{[^}]*var\(--fs-1\)[^}]*gray/.test(ss) && /\.xv\.warm\{[^}]*warnfg/.test(ss) && /\.xv\.gray\{[^}]*var\(--gray\)/.test(ss), '去外卡（行261：.exc 无玻璃／底／框／影）；数格标签灰在上；暖色；回款阶段中灰');
  ok(/\.lite \.exc\{[^}]*background:none[^}]*border:none[^}]*box-shadow:none/.test(ss), '.lite：.exc 无底无框无影（行261 去外卡后的降级）');
  ok(/class="(?:v\d+ )?page \{\{lite \? 'lite' : ''\}\}(?: \{\{mo\}\})?"/.test(w) && /require\('\.\.\/\.\.\/utils\/lite\.js'\)\.lite\(\)/.test(js), '.lite 判定与其他页一样');
  const exw = w.slice(w.indexOf('class="ex"'), w.indexOf('class="seg"'));
  ok(!/·|提示|请|说明/.test(exw.replace(/<!--[\s\S]*?-->/g, '')), '块里没有点号串、没有说明性提示语');
  // 问233 审核裁：单位写进标签（任务数（个）…），数字后面不带单位；反证：单位跟回值后就红
  const unitInLabel = (exwSrc, cells) => !/xu|c\.u\b/.test(exwSrc) && cells.every(c => c.u === undefined) && cells.filter(c => /[吨个]|万元/.test(c.k)).every(c => /（(个|吨|万元)）$/.test(c.k));
  const allCells = R.boss(resB({ tasks: 4, quantityMilli: 186400, pendingMilli: 5, grossFen: 2866000 })).rows.flat().concat(R.mine(mr([{ taskId: 't1', title: 'x', quantityMilli: 1, pendingMilli: 1 }])).items[0].grid);
  ok(unitInLabel(exw, allCells), '单位在标签里（个／吨／万元），数字后不带单位');
  ok(!unitInLabel(exw + '{{c.u}}', allCells) && !unitInLabel(exw, allCells.map(c => Object.assign({ u: '吨' }, c))), '反证：wxml 把单位拼回值后／数据带 u 字段 → 红');
  ok(!/wenxi/.test(js + w), '闻喜库零接入');
  console.log(bad ? '\n❌ ' + bad + ' 项不过' : '\n全部通过');
  process.exit(bad ? 1 : 0);
})();
// P084 Codex0003§二7：降级判定统一走 utils/lite.js（低端 b<20 与安卓都在里面判），页面 js 只认统一调用
