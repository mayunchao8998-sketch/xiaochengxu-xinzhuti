// -*- coding: utf-8 -*-
// d5919 · 问571：出图自检——渲染页里可点元素／文字框两两相交、出现 undefined、文字被盖，一律报错不出图。
// 场景：问AI 页（校对失败气泡），顶栏高度按真机三档（iPhone 刘海 / 小屏 / 安卓）代入应零相交；
// 反证：导航高度归零（修前出图的毛病：返回箭头压住历史钟表）必须红；注入「undefined」文字必须红；去掉 data-tap 标记（自检失明）必须红；shot 遇到红不得留下图。
// 末行「共 N 项，通过 M，失败 K」。
const path = require('path'), fs = require('fs'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.chdir(path.join(__dirname, '..'));
const { pageHtml } = require('./e5b_expand');
const RS = require('./render_safe');
const aiText = require('../miniprogram/pages/aiask/aiText.js');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const msgs = [{ id: 'u1', who: 'me', text: '问' }, { id: 'f1', who: 'ai', kind: 'fail', text: 'x', blocks: aiText.parse('这条回答没有通过校对，我先不报。').blocks, canRetry: true, done: true, foot: true, eid: 'E-1' }];
// 真机顶栏（页内 _calcNav 公式：nav = 胶囊高 + (胶囊顶 − 状态栏)×2 + 状态栏；渲染画布 750＝设备 375×2）
const nav = (sb, mt, mh, w) => { const n = mh + (mt - sb) * 2 + sb; return { sbH: sb * 2, navH: n * 2, capR: Math.max(16, Math.round(w - (w - 87) + 8)) * 2 }; };
const DEV = { 'iPhone 刘海': nav(47, 51, 32, 375), '小屏 iPhone SE': nav(20, 26, 32, 375), '安卓': nav(24, 32, 32, 360) };
const html = (extra) => pageHtml('pages/aiask/index', Object.assign({ lite: false, narrow: true, on: true, ready: true, quicks: [], welcome: [], chips: [], incog: false, actsId: '', msgs }, extra || {}), false, { tpl: true, tplSh: true, tplObj: true })
  .replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"');
(async () => {
  const b = await RS.open();
  try {
    for (const k of Object.keys(DEV)) { const c = await RS.check(b, html(DEV[k]), 750); ok(RS.problems(c).length === 0, k + '：顶栏真值下零相交、零 undefined（' + JSON.stringify(RS.problems(c)).slice(0, 80) + '）'); }
    const bad = await RS.check(b, html({ navH: 0, sbH: 0 }), 750);
    ok(bad.ovlN > 0 && /nbk/.test(bad.ovl.join()), '反证：顶栏高度归零 → 返回键与历史钟表相交，自检红（' + bad.ovl.join('；').slice(0, 60) + '）');
    const und = await RS.check(b, html(DEV['iPhone 刘海']).replace('这条回答没有通过校对', 'undefined这条回答没有通过校对'), 750);
    ok(RS.problems(und).some(s => /undefined/.test(s)), '反证：文字里带 undefined → 自检红');
    // 审核退回：模板占位（示例名称／示例文字）、「已查 项」缺数字也不许出图
    const lenient = pageHtml('pages/aiask/index', Object.assign({ lite: false, narrow: true, on: true, ready: true, quicks: [], welcome: [], chips: [], incog: false, actsId: '', msgs }, DEV['iPhone 刘海']), true).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"');
    const ph1 = await RS.check(b, lenient, 750);
    ok(ph1.phN > 0 && RS.problems(ph1).some(s => /占位/.test(s)), '反证：宽松展开（缺字段画「示例文字」块）→ 占位自检红（' + (ph1.ph || []).join('；').slice(0, 50) + '）');
    const ph2 = await RS.check(b, html(DEV['iPhone 刘海']).replace('这条回答没有通过校对', '已查 项这条回答没有通过校对'), 750);
    ok(ph2.phN > 0, '反证：「已查 项」缺数字 → 占位自检红');
    const ph3 = await RS.check(b, html(DEV['iPhone 刘海']).replace('这条回答没有通过校对', '{{item.x}}这条回答没有通过校对'), 750);
    ok(ph3.phN > 0, '反证：残留花括号插值 → 占位自检红');
    const hh = html(DEV['iPhone 刘海']);
    ok(/class="[^"]*\bnbk\b[^"]*"[^>]*data-tap="1"/.test(hh) && /class="[^"]*\bhdb\b[^"]*"[^>]*data-tap="1"/.test(hh), '前提：返回键、历史钟表都带可点标记（去掉标记自检就看不见，故钉住）');
    const png = path.join(os.tmpdir(), 'd5919-' + process.pid + '.png');
    let thrown = false; try { await RS.shot(b, html({ navH: 0, sbH: 0 }), { w: 750, png, tag: 'bad' }); } catch (e) { thrown = /自检不过/.test(e.message); }
    ok(thrown && !fs.existsSync(png), '出图：自检红 → 抛错且没有图落盘');
    const good = await RS.shot(b, html(DEV['iPhone 刘海']), { w: 750, png, tag: 'good' });
    ok(fs.existsSync(good.png) && fs.statSync(good.png).size > 5000, '出图：自检过 → 出图');
    fs.rmSync(png, { force: true });
  } finally { await b.close(); }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('ERR', e.stack); process.exit(2); });
