// -*- coding: utf-8 -*-
// d4504 · 问197-8（多轮卷）：30 段对话，追问沿用上一问的工具；追问的追问仍沿用最初一问；中途换话题就跟新话题走。
// 判分：每一轮的展开集（toolsel.create，历史带前面各轮）必须含该轮期望工具；沿用轮另外必须「不靠追问本身的字」就拿到工具（追问句单独问时拿不到，带历史才拿到）。
// 反证：把追问沿用撤掉（isFollow 恒假），沿用轮必须变红。
const fs = require('fs'), path = require('path'), Module = require('module');
require('./load');
const asst = require('../cloudfunctions/ai/assistant.js');
const SEL = require('../cloudfunctions/ai/toolsel.js');
const D = JSON.parse(fs.readFileSync(path.join(__dirname, 'ai_bank', 'multiturn30.json'), 'utf8'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d4504】多轮卷');
ok(D.length === 30, '对话 ' + D.length + ' 段 = 30');
const run = SELM => {
  const red = []; let follows = 0, alone = 0;
  D.forEach(d => {
    const tools = asst.toolsFor(d.岗位), hist = [];
    d.轮次.forEach((t, i) => {
      const v = SELM.create(d.岗位, tools, t.问, hist.slice()).vis;
      const miss = t.期望.filter(x => !v.has(x));
      if (miss.length) red.push(d.id + ' 第' + (i + 1) + '轮「' + t.问 + '」缺 ' + miss.join(','));
      if (t.沿用) { follows++; const v0 = SELM.create(d.岗位, tools, t.问, []).vis; if (t.期望.every(x => !v0.has(x) || SEL.RESIDENT[d.岗位].indexOf(x) >= 0)) alone++; }
      hist.push({ role: 'user', content: t.问 }, { role: 'assistant', content: '（已答）' });
    });
  });
  return { red, follows, alone };
};
const r = run(SEL);
r.red.forEach(x => console.log('  ❌ ' + x));
ok(r.red.length === 0, '各轮展开集含期望工具：红 ' + r.red.length);
ok(r.follows >= 30, '沿用轮 ' + r.follows + ' 个，其中 ' + r.alone + ' 个单独问拿不到、带历史才拿到');
ok(r.alone >= r.follows - 3, '沿用确实来自历史，不是追问句自己带词');
{
  const f = path.join(__dirname, '..', 'cloudfunctions', 'ai', 'toolsel.js'); let src = fs.readFileSync(f, 'utf8');
  const a = 'const isFollow = '; ok(src.indexOf(a) >= 0, '反证锚点在');
  src = src.replace(a, 'const isFollowOrig = ').replace(/\n(module\.exports|const R = )/, '\nconst isFollow = () => false;\n$1');
  const mod = new Module(f, module); mod.filename = f; mod.paths = Module._nodeModulePaths(path.dirname(f));
  try { mod._compile(src, f); const n = run(mod.exports).red.length; ok(n > 0, '反证：撤掉追问沿用后红 ' + n + ' 轮'); } catch (e) { ok(false, '反证装载失败 ' + e.message); }
}
console.log(bad ? '\n❌ d4504 有 ' + bad + ' 项不过' : '\n✅ d4504 全部通过：30 段对话');
process.exit(bad ? 1 : 0);
