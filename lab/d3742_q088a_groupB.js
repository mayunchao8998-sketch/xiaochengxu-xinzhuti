// -*- coding: utf-8 -*-
// d3742 · 问088补 B 组：L337 二十秒等待、L344 压缩提示、L317 错误编号与按号查、L316 反馈追加、L279 静默记录、L94 出处版本、L413 待款到。
// 反证：撤掉任一处修复，对应断言变红（红的原文由 lib_d313x 打印）。
const L = require('./lib_d313x');
const P = 'miniprogram/pages/aiask/', W = P + 'index.wxml', J = P + 'index.js', C = P + 'index.wxss';
L.mutate({
  w20: [P + 'x088b_wait.js', 'const WAIT_MS = 20000;', 'const WAIT_MS = 90000;'],
  slowtx: [W, "{{waitSlow ? '仍在等待回复' : ((cmpWait || wdeep) ? waitText : '正在查询')}}", "{{((cmpWait || wdeep) ? waitText : '正在查询')}}"],
  noretry: [W, 'bindtap="waitRetry"', ''],
  cmpthr: [P + 'x088b_wait.js', 'const CMP_CHARS = 1600, CMP_MSGS = 6, CMP_TAIL = 4;', 'const CMP_CHARS = 1600000, CMP_MSGS = 6, CMP_TAIL = 4;'],
  nodvc: [W, 'wx:if="{{item.dvc}}"', 'wx:if="{{false}}"'],
  eidfmt: [P + 'x088b_wait.js', "const EID_RE = /^E-[0-9A-HJ-NP-Z]{4}$/;", 'const EID_RE = /^E-.*$/;'],
  noeid: [J, "req = Object.assign({}, req, { eid: XW.newEid() });", ''],
  nocopy: [W, 'bindtap="eidCopy"', ''],
  fbcap: [P + 'x088b_fb.js', 'const MAX_ROWS = 6', 'const MAX_ROWS = 600'],
  fbadd: [J, 'fb: XFB.mk(why, fix, Date.now())', 'fb: null'],
  lowoff: [P + 'x088b_quiet.js', "remindSet: '设置提醒', ", ''],
  verstale: [P + 'x088b_ver.js', 'const stale = vs => (vs || []).filter(x => x.latest > x.v)[0] || null;', 'const stale = vs => null;'],
  paywait: [P + 'x088_plancard.js', "if (x.payState === 'wait' || x.paid === false) return { tag: '待款到', wait: true };", ''],
  pcgo: [J, 'if (c.wait) return;   // 问088补 L413：待款到不放行', ''],
  dgo: [J, 'if (form.pay && !X088P.canSubmit(form.pay)) return;', '']
});
const w = L.src(W), c = L.src(C), j = L.src(J);
const XW = require('../miniprogram/pages/aiask/x088b_wait.js'), XFB = require('../miniprogram/pages/aiask/x088b_fb.js'),
  XVR = require('../miniprogram/pages/aiask/x088b_ver.js'), XQT = require('../miniprogram/pages/aiask/x088b_quiet.js'),
  XP = require('../miniprogram/pages/aiask/x088_plancard.js'), XE = require('../miniprogram/pages/aistats/x088b_eid.js');
// L337
L.ok(XW.WAIT_MS === 20000, '1 L337 二十秒阈值');
L.ok(/\{\{waitSlow \? '仍在等待回复' : \(\(cmpWait \|\| wdeep\) \? waitText : '正在查询'\)\}\}/.test(w) && /wx:if="\{\{waitSlow && !retry\}\}" bindtap="waitRetry"/.test(w) && /bindtap="stopAsk"/.test(w), '2 L337 20 秒后文案换成「仍在等待回复」，停止＋重试同在');
L.ok(/setTimeout\(\(\) => \{ this\._w20 = null; if \(this\.data\.thinking && !this\.data\.retry\) this\.setData\(\{ waitSlow: true \}\)/.test(j) && /clearTimeout\(this\._w20\)/.test(j), '3 L337 计时只置一次（40 秒不再换文案），收尾必清');
// L344
L.ok(XW.compactWait([{ content: 'a'.repeat(5000) }]) === '' && XW.compactWait(Array.from({ length: 5 }, () => ({ content: 'a'.repeat(400) }))) === '正在整理上文' && XW.compactWait(Array.from({ length: 7 }, () => ({ content: 'a' }))) === '正在整理上文' && XW.compactWait(Array.from({ length: 6 }, () => ({ content: 'a'.repeat(100) }))) === '' && XW.compactWait([{ content: 'a'.repeat(100) }]) === '', '4 L344 与服务端 compact.js 同一条件：多于 6 条或超 1600 字且多于 4 条才写「正在整理上文」；一条再长也不出，短的不出（问205-53）');
const CPS = require('fs').readFileSync(require('path').join(__dirname, '../cloudfunctions/ai/compact.js'), 'utf8').match(/const THRESH_CHARS = (\d+), THRESH_MSGS = (\d+), DEF_TAIL = (\d+),/) || [];
L.ok(XW.CMP_CHARS === +CPS[1] && XW.CMP_MSGS === +CPS[2] && XW.CMP_TAIL === +CPS[3], '4b L344 前端三个门槛与服务端 compact.js 的常量逐个相等（以后服务端改了这里就红）');
L.ok(XW.compacted({ compacted: true }) && !XW.compacted({ compacted: 'true' }) && !XW.compacted({}), '5 L344 只认 compacted===true');
L.ok(/wx:if="\{\{item\.dvc\}\}"/.test(w) && /dvc.*上文已整理/.test(j) && /\.qb-dvc\.lite/.test(c), '6 L344 分隔线「上文已整理」有模板、接线、.lite 降级');
// L317
const e = XW.newEid(() => 0.5);
L.ok(/^E-[0-9A-HJ-NP-Z]{4}$/.test(e) && XW.isEid('e-7k3f') && !XW.isEid('E-7I3F') && !XW.isEid('E-7K3'), '7 L317 编号格式 E-XXXX（不含 I、O）');
L.ok(XW.eidOf({ eid: 'E-AAAA' }, 'E-BBBB') === 'E-AAAA' && XW.eidOf({ eid: 'bad' }, 'E-BBBB') === 'E-BBBB' && XW.eidOf(null, null) === '', '8 L317 响应的 eid 优先、格式不对不信、都没有就空');
L.ok(/if \(c\.wait\) return;/.test(j) && /if \(form\.pay && !X088P\.canSubmit\(form\.pay\)\) return;/.test(j), '9b L413 两处闸门在源码里（计划卡、草稿提交）');
L.ok(/eid: XW\.newEid\(\)/.test(j) && /eid: XW\.eidOf\(r, req\.eid\)/.test(j) && /eid: XW\.eidOf\(null, req\.eid\)/.test(j), '9 L317 请求带 eid，两处失败行记 eid');
L.ok(/data-eid="\{\{item\.eid\}\}" bindtap="eidCopy"/.test(w) && /min-height:88rpx/.test(c.slice(c.indexOf('.qb-eid{'), c.indexOf('.qb-eidk')) ), '10 L317 错误行有可点编号（热区 88）');
L.ok(XE.norm('e-7k3f') === 'E-7K3F' && XE.norm('xx') === '' && XE.view({ at: 1760868067000, step: '查库存', code: 504, sec: 20, kind: 'timeout' }).cells.map(x => x.k + x.v).join() === '步骤查库存,来源—,状态码504,用时（秒）20' && XE.view(null) === null, '11 L317 按编号查：步骤、来源、状态码、用时四格（10-25 第七件加来源），查不到为空');
// L316
const t0 = Date.UTC(2026, 9, 19, 1, 42);
const fb = XFB.mk(['数不对'], '58.4', t0);
L.ok(fb.tag === '数不对' && fb.rows[0].k === '正确值（吨）' && fb.rows[0].v === '58.400' && fb.rows[0].t === '09:42', '12 L316 点踩提交后「我的反馈」首行：时间、正确值（吨）3 位');
const fb2 = XFB.add(fb, '待出 28.000', t0 + 120000);
L.ok(fb2.rows.length === 2 && fb2.rows[1].t === '09:44' && XFB.add(fb2, '  ', t0) === fb2, '13 L316 追加一行；空文本不加');
let fx = fb2; for (let i = 0; i < 10; i++) fx = XFB.add(fx, 'x' + i, t0);
L.ok(fx.rows.length === XFB.MAX_ROWS && /fb: XFB\.mk\(why, fix, Date\.now\(\)\)/.test(j) && /bindtap="fbAdd"/.test(w), '14 L316 行数封顶，提交时挂块，模板有追加');
// L279
L.ok(XQT.isLow('remindSet') && !XQT.isLow('pickup') && !XQT.isLow('plan') && !XQT.isLow('notice'), '15 L279 设置提醒是低风险，下发计划、通知照旧要确认');
L.ok(XQT.record('remindSet', { days: [2], time: '09:00' }).v === '周二 09:00' && /bindtap="qrecUndo"/.test(w) && /已记录/.test(w), '16 L279 回答下留「已记录　设置提醒　周二 09:00」可撤销');
// L94
const vw = XVR.view([{ code: 'JH-1012-03', v: 1, latest: 2, tag: '提货计划', party: '某某钢构', cells: [{ k: '待出 v1（吨）', v: '28.000' }, { k: '待出 v2（吨）', v: '26.000' }] }]);
L.ok(vw && vw.items[0].chip === '出处 JH-1012-03' && vw.stale.text === '单据已更正' && XVR.view(undefined) === null && XVR.view([{ code: '<x>', v: 1 }]) === null, '17 L94 版本胶囊与「单据已更正为 v2」；没有字段／非法单号不出');
L.ok(JSON.stringify(XVR.reReq('三级螺纹 25 还剩几吨', vw.stale)) === '{"question":"三级螺纹 25 还剩几吨","docVer":{"code":"JH-1012-03","v":2}}' && /bindtap="verRedo"/.test(w) && !/verSheet/.test(w), '18 L94 按最新版重答的请求体；出处半屏已撤（问799 直达单据详情）');
// L413
L.ok(XP.payView({ payState: 'wait' }).wait === true && XP.payView({ paid: true }).tag === '款已到' && XP.payView({}) === null && XP.canSubmit(null) && !XP.canSubmit({ wait: true }), '19 L413 待款到／款已到；没有字段降级为不拦');
const card = XP.build({ customerName: '某某钢构', pay: { tag: '待款到', wait: true } }, [{ rows: [{ spec: 'Φ25', weight: 20, quotePrice: 4000 }] }], 'guest', null);
L.ok(card.pay.tag === '待款到' && card.wait === true && /qb-off/.test(w) && /item\.form\.pay\.wait/.test(w), '20 L413 计划卡与草稿卡：标「待款到」、提交置灰');
const { loadPage } = require('./_n15_fake.js');
{
  const { pg } = loadPage(J, { role: 'guest' });
  pg.setData({ planCard: { id: 'd1', wait: true } }); pg.planCardGo();
  L.ok(pg.data.planCard && pg.data.planCard.wait === true, '21 L413 待款到点「提交计划」不放行（卡不收、不送审）');
  pg.idGuard();
  pg.setData({ msgs: [{ id: 'm1', who: 'ai', kind: 'draft', idk: pg._idk, form: { busy: false, okCode: '', pay: { tag: '待款到', wait: true }, cars: [] } }] });
  pg.onDraftSubmit({ currentTarget: { dataset: { id: 'm1' } } });
  L.ok(!pg.data.msgs[0].form.busy && !pg.data.msgs[0].form.err, '22 L413 草稿「提交」待款到时静默不动');
  pg.setData({ msgs: [{ id: 'a1', who: 'ai', kind: 'answer', fb: fb }] });
  pg.fbOpen({ currentTarget: { dataset: { id: 'a1' } } }); pg.fbIn({ currentTarget: { dataset: { id: 'a1' } }, detail: { value: '待出 28.000' } }); pg.fbAdd({ currentTarget: { dataset: { id: 'a1' } } });
  L.ok(pg.data.msgs[0].fb.rows.length === 2 && pg.data.msgs[0].fb.open === false, '23 L316 页面：补充→输入→追加，同一块里多一行');
}
// 规矩
const added = w.slice(w.indexOf('qb-dvc')) ;
L.ok(!/class="[^"]*hint/.test(added), '24 没有说明性灰字');
const css = (c0 => { const e = c0.indexOf('\n/* ', 8); return e < 0 ? c0 : c0.slice(0, e); })(c.slice(c.indexOf('问088补 B 组')));
const bad = []; (css.match(/(?<=[{;\s])(?:width|height|margin|padding|top|bottom|left|right|min-height|min-width)[a-z-]*:[^;{}]*rpx/g) || []).forEach(s => { (s.match(/-?\d+(?:\.\d+)?rpx/g) || []).forEach(v => { const n = Math.abs(parseFloat(v)); if (n % 8 !== 0 && n !== 4 && n !== 2 && n !== 1) bad.push(s); }); });
L.ok(bad.length === 0, '25 新样式 rpx 在 4pt 网格上 ' + bad.slice(0, 3).join(' | '));
L.ok(/\.qb-rec\.lite/.test(css) && /\.qb-fb\.lite/.test(css) && /\.qb-stale\.lite/.test(css) && !/pages\/wxtask/.test(w + css + j), '26 各新块有 .lite 降级、没碰冻结区');
L.done(__filename, { w20: 1, slowtx: 1, noretry: 1, cmpthr: 1, nodvc: 1, eidfmt: 1, noeid: 1, nocopy: 1, fbcap: 1, fbadd: 1, lowoff: 1, verstale: 1, paywait: 1, pcgo: 1, dgo: 1 });
