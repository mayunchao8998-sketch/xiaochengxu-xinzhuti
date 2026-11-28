// -*- coding: utf-8 -*-
// 演练 d7991 · 问1172：台账选「本部」账，货值按本部单自己算 FIFO（Φ16 未结算：指导价 − 103 暂估），不报缺价。
// 断言：①本部账货值＝34.51×3032、不缺价；②自营账不含这张单；③集采账带钱、货值行不再被 noMoney 隐藏；④反证：撤修（不清货主）必红。
const assert = require('assert'), fs = require('fs'), path = require('path');
const { mkPage, ROOT } = require('./mpload');
const tick = () => new Promise(r => setImmediate(r));
let fail = 0;
const ok = (n, c, m) => { if (c) console.log('  ✅ ' + n); else { fail++; console.log('  ❌ ' + n + (m ? '：' + m : '')); } };
const SPEC = 'Φ16×12米';
const prices = [{ date: '2026-11-12', spread: 103, diameter: 16, category: '螺纹钢', label: 'Φ16', mill: 3135, net: 3032, price: 3032 }];
const mkOrder = owner => ({ _id: 'o1', code: 'RK20261112-001', mode: 'in', date: '2026-11-12', voided: false, stockOwner: owner, items: [{ spec: SPEC, weight: 34.51, settled: false }] });
async function run(book, orders, mutate) {
  const h = {
    call: async a => a === 'qLedger' ? { pre: [], cur: [{ _id: SPEC, inW: 34.51, outW: 0 }], start: '2026-11-01', end: '2026-11-30' } : null,
    loadPriced: async () => ({ orders: orders, prices: prices })
  };
  const CBF = path.join(ROOT, 'utils/curbook.js'), CB = require(CBF);
  h.cache = {}; h.cache[CBF] = { exports: CB };   // 页面与演练共用同一份 curbook
  const p = mkPage('pages/list/index.js', h);
  CB.set(book === 2 ? '物资贸易总部' : book === 3 ? '集采分公司' : 'self');   // 问1300-11：流水、台账只跟看板当前账（2＝本部、3＝集采、其余自营）
  p.setData({ ym: '2026-11' });
  p.loadLedger(); for (let i = 0; i < 6; i++) await tick();
  return p.data;
}
(async () => {
  const hq = await run(2, [mkOrder('物资贸易总部')]);
  const row = (hq.ledger || [])[0] || {};
  ok('本部账：有台账行、Φ16 在库 34.510 吨', (hq.ledger || []).length === 1 && row.end === '34.510', JSON.stringify(row));
  ok('本部账：货值＝34.51×3032＝104634.32 元', row.amt === (34.51 * 3032).toFixed(2), 'amt=' + row.amt);
  ok('本部账：不报缺价（noP 假、缺价规格数 0）', row.noP === false && hq.ledgerNoPrice === 0, 'noP=' + row.noP + ' ledgerNoPrice=' + hq.ledgerNoPrice);
  ok('本部账：均价＝3032 元/吨', String(row.unit).replace(/,/g, '') === '3032', row.unit);
  const self = await run(1, [mkOrder('物资贸易总部')]);
  const sr = (self.ledger || [])[0] || {};
  ok('自营账：本部单不混入（货值空、仍照旧缺价）', !(Number(sr.amt) > 0) && sr.noP === true, JSON.stringify({ amt: sr.amt, noP: sr.noP }));
  const wxml = fs.readFileSync(path.join(ROOT, 'pages/list/index.wxml'), 'utf8');
  ok('集采带钱：货值行不再按 noMoney 隐藏，且仍渲染', !/noMoney/.test(wxml) && (wxml.match(/data-i="(-1|\{\{index\}\})" bindtap="openLed"/g) || []).length >= 2 && /在库货值（万元）/.test(wxml));
  // 自营单本身：自营账有价照算
  const own = await run(1, [mkOrder('')]);
  ok('自营账：自营入库单照常算 34.51×3032', (own.ledger || [])[0] && own.ledger[0].amt === (34.51 * 3032).toFixed(2), JSON.stringify((own.ledger || [])[0] && own.ledger[0].amt));
  // 反证：撤修（不清货主）本部账必缺价
  const js = fs.readFileSync(path.join(ROOT, 'pages/list/index.js'), 'utf8');
  // 问1201：不再清货主标记，本账按 book 参数进 FIFO；旧的「清货主再进 FIFO」写法出现即红
  const strip = /stockOwner:\s*''\s*\}\)/;
  ok('源码按 book 取本账、不清货主（反证锚点）', /stockRemain\(ledOrders, buyData\.prices, undefined, \(bkOwner && bkOwner !== 'self'\) \? bkOwner : ''\)/.test(js) && !strip.test(js));
  const lg = fs.readFileSync(path.join(ROOT, 'pages/list-tool/logic.js'), 'utf8');
  ok('生成物 list-tool 同步', /stockRemain\(ledOrders, buyData\.prices, undefined, \(bkOwner && bkOwner !== 'self'\) \? bkOwner : ''\)/.test(lg) && !strip.test(lg));
  const inv = fs.readFileSync(path.join(ROOT, 'pages/inventory/index.js'), 'utf8');
  ok('库存页：本账按 book 进 FIFO、不清货主', /stockRemain\(fifoOrders, prices, undefined, bk1201\)/.test(inv) && /batchLots\(fifoOrders, prices, \{[^}]*book: bk1201/.test(inv) && !/fifoOrders\s*=[^;]*stockOwner:\s*''/.test(inv));
  const lx = fs.readFileSync(path.join(ROOT, '..', 'cloudfunctions/export/listx.js'), 'utf8');
  ok('导出库存表：本账按 book 进 FIFO、不清货主', /stockRemain\(fifoOrd, prices, undefined, bk1201\)/.test(lx) && /stockLayers\(fifoOrd, prices, undefined, bk1201\)/.test(lx) && !/fifoOrd\s*=[^;]*stockOwner:\s*''/.test(lx));
  console.log(fail ? '\n❌ d7991 有 ' + fail + ' 处不对' : '\n✅ d7991 全部通过');
  process.exit(fail ? 1 : 0);
})();
