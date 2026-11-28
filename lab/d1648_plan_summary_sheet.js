// d1648 · F1 路 8（P128）：提交前核对弹层照定稿（运维代录选业务经理-20261004 图3）：标题「提交前核对」、三行 项目／业务经理／车数、
//   单个绿色「确认提交」（.sbtn 本体就是绿，不靠 .v2 才变色）、去掉「返回修改」、点遮罩即关
const F = require('./_f1x');
const W = 'miniprogram/pages/plan/index.wxml', S = 'miniprogram/pages/plan/index.wxss', CW = 'miniprogram/pages/add-tool/pg-plan/index.wxml', CS = 'miniprogram/pages/add-tool/pg-plan/index.wxss';
const sheetOf = w => (w.match(/<sheet [^>]*bind:close="backToEdit">[\s\S]*?<\/sheet>/) || [''])[0];
// 问205-13/14：标题随检查结果在「提交前检查／提交前核对」二选一，阻断时多一个 ghost「回去改」（只在 checkBlocked 时才有）；问1044／问583：按钮统一透明胶囊坞（gcap），不做绿色／深色实心块，热区 88rpx。
// 仍钉：三行 项目／业务经理／车数、没有「返回修改」、非阻断时只有一个「确认提交」、点遮罩即关、pgmod 拷贝同体。
const pred = m => {
  const sh = sheetOf(m[W]);
  const labels = (sh.match(/<view class="sumrow"[^>]*><text>([^<]+)<\/text>/g) || []).map(x => x.replace(/<[^>]+>/g, ''));
  const btns = sh.match(/<view class="sbtn[^"]*"[^>]*>/g) || [];
  const plain = btns.filter(x => !/ghost/.test(x)), ghost = btns.filter(x => /ghost/.test(x));
  const gcapCss = (m[S].match(/\.sumfoot\.gcap \.sbtn,\.sumfoot\.gcap \.sbtn\.ghost\{[^}]*\}/) || [''])[0];
  return /title="\{\{checkD \? '提交前检查' : '提交前核对'\}\}"/.test(sh) && !/返回修改/.test(sh) && /确认提交/.test(sh)
    && btns.length === 2 && plain.length === 1 && ghost.length === 1 && /wx:if="\{\{checkBlocked\}\}"/.test(ghost[0]) && /回去改/.test(sh)
    && /mask-close="\{\{true\}\}"/.test(sh) && labels.join() === '项目,业务经理,车数' && !/合计|每车|sumcar|日期/.test(sh)
    && /height:88rpx;min-height:88rpx/.test(gcapCss) && /background:none !important/.test(gcapCss) && !/\.sbtn[^{]*\{[^}]*(#5A7064|#46594E)/.test(m[S])
    && !/\.sbtn\{[^}]*background:var\(--ink\)/.test(m[S])
    && sheetOf(m[CW]) === sh;
};
console.log('【d1648】提交前核对弹层');
F.three('弹层结构／按钮', [W, S, CW, CS], pred, {
  [W]: s => s.replace('<view class="sbtn ghost gcap-b" wx:if="{{checkBlocked}}" bindtap="backToEdit"><text class="zb gi"></text>回去改</view>', '<view class="sbtn ghost gcap-b" bindtap="backToEdit">返回修改</view>'),
  [S]: s => s.replace('.sumfoot.gcap .sbtn,.sumfoot.gcap .sbtn.ghost{flex:1 1 0;min-width:0;height:88rpx;min-height:88rpx;', '.sumfoot.gcap .sbtn,.sumfoot.gcap .sbtn.ghost{flex:1 1 0;min-width:0;height:72rpx;min-height:72rpx;')
});
F.done('d1648');
