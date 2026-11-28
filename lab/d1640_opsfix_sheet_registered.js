// d1640 · F1 路 1（P119/P123 真故障）：opsfix 里用了 <sheet> 的页，json 必须注册 sheet，否则真机半屏不弹
// 反证：json 改回 usingComponents:{} 必红；修前（c0400557）plan.json / phone.json 就是 {}
const F = require('./_f1x');
const files = ['miniprogram/pages/opsfix/plan.json', 'miniprogram/pages/opsfix/phone.json', 'miniprogram/pages/opsfix/plan.wxml', 'miniprogram/pages/opsfix/phone.wxml', 'miniprogram/pages/climit/index.json'];
const reg = s => { try { return JSON.parse(s).usingComponents.sheet; } catch (e) { return null; } };
const pred = m => reg(m[files[0]]) === '/components/sheet/index' && reg(m[files[1]]) === '/components/sheet/index'
  && /<sheet[\s>]/.test(m[files[2]]) && /<sheet[\s>]/.test(m[files[3]]) && reg(m[files[4]]) === reg(m[files[0]]);
console.log('【d1640】opsfix 两页注册 sheet（写法同 climit）');
F.three('plan／phone 注册 sheet', files, pred, {
  'miniprogram/pages/opsfix/plan.json': s => s.replace(/"usingComponents":\s*\{[^}]*\}/, '"usingComponents": {}'),
  'miniprogram/pages/opsfix/phone.json': s => s.replace(/"usingComponents":\s*\{[^}]*\}/, '"usingComponents": {}')
});
F.done('d1640');
