'use strict';
// -*- coding: utf-8 -*-
// d5624 · 问452 第 7 条（settle 侧）：清单对库存 lookupStock 三本账不相加
//   用户 11-02 原话：「集采，山晋，本部自营，必须有各自的库存各自的账，以人员为基础进行数据隔离」；库管照第 6 条「库管用的一个」看库房全部
//   修前：stockBySpec 把三家入出库全加在一起，集采业务经理上传清单能看到自营、本部的结存吨数
//   判据：三家各岗交叉上传同一张清单（Φ20 三家都有，吨数 1／2／4 可区分；Φ12 只自营、Φ25 只集采、Φ28 只本部）——
//         自营业务经理、物采、领导只得自营数；两家各岗只得本家数；自营库管得三家合计；
//         问454（11-02 用户「运维需要要看到全部的」）：运维改钉得三家合计（原钉「运维只得自营」按新口径改）
//   反证：D5624_MUT=0 把 lookupStock 改回修前 stockBySpec()（全库合计），非库管各岗必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5624_q452_settle_lookup_stock.js
const F = require('./q452_fixture');
const { L, S, H, J, reset, ok, finish, call } = F;
const XLSX = require('xlsx-js-style');
const MUTS = [
  ['M0 清单对库存回到全库合计', "stock = await stockBySpec(csuL ? csuL : (_role === 'keeper' || _role === 'admin' ? undefined : ''));", "stock = await stockBySpec();"]
];
const MI = process.env.D5624_MUT ? Number(process.env.D5624_MUT) : -1;
const st = L.load('cloudfunctions/settle/index.js', { replace: MI >= 0 ? [{ from: MUTS[MI][1], to: MUTS[MI][2] }] : [] });
const FILE = 'cloud://cloud-test.bucket/lookup/q452.xlsx';
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['规格', '吨'], ['Φ20×12000', 1], ['Φ12×12000', 1], ['Φ25×9000', 1], ['Φ28×9000', 1]]), 'S');
const BUF = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
L.stub.downloadFile = async ({ fileID }) => { if (String(fileID).indexOf('q452.xlsx') < 0) throw new Error('lab 云存储里没有 ' + fileID); return { fileContent: BUF }; };
// 期望结存：Φ20 / Φ12 / Φ25 / Φ28
const EXP = { '': [1, 10, 0, 0], [J]: [2, 0, 7, 0], [H]: [4, 0, 0, 5], ALL: [7, 10, 7, 5] };
(async () => {
  console.log('\n【d5624】问452 settle 清单对库存三本账' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  reset();
  S.__env = 'cloud-test';
  const O = (id, ow, spec, w) => Object.assign({ _id: id, mode: 'in', date: '2026-10-20', items: [{ spec: spec, weight: w }] }, ow ? { stockOwner: ow } : {});
  S.orders = [O('a1', '', 'Φ20×12000', 1), O('a2', '', 'Φ12×12000', 10),
    O('b1', J, 'Φ20×12000', 2), O('b2', J, 'Φ25×9000', 7),
    O('c1', H, 'Φ20×12000', 4), O('c2', H, 'Φ28×9000', 5)];
  const cases = [['o-sb', '', '自营业务经理'], ['o-pb', '', '自营物采'], ['o-bb', '', '贸易分公司领导'], ['o-a', 'ALL', '运维（问454 三家）'], ['o-kb', 'ALL', '自营库管（库房全部）'],
    ['o-sj', J, '集采业务经理'], ['o-pj', J, '集采物采'], ['o-kj', J, '集采库管'], ['o-bj', J, '集采领导'],
    ['o-sh', H, '本部业务经理'], ['o-ph', H, '本部物采'], ['o-kh', H, '本部库管'], ['o-bh', H, '本部领导']];
  for (const [who, key, label] of cases) {
    const r = await call(st, who, { action: 'lookupStock', fileID: FILE });
    if (!r || r.ok !== true) {
      // 岗位闸本就不放的只有领导（三业务岗＋运维能用）；别的原因失败一律算红
      ok(/领导/.test(label) && r && r.ok === false && r.msg === '此操作仅限业务岗' && !r.rows, label + ' 不放行（' + (r && (r.msg || r.thrown)) + '）');
      continue;
    }
    const got = (r.rows || []).map(x => x.stock);
    const want = EXP[key];
    ok(JSON.stringify(got) === JSON.stringify(want), label + ' 结存 Φ20/Φ12/Φ25/Φ28 ＝ ' + want.join('/') + (JSON.stringify(got) === JSON.stringify(want) ? '' : '　实得 ' + got.join('/')));
  }
  finish('d5624 问452 settle 清单对库存三本账');
})();
