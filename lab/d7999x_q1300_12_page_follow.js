// -*- coding: utf-8 -*-
// 演练 d7999x · 问1300-12：所有页面只跟看板当前账（curbook）。
// 静态全扫 pages/（不含闻喜库 wxtask）：无页内账分段（unitseg）、无页内货主／单位选择（ownerSeg/ownerSheet/onBookPick/expBooks）；
// 录入类页（入库、手工入、导入、提计划）出货单位／货主由 curbook 定（_bookOwnerIdx）；结算页、对账核对无页内账分段。
// 反证：往被扫的某页塞回旧写法必须变红；去掉录入页的跟随必须变红。
const fs = require('fs'), path = require('path');
const { ok, done } = require('./d2590_lib');
const M = path.join(__dirname, '..', 'miniprogram');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(path.join(M, 'pages')).filter(f => /\.(js|wxml)$/.test(f) && !/pages\/wxtask\//.test(f));
const txt = {}; files.forEach(f => { txt[path.relative(M, f)] = fs.readFileSync(f, 'utf-8'); });
const BAD = /<unitseg\b|\bonBookPick\b|\bownerSeg\b|\bownerSheet\b|\bownerOpen\b|\bexpBooks\b/;
const scan = m => Object.keys(m).filter(k => BAD.test(m[k]));
const bad0 = scan(txt);
ok(bad0.length === 0, '全站页面无页内账分段／货主选择／导出分段' + (bad0.length ? '：' + bad0.join('、') : '（扫 ' + files.length + ' 个页面文件）'));
const mut = Object.assign({}, txt); const k0 = 'pages/list/index.wxml'; mut[k0] += '<unitseg items="{{x}}"/>';
ok(scan(mut).indexOf(k0) >= 0, '反证：流水页塞回 unitseg 变红');
const mut2 = Object.assign({}, txt); mut2['pages/plan/index.js'] += '\n  ownerSeg(e) {},';
ok(scan(mut2).indexOf('pages/plan/index.js') >= 0, '反证：提计划塞回 ownerSeg 变红');
const mut3 = Object.assign({}, txt); mut3['pages/add-tool/pg-plan/index.wxml'] += '<sheet show="{{ownerSheet}}"></sheet>';
ok(scan(mut3).indexOf('pages/add-tool/pg-plan/index.wxml') >= 0, '反证：提计划镜像塞回货主半屏变红');
// 录入类：跟 curbook
const ENTRY = ['pages/add/index.js', 'pages/add-tool/logic.js', 'pages/plan/index.js', 'pages/add-tool/logic-plan.js', 'pages/import/index.js'];
ENTRY.forEach(f => {
  const s = txt[f] || '';
  const follow = x => /curbook\.js/.test(x) && /_bookOwnerIdx|findIndex/.test(x);
  ok(follow(s), f + '：出货单位／货主由 curbook 定');
  ok(!follow(s.replace(/curbook\.js/g, 'xx.js')), f + ' · 反证：不读 curbook 变红');
});
const mi = fs.readFileSync(path.join(M, 'pages/add-tool/sheets/manualin-sheet/index.js'), 'utf-8');
ok(/curbook\.js/.test(mi), '手工入半屏：单位由 curbook 定');
ok(!/curbook\.js/.test(mi.replace(/curbook\.js/g, 'x')), '手工入半屏 · 反证：不读 curbook 变红');
// 结算页、对账核对：无页内分段
['pages/settle/index.wxml', 'pages/add-tool/pg-settle/index.wxml', 'pages/import/components/stmt-check/index.wxml'].forEach(f => {
  const s = fs.readFileSync(path.join(M, f), 'utf-8');
  const f1 = x => !/<bookbar\b|sc-seg|bindtap="pickBook"/.test(x);
  ok(f1(s), f + '：无页内账分段');
  ok(!f1(s + '<bookbar bind:change="onBookChange" />'), f + ' · 反证：塞回分段变红');
});
// 问1300-04／审核裁：单据页（只看一张单：详情、改单、审批、发票、请求、核验、结算）不上 bookbar；列表／汇总页保留
const DOCP = ['detail', 'docedit', 'approve', 'planapprove', 'invoice', 'request', 'reqverify', 'settle'];
const LISTP = ['binder', 'custbook', 'dayin', 'inventory', 'ledgerdraft', 'losspending', 'notices', 'pickup-tool', 'planexport', 'planimp', 'prices', 'profit', 'recap', 'report', 'saleinvoice', 'search', 'sfc', 'vehicle'];
const barTxt = n => fs.readFileSync(path.join(M, 'pages', n, 'index.wxml'), 'utf-8');
const hasBar = x => /<bookbar\b/.test(x);
DOCP.forEach(n => {
  ok(!hasBar(barTxt(n)), 'pages/' + n + '：单据页无 bookbar');
  ok(hasBar(barTxt(n) + '<bookbar bind:change="onBookChange" />'), 'pages/' + n + ' · 反证：加上 bookbar 变红');
});
LISTP.forEach(n => {
  ok(hasBar(barTxt(n)), 'pages/' + n + '：列表／汇总页有 bookbar');
  ok(!hasBar(barTxt(n).replace(/<bookbar/g, '<xx')), 'pages/' + n + ' · 反证：去掉 bookbar 变红');
});
done('d7999x');
