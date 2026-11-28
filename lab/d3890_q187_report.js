// d3890 · 2026-10-29 问187 AI 导出正式盈利分析报告（本地桩，不连云，不调模型）
//   1 boss 问「本月」→ exportBiz 另出 report（docx）；解压出 document.xml，xmllint 合法
//   2 章节齐全：抬头表、一～五、附表 1～3、附注；吨、万元 3 位，元 2 位，百分比 1 位；库存货值 FIFO 三处逐格相等
//   3 采购价＝指导价−103 写进附注；SPREAD＝103
//   4 导语与其后的表同页：每个表前一段带 keepNext，小表除末行外逐行 keepNext，行不拆页
//   5 附表 3 有单列「指导价偏差」，且与「单吨毛利」「原因」分列
//   6 sales／boss／admin 能导，keeper／guest 被拒；sales 报告无成本毛利列
//   7 exportBrief：boss 出报告、验签、keeper 拒、改签拒；exportTable 带 report；histExport 带研判有 report、纯聊天没有
//   8 全程没调模型
const fs = require('fs'), path = require('path'), cp = require('child_process');
const K = require('./d1900_common');
const { U, ok, S } = K;
const llm = require('../cloudfunctions/ai/llm.js');
const R = require('../cloudfunctions/ai/report187.js');
const TMP = '/private/tmp/claude-501/-Users-machao-Desktop--------/34d632a4-557b-4ed5-bb0c-f8606fa3b22a/scratchpad/r187/';
fs.mkdirSync(TMP, { recursive: true });
U.a = { _id: 'a', _openid: 'o-a', name: '运维甲', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' };
let modelN = 0;
llm._setModel(async () => { modelN++; return { text: '（模型）', usage: { total_tokens: 1 } }; });
const fileOf = f => K.store[String(f.fileID).replace('cloud://lab/', '')];
const docXml = (buf, tag) => {
  const p = TMP + 'd3890_' + tag + '.docx'; fs.writeFileSync(p, buf);
  const r = cp.spawnSync('unzip', ['-p', p, 'word/document.xml'], { maxBuffer: 1 << 26 });
  return { x: r.stdout.toString('utf8'), p, st: r.status };
};
const xmlOk = (x, tag) => { const p = TMP + 'd3890_' + tag + '.xml'; fs.writeFileSync(p, x); return cp.spawnSync('xmllint', ['--noout', p]).status === 0; };
const txt = x => x.replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
(async () => {
  K.setExport(); K.seed(); S.users.push(Object.assign({}, U.a));
  const ai = K.mkAi();
  const get = async (who, quick) => {
    K.as(who._openid);
    const q = await ai.main({ action: 'assistant', quick });
    const d = q.data || {};
    if (!d.bx) return { q };
    const ex = await ai.main({ action: 'exportBiz', bx: d.bx, bsig: d.bsig });
    return { q, d, ex };
  };
  const B = await get(U.b, 'month');
  const rep = B.ex && B.ex.ok && B.ex.data.report;
  ok('1a', !!rep && !!B.ex.data.file, 'boss 本月：exportBiz 同时回明细簿 file 与 report');
  const D = rep ? docXml(fileOf(rep), 'boss') : { x: '' };
  ok('1b', D.st === 0 && D.x.length > 5000 && xmlOk(D.x, 'boss'), 'docx 能解压、document.xml 经 xmllint 合法');
  const T = txt(D.x);
  ['报告期间', '对比期间', '统计口径', '数据截至', '一、总体情况', '二、盈利分析', '三、购销存情况', '四、主要问题与风险', '五、工作建议', '附表 1', '附表 2', '附表 3', '附注', '先进先出（FIFO）'].forEach(s => ok('2-' + s, T.indexOf(s) >= 0, '章节／抬头：' + s));
  ['（一）按客户毛利贡献', '（二）按规格毛利', '（三）按业务经理毛利', '（四）亏损与低毛利订单', '（五）价差分析', '（六）库存占压对盈利的影响'].forEach(s => ok('2-' + s, T.indexOf(s) >= 0, '二章小节：' + s));
  const cells = (T.match(/\|[^|]+(?=\|)/g) || []).map(s => s.slice(1));
  const nums = cells.filter(s => /^[+\-−]?[\d,]+\.\d+$/.test(s));
  ok('2-小数位', nums.length > 30 && nums.every(s => /\.\d{1,3}$/.test(s)), '数格小数位不超过 3 位（' + nums.length + ' 格）');
  ok('2-吨万元3位', cells.indexOf('0.240') >= 0 && cells.indexOf('4.730') >= 0 && cells.indexOf('15.000') >= 0, '吨、万元 3 位（毛利 0.240、库存货值 4.730、库存 15.000）');
  ok('2-元2位', cells.indexOf('400.17') >= 0 && cells.indexOf('1,467.00') >= 0, '元 2 位加千分位（单吨毛利 400.17、千分位数格 1,467.00）');
  ok('2-不说均价', T.indexOf('均价') < 0, '正文不出现「均价」二字（问448 用户原话「不要说均价」；问589：原咬 3,102.00 锚错——那是（五）价差表「平均采购价」格）' + (T.indexOf('均价') >= 0 ? '；实见：' + T.slice(Math.max(0, T.indexOf('均价') - 20), T.indexOf('均价') + 10) : ''));   // 问502：旧断言咬入库均价 3,102.00，问448 去在库均价后改咬现有的千分位数格并反向钉旧数格不再出
  ok('2-百分比1位', cells.indexOf('11.3') >= 0 && cells.indexOf('100.0') >= 0, '百分比 1 位');
  const fifoCnt = (T.match(/4\.730/g) || []).length;
  ok('2-FIFO', fifoCnt >= 3 && /库存货值（万元，FIFO）/.test(T), '库存货值 FIFO：4.730 在总表、正文、附表 2 逐处一致（' + fifoCnt + ' 处）');
  ok('3', R.SPREAD === 103 && /采购价＝指导价减 103 元（93 元到太原运费加 10 元让价）/.test(T), '采购价＝指导价−103 写进附注，SPREAD＝103');
  // 4 同页
  const parts = D.x.split('<w:tbl>');
  let tblN = 0, bad = [];
  for (let i = 1; i < parts.length; i++) {
    const before = parts[i - 1]; const lastP = before.slice(before.lastIndexOf('<w:p>'));
    const head = before.indexOf('<w:tblPr>') >= 0 ? '' : '';
    tblN++;
    const isHdrTbl = i === 1;
    const spacer = /<\/w:tbl><w:p><w:pPr><w:spacing[^>]*\/><\/w:pPr><\/w:p>$/.test(before);   // 两表之间的空段，不属导语
    if (!isHdrTbl && !spacer && !/<w:keepNext\/>/.test(lastP)) bad.push('表' + i + '前一段无 keepNext');
    const tbl = parts[i].slice(0, parts[i].indexOf('</w:tbl>'));
    const rows = tbl.split('<w:tr>').slice(1);
    if (rows.some(r => r.indexOf('<w:cantSplit/>') < 0)) bad.push('表' + i + ' 有行可拆页');
    if (rows.length <= 12) { const kn = rows.slice(0, -1).filter(r => r.indexOf('<w:keepNext/>') < 0); if (kn.length) bad.push('表' + i + ' 小表有行没跟下一行'); }
  }
  ok('4', tblN >= 8 && bad.length === 0, '导语与表同页：keepNext＋cantSplit（' + tblN + ' 张表）' + bad.join('；'));
  // 5
  const a3 = T.slice(T.indexOf('附表 3'));
  const h3 = ['单号', '客户', '品名规格', '数量（吨）', '售价（元/吨）', 'FIFO 成本（元/吨）', '单吨毛利（元/吨）', '指导价偏差（元/吨）', '毛利（万元）', '原因'];
  let pos = 0, inOrder = true; h3.forEach(h => { const i = a3.indexOf(h, pos); if (i < 0) inOrder = false; else pos = i; });
  ok('5', inOrder, '附表 3 表头含单列「指导价偏差」，与单吨毛利、原因分列且顺序对');
  // 6 岗位
  const SA = await get(U.s, 'mySales');
  ok('6a', !!(SA.ex && SA.ex.ok && SA.ex.data.report), 'sales 能导报告');
  const Ds = SA.ex && SA.ex.ok && SA.ex.data.report ? docXml(fileOf(SA.ex.data.report), 'sales') : { x: '' };
  ok('6b', Ds.x.length > 3000 && xmlOk(Ds.x, 'sales') && txt(Ds.x).indexOf('FIFO 成本（元/吨）') < 0 && txt(Ds.x).indexOf('毛利（万元）') < 0, 'sales 报告合法且不含成本、毛利列');
  const AD = await get(U.a, 'month');
  ok('6c', !!(AD.ex && AD.ex.ok && AD.ex.data.report), 'admin 能导报告');
  K.as(U.k._openid);
  const kx = await ai.main({ action: 'exportBiz', bx: B.d.bx, bsig: B.d.bsig });
  const kb = await ai.main({ action: 'exportBrief', bx: B.d.bx, bsig: B.d.bsig });
  ok('6d', !kx.ok && !kb.ok, 'keeper 导出与 exportBrief 均被拒');
  K.as(U.g._openid);
  const gx = await ai.main({ action: 'exportBrief', bx: B.d.bx, bsig: B.d.bsig });
  ok('6e', !gx.ok, 'guest 被拒');
  // 7
  K.as(U.b._openid);
  const eb = await ai.main({ action: 'exportBrief', bx: B.d.bx, bsig: B.d.bsig });
  ok('7a', eb.ok && eb.data.report && eb.data.report.fileID, 'boss exportBrief 出报告');
  const bad1 = await ai.main({ action: 'exportBrief', bx: B.d.bx, bsig: String(B.d.bsig).replace(/.$/, c => c === 'a' ? 'b' : 'a') });
  ok('7b', !bad1.ok, '改签名被拒');
  const bad2 = await ai.main({ action: 'exportBrief', bx: Object.assign({}, B.d.bx, { from: '2026-01-01' }), bsig: B.d.bsig });
  ok('7c', !bad2.ok, '改起始日被拒');
  const q = await ai.main({ action: 'assistant', quick: 'stock' });
  const qd = q.data || {};
  const et = await ai.main({ action: 'exportTable', table: qd.table, tsig: qd.tsig, title: qd.ttl });
  ok('7d', et.ok && et.data.file && et.data.report && /\.docx$/.test(String(et.data.report.name || et.data.report.fileName || et.data.report.fileID)), 'exportTable 同时回表格 file 与 report(docx)');
  const mQ0 = modelN;   // 此前只有快捷问题与导出
  const MONEY = '本月毛利偏低，建议上调下期报价并控制库存占压风险，毛利率 8.2%，研判如下：规格间差异明显，需要关注。';
  K.as(U.b._openid);
  await ai.main({ action: 'assistant', question: '本月经营怎么样', sid: 'sidQ187000001' });
  const s1 = S.ai_sessions.find(x => x.sid === 'sidQ187000001' && Array.isArray(x.turns));
  if (s1) { s1.turns[0].text = MONEY; s1.turns[0].cells = [{ k: '毛利（万元）', v: '0.240' }, { k: '毛利率（%）', v: '11.3' }]; }
  const mQ1 = modelN;   // 两次真提问可能调模型，导出不许
  const h1 = await ai.main({ action: 'histExport', sid: 'sidQ187000001' });
  ok('7e', !!s1 && h1.ok && h1.data.report && h1.data.text, 'histExport：有研判／数格的回答附 report，并保留原文本');
  const mH1 = modelN;
  await ai.main({ action: 'assistant', question: '你好', sid: 'sidQ187000002' });
  const s2 = S.ai_sessions.find(x => x.sid === 'sidQ187000002' && Array.isArray(x.turns));
  if (s2) { s2.turns[0].text = '你好，有什么可以帮你。'; s2.turns[0].cells = []; }
  const mQ2 = modelN;
  const h2 = await ai.main({ action: 'histExport', sid: 'sidQ187000002' });
  ok('7f', !!s2 && h2.ok && !h2.data.report && h2.data.text, 'histExport：纯聊天保持原样、没有 report');
  ok('8', mQ0 === 0 && mH1 === mQ1 && modelN === mQ2, '导出全程没调模型（导出前 ' + mQ0 + '、导出内 ' + (modelN - mQ2) + '）');
  K.done('d3890');
})().catch(e => { console.error(e); process.exit(2); });
