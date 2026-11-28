// d200 · 2026-09-23 设计 6.3 全页复核（未覆盖清单 §四 11–17）：结果卡只留状态 / 额度与审计副标删说明 / 车辆时间线三处
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
(async () => {
  console.log('\n【d200】设计 6.3 复核 §四 11–17');
  const RQ = R('pages/request/index.wxml');
  ok(/<view class="rqds">已提交　等 领导<\/view>/.test(RQ) && !/批了自动生效/.test(RQ), '11 改单结果卡只留「已提交　等 领导」');
  const AS = R('pages/aistats/index.wxml');
  ok(!/点一行可改|由运维调整/.test(AS), '12 岗位额度副标删掉');
  ok(/查询审计<text class="secx">近 7 天<\/text>/.test(AS) && !/谁查了谁的数据<\/text>/.test(AS), '13 查询审计副标只留「近 7 天」');
  const VW = R('pages/vehicle/index.wxml'), VS = R('pages/vehicle/index.wxss');
  // 10-05 修件 依据：派活四「vehicle 空态块无图标→改接 emptydraw，文案不改」——「这一段你看不到」原句、条件原样，载体换成组件
  ok(/inHidden}}" show="{{true}}" text="这一段你看不到" \/>/.test(VW) && !/入库记录由公司统一管理/.test(VW), '15 入库段看不到：「这一段你看不到」');
  ok(/wx:if="\{\{error\}\}" bindtap="retry"/.test(VW), '16 出错那一行可点');
  ok(/\.tk\{[^}]*white-space:nowrap;[^}]*flex-shrink:0;/.test(VS), '17 .tk 不折行、不收缩');
  // 16 真跑：第一次出错，点那一行按当前天数重取
  let calls = [], fail = true;
  const pg = mkPage('pages/vehicle/index.js', { call: async (a, d) => { calls.push(d.days); if (fail) throw new Error('网络断了'); return { days: d.days, trips: [], n: 0 }; }, alert: () => {} });
  pg.setData({ truck: '晋A1', days: 360 });
  pg.load(360); await new Promise(r => setTimeout(r, 30));
  ok(!!pg.data.error, '出错时那一行有字（' + pg.data.error + '）');
  fail = false; pg.retry(); await new Promise(r => setTimeout(r, 30));
  ok(calls.join() === '360,360' && !pg.data.error, '点了重试：按当前天数 load(360) 重取，错误行消失（' + calls.join() + '）');
  console.log(bad ? ('\n❌ d200 有 ' + bad + ' 处不对') : '\n✅ d200 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
