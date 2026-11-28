// d2673 · 「我的」页资料修改待审批的撤销链接 .preq-cancel：可点区域 ≥ 88rpx 且各数是 8 的倍数，视觉位置不变
// 可点高度 ＝ font-size × line-height（取自 .pending-req）＋ 上下 padding；视觉位置 ＝ padding 与 margin 互相抵消（margin ＝ -padding）
// 反证：D2673_MUT=<k> 重跑（k：old_pad 退回 24rpx／odd_pad 取 30rpx／no_offset 只加 padding 不改 margin），必须有断言变红
const fs = require('fs'), path = require('path');
const MUT = process.env.D2673_MUT || '';
let css = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/mine/index.wxss'), 'utf8');
if (MUT === 'old_pad') css = css.split('padding:32rpx 16rpx;margin:-32rpx 0 -32rpx 16rpx;').join('padding:24rpx 16rpx;margin:-24rpx 0 -24rpx 16rpx;');
if (MUT === 'odd_pad') css = css.split('padding:32rpx 16rpx;margin:-32rpx 0 -32rpx 16rpx;').join('padding:30rpx 16rpx;margin:-30rpx 0 -30rpx 16rpx;');
if (MUT === 'no_offset') css = css.split('margin:-32rpx 0 -32rpx 16rpx;').join('margin:-24rpx 0 -24rpx 16rpx;');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const rule = sel => { const re = new RegExp('(?:^|[}/])\\s*' + sel.replace('.', '\\.') + '\\s*\\{([^}]*)\\}', 'g'); let m, all = ''; while ((m = re.exec(css))) all += m[1] + ';'; return all; };
const last = (body, prop) => { const re = new RegExp('(?:^|[;\\s])' + prop + '\\s*:\\s*([^;]+)', 'g'); let m, v = null; while ((m = re.exec(body))) v = m[1].trim(); return v; };
// 问113-H：字号改引 var(--fs-*)，先按 app.wxss 的 token 值换成 rpx 数再取数（换不出就取不到数，断言 1 照旧变红）
const FS_TOK = {}; (fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'app.wxss'), 'utf8').match(/--fs-\w+:\s*[\d.]+rpx/g) || []).forEach(t => { const m = /^(--fs-\w+):\s*([\d.]+rpx)$/.exec(t); FS_TOK[m[1]] = m[2]; });
const rpx = v => (v.replace(/var\((--fs-\w+)\)/g, (m0, k) => FS_TOK[k] || m0).match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
const cancel = rule('.preq-cancel'), pend = rule('.pending-req');
const fs_ = rpx(last(pend, 'font-size'))[0], lh = parseFloat(last(pend, 'line-height'));
const pad = rpx(last(cancel, 'padding')), mar = rpx(last(cancel, 'margin'));
ok(fs_ > 0 && lh > 0 && pad.length >= 2 && mar.length === 4, '1 取到字号、行高、padding、margin（字号 ' + fs_ + '、行高 ' + lh + '、padding ' + pad + '、margin ' + mar + '）');
const h = fs_ * lh + pad[0] * 2;
ok(h >= 88, '2 可点高度 ≥ 88rpx（' + h.toFixed(1) + 'rpx）');
ok(pad.concat(mar).every(n => n % 8 === 0), '3 padding、margin 的 rpx 都是 8 的倍数');
ok(mar[0] === -pad[0] && mar[2] === -pad[0] && pad[1] === mar[3], '4 视觉位置不变：上下 margin 恰好抵消上下 padding，左 margin 等于左右 padding');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
