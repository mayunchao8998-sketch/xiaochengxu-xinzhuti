// -*- coding: utf-8 -*-
// 问1093-17（经营报告页前端）：「AI 总结」胶囊 + 半屏；调 ai.sumReport 带所选期间起止；失败照实说；复制用 text。
// 反证 MUT=1：撤掉入口、改成不带期间、去掉失败提示、去掉复制，应全红。
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT === '1';
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/report', f), 'utf8');
let js = rd('index.js'), wx = rd('index.wxml'), ss = rd('index.wxss');
const shw = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/components/sheet/index.wxml'), 'utf8');
if (MUT) {
  wx = wx.replace('bindtap="sumOpen"', '').replace('show="{{sumShow}}"', 'show="{{false}}"');
  js = js.replace("'山晋国贸 '", "''").replace("{ from: rg[0], to: rg[1] }", '{}').replace("'这份总结您看不了'", "''").replace('wx.setClipboardData', 'void 0');
  ss = ss.replace('color:var(--cel-ink)', 'color:#2BB5AA').replace('background:linear-gradient(var(--cel-a4),var(--cel-a4)),var(--g1)', 'background:var(--g1)');
  wx = wx.replace('<view class="sumrow" wx:if="{{!loading}}">', '<view class="sumrow" wx:if="{{!loading}}"><view class="sumasof">截至 11-15</view>').replace('sub="{{sumSub}}"', '').replace('slot="hdr"', 'class2="x"').replace('<view class="exp sumcap"', '<view class="sumrow"></view><view class="exp sumcap"');
  wx += '<view class="exp sumcopy"><text>复制</text></view>';
}
console.log('\n【d7945】问1093-17 经营报告页 AI 总结' + (MUT ? '（反证）' : ''));
ok(/class="exp sumcap"[^>]*bindtap="sumOpen"/.test(wx) && wx.includes('<text>AI 总结</text>'), '页面有「AI 总结」胶囊并可点');
ok(/<sheet[^>]*show="\{\{sumShow\}\}"[^>]*title="\{\{sumTitle\}\}"/.test(wx), '有总结半屏');
ok(/AI\.askFull\('sumReport', \{ from: rg\[0\], to: rg\[1\] \}\)/.test(js), '调 ai.sumReport 并带所选期间起止');
ok(/d\.kind === 'custom'\) return \[d\.cStart, d\.cEnd\]/.test(js) && /this\._r\.period\.current/.test(js), '自选用自选起止，其余用服务端回的当前期间');
ok(js.includes("'这份总结您看不了'"), '失败照实说，不留空白');
ok(js.includes('wx.setClipboardData({ data: this.data.sumText })'), '复制整份文字');
ok(/_sumSeq/.test(js) && /seq !== this\._sumSeq/.test(js), '关掉或换期间后旧回包丢弃');
ok(wx.includes('wx:for="{{sumSecs}}"') && wx.includes('wx:if="{{sumNext.length}}"'), '逐节出文，有下一步才出');
ok(js.includes("'山晋国贸 ' + nm + '经营情况'") && js.includes("Number(String(rg[1]).slice(5, 7)) + ' 月'") && js.includes('sumTitle: sumTitleOf(this.data.kind, rg)') && wx.includes('title="{{sumTitle}}"'), '问1093-18：文字版标题带单位「山晋国贸 N 月经营情况」（问1110 起随期间走，本月句式不变）');
ok(/k: '单位'[^\n]*k: '期间'[^\n]*k: '口径'/.test(js) && wx.includes('wx:for="{{sumInfo}}"'), '单位／期间／口径三格数格，标签在上');
ok(/\.sumcap\{color:var\(--cel-ink\)/.test(ss) && !/\.sumcap\{[^}]*#2BB5AA/.test(ss), '青底配深灰字，不青底青字');
ok(wx.includes('class="exp sumcap"') && /\.exp\{[^}]*height:88rpx/.test(rd('index.wxss')), '热区 ≥ 88rpx（复用导出胶囊）');
ok(/<view class="sumrow"[^>]*><view class="exp sumcap"/.test(wx) && !/sumasof|sumAsOf/.test(wx + js + ss), '问1093-17 退回二（问976 用户令 11-11）：页顶不出现「截至」胶囊、不恢复 asOf 字段；AI 总结青瓷胶囊在原行');
ok(/\.sumrow\{[^}]*justify-content:flex-end/.test(ss) && !/\.sumrow\{[^}]*align-items/.test(ss), '该行靠右，样式与改前一致（无新增对齐）');
ok(/sub="\{\{sumSub\}\}"/.test(wx) && js.includes("sumSub: '截至 ' + String(rg[1]).slice(5)"), '退回一②：半屏标题下写「截至 MM-DD」副标题');
ok(/slot="hdr"[^>]*bindtap="sumCopy"/.test(wx) && shw.includes('slot name="hdr"') && /\.sumcp\{[^}]*width:88rpx;height:88rpx/.test(ss), '退回一③：复制是标题行右侧的 88 图标钮（关闭钮旁），热区够');
ok(!wx.includes('sumcopy') && !/<text>复制<\/text>/.test(wx.slice(wx.indexOf('show="{{sumShow}}"'))), '③：标题下不再有「复制」文字胶囊');
ok(/\.sumcap\{[^}]*background:linear-gradient\(var\(--cel-a4\),var\(--cel-a4\)\),var\(--g1\)/.test(ss), '退回一①：胶囊是青瓷染色玻璃（--cel-a4 叠在玻璃上），字深灰');
console.log(bad ? '\n❌ d7945 有 ' + bad + ' 项失败' : '\n✅ d7945 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
