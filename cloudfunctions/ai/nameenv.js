// -*- coding: utf-8 -*-
// 问217／218-1／221：认名层的真名单。nameres.resolve 需要员工名册、客户名单、供应商名单——此前客户、供应商传的是空数组，
// 「员工名与客户名同时命中」永远判不出来。这里按调用人本来就看得到的范围取名单，再统一走 nameres：
//   员工名册：只给公司领导、运维、业务经理（同 askfirst 的口径；库管、采购、客户不给名册，也就不会被带出别人的名字）
//   客户名单：env.ownOrders（调用人自己看得到的单据：业务经理只自己的、分公司领导走本单位 inUnit）里的购货单位；客户岗位不进此层
//   供应商名单：入库单（mode=in）的 party，只给本来就能看入库批次的人（公司领导、运维、物采、库管、公司领导单位的业务经理），分公司领导、分公司业务经理不给
// 纯取数＋判定，不写库，不调模型。
'use strict';
const NR = require('./nameres.js');
const SQ = require('./staffq.js');
const CN = require('./custname.js');

// 按名字查的 9 个工具（参数 party）；问217／221 清单
const NAME_TOOLS = ['getReceivables', 'getUnbilled', 'getCustOverview', 'getPlanProgress', 'getCustomer', 'getPriceCheck', 'getMargin', 'getSales', 'getOutbound'];
const STAFF_ROLES = ['boss', 'admin', 'sales'];
const okName = n => n && n.indexOf('｜') < 0 && n.indexOf('|') < 0 && n !== '未填公司的客户';

// opt：{ unitScope: 调用人是否分公司/科室领导（data.unitScope(me) 的结果）, fullUnit: 调用人业务经理是否公司领导单位 }
async function sources(me, env, opt) {
  const o = opt || {}, role = me && me.role;
  const out = { staff: [], custNames: [], suppliers: [] };
  if (!me || ['boss', 'admin', 'sales', 'purchase', 'keeper', 'settle', 'unit', 'user'].indexOf(role) < 0) return out;   // 只认有 AI 入口的内部岗位，其余（游客、无入口岗位、未知）一律空
  try { if (STAFF_ROLES.indexOf(role) >= 0 && env && typeof env.staff === 'function') out.staff = SQ.build(await env.staff()); } catch (e) { out.staff = []; }
  try {
    if (env && typeof env.ownOrders === 'function') {
      const os = (await env.ownOrders()) || [];
      out.custNames = Array.from(new Set(os.filter(x => x && !x.voided && x.mode !== 'in').map(x => CN.custOf(x)).filter(okName)));
    }
  } catch (e) { out.custNames = []; }
  try {
    const seeInbound = role === 'admin' || role === 'purchase' || role === 'keeper' || (role === 'boss' && !o.unitScope) || (role === 'sales' && o.fullUnit === true);
    if (seeInbound && env && typeof env.orders === 'function') {
      const os = (await env.orders()) || [];
      out.suppliers = Array.from(new Set(os.filter(x => x && !x.voided && x.mode === 'in').map(x => String(x.party || x.customerName || '').trim()).filter(okName)));
    }
  } catch (e) { out.suppliers = []; }
  return out;
}

// 一个工具调用的名字参数过认名层。返回 null＝放行；{ text, cands, kind } ＝ 要追问或直接告知
//   只拦两种：员工重名／员工名与客户名同时命中（给选项追问）；名字只在供应商名单里（不是客户，客户类工具直说）
function check(tool, args, src, q) {
  if (NAME_TOOLS.indexOf(tool) < 0 || !args) return null;
  const viaSales = !(typeof args.party === 'string' && args.party) && typeof args.sales === 'string' && !!args.sales;   // 程序直查只给 sales：员工名同时是客户名也要问
  const raw = viaSales ? args.sales : args.party;
  if (!raw || typeof raw !== 'string') return null;
  if (/名下|业务经理|客户名含/.test(String(q || ''))) return null;   // 用户已经在选项里选定（「X名下的…」「客户名含X的…」）就不再问，免得循环
  const r = NR.resolve(raw, src);
  if (r.kind === 'ask' && (r.reason === '重名' || r.reason === '人名与客户名相同' || r.reason === '同姓有多位')) return { kind: 'ask', text: NR.askText(r), cands: NR.candsOf(r), r: r };
  if (viaSales) return null;
  if (r.kind === 'supplier') return { kind: 'supplier', text: '「' + r.name + '」是入库单里的供货方，不是客户，这一项按客户查，查不了它。', cands: [], r: r };
  return null;
}
module.exports = { sources, check, NAME_TOOLS };
