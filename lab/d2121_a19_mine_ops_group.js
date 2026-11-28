// d2121 · A19：我的页「运维健康」「使用记录」单独成「运维」组，不在「修数据」里
const run = require('./_a7lib');
run('d2121 我的页运维组', (rd, ok) => {
  const x = rd('pages/mine/index.wxml');
  const i1 = x.indexOf('<view class="ssec">修数据</view>'), i2 = x.indexOf('<view class="ssec">运维</view>');
  const h = x.indexOf('data-p="health"'), u = x.indexOf('data-p="usage"'), ph = x.indexOf('data-p="phone"');
  ok(i1 > 0 && i2 > i1, 'A19 有「修数据」「运维」两个分组标题，运维在后');
  ok(ph > i1 && ph < i2, 'A19 手机号重新验证仍在修数据组');
  // 问981 6deab62f8：health／usage 行改由 mine/index.js opsRows 数据驱动，wxml 只剩一个 wx:for 行模板；它必须落在「运维」组标题之后
  const loop = x.indexOf('wx:for="{{opsRows}}"'), js = rd('pages/mine/index.js');
  const rowsSrc = (js.match(/opsRows:\s*\[[^\]]*\]/) || [''])[0];
  ok(loop > i2 && /bindtap="goBoard" data-p="\{\{item\.p\}\}"/.test(x.slice(loop, loop + 300)) && /p: 'health'/.test(rowsSrc) && /p: 'usage'/.test(rowsSrc) && rowsSrc.indexOf("'health'") < rowsSrc.indexOf("'usage'"), 'A19 运维健康、使用记录在运维组下');
  ok(/<block wx:if="\{\{isAdmin\}\}">\s*<view class="ssec">运维<\/view>/.test(x), 'A19 运维组仍只运维可见');
}, [{ name: 'A19 挪回修数据', fn: (f, t) => f === 'pages/mine/index.wxml' ? t.replace('<view class="ssec">运维</view>', '<view class="ssec">别的</view>') : t }]);
