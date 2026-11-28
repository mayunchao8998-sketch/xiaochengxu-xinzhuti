// d1875 · E04 闸门：未知／非字符串／原型污染 kind，客户／闻喜库／未验手机，被拒；老类型不受影响
// 用法：node lab/d1875_listx_gate.js     撤修：D1870_REVERT=1
const C = require("./d1870_common"); const { seed, sheet, ok } = C;
const ex = (k, x) => Object.assign({ type: "listx", kind: k }, x || {});

(async () => {
  let r;
  for (const bad of ['nope', '', ['inventory'], { a: 1 }, 7, null, '__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
    seed(); r = await sheet('b', ex(bad)); ok('e1', !!r.err, 'kind=' + JSON.stringify(bad) + ' 被拒：' + r.err);
  }
  seed(); C.S.users.find(u => u._id === 'b').phoneVerified = false; r = await sheet('b', ex('inventory')); ok('e2', !!r.err, '手机未验证被拒：' + r.err);
  seed(); C.S.users.find(u => u._id === 'b').status = 'disabled'; r = await sheet('b', ex('inventory')); ok('e2', !!r.err, '停用账号被拒：' + r.err);
  seed(); C.S.users.find(u => u._id === 'b').loggedOut = true; r = await sheet('b', ex('inventory')); ok('e2', !!r.err, '已退出被拒：' + r.err);
  seed(); r = await sheet('b', { type: 'flow', start: C.sh(-30), end: C.today }); ok('e3', !r.err && r.txt.indexOf('TH-G1') >= 0, '老类型流水照常');
  C.done('d1875');
})();
