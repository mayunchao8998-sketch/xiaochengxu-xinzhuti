// 2026-10-15 C01 改：AI 回答平铺在页面上、不再装进气泡（设计 C01，用户通过）；本演练随之改钉「答案在 .acard.plain 里、不套卡」，仍不许有头像。
// d1636 · E13c 条5（aiask 对话态）：AI 气泡前没有头像（定稿「AI 气泡＝无色玻璃」，23-aiask 对话帧）；用户气泡 .me、顶部快捷胶囊、「新对话」、复制／重答／有用 仍在
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const d = JSON.parse(fs.readFileSync(path.join(__dirname, 'render_out/ai_t/_data/p23n_aiask_chat.json'), 'utf8'));
const aiText = require('../miniprogram/pages/aiask/aiText.js');
const msgs = d.data.msgs.map(m => (m.who === 'ai' ? Object.assign({}, m, { blocks: aiText.parse(m.text).blocks }) : m));   // 页面 push 时才解析排版，夹具里补上
d.data = Object.assign({}, d.data, { msgs });
const data = Object.assign({}, d.data, { rigId: 'a1', actsId: 'a1' });   // 最新一条 AI 消息：旧版会在这里画会动的小人
const h = pageHtml(d.page, data);
ok(/class="me"/.test(h) && />今日库存</.test(h), '用户句在 .me 气泡');
ok(/今日库存如下/.test(h) && /class="acard plain/.test(h), 'AI 答平铺在页面上（.acard.plain，不套气泡）');
ok(!/class="av"|class="avrig"|ai-mascot|data-wx="ai-rig"/.test(h.slice(h.indexOf('class="msgs"'))), 'AI 气泡前没有头像／小人（旧：静图 .av 或 ai-rig）');
const h2 = pageHtml(d.page, Object.assign({}, d.data, { rigId: '' }));
ok(!/ai-mascot|class="av"/.test(h2), '更早的 AI 消息也没有静图');
ok(/class="gi np"/.test(h) && /aria-label="新对话"/.test(fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.wxml'), 'utf8')) && !/class="qp/.test(h), '「新对话」在、顶部图标快捷胶囊没有（问207 删图标快捷钮，口径更新：由「在」改钉「无」，更严）');
console.log(bad ? '❌ d1636 失败 ' + bad + ' 项' : '✅ d1636 全部通过'); process.exit(bad ? 1 : 0);
