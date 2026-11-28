'use strict';
// -*- coding: utf-8 -*-
// d5627 · 问452 补漏三：settle csUnitOfCaller 读人失败即关——原来 findActive 抛错就回 ''，集采、本部各岗回落成自营口径（库管回落成看三家），
//   清单对库存拿到别家结存、集采本部物采绕过「内部寄存货不核发票」闸
//   用户 11-02 原话：「集采，山晋，本部自营，必须有各自的库存各自的账，以人员为基础进行数据隔离」
//   判据：① 正常读人时三家各岗 lookupStock 结存照 d5624 口径（防拦多）；
//         ② 注入「csUnitOfCaller 里读人抛错」后，三家各岗（含运维）lookupStock 一律 ok:false、不给 rows；集采、本部物采 parse 一律 ok:false 且不进解析
//   反证（必须变红）：D5627_MUT=0 把 csUnitOfCaller 的 catch 改回 return ''
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5627_q452b_settle_failclosed.js
const F = require('./q452_fixture');
const { L, S, H, J, reset, ok, finish, call } = F;
const XLSX = require('xlsx-js-style');
const MUTS = [
  ['M0 读人失败回落成空单位', "} catch (e) { throw new Error('暂时读不到账号信息，请稍后再试'); }   // 2026-11-02 问452", "} catch (e) { return ''; }   // 2026-11-02 问452"]
];
const MI = process.env.D5627_MUT ? Number(process.env.D5627_MUT) : -1;
const FAULT = { from: "const u = await findActive(cloud.getWXContext().OPENID);\n    return u && ['sales', 'purchase', 'keeper', 'boss']", to: "const u = await (async () => { throw new Error('lab 注入：users 读失败'); })();\n    return u && ['sales', 'purchase', 'keeper', 'boss']" };
const mut = MI >= 0 ? [{ from: MUTS[MI][1], to: MUTS[MI][2] }] : [];
const st = L.load('cloudfunctions/settle/index.js', { replace: mut });
const stF = L.load('cloudfunctions/settle/index.js', { replace: mut.concat([FAULT]) });
const FILE = 'cloud://cloud-test.bucket/lookup/q452b.xlsx';
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['规格', '吨'], ['Φ20×12000', 1], ['Φ12×12000', 1], ['Φ25×9000', 1], ['Φ28×9000', 1]]), 'S');
const BUF = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
L.stub.downloadFile = async ({ fileID }) => { if (String(fileID).indexOf('q452b.xlsx') < 0) throw new Error('lab 云存储里没有 ' + fileID); return { fileContent: BUF }; };
const EXP = { '': [1, 10, 0, 0], [J]: [2, 0, 7, 0], [H]: [4, 0, 0, 5], ALL: [7, 10, 7, 5] };
const MSG = '暂时读不到账号信息，请稍后再试';
(async () => {
  console.log('\n【d5627】问452 补漏三 settle 读人失败即关' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  reset();
  S.__env = 'cloud-test';
  const O = (id, ow, spec, w) => Object.assign({ _id: id, mode: 'in', date: '2026-10-20', items: [{ spec: spec, weight: w }] }, ow ? { stockOwner: ow } : {});
  S.orders = [O('a1', '', 'Φ20×12000', 1), O('a2', '', 'Φ12×12000', 10),
    O('b1', J, 'Φ20×12000', 2), O('b2', J, 'Φ25×9000', 7),
    O('c1', H, 'Φ20×12000', 4), O('c2', H, 'Φ28×9000', 5)];
  const cases = [['o-sb', '', '自营业务经理'], ['o-pb', '', '自营物采'], ['o-a', 'ALL', '运维（问454 三家）'], ['o-kb', 'ALL', '自营库管'],
    ['o-sj', J, '集采业务经理'], ['o-pj', J, '集采物采'], ['o-kj', J, '集采库管'],
    ['o-sh', H, '本部业务经理'], ['o-ph', H, '本部物采'], ['o-kh', H, '本部库管']];
  // ① 正常读人：防拦多
  for (const [who, key, label] of cases) {
    const r = await call(st, who, { action: 'lookupStock', fileID: FILE });
    const got = r && r.ok === true ? (r.rows || []).map(x => x.stock) : null;
    ok(got && JSON.stringify(got) === JSON.stringify(EXP[key]), '正常 ' + label + ' 结存 ＝ ' + EXP[key].join('/') + (got && JSON.stringify(got) === JSON.stringify(EXP[key]) ? '' : '　实得 ' + (got ? got.join('/') : (r && (r.msg || r.thrown)))));
  }
  // ② 读人抛错：一律拒，不给结存
  for (const [who, key, label] of cases) {
    const r = await call(stF, who, { action: 'lookupStock', fileID: FILE });
    ok(r && r.ok === false && !r.rows && r.msg === MSG, '读人失败 ' + label + ' 清单对库存 拒' + (r && r.ok ? '　放行了 ' + (r.rows || []).map(x => x.stock).join('/') : '　' + (r && (r.msg || r.thrown))));
  }
  // ③ 读人抛错：集采、本部物采 parse 不许绕过「内部寄存货不核发票」闸进解析
  for (const [who, label] of [['o-pj', '集采物采'], ['o-ph', '本部物采']]) {
    const r = await call(stF, who, { action: 'parse', fileID: FILE });
    ok(r && r.ok === false && r.msg === MSG, '读人失败 ' + label + ' 解析结算单 拒在闸前　' + (r && (r.msg || r.thrown || (r.ok ? '放行了' : ''))));
  }
  // 问753（问524／526 本部同集采）：正常读人时集采、本部物采 parse 都不再被旧「内部寄存货不核发票」闸挡，进到解析（假文件无数据行才止步）；旧断言「照旧拒」作废，改为严格的新口径
  for (const [who, label] of [['o-pj', '集采物采'], ['o-ph', '本部物采']]) {
    const r = await call(st, who, { action: 'parse', fileID: FILE });
    ok(r && r.ok === false && r.msg !== '内部寄存货不核发票、不回填结算价' && /未读取到数据行/.test(String(r.msg)), '正常 ' + label + ' 解析结算单 放进解析（实得「' + (r && r.msg) + '」）');
  }
  finish('d5627 问452 补漏三 settle 读人失败即关');
})();
