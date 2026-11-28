// -*- coding: utf-8 -*-
// d2690～d2699 公共（问089-2）：本地桩，不连线上、不调真模型。
// 反证：各演练 D26xx_MUT=1 时，用 mutate(文件, [[原文, 改后]]) 撤掉对应修复，必须有断言变红；锚点找不到就退出 3。
const fs = require('fs'), path = require('path');
const REPO = path.join(__dirname, '..');
const mutate = (fileRe, pairs) => {
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !fileRe.test(String(f))) return t;
    let u = t;
    for (const [a, b] of pairs) { if (u.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a); process.exit(3); } u = u.split(a).join(b); }
    return u;
  };
};
module.exports = { mutate, REPO };
