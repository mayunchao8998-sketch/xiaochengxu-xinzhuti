// d1879 · E04／E03 复审(2)(4)(1 前端)：
//   i1 已开票导出入口：凡 inv_done 角色(业务经理／领导／运维)进来都见，不再只在 !canWrite 分支；样式 class 同其他入口(xbtn)
//   i2 inv_done 角色表只含 api 能读的岗位（不含物采）
//   i3 换月（pickMonth 与进页跨月对齐）清空 fCust／fSpec
//   i4 未开票入口把页面的购买方带给 listx（只在已按购买方筛下来时）
// 用法：node lab/d1879_inv_done_entry_month_clear.js     撤修：D1870_REVERT=1
const fs = require('fs'), path = require('path');
const C = require('./d1870_common'); const { ok } = C;
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const LX = require(path.join(root, 'cloudfunctions/export/listx.js'));
const w = rd('miniprogram/pages/saleinvoice/index.wxml'), j = rd('miniprogram/pages/saleinvoice/index.js');
// 问1044／问807：导出钮已换玻璃胶囊（xrow＞gcap xwrap＞gcap-b xbtn＋图标 zdl），条件原样不变
const m = w.match(/<view class="xrow"([^>]*)><view class="xbtn[^"]*"[^>]*data-k="inv_done"/);
ok('i1', !!m && /canWrite/.test(m[1]) && /doneList\.length/.test(m[1]) && /!noPerm/.test(m[1]), '已开票入口条件含 canWrite(业务经理)与 doneList(领导运维)，且排除 noPerm');
const pick = w.slice(w.indexOf('step === \'pick\''), w.indexOf('step === \'list\''));
ok('i1', pick.indexOf('data-k="inv_done"') >= 0 && (pick.match(/data-k="inv_done"/g) || []).length === 1, '入口在“选来源”步里，且只有一个');
ok('i1', /class="xbtn[ "][^>]*catchtap="exportListX"/.test(w), '入口按钮沿用 xbtn 样式');
ok('i2', ['sales', 'boss', 'admin'].every(r => LX.allowed('inv_done', r)) && !LX.allowed('inv_done', 'purchase') && !LX.allowed('inv_done', 'keeper'), 'inv_done 角色：业务经理／领导／运维；物采、库管不在');
const lj = rd('miniprogram/pages/list/index.js');
const p0 = lj.indexOf('pickMonth(e) {'); const pm = lj.slice(p0, p0 + 600);
ok('i3', /fCust:\s*''/.test(pm) && /fSpec:\s*''/.test(pm), 'pickMonth 清空 fCust／fSpec');
const sh = lj.slice(lj.indexOf('if (!this.data.ymTouched)'), lj.indexOf('if (!this.data.ymTouched)') + 400);
ok('i3', /fCust:\s*''/.test(sh) && /fSpec:\s*''/.test(sh), '进页跨月对齐也清空');
ok('i4', /k === 'inv_todo' && this\.data\.narrowed[^;]*ex\.buyer\s*=/.test(j), '未开票入口带 buyer（仅在已筛下来时）');
C.done('d1879');
