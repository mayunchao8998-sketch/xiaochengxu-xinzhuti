// render_q336fe · 问337／340／338②③／342 实渲：问AI页（空输入条＋首段不加粗＋提醒卡两格一行）、经营报告下半屏（两列数格）
// 用法：node lab/render_q336fe.js <输出目录>   （改前图用 git stash 撤掉 miniprogram 改动后同命令再跑）
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs'), cp = require('child_process');
const { pageHtml } = require('./e5b_expand'); const { ask, msg, ME } = require('./_q316fix');
const OUT = process.argv[2] || '/tmp/q336fe'; fs.mkdirSync(OUT, { recursive: true });
const rm = (t, n, a, b, c) => ({ key: 'k' + n, id: 'G15', title: t, src: 'RK2026093' + n + ' · 先进先出加权', btn: '看测算', cells: [{ label: '挂牌（元/吨）', v: a }, { label: '在库成本（元/吨）', v: b }, { label: '每吨浮亏（元/吨）', v: c }, { label: '合计（元）', v: '773.45' }] });
const ai = msg('眼下有 11 件挂牌价已低于在库成本，浮亏合计 8,000 元；先看前三批。\n\n下一步：先核对出处和日期，再定怎么处理。', {});
const m2 = Object.assign({}, ai, { done: true, rmd: [rm('挂牌价已低于在库成本，这批货浮亏 773 元', 1, '3,112.00', '3,131.41', '19.41'), rm('挂牌价已低于在库成本，这批货浮亏 322 元', 2, '3,032.00', '3,062.00', '30.00')] });
const px = h => h.replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, '$1px') + '"');
const jobs = [], w = (n, h) => { const f = path.join(OUT, n + '.html'); fs.writeFileSync(f, h); jobs.push(f, path.join(OUT, n + '.png')); };
w('问AI页', px(pageHtml('pages/aiask/index', ask(false, [{ id: 'm1', who: 'me', text: '最近盈利情况' }, m2], {}), false, { tpl: true, tplSh: true })));
const rp = { ready: true, lite: false, noMoney: false, todo: [{ id: 't1', t: '压库处置', tag: '', cells: [{ k: '已超 30 天（批）', v: '5' }, { k: '关注（批）', v: '0' }, { k: '合计（吨）', v: '99.930' }] }, { id: 't2', t: '补货', cells: [{ k: '规格（种）', v: '4' }, { k: '近 14 天出库（吨）', v: '358.534' }, { k: '最大规格', v: '盘螺Φ8' }] }], aiCards: [],
  v: { chg: { tag: '10–26～10–31', cells: [{ k: '毛利（元）', v: '−11,194.81' }, { k: '出库（吨）', v: '−218.460' }, { k: '库存货值（万元）', v: '−0.319' }] }, factors: { sum: '合计 −11,194.81 元', cells: [{ id: 'q', k: '量（元）', v: '−7,773.64', tap: true }, { id: 'p', k: '价（元）', v: '−1,446.86', tap: true }, { id: 'c', k: '成本（元）', v: '−1,974.31', tap: true }] } } };
w('经营报告下半屏', px(pageHtml('pages/report/index', rp, true, { tpl: true, tplSh: true })));
cp.spawnSync('node', [path.join(__dirname, 'e5b_cdp.js'), ...jobs], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_H: '1100', E5C_MAX: '3200' }) });
process.exit(0);
