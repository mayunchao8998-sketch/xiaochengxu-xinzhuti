// -*- coding: utf-8 -*-
// d5916 · 问543-6 集采计划走同一道亏损闸（问524「集采对齐贸易」）：集采库存（stockOwner＝集采）的计划账面亏，领导直接批被拦；
//   盈亏只用集采自己的进价算，不混自营；外部寄存、直发照旧不触发。
//   问753（问524／526 本部同集采）：本部计划（货主＝本部）同样走这道闸，只用本部自己的进价算，不混自营与集采；原「本部照旧不拦」作废（6g～6j）。
// 反证：D5916_MUT=1 把闸改回「带 stockOwner 就放行」；2 排层不传货主（问1201 后货主标记不再清，反证改为撤掉 ow 参数；问1305-134 重钉）；各自 6／6b 必须红；不带 MUT 时自己起子进程跑反证。末行「结果：…」。
'use strict';
const path = require('path'), cp = require('child_process');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const MUT = Number(process.env.D5916_MUT || 0);
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js', MUT === 1 ? { replace: [{ from: "if ((ow && !OU.isConsignUnit(ow)) || plan.mode === 'direct') return null;", to: "if (ow || plan.mode === 'direct') return null;" }] }
  : MUT === 2 ? { replace: [{ from: "pool = PRICE.stockLayers(bookOrd, prices, today, ow); } catch (err) { return un('NO_FIFO'); }", to: "pool = PRICE.stockLayers(bookOrd.filter(o => !o.stockOwner), prices, today, ow); } catch (err) { return un('NO_FIFO'); }" }, { from: "const bookOrd = allOrd;   // 问1201：已按 inBook 取本账，不再清货主标记", to: "const bookOrd = allOrd.filter(o => !o.stockOwner);   // 反证" }] } : undefined);
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', JC = '集采分公司', HB = '物资贸易总部';
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
let rq = 0;
const call = async (who, a) => { as(who); return api.main(Object.assign({ reqId: 'q543lab-req-' + String(++rq).padStart(6, '0') }, a)); };
const IN = (id, w, pr, x) => Object.assign({ _id: id, code: id, mode: 'in', date: ago(30), voided: false, totalWeight: w, orgUnit: JC, stockOwner: JC, items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] }, x || {});
const U = [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'bj', _openid: 'o-bj', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: JC },
  { _id: 'bh', _openid: 'o-bh', name: '本部领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: HB },
  { _id: 's', _openid: 'o-s', name: '集采业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: JC },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const seed = (orders, plans) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U)); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = plans || []; S.prices = []; S.requests = []; S.counters = []; S.oplogs = [];
};
const rows = pr => [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: 10, quotePrice: pr }];
const plan = (pr, x) => Object.assign({ _id: 'P', schemeCode: 'FA-P', status: 'pending', _openid: 'o-g', salesOpenid: 'o-s', salesManager: '集采业务', orgUnit: JC, stockOwner: JC, customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: TODAY,
  delivery: 'self', payMode: 'credit', payTerm: 'cash', rows: rows(pr), totalWeight: 10, logs: [], createTime: new Date(Date.parse('2026-11-04T01:00:00Z')) }, x || {});
(async () => {
  console.log('\n【d5916】问543-6 集采计划走亏损闸' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const BASE = () => [IN('A', 40, 1000)];
  seed(BASE(), [plan(900)]);
  let r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(r.ok === false && r.needLossConfirm === true && r.loss && r.loss.bookFen === -100000 && S.plans[0].status === 'pending', '6 集采计划账面亏 1000 元：公司领导直接批被拦，要先确认（' + (r.msg || 'ok') + '）');
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true, confirmLossFen: -100000 });
  ok(r.ok && S.plans[0].status !== 'pending' && S.plans[0].lossConfirm && S.plans[0].lossConfirm.bookFen === -100000, '6a 带对数确认后批准，留 lossConfirm（' + (r.msg || 'ok') + '）');
  seed(BASE(), [plan(900)]);
  r = await call('o-bj', { action: 'reviewPlan', id: 'P', pass: true });
  ok(r.ok === false && r.needLossConfirm === true && S.plans[0].status === 'pending', '6b 集采领导批本单位亏损计划：同样要确认（' + (r.msg || 'ok') + '）');
  // 只用集采自己的进价：自营库存便宜（500），集采贵（1000）——混算就不亏了
  seed(BASE().concat([IN('Z', 400, 500, { orgUnit: '物资贸易总部', stockOwner: '' })]), [plan(900)]);
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(r.ok === false && r.needLossConfirm === true && r.loss && r.loss.bookFen === -100000, '6c 盈亏只按集采自己的进价算，不拿自营便宜货摊（' + JSON.stringify(r.loss || r.msg) + '）');
  seed(BASE(), [plan(1100)]);
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(r.ok && S.plans[0].status !== 'pending' && !S.plans[0].lossConfirm, '6d 集采计划赚钱：直接批，不拦');
  seed(BASE(), [plan(900, { stockOwner: '华东分公司', orgUnit: '华东分公司' })]);
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(!(r && r.needLossConfirm), '6e 外部寄存计划照旧不触发');
  seed(BASE(), [plan(900, { mode: 'direct' })]);
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(!(r && r.needLossConfirm), '6f 集采直发计划照旧不触发');
  // 问753：本部同集采——货主＝本部的计划按本部那本账走同一道闸
  const planB = (pr, x) => plan(pr, Object.assign({ stockOwner: HB, orgUnit: HB }, x || {}));
  const INB = (id, w, pr, x) => IN(id, w, pr, Object.assign({ orgUnit: HB, stockOwner: HB }, x || {}));
  seed([INB('B', 40, 1000)], [planB(900)]);
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(r.ok === false && r.needLossConfirm === true && r.loss && r.loss.bookFen === -100000 && S.plans[0].status === 'pending', '6g 本部计划账面亏 1000 元：公司领导直接批被拦，要先确认（' + (r.msg || 'ok') + '）');
  seed([INB('B', 40, 1000)], [planB(900)]);
  r = await call('o-bh', { action: 'reviewPlan', id: 'P', pass: true });
  ok(r.ok === false && r.needLossConfirm === true && S.plans[0].status === 'pending', '6g2 本部领导批本单位亏损计划：同样要确认（' + (r.msg || 'ok') + '）');
  // 只用本部自己的进价：集采库存贵（1000）、自营库存便宜（500）、本部也是 1000——混进别家便宜货就不亏了
  seed([INB('B', 40, 1000), IN('Z', 400, 500, { orgUnit: HB, stockOwner: '' }), IN('J', 400, 500)], [planB(900)]);
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(r.ok === false && r.needLossConfirm === true && r.loss && r.loss.bookFen === -100000, '6h 本部盈亏只按本部自己的进价算，不拿自营、集采便宜货摊（' + JSON.stringify(r.loss || r.msg) + '）');
  seed([INB('B', 40, 1000)], [planB(1100)]);
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(r.ok && S.plans[0].status !== 'pending' && !S.plans[0].lossConfirm, '6i 本部计划赚钱：直接批，不拦');
  seed([INB('B', 40, 1000)], [planB(900, { mode: 'direct' })]);
  r = await call('o-b', { action: 'reviewPlan', id: 'P', pass: true });
  ok(!(r && r.needLossConfirm), '6j 本部直发计划照旧不触发');
  if (!MUT) {
    console.log('══ 反证 ══');
    for (const [m, tag] of [['1', '闸改回带 stockOwner 就放行'], ['2', '集采单只排自营货主层（层是空的，闸静默放行；问1305-134 重钉）']]) {
      const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D5916_MUT: m }), encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      const reds = (x.stdout || '').split('\n').filter(l => /❌/.test(l));
      ok(reds.length >= 3 && reds.some(l => /6b/.test(l)) && (m !== '1' || reds.some(l => /6g/.test(l))) && !/找不到原文/.test(x.stdout + x.stderr), '反证 M' + m + ' ' + tag + '：' + reds.length + ' 格红');
    }
  }
  console.log('结果：' + (bad ? '❌ ' + bad + ' / ' + n + ' 项不对' : '✅ 全部通过（共 ' + n + ' 项）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ 演练崩了：' + (e && e.stack || e)); process.exit(1); });
