// d1639 · E13c 条4（aiask「建议」入口）：入口行＝页面已有的 <ai-entry>（山晋智能体建议＋「N 待决定」胶囊），只在服务端认出岗位时出；本页渲染器取不到服务端件数，所以这里锁接线：有岗位就挂入口、没有就不挂；入口自己的出／不出由 d528／d1083 管。
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const d = JSON.parse(fs.readFileSync(path.join(__dirname, 'render_out/ai_t/_data/p23n_aiask_welcome.json'), 'utf8'));
const h1 = pageHtml(d.page, Object.assign({}, d.data, { role: 'boss' })), h0 = pageHtml(d.page, Object.assign({}, d.data, { role: '' }));
ok(/class="sgent"[^>]*>\s*<div data-host="[^"]*ai_entry"/.test(h1.replace(/\n/g, '')), '有岗位：欢迎态挂 <ai-entry>（山晋智能体建议入口）');
ok(!/class="sgent"/.test(h0), '无岗位：不挂入口');
const w = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.wxml'), 'utf8');
ok(/<ai-entry for="\{\{role\}\}"/.test(w), 'wxml：入口按页面岗位传入');
const cw = fs.readFileSync(path.join(__dirname, '../miniprogram/components/ai-entry/index.wxml'), 'utf8');
ok(/山晋(<\/text>)?\s*智能体建议/.test(cw) && /\{\{cap\}\}/.test(cw), '入口件：名称＋件数胶囊（cap＝「N 待决定」由服务端 counts 给）');
console.log(bad ? '❌ d1639 失败 ' + bad + ' 项' : '✅ d1639 全部通过'); process.exit(bad ? 1 : 0);
