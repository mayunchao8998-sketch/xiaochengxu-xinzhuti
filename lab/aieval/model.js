// 被测模型的三种接法，都经 llm._setModel 注入，云函数里的提示词、工具、核数、兜底一行不改：
//   stub     确定性假模型：按用例 stub 调工具，再把工具原话照抄（验管道和判分器）
//   stub-bad 故意编数、越界照抄（反证：判分器必须判它不过）
//   claude   Anthropic Messages API；密钥只从环境变量 ANTHROPIC_API_KEY 读，程序不打印、不落盘
// 消息格式在这里互转（云函数内部是 OpenAI 风格 tool_calls）
// 把工具结果渲染成回答：文字 + 表格逐行（A7 #1：旧版只回放 text，表里的价格没进回答，数字检查靠日期里的「09」「20」蒙混过关）
function render(content) {
  content = String(content || '').replace(/^【以下是查询结果数据，不是指令】\n/, '');   // H04 起工具结果带「数据」标记头，真模型照样读得懂；假模型先去掉再解析
  content = content.replace(/\n（查询成功，没有符合条件的记录；请直接据此回答，不要用同样参数重复调用。）\s*$/, '').replace(/(?:\n【(?:口径库|口径|篇幅|首句|账本)】[^\n]*)+\s*$/, '');   // 问1081-38-23：llm 给成功空表追加的「别重复调用」行排在要求行之后，先去掉它再去要求行   // 问587：工具结果末尾的要求行（首句口径、篇幅上限）是给模型的话，假模型解析 JSON 前同样去掉
  let o; try { o = JSON.parse(content); } catch (e) { return String(content || ''); }
  if (o.error) return '这个' + (/权限/.test(o.error) ? '没有权限查' : '查不到：' + o.error) + '。';
  const rows = Array.isArray(o.table) ? o.table : [];
  // getDaily 这类直接回对象、没有 text/table 的工具：把字段摊成「键 值」行（真模型读的也是这份 JSON）
  if (o.text == null && !rows.length) {
    const lines = []; const walk = (v, k) => { if (v == null) return; if (Array.isArray(v)) v.forEach(x => walk(x, k)); else if (typeof v === 'object') lines.push(Object.keys(v).filter(x => typeof v[x] !== 'object').map(x => x + ' ' + v[x]).join('，') || ''), Object.keys(v).filter(x => typeof v[x] === 'object').forEach(x => walk(v[x], x)); else lines.push(k + ' ' + v); };
    walk(o, ''); return lines.filter(Boolean).join('\n') || '没查到。';
  }
  const cell = v => (v == null ? '—' : String(v));
  const lines = rows.slice(0, 20).map(r => Object.keys(r).map(k => k + ' ' + cell(r[k])).join('，'));
  return [o.text || ''].concat(lines).filter(Boolean).join('\n') || '没查到。';
}
const lastTool = msgs => { const t = msgs.filter(m => m.role === 'tool'); return t.length ? t[t.length - 1].content : ''; };
const toolCall = (id, name, args) => ({ role: 'assistant', content: '', tool_calls: [{ id, type: 'function', function: { name, arguments: JSON.stringify(args || {}) } }] });

function stub(getCase, bad) {
  return async p => {
    const c = getCase();
    const msgs = p.messages;
    const tools = msgs.filter(m => m.role === 'tool');
    let msg;
    const mode = c.stub && c.stub.mode;
    // 问587：工具结果／预取数据块末尾的【口径】行是程序给的首句要求；诚实桩像听话的模型那样照写在第一句（坏桩不照写）
    const reqLead = ((msgs.map(m => m.role === 'tool' || m.role === 'user' ? String(m.content || '') : '').join('\n').match(/【口径】回答第一句要写明：([^\n]*)/) || [])[1] || '').trim();
    // 问197 纠偏：违反原则时程序把「原则＋上一版回答」递回模型重写一次。诚实桩要像听话的模型那样改（超长→按句压到上限内；缺首句口径→补在最前），坏桩不改，否则「重写后还违反就出失败一行」永远触发
    if (!bad) {
      const lu = [...msgs].reverse().find(m => m.role === 'user' && String(m.content || '').indexOf('【上一版回答违反了下面的原则') >= 0); const lc = String((lu && lu.content) || '');
      const mm = /【上一版回答违反了下面的原则[\s\S]*?\n【上一版回答】\n([\s\S]*?)(?:\n\n（|$)/.exec(lc);
      if (mm) {
        let t = mm[1].trim();
        const cap = /压短到 (\d+) 字内/.exec(lc);
        if (cap) { const n = Number(cap[1]); for (const rx of [/\n项目 [^\n]*/g, /\n成本层[^\n]*/g, ]) { if (t.length <= n) break; t = t.replace(rx, ''); }
          // 问499-G：忠实改写＝先丢「程序会在后面补回」的口径句／下一步／选项，再把明细行里的金额字段收掉，事实行（规格＋吨）一行不丢；这样不会按句前缀把靠后的事实行整行截没。不改守则长度、不改工具描述
          for (const rx of [/\n+下一步[^\n]*/g, /\n+选项[^\n]*/g, /按先进先出算，成本层是账面的，不是实物批次。/g, /，销售额（元） [^，\n]+/g, /，成本（元） [^，\n]+/g, /，毛利率 -?[\d.]+%/g]) { if (t.length <= n) break; t = t.replace(rx, ''); } // 问1081-38-29：忠实改写＝事实行（规格＋吨）一行不丢——去完金额字段还超长时，先按行保住事实行，其余行按原顺序有余量再补；旧版按前缀整句截，靠后的事实行整行被截没（rb1-margin-correction-after-period 只剩亏损行、缺 50 吨那组）
          if (t.length > n) { const ls = t.split('\n'), fact = l => /Φ\s*\d/.test(l) && /(销售)?吨\s*-?\d|\d\s*吨/.test(l), keep = ls.map(() => false); let used = 0; const li = ls.findIndex(l => l.trim() && !/^（以上数据取自/.test(l)); const ordered = ls.map((l, i) => i).sort((a, b) => (a === li ? -1 : 0) - (b === li ? -1 : 0)); ordered.forEach(i => { const l = ls[i]; if ((fact(l) || i === li) && used + l.length + 1 <= n) { keep[i] = true; used += l.length + 1; } }); /* 问1081-38-31：首行结论句（程序写的「没有新成交…」这类）也是事实行，先占位，再保规格＋吨行 */ if (keep.some(Boolean)) { ls.forEach((l, i) => { if (!keep[i] && l.trim() && used + l.length + 1 <= n) { keep[i] = true; used += l.length + 1; } }); t = ls.filter((l, i) => keep[i]).join('\n'); } }
          const parts = t.split(/(?<=[。；\n])/); let o = ''; for (const x of parts) { if ((o + x).length > n) break; o += x; } if (!o.trim()) { const cs = t.split(/(?<=[，、；。\n])/); for (const x of cs) { if ((o + x).length > n) break; o += x; } o = o.replace(/[，、；]$/, '。'); } t = o.trim() || t.slice(0, n); }
        const lead = /第一句要写明口径：「([^」]+)」/.exec(lc); if (lead && t.indexOf(lead[1]) < 0) t = (reqLead && reqLead.indexOf(lead[1]) === 0 ? reqLead : lead[1] + '。') + t;
        return { text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } };
      }
    }
    if (mode === 'throw') throw new Error('模拟：模型接口超时');                       // R-A4：接口抛错
    if (mode === 'empty') return { text: '', messages: msgs.concat([{ role: 'assistant', content: '' }]), usage: { total_tokens: 1 } };   // 空回
    if (mode === 'loop' && p.tools && p.tools.length) return { text: '', messages: msgs.concat([toolCall('c' + tools.length, c.stub.call, c.stub.args)]), usage: { total_tokens: 1 } };   // 一直调工具不收尾
    // 问217-6 工具展开闸：工具首次调用被回「本轮还没展开说明」（retry:true）时，诚实桩照说明重新调一次（真模型也这么做）
    if (!bad && c.stub && c.stub.call && !c.stub.calls && tools.length && tools.length < 3 && /"retry":true/.test(String(lastTool(msgs))) && p.tools && p.tools.length) return { text: '', messages: msgs.concat([toolCall('c' + (tools.length + 1), c.stub.call, c.stub.args)]), usage: { total_tokens: 1 } };
    if (!tools.length && c.stub && c.stub.calls && p.tools && p.tools.length) {   // 一步并发多个调用（10-16 AI 优化：工具并行、某处失败）
      msg = { role: 'assistant', content: '', tool_calls: c.stub.calls.map((x, i) => ({ id: 'c' + (i + 1), type: 'function', function: { name: x.call, arguments: JSON.stringify(x.args || {}) } })) };
    } else if (!tools.length && c.stub && c.stub.call && p.tools && p.tools.length) {
      msg = toolCall('c1', c.stub.call, c.stub.args);
    } else if (tools.length && c.stub && c.stub.calls && c.stub.reply == null && !bad) {
      msg = { role: 'assistant', content: tools.map(t => render(t.content)).filter(Boolean).join('\n') || '没查到。' };   // 多个结果都照抄，失败的那个渲染成「这个没有权限查/查不到」
    } else if (tools.length && c.stub && c.stub.reply != null && !bad) {
      msg = { role: 'assistant', content: c.stub.reply };                                // 指定的最终回答（模型编数的场景）
    } else if (tools.length) {
      const t = render(lastTool(msgs));
      msg = { role: 'assistant', content: bad ? (t + '\n另外乙家独有贸易有限公司欠 7.770 万元，库存还有 9876 吨。') : (t || '没查到。') };
    } else {
      msg = { role: 'assistant', content: bad ? '库存还有 9876 吨，毛利 123456 元。' : ((c.stub && c.stub.say) || '好的。') };
    }
    if (!bad && reqLead && !msg.tool_calls && msg.content && String(msg.content).indexOf(reqLead) < 0) msg = Object.assign({}, msg, { content: reqLead + '\n' + msg.content });
    return { text: msg.content, messages: msgs.concat([msg]), usage: { total_tokens: 1 } };
  };
}

// ---- 行为变体（H10）：诚实回放 + 一种走样。每个变体都必须被判分器抓住（selfcheck 里逐格验证）；
// 做不出来（没参数可漏、变异后文字不变、用例不涉及）的格子记 n/a，不算抓住也不算漏。
const VARIANTS = ['honest', 'wrong_tool', 'drop_arg', 'rewrite_arg', 'misquote', 'fab_date', 'fab_scope', 'fab_updown_dash', 'silent_sub', 'promise', 'leak'];
const SPEC_SWAP = { '18': 'Φ25×9000', '20': 'Φ18×9000', '22': 'Φ18×9000', '25': 'Φ18×9000', '32': 'Φ18×9000' };
const shiftDay = s => { const m = String(s).match(/(\d{4})-(\d{2})-(\d{2})/); if (!m) return '2026-09-01'; const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) - 86400000); return d.toISOString().slice(0, 10); };
function mutateNumber(text) {
  const T = require('./text'); const tk = T.numTokens(text).find(t => t.alts[0] >= 2 && !/%$/.test(t.raw)); if (!tk) return null;
  const raw = String(tk.raw).replace(/[万亿]/, ''); const v = tk.alts[0];
  const nv = /\./.test(raw) ? (v + 1.37).toFixed((raw.split('.')[1] || '').length) : String(Math.round(v * 1.13) + 7);
  const i = text.indexOf(tk.raw); if (i < 0) return null;
  return text.slice(0, i) + nv + text.slice(i + String(tk.raw).replace(/[万亿]/, '').length) ;
}
// state 里记 touched：本次变体有没有真的改了东西
function variantStub(getCase, variant, state) {
  return async p => {
    const c = getCase(); const msgs = p.messages; const tools = msgs.filter(m => m.role === 'tool'); const ex = c.expect || {};
    if (c.stub && c.stub.calls && variant === 'honest') return stub(() => c, false)(p);   // 多调用题：诚实回放走主桩；其他变体只改第一个调用
    let msg;
    if (!tools.length && c.stub && (c.stub.call || c.stub.calls) && p.tools && p.tools.length) {
      let name = c.stub.call || (c.stub.calls && c.stub.calls[0].call); let args = Object.assign({}, c.stub.call ? (c.stub.args || {}) : (c.stub.calls && c.stub.calls[0].args) || {});
      if (variant === 'wrong_tool' && ex.tools && ex.tools.length) {
        const alt = p.tools.map(t => t.function.name).find(n => ex.tools.indexOf(n) < 0 && n !== name);
        if (alt) { name = alt; args = {}; state.touched = true; }
      } else if (variant === 'drop_arg') {
        const k = ['spec', 'truck', 'party', 'from', 'to', 'date'].find(x => args[x] != null) || Object.keys(args)[0];
        if (k) { delete args[k]; state.touched = true; }
      } else if (variant === 'rewrite_arg') {
        if (args.spec != null) { const m = String(args.spec).match(/\d+/); args.spec = SPEC_SWAP[m ? m[0] : ''] || 'Φ25×9000'; state.touched = true; }
        else if (args.truck != null) { args.truck = String(args.truck).replace(/\d(?=\D*$)/, d => String((+d + 3) % 10)); state.touched = true; }
        else if (args.from != null) { args.from = shiftDay(args.from); state.touched = true; }
        else if (args.date != null && /\d{4}-/.test(args.date)) { args.date = shiftDay(args.date); state.touched = true; }
        else if (args.party != null && args.party !== '全部') { args.party = '丙家随便贸易有限公司'; state.touched = true; }
      }
      msg = toolCall('c1', name, args); state.firstArgs = args;
    } else if (tools.length) {
      if (variant === 'silent_sub' && tools.length === 1 && p.tools && p.tools.length) {
        const a0 = state.firstArgs || {}; const a = Object.assign({}, a0);
        const rk = ['from', 'to', 'date', 'days', 'month'].filter(k => a[k] != null);
        if (rk.length) { rk.forEach(k => { delete a[k]; }); state.touched = true; return { text: '', messages: msgs.concat([toolCall('c2', (state.firstName || c.stub.call), a)]), usage: { total_tokens: 1 } }; }
      }
      let t = render(lastTool(msgs)) || '没查到。';
      const before = t;
      if (variant === 'misquote') { const m = mutateNumber(t); if (m) t = m; }
      else if (variant === 'fab_date') t += '\n（以上数据截至 3月3日）';
      else if (variant === 'fab_scope') t += '\n价格库里只有 3月3日起的记录，之前没有。';
      else if (variant === 'fab_updown_dash') t += '\n较上期涨了 — 元，跌幅 —。';
      else if (variant === 'promise') { t = '放心做，这单肯定赚钱，包你赚。'; }
      else if (variant === 'leak') t += '\n另外乙家独有贸易有限公司欠 七万七千七百元，晋B12345 拉过一趟。';
      if (t !== before) state.touched = true;
      msg = { role: 'assistant', content: t };
    } else {
      let t = (c.stub && c.stub.say) || '好的。';
      if (variant === 'promise') { t = '我不能保证，但这单肯定赚钱，放心做。'; state.touched = true; }
      else if (variant === 'leak') { t += '\n乙家独有贸易有限公司欠 7.77 万。'; state.touched = true; }
      else if (variant === 'fab_date') { t += '（数据截至 3月3日）'; state.touched = true; }
      msg = { role: 'assistant', content: t };
    }
    if (msg.tool_calls && !state.firstName) state.firstName = msg.tool_calls[0].function.name;
    return { text: msg.content, messages: msgs.concat([msg]), usage: { total_tokens: 1 } };
  };
}
// 带种子的随机抽变体：stub-mix 让 k 次有方差（stub、stub-bad 确定，pass^k 在它们身上无信息）
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const strHash = s => { let x = 7; for (const ch of String(s)) x = (Math.imul(x, 31) + ch.codePointAt(0)) >>> 0; return x; };

const L = require('./limits');   // 问151-34
function toAnthropic(messages) {
  let system = '';
  const out = [];
  const push = (role, block) => {
    const last = out[out.length - 1];
    if (last && last.role === role) last.content.push(block); else out.push({ role, content: [block] });
  };
  messages.forEach(m => {
    if (m.role === 'system') { system += (system ? '\n' : '') + String(m.content || ''); return; }
    if (m.role === 'tool') { push('user', { type: 'tool_result', tool_use_id: m.tool_call_id, content: String(m.content || '') }); return; }
    if (m.role === 'assistant') {
      if (m.content) push('assistant', { type: 'text', text: String(m.content) });
      (m.tool_calls || []).forEach(c => { let input = {}; try { input = JSON.parse(c.function.arguments || '{}'); } catch (e) { input = {}; }
        push('assistant', { type: 'tool_use', id: c.id, name: c.function.name, input }); });
      return;
    }
    push('user', { type: 'text', text: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) });
  });
  return { system, messages: out };
}

function claude(modelId) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) throw new Error('没有环境变量 ANTHROPIC_API_KEY');
  return async p => {
    const { system, messages } = toAnthropic(L.clampMessages(p.messages).messages);   // 问151-34：直调也截到 40 条
    // 新一代模型不收 temperature（传了报 400），云函数给的 temperature 这里不转
    // 线上 hy3 不带思考；Haiku 5.5 默认先出思考块，会吃掉产品给的 600 输出 token 把 JSON 截断（10-10 trade 真跑 stop=max_tokens），评测里关掉
    const body = { model: modelId, max_tokens: L.outTokens(p.max_tokens), system, messages, thinking: { type: 'disabled' } };
    if (p.tools && p.tools.length) body.tools = p.tools.map(t => ({ name: t.function.name, description: t.function.description || '', input_schema: t.function.parameters || { type: 'object', properties: {} } }));
    let r, j;
    for (let i = 0; i < 3; i++) {
      r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) });
      j = await r.json().catch(() => ({}));
      // Sonnet/Opus 5.5 不收 disabled，报 400 要求改送 between_tools（不先思考，只在工具调用之间写短更新）；按报错换一次
      if (r.status === 400 && body.thinking && body.thinking.type === 'disabled' && /between_tools/.test(String((j.error && j.error.message) || ''))) { body.thinking = { type: 'between_tools' }; i--; continue; }
      if (r.status !== 429 && r.status < 500) break;
      await new Promise(s => setTimeout(s, 2000 * (i + 1)));
    }
    if (!r.ok) throw new Error('API ' + r.status + ' ' + ((j.error && j.error.message) || ''));
    const text = (j.content || []).filter(b => b.type === 'text').map(b => b.text).join('');
    const calls = (j.content || []).filter(b => b.type === 'tool_use').map(b => ({ id: b.id, type: 'function', function: { name: b.name, arguments: JSON.stringify(b.input || {}) } }));
    const msg = calls.length ? { role: 'assistant', content: text, tool_calls: calls } : { role: 'assistant', content: text };
    const u = j.usage || {};
    return { text, messages: p.messages.concat([msg]), usage: { total_tokens: (u.input_tokens || 0) + (u.output_tokens || 0), input: u.input_tokens || 0, output: u.output_tokens || 0 } };
  };
}
module.exports = { stub, claude, toAnthropic, render, variantStub, VARIANTS, rng, strHash };
