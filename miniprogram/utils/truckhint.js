// 输车号带出（2026-09-23 待办 5.3，规格-车辆时间线与输车号带出 §二）
// 车牌输完整之后在输入框下面出一行建议：「上次：司机 · 电话 · 日期 去哪」「常拉 规格」+「带入」。
// ★ 不自动填（同一辆车常换司机，自动填了没注意就提交，错的司机名会一路印到出库单和送货单上）；点「带入」只填司机和电话；
//   常拉规格只显示不带入（规格是这一单要拉什么，不能按上次猜）；没有这辆车的记录不出这一行（不写「无记录」）；
//   数据只来自他自己看得到的记录（服务端 qTruckHint 按角色范围取，客户带不出别的客户的司机）。
const { call } = require('./api.js');
const FULL = /^[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-Z][A-Z0-9]{5,6}$/;
function norm(t) { return String(t || '').replace(/[\s·.．\-]/g, '').toUpperCase(); }
function isFull(t) { return FULL.test(norm(t)); }
function mmdd(d) { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(d || '')); return m ? m[1] + '-' + m[2] : ''; }
// 「山西省运城市闻喜县…」→「运城」；认不出市就取前 6 个字；取不到就只写日期
function place(a) { const s = String(a || ''); const m = /([^省自治区]{2,4})市/.exec(s); return m ? m[1] : s.slice(0, 6); }
function shape(h) {
  if (!h) return null;
  const when = mmdd(h.date) + (h.dest ? ' 去' + place(h.dest) : '');
  return { line1: '上次：' + [h.driver, h.phone, when].filter(Boolean).join(' · '), line2: (h.specs || []).length ? '常拉 ' + h.specs.join('、') : '',
           driver: h.driver || '', phone: h.phoneFill || '' };
}
const timers = {};
// key：同一页多个车牌框各自防抖；cb(hint 或 null)
function fetch(key, truck, cb) {
  clearTimeout(timers[key]);
  if (!isFull(truck)) { cb(null); return; }
  timers[key] = setTimeout(() => call('qTruckHint', { truck: norm(truck) }).then(h => cb(shape(h))).catch(() => cb(null)), 300);
}
module.exports = { isFull: isFull, fetch: fetch, shape: shape, place: place };
