// -*- coding: utf-8 -*-
// 问1196-02（审核 11-21 裁定）：走势问句的「后市看法」改读当天行情分析（market_briefs，Claude 每天离线写好，问1064 例外），运行时不调混元。
// 取法：当天稿正文里点名该规格或品种、且带后市口气的整句；没有就取总述（conclusion）第一句；当天没稿或读不到 → 返回 ''，调用方只给程序走势结论。
// 句子原样取、不改写、不新编数；行情稿全员可见、不按账隔离（走势结论仍按所选账，由调用方的取数工具把关）。
'use strict';
const SPECS = require('./specs.js').SPECS || [];
const CUE = /后市|预计|预期|预判|可能|或将|偏强|偏弱|震荡|看涨|看跌|上行|下行|企稳|承压|回落|反弹|盯/;
function sentences(s) { return String(s == null ? '' : s).replace(/^#+[ \t]*.*$/gm, '').replace(/\s*\n+\s*/g, '\n').split(/(?<=[。！？；])|\n/).map(x => x.trim()).filter(x => x.length >= 6); }
function tokens(spec) { const t = [String(spec || '')]; const s = SPECS.find(x => x.name === spec); if (s && s.cat) t.push(s.cat); const m = /^([^Φφ\d]+)/.exec(String(spec || '')); if (m && m[1]) t.push(m[1].trim()); return t.filter(Boolean); }
// doc：当天稿（{day, body, conclusion:{text}}）；today：北京日期。返回 { text, from } 或 null。
function pick(doc, spec, today) {
  if (!doc || typeof doc !== 'object' || doc.day !== today) return null;
  const tk = tokens(spec), body = sentences(doc.body);
  const hit = body.filter(x => tk.some(t => x.indexOf(t) >= 0));
  const s1 = hit.find(x => CUE.test(x)) || null;
  if (s1) return { text: s1, from: 'body' };
  const c = doc.conclusion && doc.conclusion.text ? sentences(doc.conclusion.text)[0] : '';
  if (c) return { text: c, from: 'conclusion' };
  return null;
}
// 读当天稿；任何失败都当没稿
async function read(db, today) { try { const r = await db.collection('market_briefs').doc(today).get(); return (r && r.data) || null; } catch (e) { return null; } }
module.exports = { pick, read, sentences, tokens };
