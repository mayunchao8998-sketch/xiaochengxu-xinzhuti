// d1876 · E04／E03 前端接线：每个页面的 data-k 都对应云函数 listx 的 kind；list 导出传 cust／spec
// 用法：node lab/d1876_listx_wiring.js     撤修：D1870_REVERT=1
const fs = require('fs'), path = require('path');
const C = require('./d1870_common'); const { ok } = C;
const root = path.join(__dirname, '..');
const LX = require(path.join(root, 'cloudfunctions/export/listx.js'));
const pages = { settle: ['settle_todo', 'settle_done'], saleinvoice: ['inv_todo', 'inv_done'], inventory: ['inventory'], profit: ['profit'], climit: ['climit'], prices: ['prices'], vehicle: ['vehicle'] };
for (const p of Object.keys(pages)) {
  const w = fs.readFileSync(path.join(root, 'miniprogram/pages', p, 'index.wxml'), 'utf8');
  const j = fs.readFileSync(path.join(root, 'miniprogram/pages', p, 'index.js'), 'utf8');
  ok('f1', /exportListX/.test(w) && /exportListX\s*\(/.test(j), p + '：按钮与方法都在');
  for (const k of pages[p]) ok('f1', (w + j).indexOf(k) >= 0 && typeof LX.allowed === 'function' && LX.allowed(k, 'boss') !== undefined && Object.prototype.hasOwnProperty.call(LX.ROLES, k), p + '：kind ' + k + ' 在页面里且云端认');
}
// 2026-10-16 审核裁定（用户令「闻喜库保持原状、零改动」）：millstock 不接列表导出，页面恢复 117d150 原状；
//   服务端 listx 的 kind 'mill' 仍留着，调用方是 AI 的 exportFile（cloudfunctions/ai/exportx.js 的 LISTX 目录；d1900／d1903 在测），不是页面
const millFrozen = (w, j) => !/exportListX|xbtn|data-k="mill"/.test(w) && !/exportListX|type: 'listx'/.test(j);
{ const w = fs.readFileSync(path.join(root, 'miniprogram/pages/millstock/index.wxml'), 'utf8'), j = fs.readFileSync(path.join(root, 'miniprogram/pages/millstock/index.js'), 'utf8');
  ok('f3', millFrozen(w, j), 'millstock（闻喜库名下）不接列表导出，页面保持原状');
  ok('f3', !millFrozen(w + '<view catchtap="exportListX" data-k="mill"></view>', j), '反证：把导出按钮加回 millstock → 红');
  ok('f3', !millFrozen(w, j + "\n exportListX(e){ const ex = { type: 'listx', kind: 'mill' }; }"), '反证：把导出方法加回 millstock → 红');
  ok('f3', Object.prototype.hasOwnProperty.call(LX.ROLES, 'mill') && /mill:\s*'钢厂库存'/.test(fs.readFileSync(path.join(root, 'cloudfunctions/ai/exportx.js'), 'utf8')), "服务端 listx 的 'mill' 仍在，AI exportFile 目录也认（留给 AI 路径）"); }
// 问1184-02：pages/unitstock 页面已删（B组退役清单），服务端 listx 的 unit_bal／unit_flow 仍在，改钉服务端
ok('f1', ['unit_bal', 'unit_flow'].every(k => Object.prototype.hasOwnProperty.call(LX.ROLES, k)), '服务端 listx 仍有 unit_bal／unit_flow（页面已删，接线只剩服务端）');
const lj = fs.readFileSync(path.join(root, 'miniprogram/pages/list/index.js'), 'utf8');
ok('f2', (lj.match(/ex\.cust\s*=\s*this\.data\.fCust/g) || []).length >= 2 && (lj.match(/ex\.spec\s*=\s*this\.data\.fSpec/g) || []).length >= 2, 'list 导出带 cust／spec');
C.done('d1876');
