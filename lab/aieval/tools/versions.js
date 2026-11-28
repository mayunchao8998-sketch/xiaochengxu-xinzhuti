// -*- coding: utf-8 -*-
// 问088 L210：评测报告头写明守则、示范库、实际提示词、工具说明的哈希。线上只有这几份，评测跑的必须是同一份才算数。
//   guide.js、guide_shots.json 是线上文件（评测直接加载它们，不另存副本）；
//   「提示词」「工具说明」取自这次评测里模型真正收到的内容（收集每题的 sys 与 toolDescs，去重排序后合哈希）
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const AI = path.join(__dirname, '..', '..', '..', 'cloudfunctions', 'ai');
const sha = s => crypto.createHash('sha256').update(String(s), 'utf8').digest('hex').slice(0, 12);
const fileSha = f => { try { return sha(fs.readFileSync(path.join(AI, f))); } catch (e) { return '无文件'; } };
let SYS = new Set(), TOOLS = new Set();
function reset() { SYS = new Set(); TOOLS = new Set(); }
function note(run) {
  if (!run) return;
  if (run.sys) SYS.add(String(run.sys));
  Object.keys(run.toolDescs || {}).forEach(n => TOOLS.add(n + '\n' + run.toolDescs[n]));
}
function collect() {
  const sys = [...SYS].sort(), tools = [...TOOLS].sort();
  return { guide: fileSha('guide.js'), shots: fileSha('guide_shots.json'), prompts: sys.length ? sha(sys.join('\u0000')) : '无', promptCount: sys.length, tools: tools.length ? sha(tools.join('\u0000')) : '无', toolCount: tools.length };
}
const line = v => '线上文件哈希：守则 ' + v.guide + '，示范库 ' + v.shots + '；本次模型实际收到：提示词 ' + v.prompts + '（' + v.promptCount + ' 种），工具说明 ' + v.tools + '（' + v.toolCount + ' 条）';
module.exports = { sha, fileSha, reset, note, collect, line };
