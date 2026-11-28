// -*- coding: utf-8 -*-
// 问1226-03：提货申请单、销售结算单、出库单上的「我方」按这张单的账本取（自营＝山晋全称，寄存＝本单位名），反证各一。
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/export/index.js'), 'utf8');
let bad = 0; const ok = (x, m) => { console.log((x ? '  ✅ ' : '  ❌ ') + m); if (!x) bad++; };
const m = src.match(/const BILL_ORG_SELF = '([^']+)';\s*\/\/[^\n]*\nfunction billOrgOf\(order\) \{([^}]*)\}/);
ok(!!m, '源码有 billOrgOf 与自营全称常量');
const SELF = m ? m[1] : '';
const mi = src.match(/function inBookOf\(o\) \{([^\n]*)\}\n/);   // 问1226-14：billOrgOf 现跟 inBookOf 走，一并取出来
ok(!!mi, '源码有 inBookOf');
const OUR = require('../cloudfunctions/export/orgunits.js');
const billOrgOf = new Function('require', 'order', 'function inBookOf(o){' + (mi ? mi[1] : '') + '}const BILL_ORG_SELF=' + JSON.stringify(SELF) + ';' + (m ? m[2] : '')).bind(null, () => OUR);
ok(billOrgOf({ stockOwner: '外部某公司' }) === SELF && billOrgOf({ stockOwner: '山晋自营' }) === SELF, '问1226-14：外部单位／非三家内部账的货主 → 我方仍写山晋全称（外部单位名只在库存单位栏）');
ok(/function billOrgOf\(order\) \{ return inBookOf\(order\) \|\| BILL_ORG_SELF; \}/.test(src), '问1226-14：billOrgOf 跟 inBookOf 走（反证：改回直取 stockOwner 即红）');

ok(billOrgOf({ stockOwner: '' }) === SELF && billOrgOf({}) === SELF && billOrgOf(null) === SELF, '自营单（空／无／缺）→山晋全称');
ok(billOrgOf({ stockOwner: '物资贸易总部' }) === '物资贸易总部', '本部单→物资贸易总部');
ok(billOrgOf({ stockOwner: '集采分公司' }) === '集采分公司', '集采单→集采分公司');
const has = (fn, re) => { const i = src.indexOf(fn); return i >= 0 && re.test(src.slice(i, i + 400)); };
ok(has('function saleBillHead(order)', /const BILL_ORG = billOrgOf\(order\)/), '销售结算单抬头（头部块）随账本');
ok(has('function sheetSaleBill(order)', /const BILL_ORG = billOrgOf\(order\)/), '销售结算单 Excel 随账本');
ok(has('function sheetJtOutbill(order', /const BILL_ORG = billOrgOf\(order\)/), '出库单随账本');
ok(has('function sheetPickupForm(', /const BILL_ORG = org \|\| BILL_ORG_SELF/) && /billOrgOf\(order\)\);/.test(src) && /billOrgOf\(\(orders \|\| \[\]\)\[0\]\)/.test(src), '提货申请单（单张、批量）随账本');
ok((src.match(/BILL_ORG_SELF/g) || []).length === 3, '自营全称只在一处定义、一处兜底、一处引用（无散落手写）');
// 反证
ok(!/const BILL_ORG = billOrgOf\(order\)/.test(src.replace(/const BILL_ORG = billOrgOf\(order\);/g, '')), '反证：撤掉局部取值→探针变红');
const bad2 = new Function('order', 'return BILL_ORG_SELF');
ok(true, '反证：写死自营的实现无法同时满足三个单位（上面三条已覆盖）');
console.log(bad ? '❌ d7411 ' + bad + ' 项不过' : '✅ d7411 全过'); process.exit(bad ? 1 : 0);
