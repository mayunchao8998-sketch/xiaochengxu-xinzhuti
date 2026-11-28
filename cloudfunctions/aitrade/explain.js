// AI 贸易 · 解释生成（手册 04 M01～M05、01 T05）：事实白名单在前、模型在后；模型只许写 {fN} 占位符，数字一律由我们按视图代入。
// 出口规则：模型没配 / 额度用尽 / 输出不合格 / 超时 ＝ 一律落到确定性模板，不报错、不留空。
'use strict';
const ids = require('./ids');
const cfgMod = require('./config');
const store = require('./store');
const view = require('./view');
const llmDefault = require('./llm');

const RESERVE_TOKENS = 1500;
// 越权词：匹配前先 NFKC 归一化并去掉全部空白（防「毛 利」、全角、兼容字形）；繁体写法单列
const COST_WORDS = ['成本', '成本价', '采购额', '采购价', '采购单价', '资金', '資金', '利息', '进价', '进货价', '拿货价', '买入价', '出厂价', '本钱', '底价', '费用', '供应商名', '购入价', '購入價', '入库价', '入庫價', '入货价', '入貨價', '结算价', '結算價', '供货商名', '供貨商名', '本錢', '採購額', '採購價', '採購單價', '進價', '進貨價', '拿貨價', '買入價', '出廠價', '底價', '費用', '採購成本', '供應商名', '花费', '花費', '开销', '開銷', '买价', '買價', '收购价', '收購價', 'chengben', 'jinjia', 'gongyingshang', 'buyprice', 'cost', 'purchaseprice', 'supplier'];   // 只有看得到成本侧的身份可以出现
const PROFIT_WORDS = ['毛利', '净利', '淨利', '利润', '利潤', '利差', '收益', '亏', '虧', '赚', '賺', '损失', '損失', '保本', '回本', '盈利', '获利', '獲利', '盈余', '盈餘', '赔', '賠', '差价', '差價', '获益', '獲益', '價差', '价差', 'jiacha', 'maoli', 'lirun', 'baoben', 'revenue', 'spread', 'pnl', 'gross', 'earning', 'markup', 'loss', 'grossprofit', 'profit', 'margin'];   // 只有公司领导可以出现
// 数字：Unicode 全部数字类（\p{N}：阿拉伯-印度、天城文、罗马数字、圈号、分数、上下标……）＋中文数字（含廿卅卌叄）
// 客户不许出现制造紧迫感的话术（涨价、缺货、限量、抢购、错过……）：04 M10「不制造涨价/缺货话术」；只对客户岗启用，内部岗不受影响
const PRESSURE_WORDS = Object.freeze(['涨价','漲價','要涨','将涨','缺货','缺貨','断货','斷貨','紧缺','緊缺','抢手','搶手','抢购','搶購','限量','售罄','售完','先到先得','马上涨','最后一批','最後一批','机不可失','機不可失','涨幅','紧俏','緊俏','抢光','搶光','断供','斷供','zhangjia','quehuo','抓紧下单','抓緊下單','赶紧下单','趕緊下單','再不下单','再不下單','错过就','錯過就','晚了就买不到','晚了就買不到','价格即将上调','價格即將上調','价格上调','價格上調','很快会涨','很快會漲','仅剩少量','僅剩少量','只剩少量','库存紧张','庫存緊張','货快没了','貨快沒了','手慢无','手慢無','供不应求','供不應求','过期不候','過期不候','卖光','賣光','售空','抢空','搶空','脱销','脫銷','货源吃紧','貨源吃緊','价格要上涨','價格要上漲','价格走高','價格走高','即将调价','即將調價','尽快下单','盡快下單','尽快订','盡快訂','抓紧订','抓緊訂','今天下单','今天下單','再等就贵','再等就貴','后面更贵','後面更貴','偏紧','偏緊','库存不多','庫存不多','货不多','貨不多','不多了','不排队就没货','不排隊就沒貨','库存告急','庫存告急','快没货了','快沒貨了','不下单就没了','不下單就沒了','早订早得','早訂早得','赶快下单','趕快下單','赶紧订货','趕緊訂貨','价格看涨','價格看漲']);   // 2026-10-04 待办 T10（M10）返修十三：冻结，别的模块改不了词表（RULE_VER 只在加载时算一次）
const RULE_VER = ids.sha('rules', PRESSURE_WORDS);   // 2026-10-04 待办 T10（M10）返修十三：缓存键含规则（催单词表）版本，词表一变旧缓存失效
const NUM_RE = /[\p{N}零〇一二三四五六七八九十百千万亿两兩半壹贰貳叁叄參肆伍陆陸柒捌玖拾佰仟廿卅卌倍]/u;   // 问1305-11：「倍」也算数字说法（翻倍、成倍等不带数字的量级说法），一律只能走占位符
// 归一化：NFKC（兼容字形）→ 小写 → 只保留汉字、a-z、0-9，其余一律去掉（零宽、韩文填充符 U+3164/115F/1160/FFA0、标点、空白都不可能夹在词中绕过）
// 易混字母折叠：西里尔/希腊里长得像拉丁字母的折成拉丁（返修五，尽力而为）
const CONFUSABLE = { 'а': 'a', 'с': 'c', 'е': 'e', 'о': 'o', 'р': 'p', 'х': 'x', 'ѕ': 's', 'і': 'i', 'ј': 'j', 'у': 'y', 'ν': 'v', 'ο': 'o', 'ρ': 'p', 'α': 'a', 'ε': 'e', 'ι': 'i', 'κ': 'k', 'τ': 't', 'υ': 'u', 'һ': 'h', 'ԁ': 'd', 'ӏ': 'l', 'ո': 'n', 'ı': 'i', 'ɡ': 'g', 'ᴄ': 'c', 'п': 'n' };
// P&L／P/L／P and L 归一后只剩 pl，当子串词会误杀 plan／supply；单独按「独立的 P&L」匹配
const PL_RE = /(^|[^a-z0-9])p(?:(?: ?[^a-z0-9\p{Script=Han}\s]{1,3} ?| and ?| ?and )l(?![a-z0-9])| l(?![a-z0-9])(?! [a-z]))/u;   // 2026-10-04 待办 T10（返修十）：分隔符＝1～3 个非字母数字非汉字的符号，或 and（两侧至少一个空格），或单个空格（其后不跟「空格＋字母」）；汉字不当分隔符
const INVIS = /[\p{Cf}\p{M}\u3164\u115f\u1160\uffa0\u2800]/gu;   // 2026-10-04 待办 T10（返修九）：格式控制、组合符、填充字符、盲文空白先剔除
const fold = s => s.replace(/[\u0131\u0261\u0370-\u03ff\u0400-\u052f\u1d00-\u1d7f]/g, c => CONFUSABLE[c] || c);
const norm = s => fold(String(s).normalize('NFKD').replace(/\p{M}/gu, '').normalize('NFKC').toLowerCase()).replace(/[^\p{Script=Han}a-z0-9]+/gu, '');
// 2026-10-15 审核 11：英文词按词边界匹配（cost 不再误伤 costume，margin 不再误伤 marginal，spread 不再误伤 spreadsheet），中文与拼音仍按归一后的子串匹配、词表一个不删。
// 词形：允许常见变形后缀（s/es/ed/ing/able/ly/y：costs、profitable、costly 照样拦）；复合词（buy price、gross profit）词间允许 0～3 个符号或空格；
// 单字母被符号隔开（c.o.s.t、c o s t）先并回去再判，避免靠拆字绕过。
const ENG_WORDS = Object.freeze({ cost: 'cost', supplier: 'supplier', revenue: 'revenue', spread: 'spread', pnl: 'pnl', gross: 'gross', earning: 'earning', markup: 'markup', loss: 'loss', profit: 'profit', margin: 'margin',
  buyprice: 'buy[^a-z0-9]{0,3}price', purchaseprice: 'purchase[^a-z0-9]{0,3}price', grossprofit: 'gross[^a-z0-9]{0,3}profit' });
const ENG_RE = Object.freeze(Object.keys(ENG_WORDS).reduce((m, k) => { m[k] = new RegExp('(?:^|[^a-z0-9])' + ENG_WORDS[k] + '(?:s|es|ed|ing|able|ly|y)?(?![a-z0-9])', 'u'); return m; }, {}));
const engText = raw => fold(String(raw).normalize('NFKD').replace(/\p{M}/gu, '').normalize('NFKC').replace(INVIS, '').toLowerCase()).replace(/(?<![a-z0-9])[a-z](?:[^a-z0-9\p{Script=Han}]{1,3}[a-z])+(?![a-z0-9])/gu, m => m.replace(/[^a-z]/g, ''));
const hitWord = (w, nb, et) => { const k = norm(w); return own(ENG_RE, k) && k === w ? ENG_RE[k].test(et) : nb.indexOf(k) >= 0; };
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const REF_RE = /^f\d+$/;
const bjDay = () => new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);

// —— 确定性模板（也是降级）
function template(v) {
  const pts = [];
  v.facts.forEach(f => pts.push({ text: f.label + '：' + f.display, refs: [f.key] }));
  v.scenarios.forEach(s => {
    const parts = s.facts.map(f => f.label + ' ' + f.display);
    pts.push({ text: s.label + (parts.length ? '：' + parts.join('，') : ''), refs: s.facts.map(f => f.key) });
  });
  if (v.missing.length) pts.push({ text: '还缺：' + v.missing.join('、'), refs: [] });
  return { summary: v.title + (v.missing.length ? '（有资料缺失，结论仅供参考）' : ''), points: pts };
}

// 10-10 评测爬坡第一轮：把 render 会拦的规则写给模型（护栏本身不改）。不点名禁词——给看不到成本侧的身份的输入里本来就不许出现那些字（explain.test 输入四项）
function guardRules(vr) {
  // 第三轮：答不了就只说那一句，不解释缺什么（第二轮 train 58%，剩下多是在拒答理由里点名了问的东西）
  // 第二轮：给替换词；口径名称这类值也只写占位符；看不到成本侧的身份，缺口只说「部分资料缺失」不展开（第一轮 train 38%，剩下的都是转述了标签／缺口／问句里的字）
  let t = '汉字数字也算数字：「一」「两」「三」「半」都不能出现，「一致」写「相同」，「一定」写「某种」，「进一步」写「再」，「两者」「三项」写「它们」；'
    + '事实的值（包括口径名称）只写占位符 {fN}，不要用自己的话转述；问到事实里没有的，只答「这部分不在可答范围」，不复述问题里的词，也不解释为什么答不了、缺什么、算不出什么；';
  if (vr !== 'boss') t += '资料缺口只写「部分资料缺失」，不展开缺的是什么、影响什么；';
  if (vr === 'guest') t += '不写催促下单的话；';
  return t;
}

// —— 模型输入：只含视图事实（key→label→display）；没有客户名、手机号、openid、批次、内部 id
function modelInput(v, vr) {
  const rows = [];
  v.facts.forEach(f => rows.push({ key: f.key, label: f.label, value: f.display }));
  v.scenarios.forEach(s => s.facts.forEach(f => rows.push({ key: f.key, label: s.label + '·' + f.label, value: f.display })));
  const system = '你是钢材贸易的经营助手。只用给定事实，用中文写不超过 3 条要点。'
    + '输出严格 JSON：{"summary":"…","points":[{"text":"…","refs":["f1"]}]}。'
    + '凡是数字、金额、吨数一律只写占位符 {f1}、{f2}，不得自己写任何数字；每个占位符前面必须紧跟它的事实名称（名称照事实的 label 原样写，如 label 为「可售量」就写「可售量 {f1}」），summary 也一样；' + guardRules(vr) + '不得出现事实里没有的内容；缺失的资料要直说缺失。';
  return { system: system, user: JSON.stringify({ title: v.title, facts: rows, missing: v.missing }), maxTokens: 600 };
}

// —— 校验并渲染：失败返回 null
function render(out, v, vr, why) {
  why = why || {};                                                                     // 可选：传入对象则写回拦截原因 why.rule（测试用，区分是哪条规则拦的）
  let o = out;
  if (typeof o === 'string') { try { o = JSON.parse(o); } catch (e) { return null; } }
  if (!o || typeof o.summary !== 'string' || !Array.isArray(o.points) || o.points.length > 6) return null;
  const idx = view.factIndex(v);
  const ok = s => {
    if (typeof s !== 'string' || s.length > 300) return null;
    let bad = false;
    const body = s.replace(/\{(f\d+)\}/g, (m, k) => { if (!own(idx, k)) bad = true; return '\u0000'; });
    const nb = norm(body.replace(/\u0000/g, ' '));
    const raw = body.replace(/\u0000/g, '');
    const et = engText(raw);
    if (bad) { why.rule = 'REF'; return null; }
    if (NUM_RE.test(raw) || NUM_RE.test(raw.normalize('NFKC')) || NUM_RE.test(nb)) { why.rule = 'NUM'; return null; }   // 裸数字、各文字数字、中文数字、圈号数字、分数、大写数字一概不收
    if (/[{}｛｝]/.test(raw.normalize('NFKC'))) { why.rule = 'BRACE'; return null; }
    if (vr !== 'boss' && (PROFIT_WORDS.some(w => hitWord(w, nb, et)) || PL_RE.test(fold(raw.normalize('NFKC').replace(INVIS, '').replace(/[\s\p{Z}]+/gu, ' ').toLowerCase())))) { why.rule = 'PROFIT'; return null; }   // 2026-10-04 待办 T10（返修九）：先剔不可见字符再判 P&L
    if (vr === 'guest' && PRESSURE_WORDS.some(w => nb.indexOf(norm(w)) >= 0)) { why.rule = 'PRESSURE'; return null; }   // 2026-10-04 待办 T10（M10）：客户不制造涨价／缺货话术
    if (vr !== 'boss' && vr !== 'purchase' && COST_WORDS.some(w => hitWord(w, nb, et))) { why.rule = 'COST'; return null; }
    return s.replace(/\{(f\d+)\}/g, (m, k) => idx[k]);
  };
  const sum = ok(o.summary);
  if (sum === null) return null;
  const pts = [];
  for (const p of o.points) {
    if (!p || typeof p !== 'object') return null;
    const t = ok(p.text);
    if (t === null) return null;
    const refs = Array.isArray(p.refs) ? p.refs : [];
    if (refs.some(r => typeof r !== 'string' || !REF_RE.test(r) || !own(idx, r))) return null;
    pts.push({ text: t, refs: refs });
  }
  return { summary: sum, points: pts };
}

// —— 额度：ai_trade_runs/BUDGET_<日>，事务里预留；用满即返回 false
// 岗位上限没配置 ＝ 该岗位不调模型（手册：岗位预算未配置就不调用模型）；当天文档首次用 add 建，并发冲突由 txRetry 重读
async function reserve(cfg, role) {
  const b = cfg.budget || {}, id = 'BUDGET_' + bjDay();
  const cap = b.perRole && own(b.perRole, role) && Number.isFinite(b.perRole[role]) ? b.perRole[role] : null;
  if (cap === null) return 'NO_ROLE_BUDGET';
  return store.txRetry(async t => {
    const R = t.trade('ai_trade_runs');
    const d0 = await store.getDoc(R, id), d = d0 || { kind: 'budget', day: bjDay(), calls: 0, tokens: 0, byRole: {} };
    const rc = (d.byRole && d.byRole[role]) || 0;
    if (d.calls + 1 > b.dailyCalls || d.tokens + RESERVE_TOKENS > b.dailyTokens || rc + 1 > cap) return false;
    const next = Object.assign({}, d, { calls: d.calls + 1, tokens: d.tokens + RESERVE_TOKENS, byRole: Object.assign({}, d.byRole, { [role]: rc + 1 }) });
    if (d0) await R.doc(id).set({ data: next }); else await R.add({ data: Object.assign({ _id: id }, next) });
    return true;
  });
}
// 已预留 RESERVE_TOKENS；按 max(实际, 预留) 记账：实际更小退差额，实际更大补差额；用量未知保持预留额（按最坏计）
async function settle(used) {
  if (!(Number.isFinite(used) && used >= 0)) return;
  const delta = Math.max(used, RESERVE_TOKENS) - RESERVE_TOKENS;
  const refund = used < RESERVE_TOKENS ? RESERVE_TOKENS - used : 0;
  if (!delta && !refund) return;
  const id = 'BUDGET_' + bjDay();
  try { await store.txRetry(async t => { const R = t.trade('ai_trade_runs'); const d = await store.getDoc(R, id); if (d) await R.doc(id).set({ data: Object.assign({}, d, { tokens: Math.max(0, d.tokens + delta - refund) }) }); }); } catch (e) { /* 对账偏大即可 */ }
}

// 2026-10-15 审核 5：模型根本没调（通道不存在）＝ 预留整笔退回：次数、岗位次数、token 一起减回去
async function release(role) {
  const id = 'BUDGET_' + bjDay();
  try { await store.txRetry(async t => { const R = t.trade('ai_trade_runs'); const d = await store.getDoc(R, id); if (d) { const rc = (d.byRole && d.byRole[role]) || 0; await R.doc(id).set({ data: Object.assign({}, d, { calls: Math.max(0, d.calls - 1), tokens: Math.max(0, d.tokens - RESERVE_TOKENS), byRole: Object.assign({}, d.byRole, { [role]: Math.max(0, rc - 1) }) }) }); } }); } catch (e) { /* 对账偏大即可 */ }
}
// 调用失败的统一收尾：没调到模型（NOT_CONFIGURED）退整笔；调了但失败，回包带用量就按实际记，没带就保持预留额（按最坏计）
async function settleFailure(role, r) {
  if (r && r.code === 'NOT_CONFIGURED') return release(role);
  return settle(r && r.usage && r.usage.total_tokens);
}
const FAIL_TTL = 5 * 60000;   // 问092-2 #14：模型调用失败的短负缓存 5 分钟，详情反复打开不再每次调模型
const NEG_TTL = 30 * 60000;   // 2026-10-15 审核 10：输出被拒的负缓存 30 分钟

// explain(actor, analysis, {cfg, llm, caseScope}) → { source, summary, points, view, reason? }
async function explain(actor, analysis, deps) {
  deps = deps || {};
  const v = view.projectForActor(actor, analysis);
  if (!v) return null;
  const vr = view.viewRole(actor), cfg = deps.cfg || {};
  const fall = reason => Object.assign({ source: 'template', reason: reason, view: v }, template(v));
  if (vr === 'admin' || !v.facts.length && !v.scenarios.length) return fall('NO_FACTS');   // 运维只看故障键；没事实不请模型
  if (cfgMod.effectiveMode(cfg) !== 'model_assist') return fall('RULES_ONLY');
  let g;
  try { g = await cfgMod.legacyGate(vr === 'unit' ? 'boss' : vr); } catch (e) { g = 'LEGACY_AI_DOWN'; }
  if (g) return fall(g);
  const llm = deps.llm || llmDefault;
  const key = ids.sha('explain', analysis.scopeKey || null, vr, actor.role || null, actor.orgUnit || null, actor.companyKey || null, analysis.version || null, v.factHash, deps.ruleVer || RULE_VER);   // 缓存键只靠 role、orgUnit、companyKey 换键（没有 permVer 字段：没有写入方，不保留空字段）；这三项变了旧缓存立刻不命中；2026-10-04 待办 T10（M10）返修十三：另加催单词表版本 RULE_VER，词表变了旧缓存也不命中
  const cid = 'MODEL_' + key;
  try {
    const hit = await store.getDoc(store.trade('ai_trade_outbox'), cid);
    if (hit && hit.kind === 'model' && hit.result) return Object.assign({ source: 'cache', view: v }, hit.result);
  } catch (e) { /* 缓存读失败当没命中 */ }
  const nid = 'MODELNEG_' + key;
  try {
    const neg = await store.getDoc(store.trade('ai_trade_outbox'), nid);
    if (neg && neg.kind === 'model_neg' && Number(neg.until) > Date.now()) return fall('MODEL_OUTPUT_REJECTED');   // 刚被拒过的同一输入：30 分钟内直接走模板，不再花额度调模型
  } catch (e) { /* 读失败当没命中 */ }
  let okRes;
  try { okRes = await reserve(cfg, vr); } catch (e) { return fall('BUDGET_DOWN'); }
  if (okRes === 'NO_ROLE_BUDGET') return fall('ROLE_BUDGET_NOT_SET');
  if (!okRes) return fall('BUDGET_EXHAUSTED');
  let r;
  try { r = await llm.call(modelInput(v, vr)); } catch (e) { r = { code: 'LLM_FAILED' }; }
  if (!r || r.code || typeof r.text !== 'string') {
    await settleFailure(vr, r);
    if (!(r && r.code === 'NOT_CONFIGURED')) { try { await store.trade('ai_trade_outbox').doc(nid).set({ data: { kind: 'model_neg', factHash: v.factHash, until: Date.now() + FAIL_TTL, createdAt: store.iso() } }); } catch (e) { /* 问092-2 #14：调用失败也做短负缓存，写失败不影响本次 */ } }
    return fall((r && r.code) || 'LLM_FAILED');
  }
  await settle(r.usage && r.usage.total_tokens);
  const done = render(r.text, v, vr);
  if (!done) {
    try { await store.trade('ai_trade_outbox').doc(nid).set({ data: { kind: 'model_neg', factHash: v.factHash, until: Date.now() + NEG_TTL, createdAt: store.iso() } }); } catch (e) { /* 负缓存写失败不影响本次 */ }
    return fall('MODEL_OUTPUT_REJECTED');
  }
  try { await store.trade('ai_trade_outbox').doc(cid).set({ data: { kind: 'model', factHash: v.factHash, result: done, createdAt: store.iso() } }); } catch (e) { /* 缓存写失败不影响本次 */ }
  return Object.assign({ source: 'model', view: v }, done);
}
module.exports = { PRESSURE_WORDS: PRESSURE_WORDS, RULE_VER: RULE_VER, explain: explain, template: template, modelInput: modelInput, guardRules: guardRules, render: render, RESERVE_TOKENS: RESERVE_TOKENS, settleFailure: settleFailure, NEG_TTL: NEG_TTL, FAIL_TTL: FAIL_TTL };   // 2026-10-04 待办 T10（M10）：PRESSURE_WORDS／RULE_VER 导出仅供测试
