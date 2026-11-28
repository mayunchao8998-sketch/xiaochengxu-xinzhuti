// -*- coding: utf-8 -*-
// d8022 · 问1188-03：集采账有账期和应收台账，AI 按台账如实报；自营、本部仍是先款后货
//   1 工具层：getReceivables 带 book=集采 → 以本人身份调 api 的 qArList（ownerUnit＝集采分公司）、出短表、带 data.arBook；
//             api 判无权 → 拒答；库管 → 工具自己再拒、不调 api；不带 book（自营、本部）→ 不调 api、仍是未回款单口径
//   2 答后兜底：本轮读过集采台账才放行「应收、账期、逾期」；放账期说法（赊销、先发后收）照旧拦；没读台账的轮次照旧拦
//   3 口径库：集采轮不把「先发货后收款」判成说反；没读台账的轮次照判
//   4 守则 G6 不加长、写明集采按工具结果说；ASKS_OURS 加了账期、欠款、逾期（没取数不许报）
// 反证：兜底不认 arBook／工具不带 data.arBook／不带 book 也调 api／ASKS_OURS 撤回，演练必红
const fs = require('fs'), path = require('path');
const K = require('./d1950_common');
const { U, ok } = K;
const ROOT = path.join(__dirname, '..');
const today = K.today;
const API = { summary: { balanceFen: 120000000, overdueFen: 30000000, owingCustomers: 2 }, rows: [
  { customerKey: 'k1', customerName: 'FAKE_集采甲', balanceFen: 90000000, overdueFen: 30000000, maxOverdueDays: 12, termsText: '账期 30 天，免息', recentShipFen: 50000000, recentPayFen: 10000000 },
  { customerKey: 'k2', customerName: 'FAKE_集采乙', balanceFen: 30000000, overdueFen: 0, maxOverdueDays: 0, termsText: '先款后货', recentShipFen: 0, recentPayFen: 0 } ] };
const mkEnv = (resp, calls) => ({ apiCall: async a => { calls.push(a); return { result: resp }; }, orders: async () => [] });
async function suite(tag, rep) {
  const A = rep.asst || K.load('cloudfunctions/ai/assistant.js');
  const AF = rep.af || K.load('cloudfunctions/ai/arfacts.js');
  const PF = rep.pf || K.load('cloudfunctions/ai/postfix.js');
  const GD = rep.gd || K.load('cloudfunctions/ai/guard.js');
  const PO = rep.po || K.load('cloudfunctions/ai/policy.js');
  const boss = { role: 'boss', orgUnit: '公司领导', _openid: 'o-b' }, keeper = { role: 'keeper', _openid: 'o-k' };
  // 1 工具层
  let calls = [];
  let r = await A.answer(boss, 'receivables', { book: '集采' }, today, mkEnv({ ok: true, data: API }, calls));
  ok('1a', calls.length === 1 && calls[0].action === 'qArList' && calls[0].ownerUnit === '集采分公司', tag + '1a 以本人身份调 qArList、单位＝集采分公司');
  ok('1b', /集采账：应收余额合计 120\.000 万元，其中逾期 30\.000 万元，有应收的客户 2 家/.test(r.text) && r.data && r.data.arBook === '集采', tag + '1b 汇总句万元三位、带 arBook 标记：' + r.text);
  ok('1c', r.table.length === 2 && r.table[0].账期条款 === '账期 30 天，免息' && r.table[0].应收余额万元 === '90.000' && r.table[0].最长逾期天 === 12, tag + '1c 短表：客户、余额、逾期、账期条款');
  calls = [];
  r = await A.answer(boss, 'receivables', { book: '集采', party: 'FAKE_集采甲' }, today, mkEnv({ ok: true, data: API }, calls));
  ok('1d', /FAKE_集采甲：应收余额 90\.000 万元，其中逾期 30\.000 万元；账期条款：账期 30 天，免息/.test(r.text) && r.table.length === 1, tag + '1d 点名客户出账期条款：' + r.text);
  calls = [];
  r = await A.answer(boss, 'receivables', { book: '集采' }, today, mkEnv({ ok: false, msg: '没有权限看这家单位的应收' }, calls));
  ok('1e', r.refused === true && !(r.data && r.data.arBook) && !/\d/.test(r.text.replace(/集采/, '')), tag + '1e api 判无权：拒答、不带数、不带标记');
  calls = [];
  r = await A.answer(keeper, 'receivables', { book: '集采' }, today, mkEnv({ ok: true, data: API }, calls));
  ok('1f', r.refused === true && calls.length === 0, tag + '1f 库管：工具自己拒、不调 api');
  calls = [];
  r = await A.answer(boss, 'receivables', {}, today, mkEnv({ ok: true, data: API }, calls));
  ok('1g', calls.length === 0 && /现在没有未回款单（对外都是先款后货）/.test(r.text) && !(r.data && r.data.arBook), tag + '1g 不带 book（自营、本部）：不调 api、先款后货口径不变');
  // 2 答后兜底
  const O1 = [{ tool: 'getReceivables', result: { data: { arBook: '集采' } } }], O0 = [{ tool: 'getReceivables', result: { data: {} } }];
  ok('2a', AF.isArBook(O1) === true && AF.isArBook(O0) === false && AF.isArBook([{ denied: true, result: { data: { arBook: '集采' } } }]) === false, tag + '2a 只认读过台账且没被拒的结果');
  const T = '集采账应收余额 12.000 万元，逾期 3.000 万元。账期 30 天，欠款客户 2 家。';
  ok('2b', PF.profitFix(T, { role: 'boss', q: '集采应收多少', arBook: true }).indexOf('应收余额 12.000 万元') >= 0 && /账期 30 天/.test(PF.profitFix(T, { role: 'boss', q: '集采应收多少', arBook: true })), tag + '2b 集采轮：应收、账期、逾期、欠款句保留');
  ok('2c', !/应收|账期|逾期/.test(PF.profitFix(T, { role: 'boss', q: '集采应收多少' })), tag + '2c 没读台账的轮次：照旧整句删');
  ok('2d', !/赊销|先发后收/.test(PF.profitFix('集采可以赊销。集采先发后收也行。应收余额 12.000 万元。', { role: 'boss', q: 'x', arBook: true })) && /应收余额 12\.000/.test(PF.profitFix('集采可以赊销。应收余额 12.000 万元。', { role: 'boss', q: 'x', arBook: true })), tag + '2d 集采轮：放账期说法（赊销、先发后收）照旧拦');
  const g1 = GD.outFix('集采账计入应收账款 12.000 万元。', { me: boss, outs: O1, q: '集采应收', sys: '' }), g0 = GD.outFix('集采账计入应收账款 12.000 万元。', { me: boss, outs: [{ tool: 'getReceivables', result: { data: {} } }], q: '集采应收', sys: '' });
  ok('2e', /应收账款/.test(g1) && !/应收账款/.test(g0), tag + '2e L149：集采轮「应收账款」放行，没读台账的轮次整句删：' + g1 + '｜' + g0);
  ok('2f', !/赊销/.test(GD.outFix('集采账可以赊销，应收 12.000 万元。', { me: boss, outs: O1, q: '集采应收', sys: '' }) || ''), tag + '2f L149 集采轮：赊销照旧拦');
  // 3 口径库
  const S = '集采这家可以先发货后收款。';
  ok('3a', PO.detect(S, '').length > 0 && PO.detect(S, '', { arBook: true }).length === 0, tag + '3a 口径库：集采轮不判说反，其他轮照判');
  // 4 守则
  const G6 = (fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/guide.js'), 'utf8').match(/'(G6\.[^']*)'/) || [])[1] || '';
  ok('4a', G6.length > 0 && G6.length <= 54 && /集采、本部账期、应收按工具结果说/.test(G6) && /山晋自营/.test(G6), tag + '4a G6 不比原来长（≤54 字）、写明集采按工具结果、自营本部照旧：' + G6.length);
  const AS = (fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/index.js'), 'utf8').match(/const ASKS_OURS = \/([^/]*)\//) || [])[1] || '';
  const re = new RegExp(AS);
  ok('4b', re.test('集采的账期是多少天') && re.test('他欠款多少') && re.test('逾期几天了'), tag + '4b ASKS_OURS：账期、欠款、逾期也算本公司的数，没取数不许报');
  const sig = fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/assistant.js'), 'utf8').match(/getReceivables:\{[^\n]*\n/)[0];
  ok('4c', /book: \{ type: 'string'/.test(sig) && /book=集采/.test(sig), tag + '4c 工具说明写明集采账另有账期和应收台账（book=集采）');
  // 5 缺工具直答：问逐笔收款，集采账不再说「应收台账没接上」，改说台账能查什么；本部、自营照旧
  const CQ = rep.cq || K.load('cloudfunctions/ai/capq.js'), data = K.load('cloudfunctions/ai/data.js');
  const dp = me => ({ me, q: '今天收了多少笔款', env: {}, asst: A, data, today });
  const rJ = await CQ.answer(dp({ role: 'boss', status: 'active', orgUnit: '公司领导', name: 't', _lv: '集采分公司' }));
  ok('5a', rJ && rJ.id === 'recvLog' && /应收余额、逾期、账期条款/.test(rJ.text) && /逐笔[^。]*没接上读取/.test(rJ.text) && !/应收台账里，我这边还没接上/.test(rJ.text), tag + '5a 集采问逐笔收款：说台账能查应收、逾期、账期，逐笔流水才说没接上');
  const rS = await CQ.answer(dp({ role: 'boss', status: 'active', orgUnit: '公司领导', name: 't' }));
  ok('5b', rS && rS.id === 'recvLog' && /没有逐笔收款记录/.test(rS.text) && !/应收余额、逾期、账期条款/.test(rS.text), tag + '5b 自营问逐笔收款：口径照旧');
}
(async () => {
  await suite('', {});
  const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
  const ld = (f, from, to) => K.load(f, { replace: [{ from, to }] });
  await K.rev('兜底不认 arBook', async () => { await suite('', { pf: ld('cloudfunctions/ai/postfix.js', 'const FW = c.arBook ? FORBID_NO_AR : FORBID_WORDS;', 'const FW = FORBID_WORDS;') }); });
  await K.rev('L149 不认 arBook', async () => { await suite('', { gd: ld('cloudfunctions/ai/guard.js', "require('./arfacts.js').isArBook(ctx.outs) ? POL_BAD.map((re, i) => i === 1 ? POL_BAD_AR : re) : POL_BAD", 'POL_BAD') }); });
  await K.rev('口径库不认 arBook', async () => { await suite('', { po: ld('cloudfunctions/ai/policy.js', "if (c.id === 'P01' && opt && opt.arBook) continue;", '') }); });
  await K.rev('工具不带 arBook', async () => { await suite('', { asst: ld('cloudfunctions/ai/assistant.js', "jcReceivables(env, String(args.party || '').trim())", "jcReceivables(env, String(args.party || '').trim()).then(r => { delete r.data; return r; })") }); });
  await K.rev('不带 book 也调 api', async () => { await suite('', { asst: ld('cloudfunctions/ai/assistant.js', "if (/^(集采|本部|物资贸易总部)/.test(String(args.book || '').trim()))", 'if (true)') }); });
  await K.rev('capq 集采不分支', async () => { await suite('', { cq: ld('cloudfunctions/ai/capq.js', "if (cls === 'recvLog' && /集采/.test(String(own || '')))", 'if (false)') }); });
  K.done('d8022');
})();
