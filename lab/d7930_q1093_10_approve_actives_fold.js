// 问1093-10（问914）：待审批页「在册人员」默认收起，点标题行展开／再点收起。
// 查：初始 actsOpen=false；toggleActs 来回翻；wxml 里在册人员的卡只在 actsOpen 时渲染；标题行可点、热区≥88rpx、带人数；
// 展开后每行的交接／改角色／删除等按钮仍在（没误删）。反证 MUT=1：改回整排展开，全部变红。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MUT = process.env.MUT === '1';
const dir = path.join(__dirname, '..', 'miniprogram/pages/approve/');
let wxml = fs.readFileSync(dir + 'index.wxml', 'utf8'), js = fs.readFileSync(dir + 'index.js', 'utf8'), wxss = fs.readFileSync(dir + 'index.wxss', 'utf8');
if (MUT) {
  wxml = wxml.replace('<block wx:if="{{actsOpen}}">', '<block>').replace(' bindtap="toggleActs"', '');
  js = js.replace('actsOpen: false,', 'actsOpen: true,').replace('toggleActs() { this.setData({ actsOpen: !this.data.actsOpen }); }', 'toggleActs() {}');
  wxss = wxss.replace('.actsh{min-height:88rpx;', '.actsh{min-height:40rpx;');
}
console.log('\n【d7930】问1093-10 在册人员默认收起' + (MUT ? '（反证）' : ''));
ok(/actsOpen:\s*false/.test(js), '初始：在册人员收起（actsOpen: false）');
const m = js.match(/toggleActs\(\) (\{.*\}),?\n/);
const self = { data: { actsOpen: false }, setData(o) { Object.assign(this.data, o); } };
if (m) { const fn = new Function('return function ' + m[1].replace(/^/, '()'))(); fn.call(self); const a = self.data.actsOpen; fn.call(self); ok(a === true && self.data.actsOpen === false, '点一下展开、再点收起'); } else ok(false, '有 toggleActs 方法');
const i0 = wxml.indexOf('wx:for="{{actives}}"'), pre = wxml.slice(Math.max(0, i0 - 400), wxml.lastIndexOf('<view', i0));
ok(/<block wx:if="\{\{actsOpen\}\}">\s*$/.test(pre) , '在册人员的卡只在 actsOpen 时才渲染');
ok(/class="sec secn actsh" bindtap="toggleActs"/.test(wxml) && /\{\{actives\.length\}\}/.test(wxml), '标题行可点，右侧带人数（数格靠右）');
ok(/\.actsh\{min-height:88rpx/.test(wxss), '标题行热区 ≥ 88rpx');
ok(['handOpen', 'wxOpen', 'changeRole', 'resetPwd', 'removeUser'].every(f => wxml.includes('bindtap="' + f + '"')), '展开后交接／微信／改角色／重置密码／删除按钮都在');
ok(/<\/block>\s*<\/block>\s*<\/block>\s*<block wx:else>/.test(wxml.replace(/<!--[\s\S]*?-->/g, '')), '标签配对：展开块闭合后才接已处理页');
console.log(bad ? '\n❌ d7930 有 ' + bad + ' 项未过' : '\n✅ d7930 全部通过');
process.exit(bad ? 1 : 0);
