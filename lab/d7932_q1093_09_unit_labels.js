// -*- coding: utf-8 -*-
// 问1093-09 退回一：全站同类扫（标签带单位）。查：客户账单页打款批次／占用明细金额标签写（万元）、经营报告滞销货值写（万元）、
// 赚钱页单吨盈亏（元/吨）、在库（吨）、指导价（元/吨）；种子夹具对账脚本逐分一致。
// 反证 MUT=1：把上述标签改回旧样，应全部变红；对账再差一分也变红。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.MUT === '1';
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages', f), 'utf8');
let cb = rd('custbook/one.wxml'), rp = rd('report/index.wxml'), pf = rd('profit/index.wxml');
if (MUT) {
  cb = cb.split('金额（万元）</text>').join('金额</text>'); rp = rp.replace('货值（万元）', '货值 万');
  pf = pf.replace('单吨盈亏（元/吨）', '单吨盈亏').replace('在库（吨）', '在库吨数').replace('指导价（元/吨）', '指导价');
}
console.log('\n【d7932】问1093-09 退回一 标签单位' + (MUT ? '（反证）' : ''));
ok(cb.includes('<text class="nmk">金额（万元）</text><text class="nmv">{{item.amt}}'), '客户账单：打款批次金额标签写（万元）');
ok(!/<text class="nmk">(金额|万元)<\/text>/.test(cb), '客户账单：没有裸「金额」「万元」标签');
ok(rp.includes('<text class="cl">货值（万元）</text>') && !rp.includes('货值 万'), '经营报告滞销货值：（万元）进标签');
ok(pf.includes('<text class="l3">单吨盈亏（元/吨）</text>'), '赚钱页：单吨盈亏（元/吨）');
ok(pf.includes('<text class="xk">在库（吨）</text>') && pf.includes('<text class="xk">指导价（元/吨）</text>'), '赚钱页：在库（吨）、指导价（元/吨）');
{ const r = cp.spawnSync('node', [path.join(__dirname, 'recon_q1093_09_seed.js')], { env: Object.assign({}, process.env, { MUT: MUT ? '1' : '' }), encoding: 'utf8' });
  ok(r.status === 0 && /逐分一致/.test(r.stdout), '种子夹具：页面数与独立先进先出重算逐分一致（6 项）'); }
console.log(bad ? '\n❌ d7932 有 ' + bad + ' 项不过' : '\n✅ d7932 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
