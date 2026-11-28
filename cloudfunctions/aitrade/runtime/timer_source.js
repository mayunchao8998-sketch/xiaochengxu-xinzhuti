// 生成文件，禁止手改：正本 shared/timer_source.js，由 tools/build_aitrade_runtime.py 生成。正本 sha256 3e7b0c0da0832284fcdde529adea46e5051d10d14f5e04f91b2eec73b34bd41e
// 2026-10-03 V1-3 甲⑤（Codex 定 C）：可信定时来源鉴别＋登记任务和触发器。api / ai / aitrade 三个函数共用这一份正本。
// 规则：
//   1 没有 OPENID 且自称 Timer 的请求，必须由「来源鉴别插件」认出是平台定时触发器，才跑定时清扫；认不出一律拒。
//   2 event 自报的 Type / TriggerName 本身不算证据（客户端、别的云函数都能伪造）；TriggerName 只用来核「登记过没有」：带了就必须在本函数的登记表里。
//   3 来源鉴别是可换的接口：PLUGINS 里每个插件 (ctx, event) => null | { via }；默认只启用 wxTriggerPlugin，认 SDK 的 SOURCE==='wx_trigger'。
//     2026-10-12 线上实测（aiTradeTick 诊断日志）：ctx 键 APPID / ENV / SOURCE，SOURCE==='wx_trigger'，无 OPENID；event 键 Message / Time / TriggerName / Type / tcbContext / userInfo，
//     event.Type 是小写 'timer'（不是 'Timer'），TriggerName 如 'aiTradeTick'，Time 如 '2026-10-12T05:55:00Z'。所以 Type 判定大小写不敏感（isTimerType），本地桩的 'Timer' 照认。
//   4 合法的内部调度不走这里：另有显式鉴权入口（api 的 sweepNow，运维登录后调）。
// 登记表 REGISTRY 是触发器的唯一清单；tools/check_triggers.py 拿它对照各函数 config.json（控制台核查的代码侧）。
var REGISTRY = {
  api: { lockSweep: ['overdueSweep', 'diffOverdueSweep', 'reassignSweep', 'reqResultsSweep', 'issuingSweep', 'flushIdentityAudit', 'batchVoucherSweep', 'ledgerHoldSweep', 'auditMissSweep'], weeklySeal: ['sealWeeklyReport'], monthlySeal: ['sealMonthlyReport'], cloudWatchdog: ['watchdog.run'], keepAlive: [] },   // keepAlive：每 5 分钟保活（让实例保持热，不跑任何任务、不碰库；2026-10-17）
  ai: { aiDaily: ['dailyJob'], aiExamTick: ['examTick'], marketFetch: ['marketFetch'] },   // 2026-10-17 Q10：模型考试续批（每分钟，没人在考就空转）
  aitrade: { aiTradeTick: ['tick.run'] }
};

// Type 只认字符串 'timer'，大小写不敏感（线上真值小写 timer，本地桩用 Timer）；数字、对象、'timerx'、'Time' 都不认
function isTimerType(v) { return typeof v === 'string' && v.toLowerCase() === 'timer'; }

function wxTriggerPlugin(ctx, event) {
  if (ctx && ctx.SOURCE === 'wx_trigger' && event && isTimerType(event.Type)) return { via: 'wx_trigger' };
  return null;
}
// 10-12 实测 SOURCE=wx_trigger、Type=小写 timer，排除法插件不再默认启用（函数和导出保留，供演练显式传入）。
//   当时在不知道真值时补的排除法插件：无 OPENID、Type=Timer、带非空 TriggerName（登记与否由 identify 核），且 SOURCE 不含客户端可达来源（wx_client / wx_devtools / wx_http）。
//   小程序端调用必带 OPENID、HTTP 访问来源是 wx_http，都被挡；剩下无 OPENID 的只有平台触发器和控制台 / 服务端管理凭据调用。
var CLIENT_SOURCES = ['wx_client', 'wx_devtools', 'wx_http'];
function scfTimerPlugin(ctx, event) {
  if (ctx && ctx.OPENID) return null;
  if (!event || !isTimerType(event.Type)) return null;
  if (typeof event.TriggerName !== 'string' || event.TriggerName === '') return null;
  var src = ctx && ctx.SOURCE !== undefined && ctx.SOURCE !== null ? String(ctx.SOURCE).toLowerCase() : '';
  for (var i = 0; i < CLIENT_SOURCES.length; i++) if (src.indexOf(CLIENT_SOURCES[i]) >= 0) return null;
  return { via: 'scf_timer' };
}
var PLUGINS = [wxTriggerPlugin];

// 返回 { ok:true, trigger, via, tasks } 或 { ok:false, reason }
function identify(fn, ctx, event, plugins) {
  var reg = Object.prototype.hasOwnProperty.call(REGISTRY, fn) ? REGISTRY[fn] : null;
  if (!reg) return { ok: false, reason: 'unregistered_function' };
  var ev = event && typeof event === 'object' ? event : {};
  if (ctx && ctx.OPENID) return { ok: false, reason: 'has_openid' };
  if (!isTimerType(ev.Type)) return { ok: false, reason: 'not_timer' };
  var name = ev.TriggerName;
  if (name !== undefined && name !== null && name !== '') {
    if (typeof name !== 'string' || !Object.prototype.hasOwnProperty.call(reg, name)) return { ok: false, reason: 'unregistered_trigger' };
  }
  var ps = Array.isArray(plugins) ? plugins : PLUGINS;
  for (var i = 0; i < ps.length; i++) {
    var r = null;
    try { r = ps[i](ctx || {}, ev); } catch (e) { r = null; }
    if (r && r.via) return { ok: true, trigger: name || '', via: r.via, tasks: name ? reg[name] : [] };
  }
  return { ok: false, reason: 'untrusted_source' };
}

module.exports = { REGISTRY: REGISTRY, PLUGINS: PLUGINS, wxTriggerPlugin: wxTriggerPlugin, scfTimerPlugin: scfTimerPlugin, isTimerType: isTimerType, identify: identify };
