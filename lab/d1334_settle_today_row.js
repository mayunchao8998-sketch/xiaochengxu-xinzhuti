// d1334 · P110/P111 物采 settle 首屏「今天要处理」一行摘要（Pd 路 10-10）：定稿 settle跨岗一致 / 各岗首屏化 物采帧
// 一行取「采购单待对结算」格服务端下发的第一张单（party/code）；期次数据里没有不自编；非物采/无该格不画
const fs = require('fs'); const path = require('path');
const ROOT = process.env.PD_ROOT || path.resolve(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, 'miniprogram', f), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✗ ') + m); if (!c) bad++; };
const TC = require(path.join(ROOT, 'miniprogram/utils/todaycard.js'));
const mine = [{ label: '采购单还没跟建龙对结算', go: 'settle', n: 2, items: [{ code: 'RK1004-1', party: '供应商甲' }] }, { label: '已结算，销项发票还没开', go: 'saleinvoice', n: 3, items: [{ code: 'X1' }] }];
const cells = TC.cellsOf('settle', mine);
const row = TC.rowOf ? TC.rowOf('settle', cells) : null;
ok(row && row.title === '供应商甲' && row.sub === 'RK1004-1' && row.tag === '待对结算' && cells[row.i].go === 'settle', '有对结算格：一行＝供应商＋单号＋待对结算，i 指回该格');
ok(TC.rowOf && TC.rowOf('settle', TC.cellsOf('settle', [mine[1]])) === null, '没有对结算格（业务经理/运维）不画行');
ok(TC.rowOf && TC.rowOf('settle', TC.cellsOf('settle', [{ label: 'x', go: 'settle', n: 1, items: [] }])) === null, '服务端没给单不自编');
ok(TC.rowOf && TC.rowOf('planapprove', cells) === null, '别的页不走这里');
const J = R('pages/settle/index.js'), W = R('pages/settle/index.wxml');
ok(/todayRow: TC\.rowOf\('settle'/.test(J) && /onTodayRow\(\)/.test(J), 'settle 页接值与点击');
ok(/<todaycard [^>]*row="\{\{todayRow\}\}"[^>]*bind:row="onTodayRow"/.test(W), 'wxml 传 row、接 bind:row');
console.log(bad ? `❌ d1334 ${bad} 项不过` : '✅ d1334 全过'); process.exit(bad ? 1 : 0);
