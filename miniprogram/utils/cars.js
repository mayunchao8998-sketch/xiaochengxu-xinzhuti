// 车数 = 车次，不是单据条数，也不是车辆数。
//
// 2026-08-28 连着栽了两次：
//   一次 经营周报 把「出库 3 车」印成 2 车（一张提货单派了两辆车，按单条数数）；
//   一次 看板月进出 同样印成 2 车（云函数 `cars: $.sum(1)`，同一个毛病在上游还有一份）。
// 两处各写各的算法，改了一处另一处照旧——所以口径收到这一个文件里，谁要报车数都从这儿取。
//
// 三条口径，缺一条就会错：
//   1. 一张单可以派多辆车 → 单内要按车牌去重，不能按单数。
//   2. 同一辆车不同天各拉一趟是两车 → 去重范围只能是单内，绝不能跨单全局去重。
//   3. 认不出车牌时按一单一车兜底 → 宁可少算，不凭空多算。

// 省份简称 + 字母 + 5~6 位。允许中间夹空格：旧数据里有「晋M05377D 晋 M06865D」这种。
var PLATE_RE = /[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼]\s*[A-Z]\s*[A-Z0-9]{5,6}/g;

// 一个车牌字段值 = 几辆车。
// 认三种写法：单个车牌；一格里塞了多个（顿号、逗号、空格分隔，旧版导出留下的）；
// 「晋A12345 等 2 车」（新版单头的写法，车牌只留第一个，数量写在文字里）。
function carsOfTruck(v) {
  var s = String(v || '');
  var seen = {}, m, n = 0;
  PLATE_RE.lastIndex = 0;
  while ((m = PLATE_RE.exec(s)) !== null) {
    var k = m[0].replace(/\s/g, '');
    if (!seen[k]) { seen[k] = 1; n++; }
  }
  var t = s.match(/等\s*(\d+)\s*车/);
  return Math.max(n, t ? Number(t[1]) : 0, 1);
}

// 一张单 = 几车次。逐行的 items[i].truck 最准（新版导出按行落），
// 其次单头 truck。两处都认不出就按一车。
function carsOfOrder(o) {
  if (!o) return 0;
  var seen = {}, n = 0, i, items = o.items || [];
  var eat = function (v) {
    var s = String(v || ''), m;
    PLATE_RE.lastIndex = 0;
    while ((m = PLATE_RE.exec(s)) !== null) {
      var k = m[0].replace(/\s/g, '');
      if (!seen[k]) { seen[k] = 1; n++; }
    }
  };
  for (i = 0; i < items.length; i++) eat(items[i] && items[i].truck);
  eat(o.truck);
  var t = String(o.truck || '').match(/等\s*(\d+)\s*车/);
  return Math.max(n, t ? Number(t[1]) : 0, 1);
}

// 一组单据 = 几车次。
function carTrips(list) {
  var n = 0;
  (list || []).forEach(function (o) { n += carsOfOrder(o); });
  return n;
}

module.exports = { PLATE_RE: PLATE_RE, carsOfTruck: carsOfTruck, carsOfOrder: carsOfOrder, carTrips: carTrips };
