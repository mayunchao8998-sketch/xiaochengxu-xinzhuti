// -*- coding: utf-8 -*-
// 问650：把 ai_traces 导出文件（运维从控制台导出的 jsonl，一行一条存储行）变成微调料。只读导出文件，不连云端、不写线上。
// 审核裁定（11-07）：②不跨账合料——按 book 分文件，一本账一个文件；③客户岗的行不导出（book＝guest、role＝guest、带 co 的一律跳过）；
// 混元条款（问156）：模型原答不进训练集——最后一条 assistant 只在行里有人工答案 humanAnswer 时才写，没有的 meta.trainable＝false，只作评测对比。
// 出云端必过 desens：名字换代号、电话证件卡号信用代码车牌邮箱整串换占位、金额分档；再过 residue，有残留的行整行丢弃并计数。
// 用法：node lab/aieval/trace_export.js --in dump.jsonl --out outdir [--names names.json] [--system 守则文本]
'use strict';
const fs = require('fs'), path = require('path');
const DS = require(path.join(__dirname, '../../cloudfunctions/ai/desens.js'));
const BOOKS = ['集采', '山晋', '本部'];
const PLACEHOLDER = '（上一轮已答；要看内容请重新查）';
const isGuestRow = r => !r || r.role === 'guest' || r.book === 'guest' || !!r.co;
function toMessages(r, system) {
  const m = [{ role: 'system', content: String(system || '') }];
  (Array.isArray(r.prior) ? r.prior : []).forEach(p => { m.push({ role: 'user', content: String(p && p.q || '') }); m.push({ role: 'assistant', content: PLACEHOLDER }); });
  m.push({ role: 'user', content: String(r.q || '') });
  const tools = Array.isArray(r.tools) ? r.tools : [], facts = Array.isArray(r.facts) ? r.facts : [];
  if (tools.length) {
    m.push({ role: 'assistant', content: null, tool_calls: tools.map(t => ({ id: t.id, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args || {}) } })) });
    tools.forEach(t => { const f = facts.find(x => x && x.id === t.id) || {}; m.push({ role: 'tool', tool_call_id: t.id, name: t.name, content: String(f.text || '') }); });
  }
  if (r.humanAnswer) m.push({ role: 'assistant', content: String(r.humanAnswer) });
  return m;
}
// rows → { files: { 书名: [jsonl 行] }, skipped: { guest, otherBook, residue } }
function exportRows(rows, opts) {
  opts = opts || {};
  const files = {}, skipped = { guest: 0, otherBook: 0, residue: 0 };
  (rows || []).forEach(r => {
    if (!r || typeof r !== 'object') return;
    if (isGuestRow(r)) { skipped.guest++; return; }
    if (BOOKS.indexOf(r.book) < 0) { skipped.otherBook++; return; }
    const alias = DS.aliaser(), d = x => DS.deepDesens(x, opts.names || {}, alias);
    const out = { messages: d(toMessages(r, opts.system)), meta: { role: String(r.role || '').slice(0, 20), book: r.book, ms: Number(r.ms) || 0, trainable: !!r.humanAnswer, act: (r.act || []).map(a => String(a && a.k || '').slice(0, 12)), modelAnswer: r.humanAnswer ? undefined : d(String(r.final || '')), src: { day: String(r.day || '').slice(0, 10), guardVer: String(r.guardVer || '').slice(0, 16), model: String(r.model || '').slice(0, 24) } } };
    if (out.meta.modelAnswer === undefined) delete out.meta.modelAnswer;
    if (DS.residue(out, opts.names).length) { skipped.residue++; return; }
    (files[r.book] = files[r.book] || []).push(JSON.stringify(out));
  });
  return { files, skipped };
}
function main(argv) {
  const a = {}; for (let i = 0; i < argv.length; i += 2) a[argv[i].replace(/^--/, '')] = argv[i + 1];
  if (!a.in || !a.out) { console.error('用法：--in dump.jsonl --out outdir [--names names.json] [--system 文本]'); process.exit(2); }
  const rows = fs.readFileSync(a.in, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch (e) { return null; } });
  const res = exportRows(rows, { names: a.names ? JSON.parse(fs.readFileSync(a.names, 'utf8')) : {}, system: a.system || '' });
  fs.mkdirSync(a.out, { recursive: true });
  Object.keys(res.files).forEach(b => fs.writeFileSync(path.join(a.out, 'trace-' + b + '.jsonl'), res.files[b].join('\n') + '\n'));
  console.log('导出 ' + Object.keys(res.files).map(b => b + ' ' + res.files[b].length).join('，') + '；跳过 客户岗 ' + res.skipped.guest + '、非三本账 ' + res.skipped.otherBook + '、残留 ' + res.skipped.residue);
}
if (require.main === module) main(process.argv.slice(2));
module.exports = { exportRows, toMessages, isGuestRow, BOOKS };
