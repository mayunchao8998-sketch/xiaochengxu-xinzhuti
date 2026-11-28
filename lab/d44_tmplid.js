// ============ 演练四十四 · 订阅消息模板按主体取，两处必须同时对上 ============
// 2026-09-03 迁移新主体时的坑：模板 ID 是跟 appid 绑的，字段编号又是选模板那一刻
// 由微信定的，两个主体天然不一样（老的 phrase1/character_string4/date3/thing8，
// 新的 phrase2/character_string14/time8/thing10）。
//
// 这里最容易犯的是「只改了一半」：
//   · 只改云函数不改前端 —— 前端拿老 ID 去要授权、后端拿新 ID 去发，
//     用户点了「允许」也收不到，而且不报错。
//   · 写死一个常量 —— sync_projects 以在用的老项目为准同步，跑一次就把新 ID 冲回去，
//     通知悄悄停掉，查不到原因。
//   所以改成按 appid 查表，两个项目代码逐字一致；这份演练就是钉住这件事。
//
// 五件事：
//   ① 老 appid 取老模板：ID、四个字段名、时间带秒
//   ② 新 appid 取新模板：ID、四个字段名、时间不带秒（time 类型带秒会被判格式错整条不发）
//   ③ 认不出的 appid（含定时触发拿不到 APPID）不发、报错，不回落老主体（2026-09-28 V2 改口径）；NOTICE_APPID 优先
//   ④ 前端 utils/api.js 和云函数 api/index.js 两张表逐个 appid 对得上（这是「两处同时改」的机器保障）
//   ⑤ 源码里没有残留的写死常量（SUBSCRIBE_TMPL_ID / NOTICE_TMPL_ID）
const fs = require('fs');
const path = require('path');
const sdk = require('wx-server-sdk');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

// 必须用 __dirname 往上一级，不能写死目录名：lab 在哪个项目里就读哪个项目的源码。
// load.js 顶上那段血案就是这么来的——写死路径会让新主体那份演练去读在用项目的代码，
// 跑出来一片绿，而它自己那份改没改根本没验到。
const ROOT = path.join(__dirname, '..');
const OLD = 'wx6522e339a13645ea';
const NEW = 'wx120bc68c9dac2928';
const OLD_ID = 'OkjyRpAkO5kCFnX-j7QWh4Yy_6aIUIZpeAfcEXM-Sjw';
const NEW_ID = 'PM1slg6kDSTVihewKuP8sxD4rfkSFkS5RyA_dboF7Ew';

S.users = [
  { _id: 'u1', _openid: 'o-k', name: '张库管', role: 'keeper', status: 'active' },
  { _id: 'u2', _openid: 'o-b', name: '马超',   role: 'boss',   status: 'active' }
];

// 走真实链路：库管提一条作废申请，服务端会给审批人推订阅消息。
async function pushOnce(appid) {
  sdk.__setAppid(appid);
  sdk.__clearSent();
  S.orders = [{ _id: 'o1', _openid: 'o-k', code: 'SJTH-202609-002', mode: 'out',
    channel: 'external', party: '山西超跃钢铁有限公司', date: '2026-09-03',
    voided: false, settleStatus: 'none', saleSettleStatus: 'none', logs: [],
    items: [{ spec: 'Φ18×12000', pieces: 15, weight: 36, salePrice: 3140, saleAmount: 113040 }],
    totalWeight: 36, totalPieces: 15, totalSale: 113040 }];
  S.requests = [];
  as('o-k');
  await api.main({ action: 'applyRequest', type: 'void', orderId: 'o1', reason: '录错了' });
  return sdk.__sent().filter(function (x) { return x.api === 'subscribeMessage.send'; });
}

(async function () {
  console.log('\n======== ① 老主体 appid ========');
  let sent = await pushOnce(OLD);
  ok(sent.length > 0, '推出去了 ' + sent.length + ' 条');
  if (sent.length) {
    const a = sent[0].arg;
    ok(a.templateId === OLD_ID, '模板 ID 是老的：' + a.templateId);
    const k = Object.keys(a.data).sort().join(',');
    ok(k === 'character_string4,date3,phrase1,thing8', '四个字段名对：' + k);
    ok(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(a.data.date3.value),
      'date 类型带秒：' + a.data.date3.value);
  }

  console.log('\n======== ② 新主体 appid ========');
  sent = await pushOnce(NEW);
  ok(sent.length > 0, '推出去了 ' + sent.length + ' 条');
  if (sent.length) {
    const a = sent[0].arg;
    ok(a.templateId === NEW_ID, '模板 ID 是新的：' + a.templateId);
    const k = Object.keys(a.data).sort().join(',');
    ok(k === 'character_string14,phrase2,thing10,time8', '四个字段名对：' + k);
    ok(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(a.data.time8.value),
      'time 类型不带秒：' + a.data.time8.value);
    ok(a.data.phrase2.value.length <= 5, 'phrase 不超 5 字：' + a.data.phrase2.value);
    ok(a.data.thing10.value.length <= 20, 'thing 不超 20 字：' + a.data.thing10.value);
  }

  console.log('\n======== ③ 认不出的 appid 不发，NOTICE_APPID 优先 ========');
  const ce = console.error; let errs = [];
  console.error = function () { errs.push([].slice.call(arguments).join(' ')); };
  sent = await pushOnce('wxWhoKnows');
  ok(sent.length === 0 && errs.some(e => /认不出主体/.test(e)), '认不出的 appid：不发、报错，不回落老主体');
  errs = []; sent = await pushOnce('');
  ok(sent.length === 0 && errs.some(e => /认不出主体/.test(e)), '★ 定时触发（APPID 空）不配 NOTICE_APPID：不发、报错');
  process.env.NOTICE_APPID = NEW;
  sent = await pushOnce('');
  ok(sent.length > 0 && sent[0].arg.templateId === NEW_ID && sent[0].arg.data.time8, '★ 定时触发配 NOTICE_APPID=新主体：用新模板');
  sent = await pushOnce(OLD);
  ok(sent.length > 0 && sent[0].arg.templateId === NEW_ID, 'NOTICE_APPID 优先于上下文 APPID');
  process.env.NOTICE_APPID = 'wxWhoKnows';
  errs = []; sent = await pushOnce(NEW);
  ok(sent.length === 0 && errs.some(e => /认不出主体/.test(e)), 'NOTICE_APPID 配错：不发、报错（不退回上下文 APPID 猜）');
  delete process.env.NOTICE_APPID;
  process.env.NOTICE_ALLOW = 'o-x, o-y';
  sent = await pushOnce(NEW);
  ok(sent.length === 0, '★ NOTICE_ALLOW 配了、审批人不在名单：不发');
  process.env.NOTICE_ALLOW = 'o-x，o-b';
  sent = await pushOnce(NEW);
  ok(sent.length > 0 && sent.every(x => x.arg.touser === 'o-b'), 'NOTICE_ALLOW 名单里的人照发（反证）');
  delete process.env.NOTICE_ALLOW;
  console.error = ce;

  console.log('\n======== ④ 前后端两张表逐个 appid 对得上 ========');
  const srvSrc = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
  const feSrc  = fs.readFileSync(path.join(ROOT, 'miniprogram/utils/api.js'), 'utf8');
  function idsIn(src, mark) {
    const i = src.indexOf(mark);
    const seg = i < 0 ? '' : src.slice(i, src.indexOf('};', i));
    const out = {};
    (seg.match(/wx[0-9a-f]{16}[\s\S]{0,240}?'([A-Za-z0-9_-]{40,})'/g) || []).forEach(function (m) {
      const ap = (m.match(/wx[0-9a-f]{16}/) || [''])[0];
      const id = (m.match(/'([A-Za-z0-9_-]{40,})'/) || [])[1];
      if (ap && id && !out[ap]) out[ap] = id;
    });
    return out;
  }
  const srv = idsIn(srvSrc, 'const SUBSCRIBE_TMPLS = {');
  const fe  = idsIn(feSrc,  'const NOTICE_TMPLS = {');
  ok(Object.keys(srv).length === 2, '云函数表里两个主体都在：' + Object.keys(srv).join('、'));
  ok(Object.keys(fe).length === 2,  '前端表里两个主体都在：' + Object.keys(fe).join('、'));
  ok(srv[OLD] === fe[OLD] && srv[OLD] === OLD_ID, '老主体前后端同一个 ID');
  ok(srv[NEW] === fe[NEW] && srv[NEW] === NEW_ID, '新主体前后端同一个 ID');

  console.log('\n======== ⑤ 没有残留的写死常量 ========');
  ok(!/const SUBSCRIBE_TMPL_ID\s*=/.test(srvSrc), '云函数里没有 SUBSCRIBE_TMPL_ID');
  ok(!/const NOTICE_TMPL_ID\s*=/.test(feSrc),     '前端里没有 NOTICE_TMPL_ID');
  ok(!/tmplIds:\s*\[\s*'[A-Za-z0-9_-]{40,}'/.test(feSrc), '前端没有把 ID 直接写进 tmplIds');

  console.log(bad ? '\nd44 不通过：' + bad + ' 项' : '\nd44 通过');
  process.exit(bad ? 1 : 0);
})();
