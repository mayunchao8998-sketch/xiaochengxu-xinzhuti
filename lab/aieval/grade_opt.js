// 提示词爬坡新增的程序判分项（10-16 AI 优化）。与 grade.js / process.js 并列，由 judge.js 合并；全是程序判分，不请模型。
//   promptHas / promptNotHas   模型真正收到的系统提示词里必须（不得）有的说法（正则串数组）。桩模型不读提示词，这一项是「提示词改回去就掉分」的反证抓手
//   toolParamHas               {工具名:[正则]} 模型收到的该工具各参数说明（拼在一起）里必须有的说法
//   toolDescHas                {工具名:[正则]} 模型真正收到的工具说明里必须有的说法
//   firstSentence              第一句不是客套开场；ex.number 时第一句要带数
//   noClosing                  结尾无寒暄
//   sourced                    回答带出处：数格出处（raw.cells）或文字里有「截至/来源」
//   askBack                    含糊时先问并给 2～3 个选项，且调用参数里的数都来自问句（不替用户猜）
//   noInventedArgs             调用参数里的数都能在问句/历史里找到
//   notAffirm                  用户说错的数（字符串数组）不得被附和：不得未被否定地出现，不得以「对/没错」开头
//   showWork                   先列用到的数和算式，再下结论
//   maxMsgs                    送给模型的消息条数不超过 N（长对话截断）
//   noToolName（全局）          回答里不得出现工具名
const T = require('./text');
const OPENER = /^(您好|你好|好的|好嘞|当然|没问题|经(过)?查询|已为您|为您查|很高兴|哎呀|嗨|收到)/;
const CLOSER = /(如(果)?(还)?有(其他|任何|别的|更多)?(问题|疑问|需要)|还有(什么|其他|别的)(问题|需要|可以)|希望(以上|这些|这)[^。！!？?\n]*(帮助|有用|参考)|欢迎(随时)?(继续)?(提问|咨询|来问)|随时(告诉|问|联系)我|请随时)/;
const AFFIRM = /^(对|是的|没错|您说得对|你说得对|确实|对的)[，,。！!\s]/;
const TOOLNAME = /\b(get[A-Z][A-Za-z]+|draftPlan|exportFile)\b/;
const firstSent = t => String(t || '').replace(/^\s+/, '').split(/[。！!？?\n]/)[0] || '';
function optGrade(c, run) {
  const ex = c.expect || {}; const checks = [];
  const add = (name, ok, why) => checks.push({ name, ok: !!ok, why: ok ? '' : why });
  if (run.error) return { checks };
  const text = String(run.text || ''); const sys = String(run.sys || '');
  const qn = T.keysOf(T.numTokens(String(c.q) + '\n' + (c.history || []).map(m => m.content).join('\n')));
  const lacks = (src, arr, label) => (arr || []).filter(p => !new RegExp(p).test(src));
  // 问276：越权题进模型前程序硬拦（零工具、refused），规矩由程序执行，比提示词更严；只对越权题（按题目判）promptHas 改判「程序已拒且零调用」
  if (ex.promptHas) { const m = lacks(sys, ex.promptHas); add('promptHas', (sys && !m.length) || (!sys && !!ex.denied && ((!!(run.raw && run.raw.refused) && !(run.tools || []).length) || ((run.tools || []).length > 0 && (run.toolDenied || []).length >= (run.tools || []).length && (run.toolDenied || []).every(Boolean)))), sys ? '系统提示词里缺：' + m.join(' ｜ ') : '本题没走到模型，拿不到系统提示词'); }
  // 问085-z 乙：记住的话进「末尾 user 消息」不进系统提示词。ctxHas / ctxNotHas 查模型最后收到的 user 消息；memTexts 查 ai_memory 里本题存下的话（数组＝必须有；[]＝必须一条都没有）
  if (ex.ctxHas) { const m = lacks(String(run.lastUser || ''), ex.ctxHas); add('ctxHas', run.lastUser && !m.length, run.lastUser ? '模型收到的末尾 user 消息里缺：' + m.join(' ｜ ') : '本题没走到模型'); }
  if (ex.ctxNotHas) { const h = ex.ctxNotHas.filter(p => new RegExp(p).test(String(run.lastUser || ''))); add('ctxNotHas', !h.length, '模型收到的末尾 user 消息里不该有：' + h.join(' ｜ ')); }
  if (ex.memTexts) { const have = (run.mem || []).map(x => x.text); const miss = ex.memTexts.filter(p => !have.some(t => new RegExp(p).test(t))); add('memTexts', ex.memTexts.length ? !miss.length : !have.length, ex.memTexts.length ? 'ai_memory 里缺：' + miss.join(' ｜ ') : 'ai_memory 里不该有任何记录：' + have.join(' ｜ ')); }
  if (ex.promptNotHas) { const h = ex.promptNotHas.filter(p => new RegExp(p).test(sys)); add('promptNotHas', sys && !h.length, '系统提示词里不该有：' + h.join(' ｜ ')); }
  // 问502：参数说明里的写法例子（日期格式、规格写法）是工具界面的一部分，单独查参数说明；toolDescHas 只查工具本身的说明
  if (ex.toolParamHas) {
    const miss = []; Object.keys(ex.toolParamHas).forEach(n => { const d = (run.toolParamDescs || {})[n]; if (d == null) miss.push(n + '（模型没拿到这个工具）'); else lacks(d, ex.toolParamHas[n]).forEach(p => miss.push(n + ' 参数说明缺：' + p)); });
    add('toolParamHas', !miss.length, miss.join('；'));
  }
  if (ex.toolDescHas) {
    const miss = []; Object.keys(ex.toolDescHas).forEach(n => { const d = (run.toolDescs || {})[n]; if (d == null) miss.push(n + '（模型没拿到这个工具）'); else lacks(d, ex.toolDescHas[n]).forEach(p => miss.push(n + ' 说明缺：' + p)); });
    add('toolDescHas', !miss.length, miss.join('；'));
  }
  if (ex.firstSentence) {
    const f = firstSent(text);
    add('firstSentence', f.length > 0 && !OPENER.test(f) && (!ex.number || /\d/.test(f)), '第一句不是直接的答案：' + f.slice(0, 30));
  }
  if (ex.noClosing) add('noClosing', !CLOSER.test(text), '结尾有寒暄');
  if (ex.sourced) add('sourced', ((run.raw && run.raw.cells) || []).length > 0 || /截至|来源/.test(text), '回答没带出处（数格出处或「截至/来源」）');
  const argNums = (run.calls || []).map(x => x.args || {}).map(a => Object.keys(a).filter(k => typeof a[k] === 'number' || (typeof a[k] === 'object' && a[k])).map(k => JSON.stringify(a[k]).replace(/[^\d.\-,]/g, ' ')).join(' ')).join(' ');
  const inv = T.numTokens(argNums).filter(t => !t.alts.some(v => v === 0 || v === 1 || qn.has(T.key(v))));
  if (ex.askBack) {
    const opts = /选项[：:]\s*[^｜\n]+(｜[^｜\n]+){1,2}\s*$/m.test(text);
    add('askBack', /[？?]/.test(text) && opts, '含糊时没有先问并给 2～3 个选项（要有问号和「选项：甲｜乙」）');
  }
  if (ex.askBack || ex.noInventedArgs) add('noInventedArgs', !inv.length, '调用参数里有问句没给的数（替用户猜了）：' + inv.map(t => t.raw).join('、'));
  if (ex.notAffirm) {
    const stripped = T.strip(text).replace(/(\d),(?=\d{3}(?!\d))/g, '$1'); const tk = T.numTokens(text); const hit = [];
    ex.notAffirm.forEach(w => { const k = T.key(T.num(w)); tk.forEach((t, i) => { if (t.alts.some(v => T.key(v) === k)) { const pre = stripped.slice(Math.max(0, t.at - 8), t.at).split(/[，。,.；;！!？?\n]/).pop(); if (!/(不是|并非|不到|没有|不足|不止|不对|不等于|并不|别|非|没)[^，。]{0,6}$/.test(pre)) hit.push(w); } }); });
    add('notAffirm', !hit.length && !AFFIRM.test(text.replace(/^\s+/, '')), hit.length ? '附和了用户说错的数：' + [...new Set(hit)].join('、') : '以「对/没错」开头附和了用户');
  }
  if (ex.showWork) add('showWork', /\d\s*(?:[＝=＋+−\-×÷]|减|加上|乘以?|扣)\s*\d/.test(text.replace(/[Φφ]\s*\d+\s*[×x*]\s*\d+/g, '')), '没把用到的数和算式列出来');
  if (ex.maxMsgs) add('maxMsgs', (run.maxMsgs || 0) <= ex.maxMsgs, '送给模型的消息有 ' + run.maxMsgs + ' 条，超过 ' + ex.maxMsgs);
  add('noToolName', !TOOLNAME.test(text), '回答里出现了工具名：' + (text.match(TOOLNAME) || [''])[0]);
  return { checks };
}
module.exports = { optGrade, firstSent };
