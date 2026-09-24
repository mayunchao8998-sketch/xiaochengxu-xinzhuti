// 2026-09-24 C2 批 F11 三态（演练断言-C2批 §七 F-1～F-9；施工单第四节 F11 一列 96 处共用这一个）
// 写动作一律 submitFlow(action, data) 代替 call(action, data)：用法和 call 一样（then 拿结果、catch 拿错），多管四件事——
//   ① 提交编号：同一个动作、同一份内容，结果未明时再点复用原编号（服务端按编号认出是同一次，不重复办）；
//      拿到明确结果（成功 / 明确没成 / 没有受理）就丢掉，下一次换新编号；内容改了自然是另一份，换新编号；
//   ② 连点：同一份还在路上，再点不发第二次（返回一个不落地的 Promise，页面的忙态由第一次收尾）；
//   ③ 结果未明：catch 拿到的 err.unknown === true、message「还没确认是否提交上」——api.alert 见到它自己换标题，不叫「提交失败」；
//   ④ 查到其实成功了（again）：弹「已提交上」+「提交时：单号 · 当时状态 · 等 下一岗位」，用服务端 orig（首次提交时拍下的），
//      不拿单子现在的状态顶（F-9）；然后照成功往下走。
// 编号只在内存里，不写手机存储（D18）。
const api = require('./api.js');
const TTL = 30 * 60 * 1000;
const kept = {};      // action|内容 → { id, at }：结果未明留着，等再点复用
const flying = {};    // action|内容 → true：在路上

function keyOf(action, data) { let s = ''; try { s = JSON.stringify(data || {}); } catch (e) { s = String(Date.now()); } return action + '|' + s; }
function origLine(o) {
  if (!o) return '';
  const st = o.stLabel || o.status || '', nx = o.nextRoleName || o.wait || '';
  return '提交时：' + [o.no, st, nx ? '等 ' + nx : ''].filter(Boolean).join(' · ');
}
function submitFlow(action, data) {
  const k = keyOf(action, data);
  if (flying[k]) return new Promise(function () {});
  flying[k] = true;
  const now = Date.now();
  Object.keys(kept).forEach(function (x) { if (now - kept[x].at > TTL) delete kept[x]; });
  const has = kept[k] && kept[k].id;
  return (has ? Promise.resolve(kept[k].id) : Promise.resolve(api.newReqId())).then(function (id) {
    if (id) kept[k] = { id: id, at: now };
    return api.submit(action, Object.assign({}, data || {}, id ? { reqId: id } : {}));
  }).then(function (res) {
    delete flying[k];
    if (res && res.ok) {
      delete kept[k];
      const d = res.data;
      const o = d && d.orig;
      if (o) {   // 2026-09-24 隔离复核：服务端按同一编号回放时外层 again 在 call_ 里丢了——认 data.orig（只在回放 / 查结果时才有）
        try { api.modal({ title: '已提交上', content: origLine(o), showCancel: false }); } catch (e) {}
        if (d && typeof d === 'object' && !d.code && o.no) d.code = o.no;
      }
      return d;
    }
    if (res && res.unknown) {
      const e = new Error('还没确认是否提交上'); e.unknown = true; e.reqId = res.reqId || '';
      throw e;
    }
    delete kept[k];
    throw new Error((res && res.msg) || '操作失败');
  }, function (err) { delete flying[k]; throw err; });
}
// 登出 / 换身份时清掉（编号服务端按人绑定，别人拿去也用不了；清掉只是不留垃圾）
function clearFlow() { Object.keys(kept).forEach(function (x) { delete kept[x]; }); Object.keys(flying).forEach(function (x) { delete flying[x]; }); }

module.exports = { submitFlow: submitFlow, clearFlow: clearFlow, origLine: origLine };
