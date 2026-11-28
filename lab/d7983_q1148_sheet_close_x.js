// -*- coding: utf-8 -*-
// d7983 · 问1148：三处自画半屏补右上关闭叉（.sxb），原底部按钮不动
//   ①millstock「更新建龙库存」dsheet：被 d869 冻结守卫锁死（pages/millstock 必须逐字一致），本件不改，待审核裁定；这里反向断言它确实没动；
//   ②loss-confirm lc-wrap：叉绑 onClose（只收起＝落到取消 false，不是左键动作；并抛 close 事件）；
//   ③loss-confirm lc-ns 备注半屏：叉绑 onNoteCancel；
//   ④两处样式：millstock 走 app.wxss 的 .sxb（dsheet 为 position:relative），loss-confirm 组件样式隔离、自带整套 .sxb；
//   ⑤原底部按钮（导入更新／取消、加一句备注／左键／知道亏，照出、取消／保存备注）一个没少。
//   反证：每个断言都对「去掉叉／绑错函数」的变异文本跑一遍，必须红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7983_q1148_sheet_close_x.js
'use strict';
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sxbBind = (wxml, within, fn) => {   // within 起点之后、下一个同级半屏之前，是否有 class 含 sxb 且 bindtap=fn
  const i = wxml.indexOf(within); if (i < 0) return false;
  const seg = wxml.slice(i, i + 700);
  return new RegExp('class="sxb"[^>]*bindtap="' + fn + '"').test(seg) || new RegExp('bindtap="' + fn + '"[^>]*class="sxb"').test(seg);
};
const checks = (mw, lw, lx, lj, pw, pm) => ({
  '①millstock 冻结：dsheet 没加叉（d869 守卫）': !/class="sxb"/.test(mw),
  '②loss-confirm lc-wrap 叉绑 onClose': sxbBind(lw, 'class="lc-wrap', 'onClose'),
  '③loss-confirm lc-ns 叉绑 onNoteCancel': sxbBind(lw, 'class="lc-ns', 'onNoteCancel'),
  '④loss-confirm 自带 .sxb 样式（absolute、88×88）': /\.sxb\{[^}]*position:absolute[^}]*width:88rpx[^}]*height:88rpx/.test(lx),
  '⑤原底部按钮不少': /bindtap="doImport"/.test(mw) && /bindtap="closeImport">取消</.test(mw) && /bindtap="onNote"/.test(lw) && /bindtap="onLeft"/.test(lw) && /bindtap="onOk"/.test(lw) && /bindtap="onNoteSave"/.test(lw),
  '②onClose 存在：收起（_end）并抛 close': /onClose:\s*function\s*\(\)\s*\{[^}]*_end\('close'\)[^}]*triggerEvent\('close'\)/.test(lj)
});
const real = checks(rd('pages/millstock/index.wxml'), rd('components/loss-confirm/index.wxml'), rd('components/loss-confirm/index.wxss'), rd('components/loss-confirm/index.js'), '', rd('pages/millstock/index.wxss'));
Object.keys(real).forEach(k => ok(real[k], k));
// 行为：onClose 让 open 的 Promise 落到 'close'（lossgate 里映射为 false＝取消），不是 'left'
let def = null; global.Component = d => { def = d; }; global.wx = {};
delete require.cache[require.resolve(path.join(R, 'components/loss-confirm/index.js'))];
try { require(path.join(R, 'components/loss-confirm/index.js')); } catch (e) { ok(false, '加载组件失败：' + e.message); }
if (def) {
  const inst = Object.assign({ data: Object.assign({}, def.data), setData(o) { Object.assign(this.data, o); }, triggerEvent(n) { this.ev = n; } }, def.methods);
  let got; const p = inst.open({ loss: {}, leftText: '驳回' }).then(v => { got = v; });
  inst.onClose();
  p.then(() => {
    ok(got === 'close' && inst.data.vis === false && inst.ev === 'close', '行为：onClose 收起、Promise 落到 close（非 left/ok）、抛 close 事件');
    // 反证
    const m = (s, a, b) => s.replace(a, b);
    const mw = rd('pages/millstock/index.wxml'), lw = rd('components/loss-confirm/index.wxml'), lx = rd('components/loss-confirm/index.wxss'), lj = rd('components/loss-confirm/index.js'), pm = rd('pages/millstock/index.wxss');
    const mut = {
      'millstock 被加了叉（越冻结）': checks(m(mw, '<view class="dsheet" catchtap="noop">', '<view class="dsheet" catchtap="noop"><view class="sxb"></view>'), lw, lx, lj, '', pm),
      'lc-wrap 叉绑错': checks(mw, m(lw, 'bindtap="onClose"', 'bindtap="onLeft"'), lx, lj, '', pm),
      '备注半屏去叉': checks(mw, m(lw, '<view class="sxb" bindtap="onNoteCancel"', '<view class="x" bindtap="onNoteCancel"'), lx, lj, '', pm),
      '去掉 onClose': checks(mw, lw, lx, m(lj, "this._end('close'); this.triggerEvent('close');", ''), '', pm),
      '组件样式不带 .sxb': checks(mw, lw, m(lx, 'width:88rpx; height:88rpx', 'width:1rpx; height:1rpx'), lj, '', pm),
      '删掉导入按钮': checks(m(mw, 'bindtap="doImport"', ''), lw, lx, lj, '', pm)
    };
    Object.keys(mut).forEach(k => ok(Object.keys(mut[k]).some(x => !mut[k][x]), '反证：' + k + ' → 有断言变红'));
    console.log('d7983 ' + (bad ? '不过 ' + bad + ' 项' : '全过'));
    process.exit(bad ? 1 : 0);
  });
}
