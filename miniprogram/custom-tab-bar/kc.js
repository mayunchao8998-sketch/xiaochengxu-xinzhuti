// 底栏图标各自专属色（2026-10-12，用户选定预览 04d「方案一 全彩」；取值照 04e-导航各色动效 源码）。
// 同一图标在任何角色里同色；只管颜色，页签的项数、顺序、路径、文字一概不在这里。
// m＝未选中图标的淡色、l＝未选中文字色、d＝选中深色；pgt/pgb/pgs/pgd/sh＝选中玻璃块（上下渐变、投影、下沿、扫光）。
const T = {
  board:   { m: '#7993C1', d: '#274172', l: '#506386', pgt: 'rgba(170,197,246,.66)', pgb: 'rgba(101,134,195,.42)', pgs: 'rgba(74,112,183,.3)',  pgd: 'rgba(35,55,92,.26)',  sh: 'rgba(241,245,254,.62)', f: '#C9D3E8' },
  add:     { m: '#6DA07D', d: '#0A502B', l: '#476D54', pgt: 'rgba(158,211,174,.66)', pgb: 'rgba(81,152,106,.42)',  pgs: 'rgba(40,133,80,.3)',   pgd: 'rgba(20,66,39,.26)',  sh: 'rgba(225,254,233,.62)', f: '#C4DDC9' },
  inout:   { m: '#B9846B', d: '#683012', l: '#805946', pgt: 'rgba(238,182,155,.66)', pgb: 'rgba(184,114,81,.42)',  pgs: 'rgba(169,88,46,.3)',   pgd: 'rgba(85,43,22,.26)',  sh: 'rgba(255,242,236,.62)', f: '#E3C6B7' },
  list:    { m: '#A88F5C', d: '#563E00', l: '#73603A', pgt: 'rgba(219,193,140,.66)', pgb: 'rgba(163,129,55,.42)',  pgs: 'rgba(144,107,3,.3)',   pgd: 'rgba(73,52,0,.26)',   sh: 'rgba(254,244,224,.62)', f: '#DCCBA3' },
  settle:  { m: '#57A19C', d: '#004D4A', l: '#366E6B', pgt: 'rgba(137,212,207,.66)', pgb: 'rgba(32,153,147,.42)',  pgs: 'rgba(15,130,125,.3)',  pgd: 'rgba(1,65,63,.26)',   sh: 'rgba(216,254,251,.62)', f: '#B4DAD6' },
  mine:    { m: '#AF81A5', d: '#5E2E56', l: '#795671', pgt: 'rgba(227,178,216,.66)', pgb: 'rgba(171,111,159,.42)', pgs: 'rgba(155,84,142,.3)',  pgd: 'rgba(77,41,71,.26)',  sh: 'rgba(254,240,251,.62)', f: '#E1C5DC' },
  approve: { m: '#9789BB', d: '#49366B', l: '#675C81', pgt: 'rgba(202,186,239,.66)', pgb: 'rgba(141,121,187,.42)', pgs: 'rgba(123,96,174,.3)',  pgd: 'rgba(61,47,87,.26)',  sh: 'rgba(246,243,255,.62)', f: '#BAABDB' },
  plan:    { m: '#8E9964', d: '#3E4800', l: '#606840', pgt: 'rgba(191,203,148,.66)', pgb: 'rgba(129,142,68,.42)',  pgs: 'rgba(108,122,21,.3)',  pgd: 'rgba(53,61,11,.26)',  sh: 'rgba(242,249,219,.62)', f: '#CFD6B0' },
  spot:    { m: '#5D9CB5', d: '#004A60', l: '#3B6A7D', pgt: 'rgba(143,207,233,.66)', pgb: 'rgba(52,146,180,.42)',  pgs: 'rgba(5,125,160,.3)',   pgd: 'rgba(0,62,82,.26)',   sh: 'rgba(234,248,253,.62)', f: '#B3D9E8' },
  myplan:  { m: '#BB7F88', d: '#692B37', l: '#81555B', pgt: 'rgba(240,176,185,.66)', pgb: 'rgba(186,108,120,.42)', pgs: 'rgba(171,80,97,.3)',   pgd: 'rgba(86,39,48,.26)',  sh: 'rgba(253,242,243,.62)', f: '#E7C3C8' }
};
// 每项的 style（文字色、图标色变量）；页签表里的 icon 名就是键，未登记的返回空串（回落原灰色）
function itemStyle(icon) { const c = T[icon]; return c ? '--l:' + c.l + ';' : ''; }
// 选中块的变量（--pgf＝不支持 backdrop-filter / 低端机时的不透明降级色）
function pillStyle(icon) { const c = T[icon]; return c ? '--pgt:' + c.pgt + ';--pgb:' + c.pgb + ';--pgs:' + c.pgs + ';--pgd:' + c.pgd + ';--sh:' + c.sh + ';--pgf:' + c.f + ';' : ''; }
// 一次算出组件要的三样：kc 开关、各项 style、选中块 style。页签不足两个（底栏本就不渲染）时 kc 恒 false、两串恒空——渲染与改前一致
function paint(list, selected, role) {
  if (!list || list.length < 2) return { kc: false, kcs: [], kcp: '' };
  const sel = list[selected];
  return { kc: true, kcs: list.map(t => itemStyle(t.icon)), kcp: sel ? pillStyle(sel.icon) : '' };
}
module.exports = { T: T, paint: paint, itemStyle: itemStyle, pillStyle: pillStyle };
