// -*- coding: utf-8 -*-
// d3992 的变异钩子：D3992_MUT=1 时，load.js 读 api 源码那一刻把 proxyNoPick 判断改成恒假
if (process.env.D3992_MUT) {
  const fs = require('fs'), orig = fs.readFileSync;
  fs.readFileSync = function (f, o) {
    const s = orig.apply(this, arguments);
    if (typeof s === 'string' && /cloudfunctions[\\/]api[\\/]index\.js$/.test(String(f))) return s.replace('function proxyNoPick(px) { return', 'function proxyNoPick(px) { return false &&');
    return s;
  };
}
