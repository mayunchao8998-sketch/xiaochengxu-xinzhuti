// J08 技能包：周报、对账、提计划草稿三份「做法规则」，用到才加载，平时不占提示词。
// ① 只有本次提问明确点名某个技能（e.skill）才加载它的规则；没点名＝一个字都不加。模型自己不能点名（工具参数里没有这个口子）。
// ② 会影响单据的技能（affectsDocs）只认用户点按钮发来的请求（e.byButton === true）；聊天里一句话、模型自作主张都不触发。
// ③ 岗位不对不加载。规则只讲做法，金额与吨数一律由系统算，不教模型算。
'use strict';
const PACKS = {
  weekly: {
    title: '周报研判', desc: '周报研判：先结论后数，数全来自工具', roles: ['boss', 'admin'], affectsDocs: false,
    rules: () => ['周报研判的做法：',
      '一、数一律来自系统工具结果，吨数、金额、毛利不自己算、不估；工具给了来源单号的，说数时带上来源，对不上的数不报。',
      '二、先给结论（这周比上期好还是差、差在哪一项），再列支撑的数；上期对比只在工具给了对比数时说。',
      '三、不写没有依据的原因；不知道就说需要查哪一项。'].join('\n')
  },
  reconcile: {
    title: '对账', desc: '对账：只讲差异，动作由用户点按钮', roles: ['purchase', 'admin', 'boss'], affectsDocs: true,
    rules: () => ['对账的做法：',
      '一、只讲差异在哪、差多少、可能是哪几张单，差额由系统给，不自己算。',
      '二、核销、改状态、生成单据这类动作只能由用户点按钮完成；你只说明下一步点哪里，不说「已经办好」。',
      '三、对不上的单不替用户判断对错，列出来请用户确认。'].join('\n')
  },
  planDraft: {
    title: '提计划草稿', desc: '提计划草稿：整理给用户核对，缺项就问', roles: ['sales', 'guest', 'admin'], affectsDocs: false,
    rules: () => ['提计划草稿的做法：',
      '一、只整理成草稿让用户核对和修改，不替用户提交；提交由用户点按钮。',
      '二、规格、吨数、车数、提货日期缺哪项就问哪项，不替用户猜；规格认不准时让用户点选。',
      '三、客户看不到进价、成本和别家客户的任何信息，草稿里不带。'].join('\n')
  }
};
// 2026-10-19 问088 L159：技能包三层——①元数据一行（meta，给目录／选择用，不进提示词）②规则正文（load，点名才加载）③细则（正文里的条目）；平时不带正文
const meta = me => ids().filter(id => me && PACKS[id].roles.indexOf(me.role) >= 0).map(id => ({ id: id, title: PACKS[id].title, desc: PACKS[id].desc, affectsDocs: PACKS[id].affectsDocs }));
const ids = () => Object.keys(PACKS);
// 取这一问要加载的规则：返回 { text, id } 或 { skip: '原因' }（skip 时不加任何东西）
function load(me, e) {
  const id = e && typeof e.skill === 'string' ? e.skill : '';
  if (!id) return { skip: 'none' };
  const p = Object.prototype.hasOwnProperty.call(PACKS, id) ? PACKS[id] : null;
  if (!p) return { skip: 'unknown' };
  if (!me || p.roles.indexOf(me.role) < 0) return { skip: 'role' };
  if (p.affectsDocs && !(e && e.byButton === true)) return { skip: 'button' };
  return { id: id, text: p.rules() };
}
module.exports = { meta: meta, load: load, ids: ids, PACKS: PACKS };
