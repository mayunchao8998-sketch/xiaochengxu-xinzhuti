// -*- coding: utf-8 -*-
'use strict';
// d7961 问1184-02（裁定2：问358 废）：自营、集采、本部三家入库一样「待采购结算」、一样核票，不再有「内部寄存入库登记完即已完成」的特例。
// 取代 d5041（它断言旧问358 口径，随寄存货取消退役）。只许加严。反证：把旧特例装回去必须红。
const fs = require('fs'), path = require('path');
const R = p => path.join(__dirname, '..', p);
const srcOf = f => fs.readFileSync(R(f), 'utf8');
let bad = 0;
const ok = (c, m) => { if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } };
const OLD = "if (o.stockOwner && !o.stockHost) return mk('completed');";
const FILES = ['miniprogram/utils/state12.js', 'cloudfunctions/api/state12.js', 'cloudfunctions/ai/state12.js', 'cloudfunctions/dailyExportMail/state12.js'];
FILES.forEach(f => ok(!srcOf(f).includes(OLD), f + '：没有「寄存入库直接已完成」特例'));
['集中采购分公司', '物资贸易总部', ''].forEach(book => {
  const S = require(R('cloudfunctions/api/state12.js'));
  const o = { mode: 'in', status: 'registered' }; if (book) o.stockOwner = book;
  ok(S.of('order', o).code === 'purchase_settle', '入库单（账：' + (book || '自营') + '）未结算 → 待采购结算');
  ok(S.of('order', Object.assign({ settleStatus: 'settled' }, o)).code === 'completed', '入库单（账：' + (book || '自营') + '）已结算 → 已完成');
});
// 反证：把旧特例装回去，集采入库就会不经结算直接完成——断言必须能看出来
{
  const s = srcOf('cloudfunctions/api/state12.js'), anchor = "mk('purchase_settle', 'purchase', '结算完即完成')";
  ok(s.includes(anchor), '反证锚点在');
  const mut = s.replace(/(function of\([^)]*\)\s*\{)/, '$1\n' + OLD.replace("'completed')", "'completed')") );
  ok(mut.includes(OLD), '反证：装回旧特例后文本里能被第一组断言抓到');
}
['miniprogram/utils/brief.js', 'cloudfunctions/dailyExportMail/brief.js'].forEach(f => ok(!/stockOwner\s*&&\s*!o\.stockHost/.test(srcOf(f)), f + '：待结算统计不再排除寄存单'));
['cloudfunctions/ai/mine.js', 'cloudfunctions/ai/tools2.js'].forEach(f => ok(!/!\(o\.stockOwner\s*&&\s*!o\.stockHost\)/.test(srcOf(f)), f + '：AI 待办不再排除寄存单'));
ok(!fs.existsSync(R('miniprogram/pages/unitstock')) && !fs.existsSync(R('miniprogram/pages/ext')), '寄存货页面 pages/unitstock、pages/ext 已删');
console.log(bad ? '✗ d7961 红 ' + bad : '✓ d7961 全绿');
process.exit(bad ? 1 : 0);
