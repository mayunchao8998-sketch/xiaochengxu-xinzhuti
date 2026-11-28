// -*- coding: utf-8 -*-
// 问686-③：新集合首次使用自动建。集合还不存在（-502005）时 createCollection 一次，再重试一次原操作；
//   建集合接口不可用（权限、套餐、网络）时抛带中文说明的错（colCreateFailed=true），不吞、不回原始英文，也不写任何数据。
//   同一实例并发触发共用一次建集合；跨实例并发时后到者建集合报「已存在」，当作成功。
//   本文件在 api、settle 两个云函数里各放一份（云函数各自独立部署），改一份要同步另一份，lab/d5997 逐字比对。
const ABSENT_CODE = -502005;
function absent(e) {
  // 问698-1：错误码 -502005 本身就是「集合不存在」，直接认；只有靠文字认的才要排除「文档不存在」（写法对齐 api/index.js noticeMissing）
  return !!e && (Number(e.errCode) === ABSENT_CODE
    || (/collection.*not exist|DATABASE_COLLECTION_NOT_EXIST|集合不存在/i.test(String(e.errMsg || e.message || '')) && !/document|文档/i.test(String(e.errMsg || e.message || ''))));
}
function existed(e) { return !!e && /already exist|ALREADY_EXIST|已存在|-502002/i.test(String(e.errCode) + ' ' + String(e.errMsg || e.message || '')); }
const inflight = {};
function create(db, name) {
  if (!inflight[name]) {
    inflight[name] = (async function () {
      try { await db.createCollection(name); }
      catch (e) { if (!existed(e)) throw e; }
    })().then(function () { delete inflight[name]; }, function (e) { delete inflight[name]; throw e; });
  }
  return inflight[name];
}
// 跑 fn；集合不存在就建一次再跑一次。建不成功抛中文错（colCreateFailed）。重试后仍报错照原样抛。
async function withCol(db, name, fn) {
  try { return await fn(); }
  catch (e) {
    if (!absent(e)) throw e;
    try { await create(db, name); }
    catch (e2) {
      console.error('[问686] 自动建集合失败', name, e2 && (e2.errCode || e2.message));
      const err = new Error('系统缺少数据表「' + name + '」，自动创建失败。请联系运维在云开发控制台新建该集合（权限选「所有用户不可读写」）后再试');
      err.colCreateFailed = true; err.userMsg = err.message;
      throw err;
    }
    return await fn();
  }
}
module.exports = { withCol, absent, existed };
