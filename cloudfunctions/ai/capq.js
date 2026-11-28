// 问599（问592④ 缺工具清单，审核裁走 A）：系统里有数、但工具表里没有的几类问法，程序直答，不进 TOOLS（d3230／d2296 的尺子不动）。
// 按能力类认问法（问313「常问题走固定流程」），不照考卷句式写特判；同一能力的不同问法一起认。
// 闸在程序里硬拦：改数留痕只给 boss／admin，AI 采纳率只给运维；三本账一律锁本账（取数走 ledgerEnv／ownOrdersOf，问句点了别家单位就拒）。
// 返回 null＝不是这几类、或本岗不归这里管，回原流程；返回 { id, text, refused? }＝程序直答。
'use strict';
const FQ = require('./freightq.js');
const WHF = require('./whfilter.js');
const core = require('./core.js');

// 能力类（问法按意思认，不按某一句）
const CAP = {
  // 目标进度：系统里没有录目标数
  goal: /(目标|指标)[^，。？?]{0,8}(完成|进度|达成|差多少|还差)|(完成|达成)[^，。？?]{0,6}(目标|指标)|(年度|全年|今年|本年|年内)[^，。？?]{0,3}(完成|达成)(进度|度|情况)/,   // 问953-A1：「年度完成进度」没说目标二字也是问目标进度   // 问599 审查：光说「完成率」（计划提货完成率、出库完成率）不归这里
  // 同比：系统没有去年同期的数（环比、和上周比不在这里，归 getWeekDiff）
  yoy: /同比|去年同期|比去年|跟去年比|和去年比|较去年|去年同月|去年这个月/,
  // 问197-1112 审核裁一：出货吨有近两年月度数（getShipTrend），出货同比交工具答；毛利、金额、价格没有去年的数，仍照实说没有
  yoyShip: /出货|出库|发货|发了|发出|拉走|销量|提货量|出了多少/,
  yoyMoney: /毛利|利润|金额|销售额|价格|指导价|价差|成本|赚|亏|回款|欠款/,
  // 问953-B6 在途／预计到货：系统只记已到货的入库单，没有在途量、没有预计到货日、没有到货计划（api 无 eta 字段）；只认向前看和晚点的问法，「今天到了多少」归 getArrivals
  transit: /在途(?!单|计划|审批|工单|异常)|在路上|预计[^，。？?]{0,3}到货|(什么|啥|哪天|几号|何)时候(会|能|才)?到|到货(计划|日期|时间|预期|周期)|到货[^，。？?]{0,4}(晚于|比计划晚|晚了|延迟|延误|迟到|晚点)|(晚于|比)[^，。？?]{0,4}计划[^，。？?]{0,3}到货/,
  // 问953-A3 补货量、月底预测：系统没有在途量、补货周期、安全库存，也不做月底预测；「还能撑几天」归 getRunout（有日均出库的数）
  replenish: /(该|要|需要|得|应该|计划|建议)[^，。？?]{0,2}(补|进|采(?!纳))[^，。？?]{0,4}(多少|几)|下(周|个?月)[^，。？?]{0,3}(补|进|采)[^，。？?]{0,3}(多少|几)|补[^，。？?]{0,2}多少|补货(量|周期|建议量)|安全库存|(月底|月末|年底|本月底)[^，。？?]{0,6}(能到|预计|预测|到多少|会到|能做到)|(照|按)[^，。？?]{0,4}(现在|目前|当前)[^，。？?]{0,3}速度/,
  // 问953-B10 违例清单：事前可以拦、事后只能记——超额度发货、没付款发货没有事后违例记录可读（custcredit blockPrepay 是事前闸，不留记录）
  violate: /(超|突破|越)[^，。？?]{0,3}额度[^，。？?]{0,4}(发货|发出|出库|提货|拉货|放货)|(没付款|未付款|没付钱|未付钱|没收到?款|款没到|欠着款)[^，。？?]{0,4}(就|仍|还|照样)[^，。？?]{0,3}(发货|发出|出库|提货|拉走|放货)|违例|违规(发货|出库|放货|提货)|(发货|出库|放货|提货)[^，。？?]{0,4}违规/,
  // 改数留痕：谁改过数、改了哪些单（不带单号；带单号的单据状态归 getDocStatus）
  edit: /改数|改过[^，。？?]{0,4}数|改了[^，。？?]{0,6}(数|吨|单价|日期)|谁改|谁动[^，。？?]{0,3}(价|数|吨|单价|日期)|修改记录|改动记录|改数记录|改数留痕|修改留痕|订正记录/,
  // AI 采纳率
  adopt: /采纳率|采用率|采纳(了多少|情况|多少|几条)|(草稿|价格提示)[^，。？?]{0,6}(用了|被用|采用|采纳)/,
  // 问953-B13 AI 运行状态（仅运维）：失败率、耗时
  opsState: /(AI|智能体|助手)[^，。？?]{0,4}(运行|状态|健康|稳不稳|失败率|出错|报错|慢不慢|响应|延迟|耗时)|(失败率|响应时间|响应慢|延迟|耗时)[^，。？?]{0,4}(AI|智能体|助手)/i,
  // 单据拍齐：闻喜库四张（车头、盖章、提货单、车尾）
  binder: /拍齐|四张(单据|照片|图)?|单据[^，。？?]{0,4}(齐|缺|拍)|(缺|少)[^，。？?]{0,4}(车头|车尾|盖章|提货单)(照片|图)?|(车头|车尾)[^，。？?]{0,4}(照片|拍)/,
  // 磅单照片：入库、直发要磅单（销售单不要）
  weigh: /磅单(?!.{0,4}(差|识别))|过磅单|磅票/,
  // 问752 资金：有数据、AI 没有读取工具的两类（缺工具）：逐笔收款流水（api 应收台账）、客户预付（cust_pays／custcredit）。
  // 「还欠多少、谁没付」归 getReceivables，「额度、打款批次」归 getCredit，不在这里。
  recvLog: /(收款|到账|回款|付款)[^，。？?]{0,4}(流水|明细|记录|几笔|多少笔|哪天|日期|时间)|(流水|明细|记录)[^，。？?]{0,3}(收款|到账|回款)|(今天|昨天|今日|昨日|本周|这周|上周|本月|这个月)[^，。？?]{0,3}(收款|到账|回款|回了|收了|收到)|(哪天|什么时候|几号)[^，。？?]{0,6}(打的款|付款|到账|回款)|最近[^，。？?]{0,3}(一笔|一次)[^，。？?]{0,3}(收款|回款|到账)|(收款|回款|到账)了?(多少|几)笔|收了?(多少|几)笔/,
  custPrepay: /客户[^，。？?]{0,4}(预付|存款|存了)|(商贸|贸易|公司|钢铁|物资|集团|建材|商行)[^，。？?]{0,4}预付(?!额度)/,
};
const DOC_CODE = /[A-Za-z]{1,4}[-_]?\d{6,}/;
const ROLES = {
  edit: ['boss', 'admin'],
  adopt: ['admin'],
  violate: ['boss', 'admin'],   // 问953-B10：带额度、款项口径，只给领导和运维；别的岗位回原流程
  opsState: ['admin'],
  binder: ['boss', 'admin', 'keeper', 'sales'],
  weigh: ['boss', 'admin', 'keeper', 'purchase'],
  recvLog: ['boss', 'admin', 'sales'],
  custPrepay: ['boss', 'admin', 'sales'],
  freight: ['boss', 'admin', 'sales', 'purchase'],
};
const STAFF = ['boss', 'admin', 'sales', 'purchase', 'keeper'];

function classOf(q) {
  const s = String(q || '');
  if (CAP.goal.test(s)) return 'goal';
  if (CAP.yoy.test(s)) return 'yoy';
  if (CAP.transit.test(s)) return 'transit';
  if (CAP.replenish.test(s)) return 'replenish';
  if (CAP.violate.test(s)) return 'violate';
  if (CAP.adopt.test(s)) return 'adopt';
  if (CAP.opsState.test(s)) return 'opsState';
  if (CAP.edit.test(s) && !DOC_CODE.test(s)) return 'edit';
  if (CAP.binder.test(s) && !DOC_CODE.test(s)) return 'binder';
  if (CAP.weigh.test(s) && !DOC_CODE.test(s)) return 'weigh';
  if (CAP.custPrepay.test(s) && !/建龙|供应商|给.{0,3}预付/.test(s)) return 'custPrepay';
  if (CAP.recvLog.test(s) && !DOC_CODE.test(s)) return 'recvLog';
  const fr = FQ.ask(s);   // 只认点了地区的（「本月运费一共多少」是运费合计，归 getMonthTrial）
  if (fr.ok || fr.why === 'ambiguous') return 'freight';
  return '';
}

// 期间：今天／昨天／本周／上周／本月（缺省）／上月
function periodOf(q, today) {
  const s = String(q || ''), t = String(today || '').slice(0, 10);
  const d = new Date(t + 'T00:00:00Z'), iso = x => x.toISOString().slice(0, 10), add = n => { const x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x; };
  if (/今天|今日/.test(s)) return { from: t, to: t, name: '今天' };
  if (/昨天|昨日/.test(s)) { const y = iso(add(-1)); return { from: y, to: y, name: '昨天' }; }
  const wd = (d.getUTCDay() + 6) % 7;
  if (/上周|上个?星期|上礼拜/.test(s)) return { from: iso(add(-wd - 7)), to: iso(add(-wd - 1)), name: '上周' };
  if (/本周|这周|这个?星期|这礼拜/.test(s)) return { from: iso(add(-wd)), to: t, name: '本周' };
  if (/上个?月/.test(s)) { const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)); const e = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0)); return { from: iso(m), to: iso(e), name: '上月' }; }
  return { from: t.slice(0, 8) + '01', to: t, name: '本月' };
}
const dayOf = v => { if (!v) return ''; if (v instanceof Date) return v.toISOString().slice(0, 10); const s = String(v); return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : ''; };
const inP = (v, p) => { const x = dayOf(v); return !!x && x >= p.from && x <= p.to; };
const live = o => o && !o.voided;
const n = a => (Array.isArray(a) ? a.length : 0);

// 与 api binderJudge 同口径（出库单齐＝有盖章件且每车车头、车尾都拍了；提货单齐＝每车都有提货单）
function binderJudge(o) {
  const wb = (Array.isArray(o.warehouseBills) && o.warehouseBills.length) ? o.warehouseBills : (o.warehouseBill && o.warehouseBill.at ? [o.warehouseBill] : []);
  const wx = Array.isArray(o.wenxiBills) ? o.wenxiBills : [];
  const stamped = wb.length > 0 || wx.some(b => n(b.stamp) || n(b.bill));
  const photos = !wx.length || wx.every(b => n(b.head) && n(b.tail));
  const pickupOk = wx.length > 0 && wx.every(b => n(b.bill));
  return { stamped, photos, outOk: stamped && photos, pickupOk };
}
const lack = j => [!j.stamped ? '盖章件' : '', !j.photos ? '车头或车尾' : '', !j.pickupOk ? '提货单' : ''].filter(Boolean).join('、');

const EDIT_ACT = /改|修|订正|补账|复位|重新打开|重新封账/;
const LIST_MAX = 8;
const listTail = (rows, f, unit) => rows.slice(0, LIST_MAX).map(f).join('\n') + (rows.length > LIST_MAX ? '\n另有 ' + (rows.length - LIST_MAX) + ' ' + (unit || '单') + '没列出' : '');

// 岗位闸（改数留痕、AI 采纳率）：不看上文、不看问句点没点单位，凡本岗不给就硬拦（问599 审查：多轮时不能交给模型口头答）
function gate(me, q, denyText) {
  const role = (me || {}).role;
  if (STAFF.indexOf(role) < 0) return null;
  const cls = classOf(q);
  if ((cls === 'edit' || cls === 'adopt' || cls === 'opsState') && ROLES[cls].indexOf(role) < 0) return { id: cls, refused: true, text: denyText };
  return null;
}

// deps：{ me, q, env, asst, data, today, aiLogs(kind) }
async function answer(deps) {
  const me = deps.me || {}, q = String(deps.q || ''), role = me.role;
  if (STAFF.indexOf(role) < 0) return null;   // 客户、闻喜库不归这里，照原流程（原流程有各自的拒答）
  const cls = classOf(q);
  if (!cls) return null;
  const data = deps.data, asst = deps.asst;
  const g = gate(me, q, asst.DENY_TEXT);
  if (g) return g;
  // 三本账：问句点了别家单位（含全公司）——这里一律不跨账，交原流程（单位闸、crossunit 在那边判）；直答只给本账
  const u = WHF.unitFrom(q), own = data.ledgerUnit(me);
  if (u && u !== own && !(u === WHF.SELF && !own)) return null;
  if (cls === 'goal') return { id: 'goal', text: '系统里没有录目标数，目标进度查不到。' };
  if (cls === 'transit') return { id: 'transit', text: '系统里没有在途货量、预计到货日和到货计划，查不到还有多少货在路上、什么时候到、哪些比计划晚；已经到的货，可以问某天到了几车、多少吨。' };
  if (cls === 'replenish') return { id: 'replenish', text: '系统里没有在途货量、补货周期和安全库存，也不做月底预测，算不出该补多少、该进多少、月底能到多少；能给的是现有库存按近期日均出库还能撑几天，要的话问「还能撑几天」。' };
  if (cls === 'violate' && (ROLES.violate || []).indexOf(role) < 0) return null;
  if (cls === 'violate') return { id: 'violate', text: '系统里没有留超额度发货、没付款发货的违例记录，这类清单查不到；事前可以拦，事后只记在每张单上。某张单的情况，给我单号我可以查。' };
  if (cls === 'yoy') {
    if (CAP.yoyShip.test(q) && !CAP.yoyMoney.test(q)) return null;   // 出货同比：回原流程，由 getShipTrend 按去年同月出货吨答
    return { id: 'yoy', text: '系统里没有去年同期的毛利、金额和价格，这几项的同比查不到；出货吨有近两年的月度数，可以问出货吨同比。' };
  }
  if (cls === 'recvLog' || cls === 'custPrepay') {
    if ((ROLES[cls] || []).indexOf(role) < 0) return null;   // 本岗不看资金，回原流程（原流程有各自的拒答）
    // 问752 审核纠正：这两类数不是「系统里没有」——逐笔收款在 api 的应收台账（ar_entries 的 pay 流水）、集采和本部的客户打款批次在 cust_pays，
    // 客户预付台账 custcredit 有汇总口径（只是还没有写入口、现在是空的）。AI 这边没有读取它们的工具，属缺工具：照实说没接上，不说没有，不编数。
    // 集采、本部（own 非空）：逐笔收款在应收台账、客户打款在 cust_pays，有数没工具；自营账：收款只记到单（payStatus），客户预付走 custcredit 台账（有汇总口径，没有写入口，现在是空的）
    if (cls === 'recvLog' && /集采/.test(String(own || ''))) return { id: cls, text: '集采账每家客户的应收余额、逾期、账期条款和近 30 天回款合计，我可以按集采应收台账给你查；逐笔哪天到账了多少，我这边还没接上读取，暂时查不了。' };   // 问1188-03：集采账期、应收台账已接上，逐笔流水仍没有
    if (cls === 'recvLog') return { id: cls, text: own ? '逐笔收款记在应收台账里，我这边还没接上读取，暂时查不了今天、哪天到账了多少。要看谁还没付、欠多少，我可以按未回款单给你查。' : '自营账只记每张单有没有回款，没有逐笔收款记录，查不了今天、哪天到账了多少。要看谁还没付、欠多少，我可以按未回款单给你查。' };
    return { id: cls, text: own ? '客户打款记在客户打款批次里，我这边还没接上读取，暂时查不了客户预付了多少、余额和流水。我们对上游的预付额度和打款批次，我可以给你查。' : '客户预付台账已经建好，但还没有录入入口，现在是空的，查不到客户预付了多少。我们对上游的预付额度和打款批次，我可以给你查。' };
  }
  const ok = ROLES[cls] || [];
  if (ok.indexOf(role) < 0) {
    if (cls === 'edit' || cls === 'adopt' || cls === 'opsState') return { id: cls, refused: true, text: asst.DENY_TEXT };   // 审核裁问599-2：这两项程序硬拦
    return null;
  }
  if (cls === 'opsState') {
    const days = [0, 1, 2].map(n => core.ymdAdd(deps.today, -n));
    const logs = typeof deps.aiRecent === 'function' ? await deps.aiRecent(3) : null;
    if (!logs) return { id: 'opsState', text: '运行留痕暂时读不到，稍后再问。' };
    const rows = require('./aiqc.js').opsStatus(logs, days);
    const f = v => v === null ? '—' : v;
    return { id: 'opsState', text: rows.map(r => r.day + '\n问 AI（次） ' + r.n + '\n失败（次） ' + r.fail + '\n失败率（%） ' + f(r.failRate) + '\n模型调用（次） ' + r.modelCalls + '\n耗时中位（毫秒） ' + f(r.p50) + '\n耗时 90 分位（毫秒） ' + f(r.p90) + '\nToken（万） ' + r.tokenWan).join('\n\n') + '\n\n失败＝留痕里标失败的提问；耗时只算真调了模型的，程序直答不计。', data: { rows: rows } };
  }
  if (cls === 'adopt') {
    const rows = [];
    for (const kind of ['draft', 'price']) {
      const st = require('./aiqc.js').adoptStats(await deps.aiLogs(kind), kind);
      st.forEach(r => rows.push(Object.assign({ kind: kind === 'draft' ? '草稿' : '价格提示' }, r)));
    }
    if (!rows.length) return { id: 'adopt', text: '还没有 AI 草稿或价格提示的采纳记录。' };
    return { id: 'adopt', text: rows.map(r => r.kind + '｜' + r.role + '\n展示（条） ' + r.give + '\n采纳（条） ' + r.adopt + '\n改写（条） ' + r.rewrite + '\n放弃（条） ' + r.abandon + '\n采纳率 ' + (r.give ? (r.adopt / r.give * 100).toFixed(1) + '%' : '—')).join('\n') };
  }
  if (cls === 'freight') {
    const r = FQ.ask(q);
    if (r.ok) return { id: 'freight', text: r.text };
    if (r.why === 'ambiguous') return { id: 'freight', text: '有几个地方同名、运费不一样：' + Array.from(new Set(r.labels)).slice(0, 6).join('、') + '。请说是哪个市的。' };
    return null;
  }
  // 以下三项取单据：两单位的人换成本单位寄存账（与 answerCore 同一道 ledgerEnv），业务经理只看自己名下
  let env = deps.env;
  if (own) env = asst.ledgerEnv(me, env);
  const rows = ((await asst.ownOrdersOf(env, me)) || []).filter(live);
  const p = periodOf(q, deps.today);
  if (cls === 'weigh') {
    const need = rows.filter(o => (o.mode === 'in' || o.mode === 'direct') && inP(o.date, p));
    if (!need.length) return { id: 'weigh', text: p.name + '没有要附磅单的入库、直发单。' };
    const miss = need.filter(o => !n(o.photos));
    return { id: 'weigh', text: p.name + '入库、直发单\n单数 ' + need.length + '\n有磅单照片（单） ' + (need.length - miss.length) + '\n缺磅单照片（单） ' + miss.length
      + (miss.length ? '\n缺的单：\n' + listTail(miss, o => (o.code || '无单号') + ' ' + dayOf(o.date)) : '') };
  }
  if (cls === 'binder') {
    const need = rows.filter(o => o.mode === 'out' && inP(o.date, p));
    if (!need.length) return { id: 'binder', text: p.name + '没有出库单。' };
    const bad = need.map(o => ({ o, j: binderJudge(o) })).filter(x => !(x.j.outOk && x.j.pickupOk));
    return { id: 'binder', text: p.name + '出库单\n单数 ' + need.length + '\n单据拍齐（单） ' + (need.length - bad.length) + '\n没拍齐（单） ' + bad.length
      + (bad.length ? '\n没拍齐的单：\n' + listTail(bad, x => (x.o.code || '无单号') + ' 缺' + lack(x.j)) : '') };
  }
  if (cls === 'edit') {
    const hit = [];
    rows.forEach(o => (Array.isArray(o.logs) ? o.logs : []).forEach(l => { if (l && EDIT_ACT.test(String(l.act || '')) && inP(l.t, p)) hit.push({ o, l }); }));
    if (!hit.length) return { id: 'edit', text: p.name + '没有改数记录。' };
    hit.sort((a, b) => String(dayOf(b.l.t)).localeCompare(String(dayOf(a.l.t))));
    return { id: 'edit', text: p.name + '改数记录\n条数 ' + hit.length + '\n' + listTail(hit, x => (x.o.code || '无单号') + ' ' + dayOf(x.l.t) + ' ' + (x.l.by || '') + ' ' + x.l.act + (x.l.note ? '：' + String(x.l.note).slice(0, 40) : ''), '条') };
  }
  return null;
}

module.exports = { answer, gate, classOf, periodOf, binderJudge, CAP, ROLES };
