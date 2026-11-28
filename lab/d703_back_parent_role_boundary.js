// d456 原反证只检查没有 switchTab 别岗槽，漏掉 navigateTo/redirectTo 别岗逻辑页。
// 本轮不获准修改客户端，真实失败必须保留为红，交审核派代码。
const assert = require('assert');
require('./mpload');
const sim = require('./navsim').install(globalThis.wx);
const go = require('../miniprogram/utils/go');
async function main() {
  const failures = [];
  for (const [role, parent, start] of [
    ['guest', '/pages/planapprove/index', ['/pages/detail/index?id=FAKE']],
    ['keeper', '/pages/salesplan/index', ['/pages/list/index', '/pages/detail/index?id=FAKE']],
    ['guest', '/pages/approve/index', ['/pages/detail/index?id=FAKE']],
    ['sales', 'pages/planapprove/index', ['/pages/list/index', '/pages/detail/index?id=FAKE']],
    ['keeper', '/pages/planapprove/index/', ['/pages/list/index', '/pages/detail/index?id=FAKE']]
  ]) {
    wx.setStorageSync('user_role', role); sim.heal(); sim.set(start);
    go.backToParent('plan', { parent }); await sim.settle();
    const invalid = sim.routes().some(r => r.split('?')[0].replace(/\/+$/, '').replace(/^\/?/, '/') === ('/' + parent.replace(/^\//, '').replace(/\/+$/, '')));
    console.log(role + ': final=' + JSON.stringify(sim.routes()) + ' calls=' + JSON.stringify(sim.fns()));
    if (invalid) failures.push(role + ' 不应打开另岗父页 ' + parent);
  }
  assert.deepStrictEqual(failures, [], failures.join('\n'));
  console.log('d703 passed: 别岗父页在最终页面栈里也必须不存在');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
