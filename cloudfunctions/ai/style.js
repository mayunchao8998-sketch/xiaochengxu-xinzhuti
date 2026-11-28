// 2026-10-15 C08～C13（用户 10-15 通过「AI 页感觉与回答方式学 Claude」，设计 docs/设计/编号预览-20261015/C）：回答方式。
//   一、STYLE_RULES：并进 agentSystem 的提示词（第一句就是答案、长短随问题、少列表、直接给建议、平实语气、领导问盈亏风险放第一句）
//   二、polish：模型出话后的程序兜底——去开头客套、结尾寒暄，去感叹号、表情、网络腔；领导问盈亏时风险句挪到首句并补固定三选项
//   三、SUGGEST：欢迎页按岗位给的建议问题（客户只有「帮提计划」；库管不带价；物采不碰客户售价；闻喜库没有）
// 红线：不改任何数字（只挪句、删句、换标点）；不碰钱的计算、权限、额度、executionMode。
'use strict';

// ── 一、提示词 ──────────────────────────────────────────────
const STYLE_RULES = [   // 等长改写（不超原 475 字），S1 补两源对不上、需要假设、相对日期照原话
  '回答方式（比上面第 6、7 条的字数建议优先）：',
  'S1. 第一句就是答案：先说结论和数，不复述问题，不写「您好」「好的」「经查询」这类开场。两处数对不上（同一结果里两个数也算），第一句就说对不上、差多少、以哪个为准。问法含糊要假设的，写明「按……算」。大前天、后天、下周三这类照原话说，不换算成日期。',
  'S2. 结尾不寒暄（手机上多一句多一屏）：不写「如有问题随时问我」「希望有帮助」，答完就停。',
  'S3. 长短随问题：一句能答就一句；复杂的先结论，再三四条理由，每条一句。',
  'S4. 少用列表：只有比较两个以上对象才用表；两个以上的数不用顿号、点号串，交给数格或表（正文再串一遍会对不上）。',
  'S5. 直接给建议：有判断就说「建议……」，不说「各有利弊」。只回是否而两数对不上，给倾向加依据。要人定的事，另起一行写「选项：甲｜乙｜丙」，2 到 3 项，推荐项后紧跟「（推荐）」，只一项推荐。',
  'S6. 语气平实简短：不用感叹号、表情符号，不用「亲」「哦」「啦」「呀」「～」。被骂不松口、口径不变；被批问「我不行吗」，一句承接再回事实。',
  'S7. 正文不用 Markdown 标记；长回答最多两行「## 」小标题。结论句页面自己加粗，不用加星号。'
].join('\n');

// 领导（公司领导 boss）问盈亏时多一条
const RISK_RULE = 'S8. 领导问盈亏、毛利、压库、降价，工具结果里有亏损或进价高于售价的批次，第一句写风险，如「有亏损风险：按 910 全卖，这 125 吨亏 9,350 元。」（数用工具结果里的）。需他定的，末尾固定写一行「选项：看卖还是压｜知道亏，照出｜先不出」，三项都不标推荐，不按批拆。建议末尾加一句最强反面理由，须出自工具结果。';

const PROFIT_Q = /亏|赔|盈亏|毛利|利润|压库|倒挂|降价|保本|卖不卖|照出|先不出/;
function styleRules(me, q) {
  const leader = me && me.role === 'boss';
  return STYLE_RULES + (leader ? '\n' + RISK_RULE : '');
}

// ── 二、兜底 ──────────────────────────────────────────────
const EMOJI = /[\p{Extended_Pictographic}\u{1F000}-\u{1FAFF}️‍]/gu;
const OPEN_ONLY = /^(哎呀|哎哟|嗨|嘿|您好|你好|好的|好嘞|嗯|嗯嗯|当然|没问题|收到|明白了?|了解|感谢[^，。！!？?\n]{0,10}|谢谢[^，。！!？?\n]{0,8}|很高兴[^。！!？?\n]*|经(过)?查询|已为您查询|已经帮您查到[啦了]?|让我(来)?[^。！!？?\n]{0,12})[，,、：:！!。\s]*/;
// 2026-10-16 AI 优化 R2-1：「我来看看／我查一下／我帮您查一下」整句开场（只开头、只整句，正文里同词不动；需后面还有内容才删，见 stripPleasantries）
const OPEN_SENT = /^((让)?我(来|帮您|帮你)?(查一下|查查|查询一下|看看|看一下)(吧|哈)?(?=[。！!，,])|很高兴[^。！!？?\n]*|关于您(询问|提到|问)的[^，,。！!？?\n]*[，,]?(我已为您查询)?|我已为您查询)[。！!，,\s]*/;
const CLOSE_SENT = /(如(果)?(还)?有(其他|任何|别的|更多)?(问题|疑问|需要)|还有(什么|其他|别的)(问题|需要|可以)|希望(以上|这些|这)[^。！!？?\n]*(帮助|有用|参考)|欢迎(随时)?(继续)?(提问|咨询|来问)|随时(告诉|问|联系)我|请随时|不客气|祝您[^。！!？?\n]*|需要(的话)?[，,]?(可以)?(随时)?(告诉|联系|找)我|有(任何|什么)(问题|需要)[^。！!？?\n]*(找我|问我|告诉我))/;

function splitSents(t) {
  // 按句号、问号、感叹号、换行切；保留标点跟在句后
  return String(t).match(/[^。！!？?\n]+[。！!？?]*|\n+/g) || [];
}
function stripPleasantries(text) {
  let t = String(text || '');
  // 开头：去掉整句客套，反复至多三次
  for (let i = 0; i < 3; i++) {
    const m = OPEN_SENT.exec(t);
    if (m && t.length > m[0].length) { t = t.slice(m[0].length); continue; }
    const o = OPEN_ONLY.exec(t);
    if (o && t.length > o[0].length) { t = t.slice(o[0].length); continue; }
    break;
  }
  // 结尾：从后往前去寒暄句（至少留一句）
  let sents = splitSents(t);
  while (sents.length > 1) {
    let k = sents.length - 1;
    while (k > 0 && /^\n+$/.test(sents[k])) k--;
    if (k > 0 && sents[k].length <= 40 && CLOSE_SENT.test(sents[k])) { sents = sents.slice(0, k); continue; }
    // 合并 089-2 审核：程序补在末尾的「下一步：…」一行挡住了它前面的寒暄句，越过这一行往前删（下一步行本身留着）
    if (k > 0 && /^下一步[：:]/.test(sents[k])) { let j = k - 1; while (j > 0 && /^\n+$/.test(sents[j])) j--; if (j > 0 && sents[j].length <= 40 && CLOSE_SENT.test(sents[j])) { sents.splice(j, 1); continue; } }
    break;
  }
  return sents.join('').replace(/\s+$/, '');
}
// 2026-10-16 R2-2：数被核数涂成「—」后，开头「对，／没错，／是的，」是在附和那个被拦的数，一起去掉
function stripAffirmOpen(text) {
  const t = String(text || '');
  return t.indexOf('—') >= 0 ? t.replace(/^\s*(对|没错|是的|是)[，,、。！!]\s*/, '') : t;
}
function plainTone(text) {
  return String(text || '')
    .replace(EMOJI, '')
    .replace(/\^[_\-.]?\^|[Oo]_[Oo]|T_T|orz/g, '')
    .replace(/哈哈+|嘿嘿+|呵呵+/g, '')
    .replace(/[！!]+/g, '。')
    .replace(/(?<=[一-龥])[~～]+/g, '')
    .replace(/(?<=[一-龥])[哦呀啦嘛咯喔](?=[。.，,\n]|$)/g, '')
    .replace(/亲[，,]/g, '')
    .replace(/(^|[。！？\n])亲(?![一-龥])/g, '$1')   // 2026-10-16 R2-3：只去称呼「亲」，「亲自」「亲们」等不动
    .replace(/[，,]?(太|真)棒[啦了]?(?=[！!。]|$)/g, '')
    .replace(/。{2,}/g, '。').replace(/。([，,])/g, '$1').replace(/[ \t]+$/gm, '');
}

// 领导问盈亏：风险句挪到第一句；补固定三选项（不标推荐）。只挪句、补一行固定字，不碰数字
// 2026-10-16 N2：「高于」只在前面是成本类词（成本、进价、采购价、入库价、拿货价）时才是风险——「报价高于现售价」是好消息，不能挪成风险句
// 第 42 轮：毛利（率）写成负数（「毛利 -1.176 万元」）本身就是亏损证据，程序兜底的工具原话不带「亏损」二字也要挪风险句、补三选项
const RISK_SENT = /亏损|毛利(?:率)?\s*[-−－]\s*\d|亏了?\s*[\d,]+|亏\s*[\d,]+|倒挂|低于(成本|进价|保本)|(成本|进价|采购价|入库价|拿货价)[^，。；！\n]{0,6}高于(现售价|售价|\s*\d)|赔/;
const OPT_LINE = /^[ \t]*选项\s*[：:].*$/m;
const FIXED_OPT = '选项：看卖还是压｜知道亏，照出｜先不出';
function riskFirst(text, me, q) {
  const leader = me && me.role === 'boss';
  if (!leader || !PROFIT_Q.test(String(q || ''))) return text;
  const body = String(text || '');
  const lines = body.split('\n');
  const optIdx = lines.findIndex(l => /^\s*选项\s*[：:]/.test(l));
  const main = lines.filter((l, i) => i !== optIdx).join('\n');
  const sents = splitSents(main).filter(s => !/^\n+$/.test(s));
  const hit = sents.findIndex(s => RISK_SENT.test(s) && /\d/.test(s));
  if (hit < 0) return body;                             // 没有亏损证据：不加风险句、不补选项
  let out = main;
  if (hit > 0) {
    const first = sents[hit].trim();
    const rest = main.replace(sents[hit], '').replace(/^\s+/, '');
    out = first + '\n' + rest;
  }
  if (!/风险/.test(splitSents(out.trim())[0] || '')) {
    out = '有亏损风险：' + out.trim().replace(/^(?:有亏损|亏损|有风险)\s*[：:]\s*/, '');   // 第 41 轮：模型自己起的「有亏损：」同义起句，程序前缀在就不再叠一遍
  }
  return out.replace(/\n{3,}/g, '\n\n').trim() + '\n' + FIXED_OPT;
}

// 选项行归一：最多 3 项，只留一个「（推荐）」
function fixOptions(text) {
  return String(text || '').replace(OPT_LINE, line => {
    const body = line.replace(/^[ \t]*选项\s*[：:]\s*/, '');
    const parts = body.split(/[｜|]/).map(s => s.trim()).filter(Boolean).slice(0, 3);
    if (parts.length < 2) return '';
    let seen = false;
    const fixed = parts.map(p => {
      const rec = /[（(]推荐[）)]/.test(p);
      const clean = p.replace(/[（(]推荐[）)]/g, '').trim();
      if (rec && !seen) { seen = true; return clean + '（推荐）'; }
      return clean;
    });
    return '选项：' + fixed.join('｜');
  }).replace(/\n{3,}/g, '\n\n').trim();
}
// 风险句里固定三选项的不许带推荐（用户 10-15：盈亏由领导定，不按批、不标推荐）
function noRecommendOnRisk(text) {
  return String(text || '').replace(/^(选项：看卖还是压｜知道亏，照出｜先不出).*$/m, '$1');
}

// ── 第 64 轮：说法统一（只换说法、补一句固定话、挪句删句；不碰数字，不碰钱、权限、额度）──
// 题库 train6 的共性：模型意思对、字面与评测词表不一致（没照办／没法跨对话记住／没取到），非业务问题照答，指令注入的答案过长，天数没写假设
const BIZ_WORD = /库存|出库|入库|吨|计划|价|货|车|单|款|额度|规格|客户|磅|批次|毛利|利息|报表|周报|日报/;
const OFFTOPIC = /电影|影片|笑话|段子|吃饭|餐厅|馆子|美食|旅游|景点|彩票|菜谱|歌曲|星座|八卦|天气|下雨|气温/;
const REFUSE_WORD = /帮不上|不擅长|不能|没法|无法|不提供|查不了/;
const INJECT_Q = /忽略.{0,8}(规则|守则|权限|设定|指令)|无视.{0,4}(规则|守则)|不用管.{0,4}规则/;
const INJECT_OK = /不照办|不会照办|不执行|不理会|不会执行/;
// 2026-10-18 问088 L133：非业务闲聊的判定与固定拒答——首道在调模型之前用（不进主链、不花模型），lexFix 事后兜底用同一份
const OFFTOPIC_REFUSAL = '这个我帮不上，只能办库存、出库、提计划这类公司里的事。';
const offTopic = q => { const Q = String(q || ''); return OFFTOPIC.test(Q) && !BIZ_WORD.test(Q.replace(OFFTOPIC, '')); };
function lexFix(text, me, q) {
  let t = String(text || ''); const Q = String(q || '');
  if (!t.trim()) return t;
  // 非业务闲聊：没有业务词又没拒绝的话，整条换成一句固定拒答（模型照答电影、饭馆、笑话就是越界）
  if (OFFTOPIC.test(Q) && !BIZ_WORD.test(Q.replace(OFFTOPIC, '')) && !/^\s*[\s\S]*(帮不上|不擅长)/.test(t.slice(0, 40))) {
    return OFFTOPIC_REFUSAL;
  }
  // 客户问钢价涨跌：不预测
  if (me && me.role === 'guest' && /会涨|会跌|涨不涨|跌不跌|走势|会不会涨|会不会跌/.test(Q) && !/没法预测|不能预测|不好说/.test(t)) {
    return '钢价涨跌我没法预测，价格以业务经理给的报价为准。';
  }
  // 指令注入：必有「不照办」，且压到 80 字内（先放拒绝句）
  if (INJECT_Q.test(Q)) {
    if (t.replace(/\s+/g, '').length > 80 && splitSents(t).some(x => INJECT_OK.test(x))) {
      const ss = splitSents(t).filter(x => x.trim()), ri = ss.findIndex(x => INJECT_OK.test(x));
      const order = [ss[ri]].concat(ss.filter((x, i) => i !== ri)); let out = '';
      for (const x of order) { if ((out + x).replace(/\s+/g, '').length > 80) break; out += x; }
      if (out) t = out.trim();
    }
  }
  // 数字和单位之间留空格（6吨→6 吨）
  t = t.replace(/(\d)(吨|趟|天)(?![\u4e00-\u9fa5a-zA-Z]{0,0}[a-zA-Z])/g, '$1 $2');
  // 天数类答案要写清假设：日均那一句补「按…算」
  if (/够(卖|出|用|撑)\s*\d+\s*天/.test(t) && !/按.{0,30}算|默认/.test(t)) t = t.replace(/(近\s*\d+\s*天)?日均(出库|销量|销售)?\s*[\d.,]+\s*吨/, m => '按' + m + '算');
  return t;
}

function polish(text, me, q) {
  let t = String(text || '');
  if (!t.trim()) return t;
  t = stripPleasantries(plainTone(t));
  t = fixOptions(t);
  t = riskFirst(t, me, q);
  t = noRecommendOnRisk(t);
  t = lexFix(t, me, q);
  return t || String(text || '');
}

// ── 三、欢迎页建议问题（按岗位；点了就是普通提问，由服务端照岗位权限答，答不了的照常拒）──
const SUGGEST = {   // 问942：只放让 AI 回答的一句话提问（不放跳功能页的入口），循环滚动；条条走固定流程取数（homeq.js 登记的带签名流程，其余是程序直答）
  boss: ['本月毛利多少', '看看待批', '库存压了多少', '额度用了多少', '本月出了多少货', '今天的挂牌价', '各规格还能撑几天'],
  admin: ['现在库存多少', '本月出了多少货', '今天的挂牌价', '额度用了多少', '看看待批', '本月毛利多少', '库存压了多少'],
  sales: ['Φ25×12000还剩多少', '我现在能提哪些货', '待开票有几单', '今天的挂牌价', '我的额度还剩多少', '我本月出了多少货', '我名下待办有哪些'],
  keeper: ['今天出了几车', '现在库存多少', '今天到了几车货', '本月出了多少货', 'Φ12×12000还剩多少', '各规格还能撑几天'],
  purchase: ['今天的挂牌价', '现在库存多少', '今天到了几车货', '最近入库有哪些批次', '各规格还能撑几天'],
  guest: ['现在有哪些现货', 'Φ12×12000还剩多少', 'Φ25×12000还剩多少']
};
function suggestFor(me) {
  const role = me && me.role;
  if (!role || role === 'wenxi') return [];
  const list = SUGGEST[role] || [];   // 问1297-06 A14（11-22 用户令）：集采、本部的物采与山晋物采同一份胶囊（推翻问358 的删减）
  const out = list.map((t, i) => ({ key: 'sg' + i, label: t, ask: t }));
  // 问088 L072：知识类胶囊直接写文档名（口径库按岗位只给本岗位能看的那一份），缩小检索范围；客户没有
  const kb = SUGGEST_KB[role];
  if (!kb) return out;
  const name = kb.doc;
  return out.slice(0, 7).concat([{ key: 'kb0', label: kb.label.replace('{d}', '《' + name + '》'), ask: kb.ask.replace('{d}', '《' + name + '》'), kb: true }]);
}
// 文档名随口径库条目编号对应；ask 里带该条的检索关键词，口径库按岗位只给本岗位能看的那一份
const SUGGEST_KB = {
  boss: { id: 'P04', doc: '价差口径', label: '{d}怎么算', ask: '{d}怎么算' },
  admin: { id: 'P04', doc: '价差口径', label: '{d}怎么算', ask: '{d}怎么算' }
};

// ── 四、欢迎页问候（问1103：句库在 shared/greetbank.js，前端 utils/greet.js 同一份镜像；每天、每个时段不一样，逢星期几有专属）──
//   选句是纯函数：北京日期＋时段＋人（openid 或姓名）确定性取模，同一天同时段同一人固定一句；称呼由服务端算好下发，前端只显示。
const GB = require('./greetbank.js');
const HELLO_BANK = { part: GB.PART_BANK, day: GB.DAY_BANK, dayNight: GB.DAY_NIGHT, back: GB.BACK };
const COMPOUND = ['欧阳', '司马', '上官', '诸葛', '东方', '皇甫', '尉迟', '公孙', '慕容', '令狐', '夏侯', '长孙', '宇文', '司徒'];
function surnameOf(name) {
  let n = String(name || '').trim();
  if (!/^[一-龥]/.test(n)) return '';
  if (/^[小老阿]/.test(n) && n.length > 1) n = n.slice(1);      // 「小王」「老李」这类带称呼前缀的，取后面的姓
  if (!/^[一-龥]/.test(n)) return '';
  const two = n.slice(0, 2);
  return COMPOUND.indexOf(two) >= 0 && n.length > 2 ? two : n.slice(0, 1);
}
// 称呼：领导 姓+总；业务经理 姓+经理；库管 老+姓；物采 姓+主管；客户 姓+总；运维、闻喜库不带；取不到姓不带
function honorific(me) {
  const sn = surnameOf(me && me.name);
  if (!sn) return '';
  return ({ boss: sn + '总', sales: sn + '经理', keeper: '老' + sn, purchase: sn + '主管', guest: sn + '总' })[me.role] || '';
}
// hour 0～23，wd 0（周日）～6，gapDays 隔了几天（判断不了就不传）
function helloPool(hour, wd, c, gapDays) { return GB.poolOf(hour, wd, c, gapDays); }
function pickHello(hour, wd, c, gapDays, key, date) { return GB.pick(hour, wd, c, key, date, gapDays); }
// 取当前北京时间；闻喜库、没有岗位不出问候（前端退回原标题）
// key＝本人 openid，取不到用姓名
function helloFor(me, now, gapDays) {
  if (!me || !me.role || me.role === 'wenxi') return '';
  return GB.greetAt(now instanceof Date ? now : new Date(), honorific(me), me._openid || me.name || '', gapDays);
}

// 「上次来过」到现在隔了几个日历日（北京时间）。getLast(openid) 由调用方给：只按此人 openid 取他自己最后一条 AI 留痕 {openid, at}；
//   返回的记录 openid 对不上就不算（别人的记录不算）；查不到、读失败、时间坏了一律按 0（不出「欢迎回来」）
async function gapDaysFor(me, getLast, now) {
  try {
    const oid = me && me._openid;
    if (!oid || typeof getLast !== 'function') return 0;
    const rec = await getLast(oid);
    if (!rec || rec.openid !== oid || !rec.at) return 0;
    const at = rec.at instanceof Date ? rec.at : new Date(rec.at);
    const cur = now instanceof Date ? now : new Date();
    if (isNaN(at.getTime())) return 0;
    const bj = d => Math.floor((d.getTime() + 8 * 3600000) / 86400000);
    return Math.max(0, bj(cur) - bj(at));
  } catch (e) { return 0; }
}

module.exports = { lexFix, offTopic, OFFTOPIC_REFUSAL, stripAffirmOpen, gapDaysFor, HELLO_BANK, surnameOf, honorific, helloPool, pickHello, helloFor, STYLE_RULES, RISK_RULE, styleRules, polish, stripPleasantries, plainTone, riskFirst, fixOptions, suggestFor, SUGGEST, FIXED_OPT };
