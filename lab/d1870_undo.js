// 撤修表：[文件结尾, 现行文本, 撤回后的原文]。D1870_REVERT=1 时内存里换回再跑，必须红
module.exports = [
  ['cloudfunctions/export/index.js', "if (nCust) orders = orders.filter(function (o) { return String(o.party || '') === nCust; });", "/* 撤修：不收窄客户 */"],
  ['cloudfunctions/export/index.js', "if (!LX.allowed(kind, _role)) return { ok: false, msg: '无权限或不存在' };", "/* 撤修：不过二道角色闸 */"],
  ['cloudfunctions/export/index.js', "type === 'listx' ? '厂边库' : WH", "WH"],
  ['cloudfunctions/export/listx.js', "if (hit.length) l = hit;", "/* 撤修：未开票不按买方收窄 */"],
  ['cloudfunctions/export/listx.js', "inv_done: ['sales', 'boss', 'admin'],", "inv_done: ['sales', 'boss', 'admin', 'purchase'],"],
  ['miniprogram/pages/saleinvoice/index.wxml', "wx:if=\"{{!noPerm && (canWrite || doneList.length)}}\"", "wx:if=\"{{!canWrite && doneList.length}}\""],
  ['miniprogram/pages/saleinvoice/index.js', "ex.buyer = String(this.data.cur.buyer);", "void 0;"],
  ['miniprogram/pages/list/index.js', "ymTouched: true, fCust: '', fSpec: '', fOpen: '', fSel: '' });", "ymTouched: true });"],
  ['miniprogram/pages/list/index.js', "' 月', fCust: '', fSpec: '', fOpen: '', fSel: '' });", "' 月' });"]
];
