'use strict';
// -*- coding: utf-8 -*-
// d5997 · 问686-③：新集合首次使用自动建（settle_batches / cust_books / cust_pays / cust_pay_keys）
//   ① api 记打款、设额度：三个集合都还不存在（-502005）→ 自动 createCollection 再重试一次 → 成功落账；每个集合只建一次
//   ② 建集合接口不可用：回明确中文报错（含「自动创建失败」「云开发控制台」），不是英文堆栈；不写任何脏数据
//   ③ 并发两笔同时触发建集合：同实例只建一次（共用），都成功；跨实例后到者建集合报「已存在」也当成功
//   ④ 建集合「成功」但集合仍不存在：不许把 not exist 当成「重复」吞成成功（addOnce 老正则含 exist 的坑）
//   ⑤ settle：ioBatches 首次访问 settle_batches 不存在 → 自动建 → 正常出批；建不成回中文报错、不留脏数据
//   ⑥ api 与 settle 的 ensurecol.js 逐字相同
//   反证：D5997_MUT=序号 撤掉某条修复整条重跑，必须红；无参数运行时逐个子进程跑一遍
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5997_q686_auto_collection.js
const path = require('path'), Module = require('module'), cp = require('child_process'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, as, stub } = C;
const L = require('./load');

const MUTS = [
  ['M0 api 不自动建（新集合清单置空）', 'custbook', [["const NEWCOL = [BK, PY, PK];", "const NEWCOL = [];"]]],
  ['M1 settle 不自动建', 'settle', [["const iobCol = function (fn) { return ECOL.withCol(db, IOB_COL, fn); };", "const iobCol = function (fn) { return fn(); };"]]],
  ['M2 建集合出错一律吞（含不可用）', 'ensure', [["if (!existed(e)) throw e;", ""]]],
  ['M3 并发不共用一次建集合', 'ensure', [["if (!inflight[name]) {", "if (true) {"]]],
  ['M4 addOnce 不挡集合不存在（当重复吞）', 'custbook', [["      if (EC.absent(e)) throw e;", ""]]],
  ['M5 建集合失败不转中文失败（原样抛）', 'custbook', [["if (err && err.colCreateFailed) return FAIL(err.userMsg); throw err;", "throw err;"]]],
  ['M6 跨实例「已存在」当失败', 'ensure', [["function existed(e) { return", "function existed(e) { return false && "]]],
  ['M8 absent 带「文档」字样的 -502005 也被排除（旧写法）', 'ensure', [["|| (/collection.*not exist", "|| false && (/collection.*not exist"], ["(Number(e.errCode) === ABSENT_CODE\n", "(Number(e.errCode) === ABSENT_CODE && !/document|文档/i.test(String(e.errMsg || e.message || ''))\n"]]],
  ['M7 重试多于一次（第二次仍不存在就再建再试）', 'ensure', [["    return await fn();\n  }\n}", "    try { return await fn(); } catch (e3) { if (!absent(e3)) throw e3; await create(db, name); return await fn(); }\n  }\n}"]]]
];
const MI = process.env.D5997_MUT === undefined ? -1 : Number(process.env.D5997_MUT);
const repl = f => (MI >= 0 && MUTS[MI][1] === f) ? MUTS[MI][2].map(x => ({ from: x[0], to: x[1] })) : [];
const ok2 = (c, m) => (MI >= 0 ? (c ? true : (ok(false, m), false)) : ok(c, m));
const R = rel => path.join(L.ROOT, rel);
function inject(abs, mod) { const mm = new Module(abs, null); mm.filename = abs; mm.exports = mod; mm.loaded = true; require.cache[abs] = mm; }
// 先装（可能被变异的）ensurecol，再装 custbook（它 require('./ensurecol.js')）
const ecApi = L.load('cloudfunctions/api/ensurecol.js', { replace: repl('ensure') });
inject(R('cloudfunctions/api/ensurecol.js'), ecApi);
const cbMod = L.load('cloudfunctions/api/custbook.js', { replace: repl('custbook') });
inject(R('cloudfunctions/api/custbook.js'), cbMod);
const api = L.load('cloudfunctions/api/index.js', {});
const ecSet = L.load('cloudfunctions/settle/ensurecol.js', { replace: repl('ensure') });
inject(R('cloudfunctions/settle/ensurecol.js'), ecSet);
const settle = L.load('cloudfunctions/settle/index.js', { replace: repl('settle') });

const JC = '集采分公司', CA = 'FAKE_建集合客户';
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
let seq = 0;
const rid = () => 'rq-d5997-' + String(++seq).padStart(8, '0');
const pay = (v, r) => ({ action: 'addCustPay', ownerUnit: JC, customerName: CA, amountFen: 100, reqId: r || rid(), payDate: '2026-11-07', voucherNo: v });
const callApi = async (who, ev) => { as(who); return api.main(Object.assign({ _fv: 2 }, ev)); };
const callSet = async (who, ev) => { as(who); return settle.main(Object.assign({ _fv: 2 }, ev)); };
const NEWS = ['cust_books', 'cust_pays', 'cust_pay_keys'];
const rows = n => (S[n] || []).length;

// 云库 createCollection 桩：mode 控制行为
const db = stub.database();
const created = [];
let mode = 'ok';   // ok：建成（从缺失名单里去掉）｜fail：权限不足｜ghost：报成功但集合仍缺｜slow：延迟后建成
db.createCollection = async function (name) {
  created.push(name);
  if (mode === 'fail') { const e = new Error('permission denied: createCollection not allowed'); e.errCode = -501003; throw e; }
  if (mode === 'ghost') return { ok: true };
  if (mode === 'slow') await new Promise(r => setTimeout(r, 30));
  if (mode === 'exists') { const e = new Error('database collection already exists'); e.errCode = -502002; throw e; }
  S.__missing = (S.__missing || []).filter(x => x !== name);
  return { ok: true };
};
const reset = (miss, m) => { NEWS.concat(['settle_batches']).forEach(n => { delete S[n]; }); S.__missing = miss.slice(); S.__throwOn = null; S.__addThrowOn = null; mode = m || 'ok'; created.length = 0; };
const cnt = n => created.filter(x => x === n).length;

(async () => {
  if (MI < 0) console.log('\n【d5997】问686-③ 新集合首次使用自动建：不存在→建→重试；建不成中文报错不留脏数据；并发只建一次');
  seed(function (X) {
    X.plans = (X.plans || []);
    X.plans.push({ _id: 'PH5997', schemeCode: 'JH-H5997', stockOwner: JC, status: 'closed', customerName: CA, salesOpenid: 'FAKE_admin', _openid: 'FAKE_admin', rows: [], totalWeight: 0, logs: [], createTime: new Date('2026-10-01') });
  });
  // ① 三个新集合都不存在：记打款、设额度
  reset(NEWS, 'ok');
  let r = await callApi('FAKE_admin', pay('PZ-1'));
  ok2(r.ok === true && r.data && r.data.duplicate === false, '① 集合都不存在：记打款自动建集合后成功　' + msg(r));
  ok2(rows('cust_pays') === 1 && rows('cust_pay_keys') === 1, '① 打款一条、占位一条（现 ' + rows('cust_pays') + '／' + rows('cust_pay_keys') + '）');
  ok2(cnt('cust_pays') === 1 && cnt('cust_pay_keys') === 1, '① 每个集合只建一次（建 ' + created.join('、') + '）');
  r = await callApi('FAKE_admin', { action: 'setCustLimit', ownerUnit: JC, customerName: CA, limitFen: 12345 });
  ok2(r.ok === true && rows('cust_books') === 1, '① 设额度：自动建 cust_books 后成功　' + msg(r));
  ok2(cnt('cust_books') === 1, '① cust_books 只建一次');
  r = await callApi('FAKE_admin', pay('PZ-2'));
  ok2(r.ok === true && rows('cust_pays') === 2 && created.length === 3, '① 集合已在：再记一笔不再建（共建 ' + created.length + ' 次）　' + msg(r));
  // ② 建集合接口不可用
  reset(NEWS, 'fail');
  r = await callApi('FAKE_admin', pay('PZ-F1'));
  ok2(r.ok === false && /自动创建失败/.test(msg(r)) && /云开发控制台/.test(msg(r)), '② 建集合不可用：回明确中文报错　' + msg(r));
  ok2(!/permission|errCode|not exist|createCollection|Error/i.test(msg(r)), '② 报错里没有英文原话和错误码');
  ok2(rows('cust_pays') === 0 && rows('cust_pay_keys') === 0 && rows('cust_books') === 0, '② 不写脏数据（打款／占位／额度均 0）');
  r = await callApi('FAKE_admin', { action: 'setCustLimit', ownerUnit: JC, customerName: CA, limitFen: 100 });
  ok2(r.ok === false && /自动创建失败/.test(msg(r)) && rows('cust_books') === 0, '② 设额度同样明确报错、不写　' + msg(r));
  // ②b 建集合接口恢复后同一笔重提即成
  mode = 'ok';
  r = await callApi('FAKE_admin', pay('PZ-F1'));
  ok2(r.ok === true && rows('cust_pays') === 1, '② 接口恢复后同凭证号重提：成功（失败那次没残留占位）　' + msg(r));
  // ③ 并发
  reset(NEWS, 'slow');
  const rs = await Promise.all([callApi('FAKE_admin', pay('PC-1')), callApi('FAKE_admin', pay('PC-2')), callApi('FAKE_admin', pay('PC-3'))]);
  ok2(rs.every(x => x.ok === true), '③ 三笔并发都在缺集合时触发建集合：都成功　' + rs.map(msg).join('／'));
  ok2(rows('cust_pays') === 3 && rows('cust_pay_keys') === 3, '③ 落三条打款、三条占位（现 ' + rows('cust_pays') + '／' + rows('cust_pay_keys') + '）');
  ok2(cnt('cust_pays') === 1 && cnt('cust_pay_keys') === 1, '③ 同实例并发只建一次（cust_pays ' + cnt('cust_pays') + '、cust_pay_keys ' + cnt('cust_pay_keys') + '）');
  // ③b 跨实例：别的实例先建了，本实例建时报「已存在」→ 当成功，重试成功
  reset(['cust_pays', 'cust_pay_keys', 'cust_books'], 'exists');
  S.__missing = [];   // 别的实例已经建好：读写不再报缺，但先让本实例吃到一次缺失报错
  const ecA = require(R('cloudfunctions/api/ensurecol.js'));
  let tries = 0;
  let got = ''; try { got = await ecA.withCol(db, 'cust_pays', async () => { if (++tries === 1) { const e = new Error('database collection not exists'); e.errCode = -502005; throw e; } return 'done'; }); } catch (e) { got = '抛：' + (e && e.message); }
  ok2(got === 'done' && tries === 2 && cnt('cust_pays') === 1, '③ 跨实例：建集合报「已存在」当成功并重试到位（试 ' + tries + ' 次）');
  // ④ 建集合报成功但集合仍不存在
  reset(NEWS, 'ghost');
  r = await callApi('FAKE_admin', pay('PG-1'));
  ok2(r.ok !== true && rows('cust_pays') === 0, '④ 建集合报成功但集合还缺：不许当成功／重复吞　' + JSON.stringify(r).slice(0, 80));
  ok2(created.length === 1, '④ 重试只一次（建集合共 ' + created.length + ' 次）');
  // ④b 凭证号为空（不走占位）：只有 cust_pays 缺且建不出来，直接 add 打款——不许当「重复」吞成成功
  reset(['cust_pays'], 'ghost');
  S.cust_books = [{ _id: 'cb_seed5997', ownerUnit: JC, customerKey: require('./../cloudfunctions/api/arcalc.js').ckNorm(CA), customerName: CA, limitFen: 0, history: [] }];
  r = await callApi('FAKE_admin', pay(''));
  ok2(r.ok !== true && rows('cust_pays') === 0, '④b 空凭证号、cust_pays 建不出来：不许回成功或重复　' + JSON.stringify(r).slice(0, 80));
  // ⑤ settle：ioBatches 首次访问 settle_batches
  reset(['settle_batches'], 'ok');
  const O = { _id: 'IN5997', code: 'RK-5997', mode: 'in', date: '2026-10-03', truck: '晋L5', party: '建龙', warehouse: '闻喜承岳库', stockOwner: JC, orgUnit: JC, voided: false, logs: [],
    items: [{ spec: 'Φ25×12000', grade: 'HRB400E', heat: 'H1', weight: 12, pieces: 0, costPrice: 3300, costAmount: 39600, settled: true }] };
  S.orders = [O]; S.oplogs = []; S.reqResults = []; S.counters = [];
  S.users = (S.users || []).concat([{ _id: 'u-jcp5997', _openid: 'o-jcp5997', uid: 'o-jcp5997', name: '集采物采甲', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: JC }]);
  r = await callSet('o-jcp5997', { action: 'ioBatches' });
  ok2(r.ok === true && Array.isArray(r.batches) && r.batches.length >= 1 && cnt('settle_batches') === 1 && rows('settle_batches') >= 2, '⑤ settle_batches 不存在：ioBatches 自动建后出批　' + msg(r) + '（批 ' + ((r.batches || []).length) + '，行 ' + rows('settle_batches') + '）');
  reset(['settle_batches'], 'fail');
  r = await callSet('o-jcp5997', { action: 'ioBatches' });
  ok2(r.ok === false && /自动创建失败/.test(msg(r)) && !/permission|errCode|not exist/i.test(msg(r)) && rows('settle_batches') === 0, '⑤ 建不成：中文报错、不写脏数据　' + msg(r));
  // 问698-1：-502005 码直接认（哪怕文字里带 document）；只靠文字认的，带「文档」字样不认；其余不认
  for (const ec of [ecApi, ecSet]) {
    ok2(ec.absent({ errCode: -502005, errMsg: 'document not exist' }) === true && ec.absent({ errCode: '-502005' }) === true, '⑦ -502005 码直接认作集合不存在（不看文字）');
    ok2(ec.absent({ errMsg: 'collection not exist' }) === true && ec.absent({ errMsg: 'document does not exist' }) === false && ec.absent({ errMsg: 'collection document not exist' }) === false, '⑦ 只靠文字认时，文档不存在不算集合不存在');
    ok2(ec.absent({ errCode: -502001, errMsg: 'x' }) === false && ec.absent(null) === false, '⑦ 别的错不认');
  }
  // ⑥ 两份 ensurecol 逐字相同
  ok2(fs.readFileSync(R('cloudfunctions/api/ensurecol.js'), 'utf8') === fs.readFileSync(R('cloudfunctions/settle/ensurecol.js'), 'utf8'), '⑥ api／settle 的 ensurecol.js 逐字相同');

  if (MI >= 0) return C.finish('d5997');
  // 反证：逐条撤修，必须红
  for (let i = 0; i < MUTS.length; i++) {
    const x = cp.spawnSync('perl', ['-e', 'alarm 300; exec @ARGV', process.execPath, __filename], { env: Object.assign({}, process.env, { D5997_MUT: String(i) }), encoding: 'utf8' });
    const why = String(x.stdout || '').split('\n').filter(s => /❌/.test(s))[0] || String(x.stderr || '').split('\n').filter(Boolean)[0] || '';
    ok(x.status !== 0 && /❌/.test(String(x.stdout || '')), '反证 ' + MUTS[i][0] + '：变红（退出码 ' + x.status + '）' + (why ? '　' + why.trim().slice(0, 80) : ''));
  }
  C.finish('d5997');
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
