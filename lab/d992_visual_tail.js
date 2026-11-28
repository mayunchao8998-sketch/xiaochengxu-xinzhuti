const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '../miniprogram/pages');
const read = (p, ext) => fs.readFileSync(path.join(root, p, 'index.' + ext), 'utf8');
function page(p, lite) {
  let def; const alerts = [];
  const unknown = Object.assign(new Error('还没确认是否提交上'), { unknown: true, reqId: 'same-request' });
  vm.runInNewContext(read(p, 'js'), {
    Page: x => { def = x; }, console: { error() {} },
    wx: { hideLoading() {}, showToast() {} },
    require: name => {
      if (name.endsWith('/api.js')) return { call: () => Promise.resolve(null), modal() {}, alert: (...args) => alerts.push(args) };
      if (name.endsWith('/submitFlow.js')) return { submitFlow: () => Promise.reject(unknown) };
      if (name.endsWith('/role.js')) return { isPurchase: () => true, isSales: () => true };
      if (name.endsWith('/board4.js')) return { lite: () => lite };
      if (name.endsWith('/fmt.js')) return { money: String };
      return {};
    }
  });
  def.data = Object.assign({}, def.data);
  def.setData = x => Object.assign(def.data, x);
  return { def, alerts, unknown };
}
const drain = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
(async () => {
  const { def: mill, alerts, unknown } = page('millstock', true);
  mill.onLoad(); await drain();
  // 2026-10-10 对齐：millstock 已按 f7009793 有意回退到 117d150（闻喜库零差异，依据待用户定 20261004 §32），
  // 被撤销的 Codex 版 lite 低端机降级（data.lite / 三态 alert / .lite 样式）不再断言；只守回退后仍在的未明保留与忙态。
  assert.strictEqual(mill.data.lite, undefined, '回退后的 millstock 没有 lite 字段（117d150 原样）');
  const text = '9.18\n盘螺Φ6 123';
  mill.parseText = () => [{ cat: '盘螺', name: 'Φ6', stock: 123 }];
  Object.assign(mill.data, { impOpen: true, impText: text });
  mill.doImport(); await drain();
  assert.strictEqual(mill.data.impText, text, '未明保留粘贴输入');
  assert.strictEqual(mill.data.impOpen, true, '未明保留粘贴半屏');
  assert.strictEqual(mill.data.importing, false, '未明解除忙态');
  assert.strictEqual(alerts.length, 0, '117d150 原样：未明只写 impErr、不弹共用三条出路（该弹窗属被撤销版本）');
  assert(mill.data.impErr, '未明时给出错误提示');
  const rows = [{ uid: 'x', cat: '螺纹钢', name: 'Φ12×12米', multi: true, e4: 12, e5: 34, ty: 56 }];
  Object.assign(mill.data, { step: 'ocrConfirm', ocrRows: rows, ocrDate: '9.18' });
  mill.confirmMill(); await drain();
  assert.strictEqual(mill.data.ocrRows, rows, '未明保留人工订正的库存行');
  assert.strictEqual(mill.data.step, 'ocrConfirm');
  assert.strictEqual(mill.data.ocrBusy, false);
  assert.strictEqual(alerts.length, 0);
  assert(mill.data.ocrErr, '核对表未明时给出错误提示');
  const sale = page('saleinvoice', false);
  sale.def.fail(sale.unknown);
  assert.strictEqual(sale.alerts.length, 1);
  // 2026-10-10 对齐：销项发票页结果未明已定为 alert('', err, { form: true })（wsf ⑥补、§八-48，d782 第 43 行同口径；23a2122a 恢复）；原「按钮类标题」断言过时
  assert(!(sale.alerts[0][2] && sale.alerts[0][2].form), '销项发票结果未明不带 form 标记（问085-e3 照 24 预览帧6）');
  // millstock 的 wxml/wxss lite 断言随被撤销版本一并移除（f7009793）；零差异由 d869 守
  for (const p of ['planexport', 'pickup-tool']) assert(/\.lite \.bp-hd::before\s*\{\s*display:\s*none/.test(read(p, 'wxss')), p + ' lite 不留高光');
  assert(!/applied\.cars[^\n]*·[^\n]*applied\.amountText/.test(read('invoice', 'wxml')), '核销成功两个数字分格');
  console.log('d992 视觉尾项：未明输入保留、按钮口径、lite 末态及数字分格通过');
})().catch(e => { console.error(e); process.exitCode = 1; });
