'use strict';
// 连续两遍完整、稳定读才交给周报；定时封存和人工查询共用。
// 2026-10-16 W9：人工查询共用一份短缓存（d.cacheMs，进程内，默认不缓存；定时封存不传，永远现读）；只读周报用得到的字段（去掉单上的照片、日志，用户只留岗位姓名单位）；
//   翻页按 _id 游标走 readAll，每页 1000 条，不再是 100×200 的两万条硬顶（超过 20 万条才照实失败）
const FIELDS = { orders: { photos: false, logs: false }, plans: { photos: false, logs: false }, users: { name: true, role: true, status: true, orgUnit: true, _openid: true } };
let CACHE = null;
async function load(d) {
  const ttl = Number(d.cacheMs) > 0 ? Number(d.cacheMs) : 0, now = Date.now();
  if (ttl && CACHE && now - CACHE.at < ttl) return CACHE.val;
  const val = await loadFresh(d);
  if (ttl && names0.every(n => val[n] && val[n].complete === true && val[n].stable === true)) CACHE = { at: now, val }; else CACHE = null;
  return val;
}
const MILL_IDS = ['CONFIG', 'CONFIG#集采分公司', 'CONFIG#物资贸易总部'];
const names0 = ['orders', 'prices', 'plans', 'users', 'millstock'];
function dropCache() { CACHE = null; }
async function loadFresh(d) {
  const names = ['orders', 'prices', 'plans', 'users', 'millstock'];
  async function once() {
    const out = {};
    for (const name of names) {
      const wheres = name === 'millstock' ? MILL_IDS.map(id => ({ _id: id })) : [{}];   // 问1298-04：三本账各一份额度配置（CONFIG、CONFIG#集采分公司、CONFIG#物资贸易总部）一并读入，周报按 sources.book 取本账那份
      try {
        let rows = [], total = 0;
        for (const where of wheres) {
          const part = (await d.readAll(name, where, FIELDS[name] ? { field: FIELDS[name] } : {})).data;
          const cnt = await d.db.collection(name).where(where).count();
          rows = Array.isArray(part) && Array.isArray(rows) ? rows.concat(part) : null; total += Number(cnt.total);
        }
        const count = { total };
        const complete = Array.isArray(rows) && Number.isSafeInteger(count.total) && rows.length === count.total;
        // 2026-10-15 周报是自营口径：寄存货（stockOwner 非空）的入库和销售不进；完整性、稳定性仍按原始全量核
        out[name] = { rows: name === 'orders' && Array.isArray(rows) ? rows.filter(o => !(o && o.stockOwner)) : rows, complete, stable: complete };
        if (name === 'orders' && Array.isArray(rows)) out[name].consignRows = rows.filter(o => !!(o && o.stockOwner));   // 问1004-75：寄存账单位领导的周报要读本账那批单；公司级、自营仍只用上面剔过的 rows
      } catch (err) { out[name] = { rows: [], complete: false, stable: false }; }
    }
    return out;
  }
  let before = await once();
  for (let attempt = 0; attempt <= 2; attempt++) {
    const after = await once();
    if (names.every(name => before[name].complete && after[name].complete && d.stableJson(before[name].rows) === d.stableJson(after[name].rows))) return after;
    before = after;
  }
  names.forEach(name => { before[name] = { rows: [], complete: false, stable: false }; });
  return before;
}
module.exports = { load, dropCache, FIELDS };
