// -*- coding: utf-8 -*-
// 问160：出账稿「已出库未开票」数格——单位进标签、数字不带单位、元两位千分位、四格 2×2 不折行、提示块下沿留间距、去开票不做实心块
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(root, f), 'utf8');
let bad = 0, n = 0;
const ok = (k, c) => { n++; if (!c) { console.log('✗ ' + k); bad++; } else console.log('  ✅ ' + k); };
const U = rd('miniprogram/pages/ledgerdraft/ubcells.js');
const load = src => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, require); return m.exports; };
const U0 = { status: 'ok', count: 59, tons: '2022.659', amountFen: 633814350, amountYuan: 6338144, days: 60, alert: { title: '已出库但还没开票的有 59 单', source: '出库单 CK1 起', action: '去开票' } };
function suite(src, wl, wr, cssL, cssR, sv) {
  const r = []; const t = (k, c) => r.push([k, !!c]);
  let v = null; try { v = load(src).ubView(U0); } catch (e) {}
  t('三格：单数（单）59｜吨数（吨）2022.659｜金额（元）6,338,143.50', v && v.cells.map(c => c.k + c.v).join('|') === '单数（单）59|吨数（吨）2022.659|金额（元）6,338,143.50');
  t('提示块四格，最久（天）60，数里不带单位', v && v.alert && v.alert.cells.map(c => c.k + c.v).join('|') === '单数（单）59|吨数（吨）2022.659|金额（元）6,338,143.50|最久（天）60' && v.alert.cells.every(c => !/[单吨天元]$/.test(c.v)));
  let z = null; try { z = load(src).ubView(Object.assign({}, U0, { count: 0, amountFen: null, amountYuan: null, alert: null })); } catch (e) {}
  t('0 单金额 0.00、无提示块', z && z.cells[2].v === '0.00' && z.alert === null);
  t('两处页面都走 ubView', /ubView\(d\.unbilled\)/.test(wl) && /ubView\(d\.unbilled\)/.test(wr));
  for (const [nm, css] of [['出账稿页', cssL], ['经营报告', cssR]]) {
    t(nm + '：四格 50% 两列、数字不折行、提示块下沿 24rpx', /\.ambc\{\s*flex:0 0 50%;\s*min-width:0;/.test(css) && /\.ambv\{\s*white-space:nowrap;\s*\}/.test(css) && /\.amb\{\s*margin-bottom:24rpx;\s*\}/.test(css) && /\.ucv\{\s*white-space:nowrap;\s*\}/.test(css));
    t(nm + '：去开票不是实心色块', !/\.amba\{[^}]*background:#5b6470/.test(css));
  }
  t('云函数下发 amountFen', /amountFen: u\.amountFen, amountYuan:/.test(sv));
  return r;
}
const A = [U, rd('miniprogram/pages/ledgerdraft/ledgerdraft.js'), rd('miniprogram/pages/report/ledgerdraft.js'), rd('miniprogram/pages/ledgerdraft/index.wxss'), rd('miniprogram/pages/report/index.wxss'), rd('cloudfunctions/ai/ledgerdraft.js')];
suite(...A).forEach(([k, c]) => ok(k, c));
const red = (i, f, name) => { const B = A.slice(); B[i] = f(B[i]); ok('反证：' + name + ' 须红', suite(...B).some(x => !x[1])); };
red(0, s => s.replace("{ k: '吨数（吨）', v: t }", "{ k: '吨数', v: t + ' 吨' }"), '单位放回数里');
red(0, s => s.replace("toFixed(2)", "toFixed(0)"), '金额不留两位');
red(3, s => s.replace('.ambv{ white-space:nowrap; }', ''), '出账稿数字可折行');
red(3, s => s.replace('.amb{ margin-bottom:24rpx; }', ''), '提示块贴下一卡');
red(3, s => s.replace(/\.amba\{ padding:16rpx 32rpx; border-radius:999rpx;/, '.amba{ padding:16rpx 32rpx; border-radius:999rpx; background:#5b6470;'), '去开票改回实心');
red(1, s => s.replace("ubView(d.unbilled)", "x(d.unbilled)"), '出账稿页不走 ubView');
console.log((bad ? '✗' : '✓') + ' d3857 共 ' + n + ' 项，失败 ' + bad);
process.exit(bad ? 1 : 0);
