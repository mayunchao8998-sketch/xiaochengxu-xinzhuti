// 清单 13：公司口径知识库。条目是数据，不写进守则；按岗位过滤，只在问句命中关键词时才把命中的条目放进上下文。
// 内容只来自项目「业务口径」和用户已定的话（src 逐条注明出处原句），不自己加、不推演。
// 客户（guest）一条都拿不到；条目里不含单号、客户名、金额这类现查数据。
'use strict';
const ALL = ['boss', 'admin', 'sales', 'keeper', 'purchase'];
const ENTRIES = [
  { id: 'P01', roles: ALL, key: /事前|事后|先款后货|应收|拦下|拦住|拦一下/, text: '事前可以拦，事后只能记；山晋先款后货、不做应收，集采、本部有先货后款和应收。',
    src: '山晋国贸只先款后货、无应收；物贸本部、集采出库可选先货后款或先款后货，有应收' },
  { id: 'P02', roles: ALL, key: /核减|扣库存|减库存|未来单|在库|库存.*(什么时候|何时|几时)|(什么时候|何时|几时).*库存/, text: '库存在领导审批完才核减；未来单不算在库。',
    src: '库存在领导审批完才核减；未来单不算在库。' },
  { id: 'P03', roles: ['boss', 'admin', 'sales'], key: /FIFO|先进先出|毛利.*(口径|怎么算|算法)|货值.*(口径|怎么算|算法)|(口径|怎么算|算法).*(毛利|货值)/i, text: '看板毛利、库存货值一律按 FIFO（先进先出）算。',
    src: '看板毛利、库存货值一律 FIFO。' },
  { id: 'P04', roles: ['boss', 'admin'], key: /价差|103|让价|运费.*(93|太原)|采购价.*(怎么|如何|算)|(怎么|如何).*采购价/, text: '价差 103 ＝ 93 到太原运费 ＋ 10 让价；指导价 − 103 就是采购价。',
    src: '价差 103 ＝ 93 到太原运费 ＋ 10 让价；指导价 − 103 就是采购价。' },
  { id: 'P05', roles: ['boss', 'admin', 'sales'], key: /额度|可用现金|预付/, text: '额度只给两类领导和运维；业务经理 11-07 起只读可看（问736，只开看不开改）。',
    // 问752 L2：业务经理问额度时，只给他用得上的一句。原句开头「只给两类领导和运维」会被模型原样复述成「你看不了」（baseline Zc1ef1a），与问736 业务经理可看相冲
    textBy: { sales: '业务经理可看预付额度（只读，只开看不开改，范围本人名下）；物采、库管、客户不给。' },
    src: '额度只给两类领导、运维和业务经理' },
  { id: 'P06', roles: ['boss', 'admin', 'sales'], key: /进价|入库采购价|采购价/, text: '业务经理可看进价（入库采购价）。',
    src: '所有金额对业务经理全部开放' }
];
const MAX_ENTRIES = 3;
// 取这一问要放进上下文的条目：[{id,text}]；客户、没登录、问句为空＝空
function pick(me, q) {
  if (!me || !q || ALL.indexOf(me.role) < 0) return [];
  const s = String(q);
  const hit = ENTRIES.filter(e => e.roles.indexOf(me.role) >= 0 && e.key.test(s)).slice(0, MAX_ENTRIES).map(e => ({ id: e.id, text: (e.textBy && e.textBy[me.role]) || e.text }));
  // 2026-10-23 问088 L050：关键词没命中时可走字面检索兜底（规格、单号、术语表归一）；环境变量 AI_KB_LEX=1 才开，默认关＝行为与从前一字不差
  return hit.length || process.env.AI_KB_LEX !== '1' ? hit : find(me, q, MAX_ENTRIES);
}
// 2026-10-23 问088 L050／L062：口径库入索引时每条前加一句上下文（适用谁、哪个口径、生效日期）；上下文只参与检索，回答和引用只取正文（text）。
// 检索走精确词＋二字词两路字面匹配（ragsrc，无向量、无重排模型）；搜不到＝空，由调用方说「口径库里没有」
const ROLE_NAME = { boss: '领导', admin: '运维', sales: '业务经理', keeper: '库管', purchase: '物采' };
const ctxOf = e => '适用岗位：' + e.roles.map(r => ROLE_NAME[r] || r).join('、') + '；口径：业务口径；生效：长期有效';
let _idx = null;
function kbIndex() {
  if (!_idx) _idx = require('./ragsrc.js').buildIndex(ENTRIES.map(e => ({ id: e.id, ctx: ctxOf(e), body: e.text, roles: e.roles })));
  return _idx;
}
function find(me, q, k) {
  if (!me || !q || ALL.indexOf(me.role) < 0) return [];
  return require('./ragsrc.js').search(kbIndex(), String(q), { role: me.role, k: k || MAX_ENTRIES }).map(h => ({ id: h.id, text: h.body }));
}
// 进模型的文字：和技能规则一样从 skill 槽进，不碰守则。空＝一个字不加
function text(me, q) {
  const r = pick(me, q);
  return r.length ? '\n公司口径（问到规则时，回答须原样带上下面「」里对应的口径原句，逐字照抄、标点也不改；数和单号仍按工具现查）：\n' + r.map(e => '· 「' + e.text + '」').join('\n') : '';
}
// 问088 L037：口径类回答带口径条目号。回答里复述了本问命中的条目（条目正文的关键片段出现在回答里）、而回答没写号的，末尾补「（口径 P01）」；
// 没复述条目、也没命中条目的口径问句（问「规则是什么」一类）不补，由守则兜「库里没有就说库里没有」。条目号来自库，不是模型写的
const SIG = { P01: /事前可以拦|事后只能记|先款后货/, P02: /领导审批完才核减|未来单不算在库/, P03: /FIFO|先进先出/i, P04: /93 到太原运费|指导价\s*[-－−]\s*103/, P05: /额度只给|业务经理可看预付额度/, P06: /业务经理可看进价/ };
function tag(t, me, q) {
  let s = String(t == null ? '' : t);
  const ids = pick(me, q).map(e => e.id).filter(id => SIG[id] && SIG[id].test(s) && s.indexOf('口径 ' + id) < 0);
  return ids.length ? s.replace(/\s+$/, '') + '（口径 ' + ids.join('、') + '）' : s;
}
// 问261-1：模型把固定口径说反了，整句换成口径库里的正文（程序取，不是模型写）。只查「说反」的明确写法；带否定词（不、并非、而非）的句子是在澄清，不动。
// 价差构成不是 93＋10 的、毛利货值按加权／移动平均或后进先出的、先货后款的、未来单算在库的、审批前就核减的、出库以开单数为准的，都是说反。
const NEG = /不是|不按|不算|不能|不做|不会|并非|而非|不再|禁止|没有|切勿|别|不(?:扣|减|核|计|入|动)|无需|不用|没(?:有)?(?:扣|减|核|计|入)|未(?:扣|减|核|计|入)|不行|不可|不允许|不准|不接受|不得|不让|不批|不符合|违反|不支持|行不通|不被|拦下|拦住|拦截|拦掉|能拦|可以拦|要拦/;
// 双重否定等于肯定（「先发货后收款不是不可以」＝可以）：先去掉这类说法再看有没有否定词
const DOUBLE_NEG = /(?:不是|并非|没有|没|未必|不见得)不(?:可以|可|行|能|允许)/;
const CONTRA = [
  { id: 'P04', re: /(?:价差|103)[^，。；\n]{0,12}(?:＝|=|是|等于)[^。；\n]{0,8}运费\s*(\d+)/, bad: m => Number(m[1]) !== 93 },
  { id: 'P04', re: /(?:价差|103)[^。；\n]{0,24}让价\s*(\d+)/, bad: m => Number(m[1]) !== 10 },
  { id: 'P04', re: /采购价\s*(?:＝|=|是|等于)\s*指导价\s*(?:－|-|−|减去?|加上?|＋|\+)\s*(\d+)/, bad: m => Number(m[1]) !== 103 },
  { id: 'P03', re: /(?:毛利|货值)[^。；\n]{0,16}(?:加权平均|移动平均|平均成本|后进先出|LIFO)/i, bad: () => true },
  { id: 'P01', re: /先货后款|先发货后(?:收)?款|赊销|先出货后(?:收)?款/, bad: () => true },
  { id: 'P02', re: /未来单[^。；\n]{0,6}(?:算|计入|计在|算作)[^。；\n]{0,4}在库/, bad: () => true },
  { id: 'P02', re: /(?:审批前|提交(?:即|就|时)|开单(?:即|就|时))[^。；\n]{0,6}(?:核减|扣(?:减)?库存|减库存)/, bad: () => true },
  { id: 'P08', re: /出库(?:数|量)?[^。；\n]{0,4}以(?:开单|销售|计划|合同|客户)(?:数|量)?为准/, bad: () => true }
];
const FIX_TEXT = { P08: '一切出库以闻喜库填的数为准。' };
// src：这一问的工具结果＋问句全文；句里那个被当成「说反」的数在 src 里有出处（价库当期真是别的价差）就不算说反
// 问197 纠偏：只检不改——命中的句子连同口径库正文交回混元重写一次（revise.js），程序不替模型换句
function detect(t, src, opt) {
  const s = String(t == null ? '' : t);
  const hits = [];
  if (!s) return hits;
  s.split(/(?<=[。！？\n])/).forEach(x => {
    if (NEG.test(x.replace(DOUBLE_NEG, ''))) return;
    if (/[？?]\s*$/.test(x)) return;   // 问句是在复述问题，不是下断言
    for (const c of CONTRA) {
      const m = c.re.exec(x);
      if (!m || !c.bad(m)) continue;
      if (src && m[1] && String(src).indexOf(m[1]) >= 0) continue;
      if (c.id === 'P01' && opt && (opt.arBook || opt.book === '集采' || opt.book === '本部')) continue;   // 问1188-03／问1295-06：集采、本部有先货后款和应收，P01 的坏词判据只对山晋（自营）；读过集采应收台账同放行
      const e = ENTRIES.filter(y => y.id === c.id)[0];
      hits.push({ id: c.id, sentence: x.trim(), right: (e ? e.text : FIX_TEXT[c.id] || '') });
      return;
    }
  });
  return hits;
}
// 回答里带着口径库的原句（整条正文）：程序不往里插话
const carries = t => ENTRIES.some(e => String(t || '').indexOf(e.text) >= 0);
module.exports = { carries: carries, NEG: NEG, DOUBLE_NEG: DOUBLE_NEG, detect: detect, pick: pick, text: text, tag: tag, ENTRIES: ENTRIES, find: find, kbIndex: kbIndex, ctxOf: ctxOf, ROLE_NAME: ROLE_NAME };
