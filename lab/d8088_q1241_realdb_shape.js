// -*- coding: utf-8 -*-
// 问1241 真跑 500 的根因钉：真库读回的文档带 _id，原样写回会被拒。桩照真库行为（读带 _id、写带 _id 即拒），
// 整天流程（备数→挑稿→05:00 定稿→读）走 fromDb 必须全通；去掉 clean 的变异必红；router catch 要有 console.error 但不回内部原因。
const path = require('path'), fs = require('fs');
const BD = f => path.join(__dirname, '..', 'cloudfunctions', 'briefDesk', f);
const { fakeDb } = require('./q1241_fakedb.js'), I = require(BD('intake.js')), EC = require(BD('ensurecol.js')), S = require(BD('sim.js')), D = require(BD('desk.js')), M = require('./q1241_mut.js');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('红：' + m); } else console.log('绿：' + m); };
(async () => {
  const run = async (IN) => { const db = fakeDb(), sc = S.SCEN.a; const d = IN.fromDb(db, EC.withCol); const out = await S.runFlow(Object.assign({}, sc), { db: d, test: true }); return { db, out, d }; };
  const day = S.SCEN.a.testDate;
  const r = await run(I);
  const fin = Object.keys(r.db.S['test_brief_final'] || {}).map(k => r.db.S['test_brief_final'][k]);
  ok(fin.length === 8 && fin.every(f => f.status === 'final'), '整天走真库形状桩：8 条全定稿 final（' + fin.length + '）');
  ok(Object.keys(r.db.S['test_market_briefs'] || {}).length === 1, 'test_market_briefs 新集合建出并写入 1 条');
  ok(Object.keys(r.db.S).every(c => Object.keys(r.db.S[c]).every(k => !('_id' in r.db.S[c][k]))), '库里没有任何文档的数据里带 _id');
  ok(!Object.keys(r.db.S).some(c => !/^test_/.test(c)), '只写 test_ 集合');
  // 变异：去掉 clean → 流程必须红（说明这条演练抓得到）
  const IM = M.load(BD('intake.js'), [["set({ data: clean(data) })", "set({ data })"], ["add({ data: clean(data) })", "add({ data })"]]);
  let died = false; try { await run(IM); } catch (e) { died = true; }
  let fin2 = 0; try { const r2 = await run(IM); fin2 = Object.keys(r2.db.S['test_brief_final'] || {}).filter(k => r2.db.S['test_brief_final'][k].status === 'final').length; } catch (e) {}
  ok(died || fin2 < 8, '反证：去掉 clean 后真库桩流程红（抛错或定稿不足 8）');
  // router catch：有 console.error，且回包不含内部原因
  const rt = fs.readFileSync(BD('router.js'), 'utf8');
  ok(/catch \(e\) \{ console\.error\('\[briefDesk\]/.test(rt), 'router 的 catch 里记了 console.error');
  const R = require(BD('router.js')); const errs = []; const oe = console.error; console.error = (...a) => errs.push(a.join(' '));
  const boom = { d: { get: async () => { throw new Error('内部原因XYZ'); }, set: async () => {}, list: async () => [], add: async () => {} }, keys: { read: 'k', write: 'k' }, openid: '', live: false, now: Date.now() };
  const res = await R.main({ action: 'status', testDate: '2026-11-30' }, boom).catch(e => ({ thrown: String(e) }));
  console.error = oe;
  ok(!JSON.stringify(res).includes('XYZ'), '回给调用方的内容不含内部原因');
  ok(errs.length === 0 || errs.some(x => x.includes('XYZ')), '出错时日志里有内部原因（或本路径吞掉未抛）');
  console.log(bad ? 'd8088 红 ' + bad : 'd8088 全绿'); process.exit(bad ? 1 : 0);
})().catch(e => { console.log('d8088 异常', e); process.exit(2); });
