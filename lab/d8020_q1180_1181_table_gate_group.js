// -*- coding: utf-8 -*-
// d8020 · 问1180／问1181：明细表只在问明细、要导出、点了分组时下发；分组答案不串成一段，进表。
//   1 isLong：只看正文长度和行数，表行数不触发文稿卡
//   2 tblgate：问总数丢表；问明细／导出／带 groupBy／带 detail 留表；非流水类工具不动
//   3 outbound 工具层：groupBy 规格／客户出分组表（吨三位、万元两位）；寄存账按客户自动改按规格；默认正文不串组；detail 才有逐车
//   4 sales：业务经理多位不串成一段
//   5 followups：按规格看／按客户看的参数带 groupBy，已选的维度不再出
//   6 端到端：问总数没表、问明细有 20 行表、按规格看给分组表
// 反证：把闸撤掉／isLong 加回表行数／outbound 串回按规格段，演练必红
const fs = require('fs'), path = require('path');
const K = require('./d1950_common');
const { U, ok } = K;
const ROOT = path.join(__dirname, '..');
const F = { from: K.sh(-30), to: K.today };
const gate = require('../cloudfunctions/ai/tblgate.js');
const aiText = require('../miniprogram/pages/aiask/aiText.js');
const rows = n => Array.from({ length: n }, (_, i) => ({ a: i }));
const L = (tool, args, n) => ({ tool, args: args || {}, result: { table: rows(n === undefined ? 5 : n) } });
async function suite(tag, rep) {
  const G = rep.gate || gate, IL = rep.isLong || aiText.isLong;
  // 1 isLong
  ok('1a', IL('一句结论。') === false, tag + '1a 短正文不算长');
  ok('1b', IL('x'.repeat(361)) === true, tag + '1b 正文超 360 字算长');
  ok('1c', IL(Array.from({ length: 13 }, () => '行').join('\n')) === true, tag + '1c 正文超 12 行算长');
  ok('1e', IL('结论一句。\n' + Array.from({ length: 5 }, () => '行').join('\n')) === false, tag + '1e 短正文不因行数多的表变文稿');
  // 2 tblgate
  ok('2a', G.drop(L('getOutbound'), ['昨天一共发了多少吨'], false) === true, tag + '2a 问总数丢表');
  ok('2b', G.drop(L('getOutbound'), ['昨天出库明细'], false) === false, tag + '2b 问明细留表');
  ok('2c', G.drop(L('getOutbound'), ['昨天发了多少'], true) === false, tag + '2c 导出留表');
  ok('2d', G.drop(L('getOutbound', { groupBy: 'spec' }), ['按规格看'], false) === false, tag + '2d 带 groupBy 留表');
  ok('2e', G.drop(L('getOutbound', { detail: true }), ['昨天发了多少'], false) === false, tag + '2e 带 detail 留表');
  ok('2f', G.drop(L('getMargin'), ['毛利多少'], false) === false, tag + '2f 非流水工具（毛利）不动');
  ok('2g', G.drop(L('getStock'), ['库存多少'], false) === false, tag + '2g 非流水工具（库存）不动');
  ok('2h', G.drop(L('getSales'), ['本月成交多少吨'], false) === true && G.drop(L('getArrivals'), ['今天到了多少'], false) === true, tag + '2h 成交、到货同样问总数丢表');
  ok('2i', G.drop(L('getOutbound', {}, 0), ['发了多少'], false) === false, tag + '2i 空表不管');
  // 3 工具层
  const T2 = rep.t2 || K.load('cloudfunctions/ai/tools2.js');
  const me = Object.assign({}, U.s), ai = K.mkAi();
  K.seed(); K.as(U.s._openid);
  const run = a => T2.ANSWER.outbound(me, Object.assign({ party: 'FAKE_多单' }, F, a), K.today, ai._t.envLazy(me));
  const d0 = await run({});
  ok('3a', !/按规格：|按客户：/.test(d0.text) && !/逐车：/.test(d0.text) && /最多的规格/.test(d0.text), tag + '3a 默认正文不串组、不带逐车：「' + d0.text.slice(-60) + '」');
  const dd = await run({ detail: true });
  ok('3b', /逐车|逐车明细超过/.test(dd.text), tag + '3b detail 才有逐车');
  const gs = await run({ groupBy: 'spec' });
  ok('3c', gs.table.length >= 1 && gs.table[0].规格 && /^\d+\.\d{3}$/.test(String(gs.table[0].吨)) && !/按规格：/.test(gs.text) && /按规格共 \d+ 项/.test(gs.text), tag + '3c 按规格：表 ' + JSON.stringify(gs.table[0]));
  const gp = await run({ groupBy: 'party' });
  ok('3d', gp.table.length >= 1 && gp.table[0].客户 && !/按客户：/.test(gp.text), tag + '3d 按客户：表 ' + JSON.stringify(gp.table[0]));
  // 4 sales
  const sa = await T2.ANSWER.sales(me, Object.assign({}, F), K.today, ai._t.envLazy(me));
  ok('4', !/按业务经理：/.test(sa.text), tag + '4 成交正文不再串按业务经理：「' + sa.text.slice(-60) + '」');
  // 5 followups 源码
  const fsrc = fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/followups.js'), 'utf8');
  ok('5a', /groupBy: 'spec'/.test(fsrc) && /groupBy: 'party'/.test(fsrc), tag + '5a 追问钮带 groupBy');
  ok('5b', /a\.groupBy !== 'spec'/.test(fsrc) && /a\.groupBy !== 'party'/.test(fsrc), tag + '5b 已选维度不再出钮');
  // 6 端到端
  const e1 = await K.ask(K.mkFake([['getOutbound', Object.assign({ party: 'FAKE_多单' }, F)]], rep.ai), 's', '多单客户一共发了多少吨');
  ok('6a', e1.ok && (e1.data.table || []).length === 0, tag + '6a 问总数无表：' + (e1.data.table || []).length);
  const e2 = await K.ask(K.mkFake([['getOutbound', Object.assign({ party: 'FAKE_多单' }, F)]], rep.ai), 's', '多单客户出库明细');
  ok('6b', e2.ok && (e2.data.table || []).length === 20, tag + '6b 问明细有 20 行：' + (e2.data.table || []).length);
  const e3 = await K.ask(K.mkFake([['getOutbound', Object.assign({ party: 'FAKE_多单', groupBy: 'spec' }, F)]], rep.ai), 's', '多单客户出库按规格看');
  ok('6c', e3.ok && (e3.data.table || []).length >= 1 && (e3.data.table || []).length <= 20 && e3.data.table[0].规格, tag + '6c 按规格看给分组表：' + JSON.stringify((e3.data.table || [])[0]));
}
(async () => {
  console.log('\n【d8020】问1180／1181 表闸与分组');
  await suite('', {});
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  await K.rev('闸撤掉（永不丢表）', async () => { await suite('', { gate: Object.assign({}, gate, { drop: () => false }) }); });
  await K.rev('isLong 加回表行数', async () => { await suite('', { isLong: t => String(t).length > 360 || String(t).split('\n').length > 12 || String(t).indexOf('见下表') >= 0 || true }); });
  await K.rev('outbound 串回按规格段', async () => { await suite('', { t2: K.load('cloudfunctions/ai/tools2.js', { replace: [{ from: "'最多的规格 '", to: "'按规格：x 1 吨，按客户：y；最多的规格 '" }] }) }); });
  K.done('d8020');
})();
