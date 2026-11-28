// d2187 N15 问 AI 页：每段对话一个 sid（无痕不带、新对话／换无痕／换身份重取）、点开历史会话回填（沿用同一个 sid 续问）、时钟键入口
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
const { loadPage } = require('./_n15_fake.js');
let bad = 0, n = 0;
const ok = (name, c) => { n++; if (!c) { console.log('✗ ' + name); bad++; } };
const F = 'miniprogram/pages/aiask/index.js';
const turns = [{ q: '三级螺纹 25 还剩几吨', text: '三级螺纹 25 在库 86.400 吨\n\n在库 86.400 吨\n\n## 按批次\n0905 批 40.200 吨', steps: [{ tool: 'getStock', denied: false, n: 3 }], fups: [{ t: '三级螺纹 18 呢', q: '三级螺纹 18 还剩几吨' }, { t: '去提计划', go: 'plan' }], readAt: '09:40', qs: 'QS1', hs: 'HS1' }];
(async () => {
  const mk = (extra) => loadPage(F, Object.assign({ ask: (a, d) => (a === 'histGet' ? { ok: true, data: { sid: d.sid, title: '三级螺纹 25 还剩几吨', turns } } : { ok: false }) }, extra || {}));
  // 回填
  const { pg, calls } = mk();
  pg._idk = 'k1';
  pg.openHist('sidOld00001');
  await new Promise(r => setTimeout(r, 20));
  const m = pg.data.msgs || [];
  ok('回填：一问一答两条', m.length === 2 && m[0].who === 'me' && m[1].who === 'ai');
  ok('回填：问句带续问签名', m[0].text === '三级螺纹 25 还剩几吨' && m[0].qsig === 'QS1' && m[1].hsig === 'HS1');
  ok('回填：答案按「不包卡」排法（nl）＋结论／分块', m[1].nl === true && m[1].z && m[1].z.c.length === 1 && m[1].z.s.length >= 1);
  ok('回填：出处各来源行数、追问胶囊、数据截至', m[1].usedL.join() === '库存' && m[1].usedR[0].c === 3 && m[1].pk && m[1].pk.opts.length === 2 && m[1].pk.opts[0].t === "三级螺纹 18 呢" && m[1].readAt === '09:40');
  ok('回填：历史消息不重新打字、操作行直接在', m[1].done === true && m[1].foot === true);
  ok('回填：顶栏标题换成这条会话的标题', calls.title.join() === '三级螺纹 25 还剩几吨');
  ok('回填：沿用同一个 sid', pg._sid === 'sidOld00001');
  ok('回填后续问带同一个 sid、问句', (() => { pg.setData({ thinking: false }); const h = pg.history(); return h.length === 2 && h[0].sig === 'QS1' && h[1].sig === 'HS1'; })());
  // 取不到
  const e1 = mk({ ask: () => ({ ok: false }) }); e1.pg._idk = 'k1'; e1.pg.openHist('sidGone0001'); await new Promise(r => setTimeout(r, 20));
  ok('取不到：提示一句，不回填', e1.calls.toast.length === 1 && !(e1.pg.data.msgs || []).length);
  // sid 随提问
  const s1 = mk({ ask: () => new Promise(() => {}) }); s1.pg._idk = 'k1';
  s1.pg.run({ question: '问一句' }, '问一句');
  const q1 = s1.calls.ask.filter(c => c[0] === 'assistant')[0];
  ok('提问带 sid', q1 && /^s[a-z0-9]{8,}$/.test(q1[1].sid) && s1.pg._sid === q1[1].sid);
  s1.pg.data.thinking = false; s1.pg.run({ question: '再问' }, '再问');
  ok('同一段对话 sid 不变', s1.calls.ask.filter(c => c[0] === 'assistant')[1][1].sid === q1[1].sid);
  const sid0 = s1.pg._sid; s1.pg.data.thinking = false; s1.pg.data.typing = false; s1.pg.newChat();
  ok('新对话清掉 sid，下一问是新 sid', s1.pg._sid === '' && (s1.pg.run({ question: '新的' }, '新的'), s1.calls.ask.filter(c => c[0] === 'assistant')[2][1].sid !== sid0));
  const s2 = mk({ ask: () => new Promise(() => {}) }); s2.pg._idk = 'k1'; s2.pg.data.incog = true;
  s2.pg.run({ question: '无痕问' }, '无痕问');
  const q2 = s2.calls.ask.filter(c => c[0] === 'assistant')[0][1];
  ok('无痕提问不带 sid、带 incognito', q2.incognito === true && !('sid' in q2) && !s2.pg._sid);
  const s3 = mk(); s3.pg._sid = 'sidX'; s3.pg.data.thinking = false; s3.pg.data.typing = false; s3.pg.toggleIncog();
  ok('切无痕：sid 作废（有痕与无痕不混在一段）', s3.pg._sid === '');
  const s4 = mk(); s4.pg._idk = 'k0'; s4.pg._sid = 'sidX'; s4.pg.idGuard();
  ok('换身份：sid 作废', s4.pg._sid === '');
  // 入口
  const s5 = mk(); s5.pg.goHist();
  ok('时钟键去列表页', s5.calls.go.length === 1 && s5.calls.go[0][1] === '/pages/aiask/hist/index');
  const s6 = mk(); s6.pg.data.thinking = true; s6.pg.goHist();
  ok('回答中不跳走', s6.calls.go.length === 0);
  const wx = rd('miniprogram/pages/aiask/index.wxml');
  // 问173／问438 定稿：顶部只留历史＋新对话，无痕开关进「＋」半屏（plusPick k='incog'→toggleIncog）；反证：wxml 顶部再放 toggleIncog 或 plusPick 不接 incog 即红
  ok('时钟键在顶部一排、新对话旁（无痕已进＋半屏）；输入栏 inbar 只在底部 .foot 一处（欢迎态与对话态共用）', /<view class="hdb" bindtap="goHist"[\s\S]{0,300}?<view class="hdb" bindtap="newChat"/.test(wx) && !/bindtap="toggleIncog"/.test(wx) && /k === 'incog'\) \{ this\.toggleIncog\(\)/.test(rd(F)) && !/class="ghost/.test(wx) && (wx.match(/<template is="inbar"/g) || []).length === 1
    && /<view class="foot"[^>]*? wx:if="\{\{!msgs\.length \|\|[^"]*"[^>]*>\s*<template is="inbar"/.test(wx) && !/is="inbar"/.test((wx.match(/<view class="welcome"[\s\S]*?<view class="sgent"/) || [''])[0]));
  // 2026-10-18 问085-z（b71f0fed，d2623 1a）：欢迎态输入栏归底，inbar 只在 .foot 一处（欢迎态 !msgs.length 也渲染），原「共两处」断言过时，改核「仅一处、在 .foot、欢迎块里没有」
  // 闻喜库
  const w = mk({ role: 'wenxi' }); w.pg.onLoad({ sid: 'sidOld00001' });
  ok('闻喜库带 sid 进来也不取', !w.calls.ask.some(c => c[0] === 'histGet'));
  // 反证
  const src = rd(F);
  const mut = (a, b) => { const t = src.replace(a, b); if (t === src) throw new Error('找不到：' + a); return t; };
  const runMut = async (t, probe) => { const L = loadPage.bind(null); const fsr = fs.readFileSync; fs.readFileSync = function (p) { return String(p).endsWith(F) ? t : fsr.apply(this, arguments); }; try { return await probe(); } finally { fs.readFileSync = fsr; } };
  ok('反证：无痕也带 sid → 检查失败', await runMut(mut("else if (req.question) { if (!this._sid)", "if (req.question) { if (!this._sid)"), async () => { const t = mk({ ask: () => new Promise(() => {}) }); t.pg._idk = 'k1'; t.pg.data.incog = true; t.pg.run({ question: 'x' }, 'x'); return 'sid' in t.calls.ask.filter(c => c[0] === 'assistant')[0][1]; }));
  ok('反证：新对话不清 sid → 检查失败', await runMut(mut("if (!this.data.thinking && !this.data.typing) this._sid = ''; ", ""), async () => { const t = mk(); t.pg._sid = 'sidX'; t.pg.newChat(); return t.pg._sid === 'sidX'; }));
  ok('反证：换身份不清 sid → 检查失败', await runMut(mut("    this._sid = '';   // N15：换了身份不能接着存进上一个人的会话\n", ""), async () => { const t = mk(); t.pg._idk = 'k0'; t.pg._sid = 'sidX'; t.pg.idGuard(); return t.pg._sid === 'sidX'; }));
  console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
  process.exit(bad ? 1 : 0);
})();
