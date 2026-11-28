// A7 演练公共件：读真本源文件，check(读文件函数) 返回失败列表；反证＝把修改按文本撤回再 check，必须有失败
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
module.exports = function run(title, check, reverts) {
  console.log('\n【' + title + '】');
  let bad = 0;
  const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
  check(rd, ok);
  (reverts || []).forEach(rv => {
    let fails = 0;
    const rd2 = f => rv.fn(f, rd(f));
    check(rd2, (c, m) => { if (!c) fails++; });
    ok(fails > 0, '反证 ' + rv.name + '：撤掉修改后变红（' + fails + ' 条失败）');
  });
  console.log(bad ? '\n❌ ' + bad + ' 条未过' : '\n✓ ' + title + ' 全部通过');
  process.exit(bad ? 1 : 0);
};
