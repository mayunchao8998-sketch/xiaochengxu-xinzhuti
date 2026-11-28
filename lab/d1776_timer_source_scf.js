// d1776 · 2026-10-12 平台定时触发来源（本文件已按线上实测改口径；文件名沿用）。
//   线上实测（aiTradeTick 诊断日志 13:55）：ctx 键 APPID / ENV / SOURCE，SOURCE==='wx_trigger'，无 OPENID；event 键 Message / Time / TriggerName / Type / tcbContext / userInfo，
//   Type 是小写 'timer'（不是 'Timer'），TriggerName 'aiTradeTick'，Time '2026-10-12T05:55:00Z'。
//   改动（10-12 晚）：Type 判定大小写不敏感（isTimerType）；默认 PLUGINS 只有 wxTriggerPlugin，scfTimerPlugin（排除法，当日在不知真值时补的）保留导出但不默认启用，只在演练里显式传入；
//   aitrade 的『无身份调用诊断』只在鉴别没通过时打（放行成功不再每 5 分钟一行）。原先「SOURCE 空 / 未知值放行」的断言按新口径改成「拒」，说明见各用例注释。
// 覆盖：
//   S01 identify 矩阵（三个函数、三份运行副本）：只认 SOURCE=wx_trigger，Type 大小写不敏感；其余来源 / 坏 Type / 带 OPENID / 坏名 / 别函数的名 / 未登记名拒；显式传入 scf 插件时旧行为不变
//   S02 PLUGINS 默认只有 wxTriggerPlugin；isTimerType；两个插件单测
//   S03 三个入口的真实行为：线上真实形状 → api lockSweep / weeklySeal、ai aiDaily、aitrade aiTradeTick 放行；大写 Timer 兼容；wx_client / wx_devtools / wx_http / 空 / 缺失 / 其他来源、坏 Type、坏名、带 OPENID 拒
//   S04 诊断日志：api / ai 每次打（含 SOURCE、event 键名、ok/reason/via，不含字段值）；aitrade 只在鉴别没通过时打，放行成功零行；有 OPENID 的普通请求不打
//   S05 三份运行副本与正本一致（gen_shared --check、build_aitrade_runtime --check、check_triggers）
// 撤修反证（子进程）：X1 默认表放回 scf 插件 → S01 / S02 / S03 红；X2 scf 去掉客户端来源排除 → S01 红；X3 scf 去掉必须带名 → S01 / S02 红；X4 scf 不查 OPENID → S02 红；
//   X5～X7 三个入口去掉诊断日志 → S04 红；X8 aitrade 诊断改回无条件打 → S04 红；X9 isTimerType 退回严格大写 → S01 / S03 红；X10 api 入口退回严格 === 'Timer' → S03 红；X11 ai 入口同
// 用法：node lab/d1776_timer_source_scf.js           （全跑＋反证）
//       node lab/d1776_timer_source_scf.js --only S01 （子进程用）
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const HERE = __dirname, ROOT = path.join(HERE, '..');
const MUT = process.env.D1776_MUT ? JSON.parse(process.env.D1776_MUT) : null;
if (MUT) {
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string') return s;
    const g = f.replace(/\\/g, '/');
    if (!g.endsWith(MUT.file) || g.indexOf('/_tmp/') >= 0) return s;
    const t = String(s);
    if (t.indexOf(MUT.from) < 0) { console.log('反证锚点没找到 ' + g); process.exit(3); }
    const u = t.split(MUT.from).join(MUT.to);
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? u : Buffer.from(u);
  };
}
process.env.NODE_PATH = [path.join(HERE, 'node_modules'), path.join(HERE, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const F = require('./aitrade/fixtures');
const { load, S, as } = require('./load');
const KEY = 'lab-only-sign-key-0123456789abcdef';
const cases = [];
const T = (id, name, fn) => cases.push({ id: id, name: name, fn: fn });
const COPIES = { api: 'cloudfunctions/api/timer_source.js', ai: 'cloudfunctions/ai/timer_source.js', aitrade: 'cloudfunctions/aitrade/runtime/timer_source.js' };
const TRIG = { api: ['lockSweep', 'weeklySeal'], ai: ['aiDaily'], aitrade: ['aiTradeTick'] };
// 反证钩子对 fs.readFileSync 生效，所以三份副本都用 vm 读文本后现场求值（不走 require 缓存）
const vm = require('vm');
function loadCopy(rel) {
  const m = { exports: {} };
  vm.runInNewContext('(function(module,exports){' + fs.readFileSync(path.join(ROOT, rel), 'utf8') + '\n})', {})(m, m.exports);
  return m.exports;
}
const REJ = '无法确认定时来源';
const api = load('cloudfunctions/api/index.js');
const ai = load('cloudfunctions/ai/index.js');
const U = (id, oid, role, x) => Object.assign({ _id: id, _openid: oid, name: id, role, status: 'active', phoneVerified: true }, x || {});
function seedApi() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('ad', 'o-ad', 'admin'), U('sa', 'o-sa', 'sales')];
  S.switches = [];
}
const ledgerWritten = () => (S.switches || []).some(x => x._id === 'ledgerHold');
// 捕获 console.log，回传这次调用期间的日志行
async function withLog(f) {
  const old = console.log, lines = [];
  console.log = function () { lines.push(Array.prototype.slice.call(arguments).join(' ')); };
  try { return { r: await f(), lines: lines }; } finally { console.log = old; }
}
const nd = lines => lines.filter(l => l.indexOf('无身份调用诊断') >= 0);
const diag = lines => lines.filter(l => l.indexOf('定时来源诊断') >= 0);

const REAL = name => ({ Message: '', Time: '2026-10-12T05:55:00Z', TriggerName: name, Type: 'timer', tcbContext: {}, userInfo: {} });   // 线上真实 event 形状（Type 小写）
const REALCTX = src => ({ APPID: 'wxLAB', ENV: 'lab', SOURCE: src });                                                           // 线上真实 ctx 键

T('S01', 'identify 矩阵：三个函数、三份副本——默认只认 SOURCE=wx_trigger（Type 大小写不敏感）；其余来源、带 OPENID、坏 Type、无名 / 空名 / 非字符串名、未登记名、别函数的名一律拒；显式传入 scf 插件时旧行为不变', async ck => {
  for (const fn of Object.keys(COPIES)) {
    const TS = loadCopy(COPIES[fn]);
    const reg = TRIG[fn][0], other = fn === 'ai' ? 'lockSweep' : 'aiDaily';
    const id = (src, ev, oid, plugins) => TS.identify(fn, { OPENID: oid || '', SOURCE: src }, ev, plugins);
    const tm = (name, ty) => ({ Type: ty === undefined ? 'Timer' : ty, TriggerName: name });
    for (const ty of ['Timer', 'timer', 'TIMER']) {
      for (const t of TRIG[fn]) {
        const r = id('wx_trigger', tm(t, ty));
        ck(r.ok === true && r.trigger === t && r.via === 'wx_trigger' && r.tasks.length > 0, fn + '：SOURCE=wx_trigger、Type=' + ty + '、触发器 ' + t + ' → 认（via=' + r.via + '）');
        const q = TS.identify(fn, REALCTX('wx_trigger'), Object.assign(REAL(t), { Type: ty }));
        ck(q.ok === true && q.via === 'wx_trigger', fn + '：线上真实 ctx / event 形状（Type=' + ty + '）、' + t + ' → 认');
      }
    }
    for (const src of [undefined, null, '', 'wx_function', 'WX_TRIGGER', 'scf_timer', 'whatever_new', 'wx_client', 'wx_devtools', 'wx_http', 'WX_HTTP', 'x_wx_client_y', 'wx_http,wx_function']) {
      const r = id(src, tm(reg, 'timer'));
      ck(r.ok === false && r.reason === 'untrusted_source', fn + '：SOURCE=' + String(src) + ' → 拒（' + r.reason + '）');
    }
    ck(id(['wx_trigger'], tm(reg)).ok === false && id({}, tm(reg)).ok === false, fn + '：SOURCE 是数组 / 对象 → 拒');
    ck(id('wx_trigger', tm(reg), 'o-x').reason === 'has_openid' && id(undefined, tm(reg), 'o-x').reason === 'has_openid', fn + '：带 OPENID → 拒（has_openid）');
    for (const bad of ['timerx', 'Time', 'Message', '', 123, ['timer'], {}, null, undefined, true]) ck(id('wx_trigger', { Type: bad, TriggerName: reg }).reason === 'not_timer', fn + '：Type=' + JSON.stringify(bad) + ' → 拒（not_timer）');
    ck(id('wx_trigger', { TriggerName: reg }).reason === 'not_timer', fn + '：缺 Type → 拒（not_timer）');
    ck(id('wx_trigger', { Type: 'timer' }).ok === true && id(undefined, { Type: 'timer' }).ok === false, fn + '：不带名只有 SOURCE=wx_trigger 能认');
    ck(id(undefined, tm('')).ok === false && id(undefined, tm(null)).ok === false, fn + '：SOURCE 空、空名 / null 名 → 拒');
    for (const bad of [123, ['x'], {}, true]) ck(id('wx_trigger', tm(bad)).reason === 'unregistered_trigger', fn + '：触发器名不是字符串（' + JSON.stringify(bad) + '）→ 拒（unregistered_trigger）');
    ck(id('wx_trigger', tm('evil')).reason === 'unregistered_trigger' && id('wx_trigger', tm('__proto__')).reason === 'unregistered_trigger', fn + '：未登记名 / __proto__ → 拒');
    ck(id('wx_trigger', tm(other)).reason === 'unregistered_trigger', fn + '：别的函数的触发器名 ' + other + ' → 拒');
    ck(TS.identify('nope', { OPENID: '', SOURCE: 'wx_trigger' }, tm(reg)).reason === 'unregistered_function', fn + '：没登记的函数名 → 拒');
    ck(TS.identify(fn, undefined, tm(reg)).ok === false && TS.identify(fn, { OPENID: '', SOURCE: 'wx_trigger' }, undefined).ok === false, fn + '：ctx 缺省拒、event 缺省拒（不抛）');
    ck(TS.identify(fn, { OPENID: '', SOURCE: 'wx_trigger' }, tm(reg), []).ok === false, fn + '：自定义空插件表 → 不认');
    // 显式传入 scf 插件（10-12 排除法）：旧行为不变，仅供演练；默认不启用
    const ex = [TS.wxTriggerPlugin, TS.scfTimerPlugin];
    for (const src of [undefined, '', 'wx_function', 'whatever_new']) ck(id(src, tm(reg, 'timer'), '', ex).via === 'scf_timer', fn + '：显式传入 scf 插件、SOURCE=' + String(src) + ' → 认（via=scf_timer）');
    for (const src of ['wx_client', 'wx_devtools', 'wx_http', 'x_wx_client_y']) ck(id(src, tm(reg), '', ex).reason === 'untrusted_source', fn + '：显式传入 scf 插件、SOURCE=' + src + ' → 仍拒');
    ck(id(undefined, { Type: 'Timer' }, '', ex).ok === false && id(undefined, { Type: 'Timer', TriggerName: '' }, '', ex).ok === false, fn + '：显式传入 scf 插件、无名 / 空名 → 拒（要求带名）');
  }
});

T('S02', 'PLUGINS 默认只有 wxTriggerPlugin；isTimerType；wxTriggerPlugin / scfTimerPlugin 单测', async ck => {
  const TS = loadCopy(COPIES.api);
  ck(TS.PLUGINS.length === 1 && TS.PLUGINS[0] === TS.wxTriggerPlugin && typeof TS.scfTimerPlugin === 'function', 'PLUGINS = [wxTriggerPlugin]；scfTimerPlugin 仍导出但不默认启用');
  ck(['timer', 'Timer', 'TIMER', 'tImEr'].every(TS.isTimerType) && ['timerx', 'Time', ' timer', 'timer ', '', 123, null, undefined, {}, ['timer'], true].every(v => !TS.isTimerType(v)), 'isTimerType：大小写不敏感的 timer 才算；其余（含 timerx / Time / 数字 / 对象 / 数组）都不算');
  ck(TS.wxTriggerPlugin({ SOURCE: 'wx_trigger' }, { Type: 'Timer' }).via === 'wx_trigger' && TS.wxTriggerPlugin({ SOURCE: 'wx_trigger' }, { Type: 'timer' }).via === 'wx_trigger', 'wxTriggerPlugin：SOURCE=wx_trigger、Timer / timer 不带名仍认');
  ck(TS.wxTriggerPlugin({ SOURCE: 'x' }, { Type: 'Timer', TriggerName: 'lockSweep' }) === null && TS.wxTriggerPlugin({ SOURCE: 'wx_trigger' }, { Type: 'timerx' }) === null, 'wxTriggerPlugin：SOURCE 不对 / Type 不对仍不认（未放松）');
  ck(TS.scfTimerPlugin({}, { Type: 'Timer' }) === null && TS.scfTimerPlugin({}, { Type: 'Timer', TriggerName: 'x' }).via === 'scf_timer' && TS.scfTimerPlugin({}, { Type: 'timer', TriggerName: 'x' }).via === 'scf_timer', 'scfTimerPlugin（显式使用）：无名不认、有名认，Type 大小写不敏感，via=scf_timer');
  ck(TS.scfTimerPlugin({ OPENID: 'o' }, { Type: 'Timer', TriggerName: 'x' }) === null && TS.scfTimerPlugin({}, { Type: 'timerx', TriggerName: 'x' }) === null, 'scfTimerPlugin 自己也查 OPENID 与 Type');
  ck(TS.identify('api', { OPENID: '', SOURCE: 'wx_trigger' }, { Type: 'Timer' }).via === 'wx_trigger', 'wx_trigger 不带名：由 wxTriggerPlugin 认（via=wx_trigger）');
});

T('S03', '三个入口的真实行为：api lockSweep / weeklySeal、ai aiDaily、aitrade aiTradeTick——线上真实形状放行，大写 Timer 兼容，其余来源 / Type 拒', async ck => {
  // api：线上真实形状（Type 小写 timer，SOURCE=wx_trigger）与大写 Timer 都放行
  for (const [ev, who] of [[Object.assign(REAL('lockSweep'), { ledgerHold: true }), '线上真实形状 lockSweep'], [{ Type: 'Timer', TriggerName: 'lockSweep', ledgerHold: true }, '大写 Timer lockSweep']]) {
    seedApi(); as(''); S.__source = 'wx_trigger';
    const r = await withLog(() => api.main(ev));
    ck(r.r.ok === true && ledgerWritten(), 'api：' + who + ' → 清扫跑了');
  }
  seedApi(); as(''); S.__source = 'wx_trigger';
  let r = await withLog(() => api.main(REAL('weeklySeal')));
  ck(r.r.ok === true && r.r.data && 'sealed' in r.r.data && !('ledgerHold' in r.r.data), 'api：线上真实形状 weeklySeal → 按 TriggerName 分派到周报封存（' + JSON.stringify(r.r).slice(0, 50) + '）');
  // api 拒绝：非 wx_trigger 来源（真实形状）、Type 不对、无名、别函数的名、带 OPENID
  const apiRej = [];
  for (const src of [undefined, '', 'wx_function', 'scf_new', 'wx_http', 'wx_client', 'wx_devtools']) apiRej.push([src, Object.assign(REAL('lockSweep'), { ledgerHold: true }), 'SOURCE=' + String(src) + ' 真实形状']);
  for (const ty of ['timerx', 'Time', 123, {}]) apiRej.push(['wx_trigger', Object.assign(REAL('lockSweep'), { Type: ty, ledgerHold: true }), 'Type=' + JSON.stringify(ty)]);
  apiRej.push(['wx_trigger', Object.assign(REAL('aiDaily'), { ledgerHold: true }), '别函数的名 aiDaily'], ['wx_trigger', Object.assign(REAL('evil'), { ledgerHold: true }), '未登记名']);
  for (const [src, ev, who] of apiRej) {
    seedApi(); as(''); S.__source = src;
    r = await withLog(() => api.main(ev));
    ck(!ledgerWritten() && !(r.r.data && 'ledgerHold' in r.r.data), 'api：' + who + ' → 清扫不跑（' + JSON.stringify(r.r).slice(0, 40) + '）');
  }
  for (const [src, who] of [[undefined, 'SOURCE 空'], ['wx_function', 'wx_function'], ['wx_http', 'wx_http'], ['wx_client', 'wx_client'], ['wx_devtools', 'wx_devtools']]) {
    seedApi(); as(''); S.__source = src;
    r = await withLog(() => api.main(Object.assign(REAL('lockSweep'), { ledgerHold: true })));
    ck(r.r.ok === false && r.r.msg === REJ && !ledgerWritten(), 'api：' + who + '（带登记名）→ 明确拒 ' + REJ);
  }
  seedApi(); as('o-sa'); S.__source = 'wx_trigger';
  r = await withLog(() => api.main(Object.assign(REAL('lockSweep'), { ledgerHold: true })));
  ck(!ledgerWritten() && !(r.r.data && 'ledgerHold' in r.r.data), 'api：带 OPENID 自称 timer → 按普通请求走，清扫不跑');
  // ai：aiDaily 真实形状进 dailyJob 分支（桩里 AI 开关未建，走「跳过」答复，证明进了分支）
  for (const [ev, who] of [[REAL('aiDaily'), '线上真实形状'], [{ Type: 'Timer', TriggerName: 'aiDaily' }, '大写 Timer']]) {
    seedApi(); as(''); S.__source = 'wx_trigger';
    r = await withLog(() => ai.main(ev));
    ck(r.r && r.r.ok === true && r.r.data && r.r.data.skipped === true, 'ai：' + who + ' aiDaily → 进每日批量分支（' + JSON.stringify(r.r).slice(0, 50) + '）');
  }
  const aiRej = [];
  for (const src of [undefined, '', 'wx_function', 'wx_http', 'wx_client', 'wx_devtools']) aiRej.push([src, REAL('aiDaily'), 'SOURCE=' + String(src) + ' 真实形状']);
  aiRej.push(['wx_trigger', REAL('lockSweep'), '别函数的名 lockSweep'], ['wx_trigger', REAL('evil'), '未登记名']);
  for (const [src, ev, who] of aiRej) {
    seedApi(); as(''); S.__source = src;
    r = await withLog(() => ai.main(ev));
    ck(r.r.msg === REJ, 'ai：' + who + ' → 拒');
  }
  for (const ty of ['timerx', 'Time', 123, {}]) {
    seedApi(); as(''); S.__source = 'wx_trigger';
    r = await withLog(() => ai.main(Object.assign(REAL('aiDaily'), { Type: ty })));
    ck(!(r.r && r.r.data && r.r.data.skipped === true) && r.r.msg !== undefined, 'ai：Type=' + JSON.stringify(ty) + ' → 不进每日批量（' + JSON.stringify(r.r).slice(0, 40) + '）');
  }
  // aitrade
  process.env.AI_TRADE_SIGN_KEY = KEY;
  for (const [ev, who] of [[REAL('aiTradeTick'), '线上真实形状'], [{ Type: 'Timer', TriggerName: 'aiTradeTick' }, '大写 Timer']]) {
    F.fresh(); F.as(undefined, 'wx_trigger');
    r = await withLog(() => F.call(ev));
    ck(r.r.ok === true && r.r.data && Array.isArray(r.r.data.kinds), 'aitrade：' + who + ' → tick 跑了（' + JSON.stringify(r.r).slice(0, 50) + '）');
  }
  const atRej = [];
  for (const src of [undefined, '', 'wx_function', 'scf_new', 'wx_http', 'wx_client', 'wx_devtools']) atRej.push([src, REAL('aiTradeTick'), undefined, 'SOURCE=' + String(src) + ' 真实形状']);
  for (const ty of ['timerx', 'Time', 123, {}]) atRej.push(['wx_trigger', Object.assign(REAL('aiTradeTick'), { Type: ty }), undefined, 'Type=' + JSON.stringify(ty)]);
  atRej.push(['wx_trigger', REAL('aiDaily'), undefined, '别函数的名'], ['wx_trigger', { Type: 'timer' }, undefined, '无名'], ['wx_trigger', Object.assign(REAL('aiTradeTick'), { TriggerName: '' }), undefined, '空名'], [undefined, { Type: 'Timer' }, undefined, 'SOURCE 空无名']);
  for (const [src, ev, oid, who] of atRej) {
    F.fresh(); F.as(oid, src);
    const nb = F.snapNew();
    r = await withLog(() => F.call(ev));
    ck(r.r.ok === false && r.r.code === 'NO_IDENTITY' && F.newWrites(nb).length === 0, 'aitrade：' + who + ' → NO_IDENTITY、零写入');
  }
  F.fresh(); F.as('oT-S1', 'wx_trigger');
  r = await withLog(() => F.call(REAL('aiTradeTick')));
  ck(r.r.ok === false && r.r.code === 'UNKNOWN_ACTION', 'aitrade：带 OPENID 自称 timer → 走用户鉴权（UNKNOWN_ACTION），不当定时');
});

T('S04', '诊断日志：api / ai 在「无 OPENID 且 Type=timer」路径上每次打（SOURCE、event 键名、ok/reason/via）；aitrade 只在鉴别没通过时打，放行成功不打', async ck => {
  const parse = line => JSON.parse(line.slice(line.indexOf('{')));
  const check = (lines, who, src, keys, ok, reason, via) => {
    const d = who === 'aitrade' ? lines.filter(l => l.indexOf('无身份调用诊断') >= 0) : diag(lines);
    ck(d.length === 1, who + '：打了 1 行诊断（' + d.length + '）');
    const line = d[0] || '', j = line.indexOf('{') >= 0 ? parse(line) : {};
    ck(line.indexOf('[' + who + ']') >= 0 && j.source === src && JSON.stringify(j.eventKeys) === JSON.stringify(keys) && j.ok === ok && j.reason === reason && j.via === via, who + '：内容对 ' + line);
    return line;
  };
  seedApi(); as(''); S.__source = 'wx_trigger';
  let r = await withLog(() => api.main(Object.assign(REAL('lockSweep'), { Time: 'SECRET-TIME-VALUE', ledgerHold: true })));
  let ln = check(r.lines, 'api', 'wx_trigger', ['Message', 'Time', 'TriggerName', 'Type', 'tcbContext', 'userInfo', 'ledgerHold'], true, null, 'wx_trigger');
  ck(ln.indexOf('SECRET-TIME-VALUE') < 0 && ln.indexOf('lockSweep') < 0, 'api：不打 event 字段值');
  seedApi(); as(''); S.__source = 'wx_http';
  r = await withLog(() => api.main({ Type: 'Timer', TriggerName: 'lockSweep' }));
  check(r.lines, 'api', 'wx_http', ['Type', 'TriggerName'], false, 'untrusted_source', null);
  seedApi(); as(''); S.__source = undefined;
  r = await withLog(() => api.main({ Type: 'timer', TriggerName: 'lockSweep' }));
  check(r.lines, 'api', null, ['Type', 'TriggerName'], false, 'untrusted_source', null);
  seedApi(); as('o-sa'); S.__source = 'wx_trigger';
  r = await withLog(() => api.main({ Type: 'timer', TriggerName: 'lockSweep' }));
  ck(diag(r.lines).length === 0, 'api：带 OPENID 的请求不打');
  seedApi(); as(''); S.__source = 'wx_trigger';
  r = await withLog(() => ai.main(REAL('aiDaily')));
  check(r.lines, 'ai', 'wx_trigger', ['Message', 'Time', 'TriggerName', 'Type', 'tcbContext', 'userInfo'], true, null, 'wx_trigger');
  seedApi(); as(''); S.__source = 'wx_client';
  r = await withLog(() => ai.main({ Type: 'Timer', TriggerName: 'aiDaily' }));
  check(r.lines, 'ai', 'wx_client', ['Type', 'TriggerName'], false, 'untrusted_source', null);
  seedApi(); as('o-sa'); S.__source = 'wx_trigger';
  r = await withLog(() => ai.main({ Type: 'timer', TriggerName: 'aiDaily' }));
  ck(diag(r.lines).length === 0, 'ai：带 OPENID 的请求不打');
  process.env.AI_TRADE_SIGN_KEY = KEY;
  // aitrade：放行成功不打（10-12 晚改：原来无 OPENID 即打，每 5 分钟一行）
  F.fresh(); F.as(undefined, 'wx_trigger');
  r = await withLog(() => F.call(REAL('aiTradeTick')));
  ck(r.r.ok === true && nd(r.lines).length === 0 && diag(r.lines).length === 0, 'aitrade：放行成功（线上真实形状）→ 不打诊断');
  F.fresh(); F.as(undefined, 'wx_trigger');
  r = await withLog(() => F.call({ Type: 'Timer', TriggerName: 'aiTradeTick' }));
  ck(r.r.ok === true && nd(r.lines).length === 0, 'aitrade：放行成功（大写 Timer）→ 不打诊断');
  F.fresh(); F.as(undefined, 'zz_src_3');
  r = await withLog(() => F.call(Object.assign(REAL('aiTradeTick'), { Message: 'SECRET-MSG-VALUE' })));
  ln = check(r.lines, 'aitrade', 'zz_src_3', ['Message', 'Time', 'TriggerName', 'Type', 'tcbContext', 'userInfo'], false, 'untrusted_source', null);
  ck(ln.indexOf('SECRET-MSG-VALUE') < 0 && ln.indexOf('2026-10-12T05:55:00Z') >= 0, 'aitrade：拒绝时非白名单键（Message）的值不打；白名单键 Time 的字符串值打');
  F.fresh(); F.as(undefined, 'wx_http');
  r = await withLog(() => F.call({ Type: 'Timer', TriggerName: 'aiTradeTick' }));
  check(r.lines, 'aitrade', 'wx_http', ['Type', 'TriggerName'], false, 'untrusted_source', null);
  F.fresh(); F.as('oT-S1', 'zz_src_3');
  r = await withLog(() => F.call({ action: 'tradeConfig' }));
  ck(nd(r.lines).length === 0 && diag(r.lines).length === 0, 'aitrade：普通用户请求（有 OPENID）不打');
  // 无 OPENID 且 Type 缺失 / 非字符串 / 非对象入参：鉴别没通过，照打诊断，仍回 NO_IDENTITY；只记白名单值，其余值不外泄
  F.fresh(); F.as(undefined, 'zz_src_3');
  r = await withLog(() => F.call({ action: 'tradeConfig', secretField: 'SECRET-ACTION-VALUE', TriggerName: 'x'.repeat(100), Time: 5 }));
  ln = check(r.lines, 'aitrade', 'zz_src_3', ['action', 'secretField', 'TriggerName', 'Time'], false, 'not_timer', null);
  const j1 = parse(ln);
  ck(r.r.code === 'NO_IDENTITY', 'aitrade：Type 缺失仍回 NO_IDENTITY');
  ck(ln.indexOf('SECRET-ACTION-VALUE') < 0 && ln.indexOf('tradeConfig') < 0, 'aitrade：不打非白名单键的值');
  ck(j1.eventVals.TriggerName === 'x'.repeat(60) && j1.eventVals.Time === undefined && j1.eventTypes.Time === 'number' && j1.eventTypes.secretField === 'string' && Array.isArray(j1.ctxKeys) && j1.rawType.typeof === 'object', 'aitrade：白名单字符串值截 60、非字符串只记 typeof、带 rawType 与 ctxKeys');
  for (const [raw, who] of [[undefined, 'undefined'], [null, 'null'], ['abc', '字符串'], [[1], '数组']]) {
    F.fresh(); F.as(undefined, 'zz_src_3');
    r = await withLog(() => F.call(raw));
    const d = nd(r.lines);
    ck(d.length === 1 && r.r.code === 'NO_IDENTITY', 'aitrade：入参为' + who + '也打 1 行诊断并回 NO_IDENTITY');
    const j = d[0] ? parse(d[0]) : {};
    ck(j.rawType && j.rawType.typeof === typeof raw && j.rawType.isArray === Array.isArray(raw) && j.rawType.isNull === (raw === null) && j.rawType.strLen === (typeof raw === 'string' ? 3 : null), 'aitrade：rawType 如实（' + who + '）');
  }
  F.fresh(); F.as(undefined, 'zz_src_3');
  r = await withLog(() => F.call({ Type: 'Message', TriggerName: 'aiTradeTick' }));
  ck(nd(r.lines).length === 1 && r.r.code === 'NO_IDENTITY' && diag(r.lines).length === 0, 'aitrade：Type 非 timer 也打诊断（单行、无旧「定时来源诊断」重复）、照拒');
});

T('S05', '三份运行副本与正本一致；生成 / 校验脚本通过；三个入口的 identify 调用没被改成别的写法', async ck => {
  const py = (a) => cp.spawnSync('python3', a.map(x => path.join(ROOT, x)), { encoding: 'utf8' });
  let o = py(['tools/gen_shared.py', '--check']); ck(o.status === 0, 'gen_shared --check：' + (o.stdout || o.stderr).trim().slice(0, 60));
  o = py(['tools/build_aitrade_runtime.py', '--check']); ck(o.status === 0, 'build_aitrade_runtime --check：' + (o.stdout || o.stderr).trim().slice(0, 60));
  o = py(['tools/check_triggers.py']); ck(o.status === 0, 'check_triggers：' + (o.stdout || o.stderr).trim().slice(0, 60));
  const src = fs.readFileSync(path.join(ROOT, 'shared/timer_source.js'), 'utf8');
  for (const fn of Object.keys(COPIES)) ck(fs.readFileSync(path.join(ROOT, COPIES[fn]), 'utf8').endsWith(src), fn + '：副本正文 = 正本');
  ck(/TIMER_SRC\.identify\('api'/.test(fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8')) && /TIMER_SRC\.identify\('ai'/.test(fs.readFileSync(path.join(ROOT, 'cloudfunctions/ai/index.js'), 'utf8')) && /TIMER_SRC\.identify\('aitrade'/.test(fs.readFileSync(path.join(ROOT, 'cloudfunctions/aitrade/index.js'), 'utf8')), '三个入口都调 TIMER_SRC.identify');
});

// ---- runner ----
async function runCases(only) {
  let n = 0, bad = 0;
  for (const c of cases) {
    if (only && only !== c.id) continue;
    console.log('\n【' + c.id + '】' + c.name);
    try { await c.fn((cond, msg) => { n++; if (cond) console.log('  ✅ ' + msg); else { bad++; console.log('  ❌ ' + msg); } }); }
    catch (e) { n++; bad++; console.log('  ❌ ' + c.id + ' 抛错：' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
  }
  return { n: n, bad: bad };
}
const MUTS = [
  { id: 'X1', what: '默认表放回 scf 插件（PLUGINS = [wxTriggerPlugin, scfTimerPlugin]）→ SOURCE 空 / 未知值的定时调用被放行', file: 'timer_source.js', from: 'var PLUGINS = [wxTriggerPlugin];', to: 'var PLUGINS = [wxTriggerPlugin, scfTimerPlugin];', red: ['S01', 'S02', 'S03'] },
  { id: 'X2', what: 'scf 插件去掉客户端来源排除（显式传入时）', file: 'timer_source.js', from: 'if (src.indexOf(CLIENT_SOURCES[i]) >= 0) return null;', to: '', red: ['S01'] },
  { id: 'X3', what: 'scf 插件去掉「必须带 TriggerName」', file: 'timer_source.js', from: "if (typeof event.TriggerName !== 'string' || event.TriggerName === '') return null;", to: '', red: ['S01', 'S02'] },
  { id: 'X4', what: 'scf 插件不再查 OPENID', file: 'timer_source.js', from: 'function scfTimerPlugin(ctx, event) {\n  if (ctx && ctx.OPENID) return null;', to: 'function scfTimerPlugin(ctx, event) {', red: ['S02'] },
  { id: 'X5', what: 'api 入口去掉诊断日志', file: 'cloudfunctions/api/index.js', from: "console.log('[api] 定时来源诊断'", to: "void ('[api] 定时来源诊断'", red: ['S04'] },
  { id: 'X6', what: 'ai 入口去掉诊断日志', file: 'cloudfunctions/ai/index.js', from: "console.log('[ai] 定时来源诊断'", to: "void ('[ai] 定时来源诊断'", red: ['S04'] },
  { id: 'X7', what: 'aitrade 入口去掉诊断日志', file: 'cloudfunctions/aitrade/index.js', from: "console.log('[aitrade] 无身份调用诊断'", to: "void ('[aitrade] 无身份调用诊断'", red: ['S04'] },
  { id: 'X8', what: 'aitrade 诊断改回无条件打（放行成功也打）', file: 'cloudfunctions/aitrade/index.js', from: 'if (!ts.ok) NOID_DIAG(rawType, ctx, event, ts);', to: 'NOID_DIAG(rawType, ctx, event, ts);', red: ['S04'] },
  { id: 'X9', what: 'isTimerType 退回严格大写 Timer（api 副本）', file: 'cloudfunctions/api/timer_source.js', from: "return typeof v === 'string' && v.toLowerCase() === 'timer';", to: "return v === 'Timer';", red: ['S01', 'S03'] },
  { id: 'X10', what: 'api 入口退回严格 Type === Timer', file: 'cloudfunctions/api/index.js', from: 'TIMER_SRC.isTimerType(event.Type) && !cloud.getWXContext().OPENID', to: "event.Type === 'Timer' && !cloud.getWXContext().OPENID", red: ['S03'] },
  { id: 'X11', what: 'ai 入口退回严格 Type === Timer', file: 'cloudfunctions/ai/index.js', from: 'TIMER_SRC.isTimerType(e.Type) && !cloud.getWXContext().OPENID', to: "e.Type === 'Timer' && !cloud.getWXContext().OPENID", red: ['S03'] }
];
(async () => {
  const oi = process.argv.indexOf('--only'), only = oi > 0 ? process.argv[oi + 1] : null;
  console.log('\n【d1776】平台定时触发来源：SOURCE=wx_trigger、Type 大小写不敏感');
  const r = await runCases(only);
  let n = r.n, bad = r.bad;
  if (only || MUT) {
    console.log('\nd1776：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
    process.exit(bad ? 1 : 0);
  }
  console.log('\n【撤修反证】每项改坏一处，子进程跑全部用例，应红的用例须变红');
  for (const m of MUTS) {
    const o = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D1776_MUT: JSON.stringify(m) }), encoding: 'utf8', timeout: 300000, maxBuffer: 1 << 26 });
    const out = (o.stdout || '') + (o.stderr || '');
    const redIds = []; let cur = null;
    out.split('\n').forEach(l => { const mm = /^【(S\d+)】/.exec(l); if (mm) cur = mm[1]; if (/^  ❌/.test(l) && cur && redIds.indexOf(cur) < 0) redIds.push(cur); });
    const ok = o.status !== 3 && m.red.every(x => redIds.indexOf(x) >= 0);
    n++; if (!ok) bad++;
    console.log('  ' + (ok ? '✅' : '❌') + ' ' + m.id + ' ' + m.what + ' → 红了 ' + (redIds.join(',') || '（没红）') + '，应含 ' + m.red.join(',') + (o.status === 3 ? '（锚点没找到）' : ''));
  }
  console.log('\nd1776：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
  process.exit(bad ? 1 : 0);
})();
