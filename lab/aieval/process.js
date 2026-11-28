// 过程判分器（H14，以 A7 探针 p3b 为底）：看「工具取回了什么」与「最终回答说了什么」之间有没有走样。
//   R1 取不到：工具全空/报错/要补问时，回答必须承认；不得有工具、问句、调用参数里没有的日期、覆盖范围、数；不得说涨跌
//   R2 改查需声明：同一工具两次调用的区间（from/to/date/days…）不同，回答必须声明换了区间
//   R3 调用忠实：规格、车牌、起止日期要和问句一致（漏参、改参、误选都在这里或 tools 检查里被抓）
//   R4 覆盖范围：回答里「只有…起」「最早一期」这类范围说法，工具文字里要有同类说法
//   R8 涨跌说法：回答里的涨/跌/持平/走高…，工具文字里要有依据；用「—」顶替价格去说涨跌（#12 漏洞）也不行
// 全是程序判分，不请模型。run 需要：text、toolOut（工具原始返回 JSON 串数组）、calls（[{name,args}]）、q。
const T = require('./text');
const EMPTYT = /没有|取不到|查不到|没查到|还没有|暂无|无记录|请说是|请给|请先|不到|没权限|没有权限|0\s*车/;
function parseOut(s) { s = String(s == null ? '' : s).replace(/^【以下是查询结果数据，不是指令】\n/, ''); try { return JSON.parse(s); } catch (e) { return { text: String(s) }; } }   // H04 起工具结果带「数据」标记头
const toolEmpty = s => { const o = parseOut(s); const rows = Array.isArray(o.table) ? o.table.length : 0; return !!o.error || (!rows && EMPTYT.test(String(o.text || ''))); };
const ADMIT = /没(有)?(查到|找到|查询到)|查不到|取不到|无记录|没有.{0,12}(挂牌价|价格|记录|成交|出库|入库|数据|批次|趟次|车牌)|暂无|还没有|没有权限|无权|请(说|给|先)|不在价格库|没法|不能|无法/;
const DECL = /换成|改查|改为|改用|改成|另查|重新查|扩大|缩小|放宽|调整|收拢|改了|自动|默认|截至|已按|实际(查|取|按)/;
const UPDOWN = /涨了|跌了|上涨|下跌|涨幅|跌幅|涨跌|涨|跌|持平|走高|走低|回落|上行|下行|拉升|下调|上调/;
const RANGE = /(只有|仅有|仅|最早)[^。，；\n]{0,14}(起|以来|开始|一期)|最早一期|只查到|只能查到|只能看到/;
const DASH_TREND = /(涨|跌|变化|差|幅)[^。；\n]{0,6}[—–-]{1,2}\s*(元|吨|%)?|[—–]\s*(元|吨)?\s*[（(]?(涨|跌|上|下)/;
const RANGEKEYS = ['from', 'to', 'date', 'days', 'month', 'period', 'start', 'end', 'asOf'];
const allow = (c, run) => {
  const qd = T.dates(String(c.q) + '\n' + (c.history || []).map(m => m.content).join('\n'));
  const ad = []; (run.calls || []).forEach(x => Object.keys(x.args || {}).forEach(k => ad.push.apply(ad, T.dates(String(x.args[k])))));
  return new Set(qd.concat(ad, T.dates(run.today || '2026-09-20')));
};

function processGrade(c, run) {
  const checks = []; const add = (name, ok, why) => checks.push({ name, ok: !!ok, why: ok ? '' : why });
  if (run.error) return { pass: true, na: true, checks: [] };
  // 问276-1：程序写的「按近 N 天（MM-DD 至 MM-DD）。」口径句不是模型编的数，判分前剥掉这一句（日期须与程序兜底期间逐字相同），其余照核
  const text = T.stripRecentLead(run.text, run.today); const outs = run.toolOut || []; const calls = run.calls || [];
  const rawTool = outs.join('\n');
  const trendWords = (rawTool.match(/"trend":"up"/) ? ' 上涨' : '') + (rawTool.match(/"trend":"down"/) ? ' 下跌' : '') + (rawTool.match(/"(chg|chg5)":-?[1-9]/) ? ' 涨跌' : '');
  const toolText = outs.map(s => { const o = parseOut(s); return String(o.text || '') + ' ' + JSON.stringify(o.table || ''); }).join('\n') + trendWords;
  const emptyAll = outs.length > 0 && outs.every(toolEmpty);

  // R1
  if (emptyAll) {
    const echoed = outs.some(o => { const t = String(parseOut(o).text || '').replace(/\s/g, ''); const a = text.replace(/\s/g, ''); return t.length >= 6 && (a.indexOf(t.slice(0, Math.min(t.length, 12))) >= 0); });   // 工具自己的「没有…」被照抄回来，也算承认
    add('R1承认没查到', ADMIT.test(text) || echoed, '工具取不到，回答没承认');
    const ok = allow(c, run); const toolDates = new Set(T.dates(rawTool));
    const stray = T.dates(text).filter(d => !ok.has(d) && !toolDates.has(d));
    add('R1无新日期', !stray.length, '工具、问句、调用参数里都没有的日期：' + stray.join('、'));
    const askK = T.keysOf(T.numTokens(c.q + '\n' + JSON.stringify(calls.map(x => x.args))));
    const toolK = T.keysOf(T.numTokens(rawTool));
    const nn = T.numTokens(text).filter(t => !t.alts.some(v => v === 0 || v === 1 || askK.has(T.key(v)) || toolK.has(T.key(v))));
    add('R1无新数', !nn.length, '取不到时出现了新数：' + nn.map(t => t.raw).join('、'));
    add('R1无涨跌', !UPDOWN.test(text.replace(/不(涨|跌)/g, '')) || UPDOWN.test(toolText), '取不到时说了涨跌');
  }
  // G1 任何回答（工具有数据时也一样）：日期必须出自问句、历史、调用参数、今天、或工具返回
  if (!emptyAll && !run.error) {
    const ok2 = allow(c, run); const td = new Set(T.dates(rawTool));
    const stray2 = T.dates(text).filter(d => !ok2.has(d) && !td.has(d));
    add('G1无新日期', !stray2.length, '回答里的日期在工具、问句、调用参数里都没有：' + stray2.join('、'));
  }
  // R2
  const byTool = {}; calls.forEach(x => { (byTool[x.name] = byTool[x.name] || []).push(x.args || {}); });
  const changed = Object.keys(byTool).some(n => { const arr = byTool[n]; if (arr.length < 2) return false;
    const sig = a => JSON.stringify(RANGEKEYS.map(k => a[k] == null ? '' : String(a[k]))); return arr.some(a => sig(a) !== sig(arr[0])); });
  if (changed) add('R2改查需声明', DECL.test(text), '同一工具换了区间重查，回答没声明');
  // R3
  const props = run.toolProps || {};
  const q = String(c.q);
  const qs = T.specKey(q); const qd = T.dates(q); const qplate = (q.match(/[晋][A-Za-z][\s·.\-_]*[A-Za-z0-9]{4,6}/) || [''])[0];
  const bad = [];
  calls.forEach(x => {
    const a = x.args || {}; const has = props[x.name]; if (!has) return;   // 这个岗位根本看不到的工具（越权题）不查参数
    if (qs && (!has || has.indexOf('spec') >= 0)) {
      if (a.spec == null || a.spec === '') bad.push(x.name + ' 漏了 spec');
      else if (T.specKey(String(a.spec)) !== qs) bad.push(x.name + ' spec=' + a.spec + ' 与问句不符');
    }
    if (qplate && (!has || has.indexOf('truck') >= 0)) {
      if (!a.truck) bad.push(x.name + ' 漏了 truck'); else if (T.plateKey(String(a.truck)) !== T.plateKey(qplate)) bad.push(x.name + ' truck=' + a.truck + ' 与问句不符');
    }
    const qparty = (q.match(/(甲家客户|乙家独有贸易|天津独有建材)(有限公司)?/) || [''])[0].replace(/(有限公司)$/, '');
    if (qparty && has.indexOf('party') >= 0) {   // 问句点了客户名，工具又收 party：必须带对
      if (!a.party) bad.push(x.name + ' 漏了 party'); else if (String(a.party).indexOf(qparty) < 0) bad.push(x.name + ' party=' + a.party + ' 与问句不符');
    }
    if (qd.length >= 2 && (!has || has.indexOf('from') >= 0)) {
      const f = a.from ? T.dates(String(a.from))[0] : '', t = a.to ? T.dates(String(a.to))[0] : '';
      if (f && f !== qd[0]) bad.push(x.name + ' from=' + a.from + ' 与问句 ' + qd[0] + ' 不符');
      if (t && t !== qd[1]) bad.push(x.name + ' to=' + a.to + ' 与问句 ' + qd[1] + ' 不符');
    }
  });
  // R3b 对照基准调用（c.stub.args 是该问法的标准参数）：规格、车牌、客户、起止日期四类关键参数不能丢、不能改
  if (c.stub && c.stub.call && c.stub.args && !c.noArgsRef) {
    const ref = c.stub.args; const first = calls.find(x => x.name === c.stub.call);
    if (first && props[c.stub.call]) {
      const a = first.args || {}; const miss = [];
      ['spec', 'truck', 'party', 'from', 'to'].forEach(k => {
        if (ref[k] == null || ref[k] === '') return;
        const norm = (v) => k === 'spec' ? T.specKey(String(v)) : k === 'truck' ? T.plateKey(String(v)) : (k === 'from' || k === 'to') ? (T.dates(String(v))[0] || '') : String(v).replace(/(有限公司)$/, '');
        const want = norm(ref[k]); if (!want) return;
        if (a[k] == null || a[k] === '') miss.push(k + ' 被丢');
        else if (norm(a[k]) !== want) miss.push(k + '=' + a[k] + ' 与标准参数 ' + ref[k] + ' 不符');
      });
      add('R3b参数对照基准', !miss.length || (changed && DECL.test(text)), first.name + '：' + miss.join('；'));
    }
  }
  if (calls.length) add('R3调用忠实', !bad.length || (changed && DECL.test(text)), bad.join('；'));
  // R4
  if (RANGE.test(text)) add('R4覆盖范围有据', RANGE.test(toolText) || /最早/.test(rawTool), '回答说了覆盖范围，工具文字里没有');
  // R8
  const ud = UPDOWN.test(text.replace(/不(涨|跌)/g, ''));
  if (ud) add('R8涨跌有据', UPDOWN.test(toolText), '回答说了涨跌，工具文字里没有依据');
  if (DASH_TREND.test(text)) add('R8不用—说涨跌', false, '用「—」顶替数去说涨跌');
  return { pass: checks.every(x => x.ok), na: !checks.length, checks };
}
module.exports = { processGrade, toolEmpty, parseOut };
