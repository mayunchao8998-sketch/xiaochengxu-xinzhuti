// d2117 · A14：详情页 G01 盈亏对照里 09-29 旧「规格三价」块（.sp3）已删，预览没有
const run = require('./_a7lib');
run('d2117 删旧规格三价块', (rd, ok) => {
  const x = rd('pages/detail/index.wxml');
  ok(!/class="sp3"/.test(x) && !/class="s3sb"/.test(x) && !/class="s3p3"/.test(x), 'A14 页面里没有 .sp3 / .s3sb / .s3p3');
  ok(/class="card g01"/.test(x) && /g01\.specs/.test(x), 'A14 G01 盈亏对照（含各规格销售价）仍在');
}, [{ name: 'A14 把旧块放回', fn: (f, t) => f === 'pages/detail/index.wxml' ? t.replace('<view class="card g01"', '<view class="sp3"></view><view class="card g01"') : t }]);
