// -*- coding: utf-8 -*-
// d5660 · 问448 库存台账：去「在库均价」，期末结存按先进先出拆到每个没出完的入库批次（入库日期、该批进价、剩余吨、该批成本）
// 用闻喜库 10 月的合成数据真跑一遍 export 的 ledger：断言＋撤修反证；SAMPLE_OUT=<目录> 时把 boss 视角的台账另存一份样表给用户看。
// 钉死：①表头没有「均价」②批次吨之和＝期末结存、批次成本之和＝规格行在库成本 ③批次按入库先后排、每批有入库日期和进价
//   ④库管（noMoney）批次行不印钱 ⑤文件名带日期 ⑥日报邮件 exportCore 同样改了
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./lib_d313x');
const MUTS = {
  nobatch: ['cloudfunctions/export/index.js', "rows.push(withD(['', '\u3000\u7b2c' + (li + 1) + '\u6279'", "rows.push(withD(['', '\u3000\u7b2c0\u6279'"],
  avghead: ['cloudfunctions/export/index.js', "'\u8be5\u6279\u8fdb\u4ef7(\u5143/\u5428)', '\u672c\u671f\u91c7\u8d2d\u91d1\u989d(\u5143)'", "'\u5728\u5e93\u5747\u4ef7(\u5143/\u5428)', '\u672c\u671f\u91c7\u8d2d\u91d1\u989d(\u5143)'"],
  nopricecol: ['cloudfunctions/export/index.js', "noMoney ? '' : (priced && unit > 0 ? n2(unit) : '\u5f85\u6838')", "(priced && unit > 0 ? n2(unit) : '\u5f85\u6838')"],
  nodate: ['cloudfunctions/export/index.js', "], L.date || '\u66f4\u65e9'));", "], ''));"]
};
// load() 不走 require，所以反证用 load 的 replace 选项换源码（找不到锚点当场抛）；MUT 只在子进程里设
const M = MUTS[process.env.MUT || ''];
const fs = require('fs');
const XLSX = require('xlsx-js-style');
const { load, stub, S, as } = require('./load');
const exFn = load('cloudfunctions/export/index.js', { drop: [require('./load').FORMAL_OFF], replace: M ? [{ from: M[1], to: M[2] }] : [] });
const files = {}, names = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const aoaOf = r => { const wb = XLSX.read(files[String(r.fileID).replace('cloud://lab/', '')], { type: 'buffer' }); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); };

const SPEC = '\u03a620\u00d712000';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active' },
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active' }
  ];
  S.prices = [];
  const inn = (id, date, w, cost) => ({ _id: id, code: 'RK-' + id, mode: 'in', date: date, party: '山西建龙', truck: '晋M' + id, voided: false, photos: ['p'],
    createTime: new Date(date + 'T01:00:00Z'), items: [{ spec: SPEC, weight: w, pieces: Math.round(w * 4), settled: true, costPrice: cost, costAmount: w * cost }] });
  S.orders = [
    inn('a', '2026-10-21', 20, 3050), inn('b', '2026-10-30', 30, 3120), inn('c', '2026-10-31', 25, 3200),
    { _id: 'o1', code: 'SJTH-1', mode: 'out', wxStatus: 'done', date: '2026-10-31', party: '山西立昂', truck: '晋L1', voided: false, createTime: new Date('2026-10-31T05:00:00Z'),
      items: [{ spec: SPEC, weight: 32, pieces: 128, salePrice: 3400, saleAmount: 108800 }] }
  ];
  S.exportLogs = []; S.oplogs = [];
}
(async () => {
  seed(); as('o-b');
  const r = await exFn.main({ type: 'ledger', start: '2026-10-01', end: '2026-10-31' });
  const aoa = aoaOf(r), hd = aoa[3] || [], ci = n => hd.indexOf(n);
  const ri = aoa.findIndex(x => x[1] === SPEC), lots = [];
  for (let q = ri + 1; ri >= 0 && q < aoa.length && /^\u3000\u7b2c\d+\u6279/.test(String(aoa[q][1])); q++) lots.push(aoa[q]);
  L.ok(r && r.ok, '1 老板导出台账成功');
  L.ok(hd.join('|').indexOf('均价') < 0 && ci('该批进价（元/吨）') >= 0, '2 表头没有「均价」，有「该批进价(元/吨)」');
  L.ok(aoa.every(x => x.join('|').indexOf('均价') < 0), '3 全表任何一格都没有「均价」');
  // 入库 20+30+25＝75，出库 32：先进先出先吃 20@3050 全部＋12@3120，剩 18@3120、25@3200 → 两批共 43 吨
  L.ok(ri >= 0 && Number(aoa[ri][ci('期末结存（吨）')]) === 43, '4 规格行期末结存 43 吨（得 ' + (ri >= 0 && aoa[ri][ci('期末结存（吨）')]) + '）');
  L.ok(lots.length === 2 && String(lots[0][1]).indexOf('\u7b2c1\u6279') === 1 && String(lots[1][1]).indexOf('\u7b2c2\u6279') === 1, '5 拆成 2 个批次行，依次标第1批、第2批（得 ' + lots.length + '）');
  L.ok(lots.length === 2 && Number(lots[0][ci('有价在库（吨）')]) === 18 && String(lots[0][ci('期末结存（吨）')]) === '' && Number(lots[0][ci('该批进价（元/吨）')]) === 3120 && Number(lots[1][ci('有价在库（吨）')]) === 25 && Number(lots[1][ci('该批进价（元/吨）')]) === 3200, '6 先进先出：第 1 批 18 吨@3120（10-30），第 2 批 25 吨@3200（10-31）');
  L.ok(lots.length === 2 && lots[0][ci('进货日期')] === '2026-10-30' && lots[1][ci('进货日期')] === '2026-10-31', '7 每批写入库日期');
  const cs = lots.reduce((t, x) => t + Number(x[ci('在库成本（元）')]), 0);
  L.ok(Math.abs(cs - (18 * 3120 + 25 * 3200)) < 0.011 && Math.abs(Number(aoa[ri][ci('在库成本（元）')]) - cs) < 0.011, '8 批次成本之和＝规格行在库成本＝' + (18 * 3120 + 25 * 3200) + '（得 ' + cs + '）');
  // 库管看不到钱
  seed(); as('o-k');
  const rk = await exFn.main({ type: 'ledger', start: '2026-10-01', end: '2026-10-31' });
  const ak = aoaOf(rk), hk = ak[3] || [];
  const rik = ak.findIndex(x => x[1] === SPEC), lk = [];
  for (let q = rik + 1; rik >= 0 && q < ak.length && /^\u3000\u7b2c\d+\u6279/.test(String(ak[q][1])); q++) lk.push(ak[q]);
  // 问869-16：库管表头里「该批进价」「在库成本」整列不出（不再是空格），批次行仍有吨数
  L.ok(lk.length === 2 && hk.indexOf('该批进价（元/吨）') < 0 && hk.indexOf('在库成本（元）') < 0 && hk.indexOf('该批剩余（吨）') >= 0 && lk.every(x => x[hk.indexOf('期末结存（吨）')] === '' && Number(x[hk.indexOf('该批剩余（吨）')]) > 0), '9 库管：批次行有吨、没有进价和成本两列（整列不出）');
  // 文件名带日期
  const nm = String(r.fileID).split('/').pop();
  L.ok(/库存台账-山晋-\d{8}\.xlsx$/.test(nm), '10 文件名带账本简称和日期：' + nm);   // 问1226：文件名在表名后加账本简称（只收紧：原判据仍成立的同时必须带「山晋」）
  // 日报邮件同改
  const mc = L.src('cloudfunctions/dailyExportMail/exportCore.js');
  L.ok(mc.indexOf("'该批进价（元/吨）', '本期采购金额（元）'") >= 0 && mc.indexOf("'在库均价（元/吨）'") < 0 && mc.indexOf("'　第' + (li + 1) + '批（入库 '") >= 0, '11 日报邮件台账同样去均价、按批次');
  if (process.env.SAMPLE_OUT && !process.env.MUT) {
    seed(); as('o-b');
    const rs = await exFn.main({ type: 'ledger', start: '2026-10-01', end: '2026-10-31' });
    fs.mkdirSync(process.env.SAMPLE_OUT, { recursive: true });
    fs.writeFileSync(path.join(process.env.SAMPLE_OUT, String(rs.fileID).split('/').pop()), files[String(rs.fileID).replace('cloud://lab/', '')]);
    console.log('样表已写 ' + process.env.SAMPLE_OUT + '/' + String(rs.fileID).split('/').pop());
  }
  L.done(__filename, MUTS);
})();
