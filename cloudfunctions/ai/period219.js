// -*- coding: utf-8 -*-
// 问219-4／221-④：没给时段时统一默认「本月」。各工具原默认：出库 今天；经营、销售、车次 本月；价格走势 30 天（自带窗口，不在此改）。
// 模型路径的 fillArgs 此前只补「最近」；这里补「完全没说时段」。问句里有今天/昨天/日期的由 rangeOf 管，不在此列。
'use strict';
const MONTH_TOOLS = ['getOutbound', 'getSales', 'getVehicleTrips'];
// 返回 [from,to] 或 null
function fillDefault(name, q, today, rangeOf) {
  if (MONTH_TOOLS.indexOf(name) < 0) return null;
  const s = String(q || '');
  if (rangeOf && rangeOf(s, today)) return null;
  if (/今天|今日|昨天|前天|本周|上周|这周|当天|现在|刚才|最近|近期|这几天|\d|[一二三四五六七八九十]月|上个?月|今年|去年|全部|所有|累计|总共|历史|从.*到|同期|对比|相比/.test(s)) return null;
  return [String(today).slice(0, 8) + '01', String(today)];
}
module.exports = { fillDefault, MONTH_TOOLS };
