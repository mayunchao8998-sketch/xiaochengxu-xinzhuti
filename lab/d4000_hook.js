// -*- coding: utf-8 -*-
// d4000 的变异钩子：D4000_MUT=1 时，load.js 读 api 源码那一刻把「按名字找业务经理」的新分支删掉（nm 恒空）
if (process.env.D4000_MUT) {
  const fs = require('fs'), orig = fs.readFileSync;
  fs.readFileSync = function (f, o) {
    const s = orig.apply(this, arguments);
    if (typeof s === 'string' && /cloudfunctions[\\/]api[\\/]index\.js$/.test(String(f))) {
      const a = "const nm = u ? '' : String(", b = "const nm = '' && String(";
      if (s.indexOf(a) < 0) throw new Error('变异锚点不在 api 源码里');
      return s.replace(a, b);
    }
    return s;
  };
}
