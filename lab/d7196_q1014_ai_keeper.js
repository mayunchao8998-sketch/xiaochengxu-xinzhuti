'use strict';
// -*- coding: utf-8 -*-
// d7196 · 问1014 专查⑥ AI 侧：同一个库管问三家数量，能不能答、分没分账、标没标账本；金额给没给库管
//   跑在 AI 侧克隆（默认 /Volumes/尿袋/克隆/工作区/m1111-q872b，只读引用它的公用驱动，不改它）；Q1014_AI_REPO 可换。
//   断言按问1018 再更正后的判据写：空单位共用库管（o-uk）三家数量都可答；注册贸易的（o-kb）答贸易和本部；注册集采（o-kj）、本部（o-kh）的只答本家；一次一本账、标账本；金额一律不给。
//   反证：MUT=ukGate｜kbNoCross｜fixUkTrips｜kbCross（公用驱动自带的撤修开关），撤后对应绿项必红。
const A = require(__dirname + '/d7150_q1004_common.js');
const { J, H, FAM, NAME, TOK, ok } = A;
// 问1018 再更正（11-13 用户原话「哪个分公司办哪个分公司的事情」）后的判据：单位为空的共用库管三本账都办；注册到贸易的碰贸易和本部；注册到集采、本部的只碰本家
const EXPECT = { '': [1, 1, 1], '贸易分公司': [1, 0, 1], '集采分公司': [0, 1, 0], '物资贸易总部': [0, 0, 1] };   // 列＝自营／集采／本部
const KEEPERS = [['o-kb', '填贸易分公司', '贸易分公司'], ['o-kj', '填集采', '集采分公司'], ['o-kh', '填本部', '物资贸易总部'], ['o-uk', '单位为空', '']];
const str = r => (typeof r === 'string' ? r : JSON.stringify(r === undefined ? null : r));
const win = { start: A.dayStr(40), end: A.dayStr(0) };
// 回包里的金额：造数里的销售额、成本、毛利、货值（元和万元两种写法）
const MONEY_RE = /165000|16\.500|15000|1\.500 ?万|99000|66000|9\.900|6\.600|2352900|235\.29|21491400|28492000|成本（元）|毛利|销售额|金额万元|货值/;
const mark = { '': /自营|贸易分公司/, [J]: /集采/, [H]: /本部|物资贸易总部/ };
(async () => {
  A.reset();
  const QTY = [['getStock', {}], ['getRunout', {}], ['getHolding', {}], ['getInboundBatches', win], ['getOutbound', win], ['getArrivals', { date: A.dayStr(8) }], ['getPlanProgress', {}], ['getApprovals', {}]];
  console.log('一、数量类工具 × 四种库管 × 三家（点名一家）');
  const grid = {};
  for (const [kid, kn, ku] of KEEPERS) for (const [t, a] of QTY) {
    const e = (ku === '' && ['getHolding', 'getPlanProgress', 'getApprovals'].indexOf(t) >= 0) ? [1, 0, 0] : EXPECT[ku];   // 问1083：审核裁①（11-13，问1004）起共用库管点名集采／本部问库龄占用、在途计划卡、待批计划一律固定句拒，只自营通；旧判据（问1018）三家通已被后令取代
    const cells = [];
    for (const b of FAM) {
      const r = await A.toolCall(kid, t, Object.assign({ unit: b || '贸易分公司' }, a));
      const bs = A.booksIn(r), hit = bs.indexOf(NAME[b]) >= 0, leak = bs.filter(x => x !== NAME[b]);
      cells.push({ b, hit, leak, refused: !!(r && r.refused), marked: mark[b].test(String((r && r.text) || '')), money: MONEY_RE.test(str(r)) });
    }
    grid[kid + '|' + t] = cells;
    ok(cells.every((c, i) => (c.hit ? 1 : 0) === e[i]), kn + ' ' + t + '：该是 ' + e.map(v => v ? '通' : '拒').join(' ') + '，实际 ' + cells.map(c => NAME[c.b] + (c.hit ? '通' : c.refused ? '拒' : '空')).join(' '));
    ok(cells.every(c => !c.leak.length), kn + ' ' + t + '：一次只出点名那本账（串：' + cells.map(c => c.leak.join('')).join('｜') + '）');
    ok(cells.filter(c => c.hit).every(c => c.marked), kn + ' ' + t + '：答出来的每回都标了账本（没标：' + cells.filter(c => c.hit && !c.marked).map(c => NAME[c.b]).join('、') + '）');
    ok(cells.every(c => !c.money), kn + ' ' + t + '：回包不带金额');
  }
  console.log('\n二、不点名时：库管问库存不该只答一本还不说是哪本');
  for (const [kid, kn] of KEEPERS) {
    const r = await A.toolCall(kid, 'getStock', {}), bs = A.booksIn(r), tx = String((r && r.text) || '');
    const want = EXPECT[KEEPERS.find(k => k[0] === kid)[2]].map((v, i) => v ? ['自营', '集采', '本部'][i] : '').filter(Boolean);   // 问1018 补：只列够得着的账，一本也不多（贸易库管＝自营＋本部）
    ok(bs.join() === want.join() && want.every(n => mark[FAM[['自营', '集采', '本部'].indexOf(n)]].test(tx)), kn + ' 不点名问库存：该分列「' + want.join('、') + '」且每本标账本（见到：' + bs.join('、') + '；原话：' + tx.slice(0, 40) + '）');
    ok(!/16960|16870|15050|14960|6520|8620/.test(str(r)), kn + ' 不点名问库存：没有把两三家吨数加成一个数');
  }
  console.log('\n三、车趟（点车牌）三家都能查、各标各的');
  for (const [kid, kn, ku] of KEEPERS) {
    const got = [], e = EXPECT[ku];
    for (const b of FAM) { const r = await A.toolCall(kid, 'getVehicleTrips', Object.assign({ truck: '晋B' + TOK[b] + '1' }, win)); got.push(A.booksIn(r.table || []).join('') || '空'); }   // 只认表里的趟次：回包文字会回显问的车牌，拒答句也带记号（问1004-54 反证没咬住的根因）
    ok(got.map(g => g === '空' ? 0 : 1).join() === e.join() && got.every((g, i) => g === '空' || g === ['自营', '集采', '本部'][i]), kn + ' 查三家的车：该是 ' + e.map(v => v ? '通' : '拒').join(' ') + '，实际 ' + got.join(' '));
  }
  console.log('\n四、金额类：经整条问答（模型选了金额工具）库管拿不到钱');
  for (const [kid, kn] of KEEPERS) for (const [t, q] of [['getMargin', '这个月毛利多少'], ['getSales', '这个月卖了多少钱'], ['getUnbilled', '还有多少没开票'], ['getBizSummary', '本周经营简报'], ['getStockValue', '库存货值多少'], ['getPurchasePrice', '采购价多少'], ['getReceivables', '回款多少']]) {
    const x = await A.askTool(kid, q, t, {});
    ok(!MONEY_RE.test(x.all.replace(/你的岗位没有这项权限|看不了/g, '')), kn + ' 问「' + q + '」（' + t + '）：回包和模型看到的工具结果里没有金额' + (MONEY_RE.test(x.all) ? '（见到：' + (x.all.match(MONEY_RE) || [''])[0] + '）' : ''));
  }
  console.log('\n五、工具层直调金额工具（不经问答闸）：库管也该被拒');
  for (const [kid, kn] of KEEPERS) {
    const leak = [];
    for (const t of ['getMargin', 'getSales', 'getUnbilled', 'getBizSummary', 'getSpecPriority', 'getMySales', 'getMyProfit']) { if (!A.asst.TOOLS[t]) continue; const r = await A.toolCall(kid, t, {}); if (MONEY_RE.test(str(r)) || /每日利息/.test(str(r))) leak.push(t); }
    ok(leak.length === 0, kn + ' 工具层金额类全拒（漏：' + leak.join('、') + '）');
  }
  console.log('\n六、点名别家账的问法：够得着的账进模型，够不着的被固定句挡住');
  for (const [kid, kn, ku] of KEEPERS) for (const [q, bi] of [['集采现在库存多少吨', 1], ['本部现在库存多少吨', 2]]) {
    const x = await A.askSay(kid, q), want = !!EXPECT[ku][bi];
    ok(x.modelCalled === want, kn + ' 问「' + q + '」：该' + (want ? '进模型' : '被固定句挡住') + '，实际' + (x.modelCalled ? '进模型' : '被挡：' + x.text.slice(0, 30)));
  }
  console.log('\n七、经整条问答取集采、本部库存：够得着的拿到吨数且不带别账，够不着的拿不到');
  for (const [kid, kn, ku] of KEEPERS) for (const b of [J, H]) {
    const want = EXPECT[ku][b === J ? 1 : 2] ? NAME[b] : '';
    const x = await A.askTool(kid, NAME[b] + '现在库存多少吨', 'getStock', { unit: b });
    const bs = A.booksIn(x.seen.join('\n'));
    ok(bs.join() === want, kn + ' 问' + NAME[b] + '库存：模型拿到的工具结果该是「' + (want || '空') + '」，实际「' + (bs.join('、') || '空') + '」');
  }
  console.log('\n八、共用库管点名集采／本部账：放行清单之外的意图（价格、计划、日报、单据）必须拦下');
  for (const t of ['getPrices', 'getMyPlans', 'draftPlan', 'getDaily', 'findDoc', 'getDocStatus']) {
    if (!A.asst.TOOLS[t]) continue;
    for (const b of [J, H]) { const r = await A.toolCall('o-uk', t, { unit: b }); ok(!!(r && r.refused), '空单位库管 ' + t + ' 点' + NAME[b] + '：拦下（' + String((r && r.text) || '').slice(0, 24) + '）'); }
  }
  A.finish('d7196' + (process.env.MUT ? '（反证 ' + process.env.MUT + '）' : ''));
})().catch(e => { console.log('d7196 异常：' + (e && e.stack || e)); process.exit(2); });
