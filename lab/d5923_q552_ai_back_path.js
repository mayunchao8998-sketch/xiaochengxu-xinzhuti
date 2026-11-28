// -*- coding: utf-8 -*-
// 问552：问 AI 往下一层必须保留返回路径（不得 switchTab 清栈）。routeFrom 逐岗位逐入口判；入口源码确实走 routeFrom；反证：改回 switchTab 必红。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const AT = require(path.join(MP, 'pages/aiask/aitoday.js'));
const R = require(path.join(MP, 'utils/role.js'));
const idx = fs.readFileSync(path.join(MP, 'pages/aiask/index.js'), 'utf8'), snap = fs.readFileSync(path.join(MP, 'pages/aiask/snap/index.js'), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const tab = u => ['/pages/stock/index', '/pages/add/index', '/pages/list/index', '/pages/planexport/index', '/pages/mine/index'].indexOf(u) >= 0;
// 每个岗位的每个今天先办入口：除「真页签且无孪生页」外都必须能返回
const keep = [];
Object.keys(AT.ENTRY).forEach(role => AT.ENTRY[role].forEach(e => {
  const r = AT.routeFrom(role, e.url, tab);
  const stays = r.fn === 'navigateTo';
  console.log('  · ' + role + '／' + e.label + '：' + r.fn + ' ' + r.url);
  if (!stays) keep.push(role + '／' + e.label);
}));
ok(AT.routeFrom('sales', '/pages/salesplan/index', tab).fn === 'navigateTo', '业务经理「我的计划」navigateTo 原页，问 AI 留在栈里（用户原话场景）');
ok(AT.routeFrom('boss', '/pages/planapprove/index', tab).fn === 'navigateTo', '领导「待批」navigateTo 原页');
ok(AT.routeFrom('sales', '/pages/planexport/index', tab).url.indexOf('/pages/pickup-tool/index') === 0, '业务经理的计划槽走非页签孪生页 pickup-tool');
ok(AT.routeFrom('sales', '/pages/add/index', tab).url.indexOf('/pages/add-tool/index') === 0, '业务经理的入库槽走 add-tool');
ok(AT.routeFrom('keeper', '/pages/planexport/index', tab).fn === 'switchTab', '库管的出入库是真页签、没有孪生页：只能 switchTab（单列给审核）');
ok(keep.every(k => k.indexOf('keeper') === 0), '今天先办入口里仍清栈的只有库管真页签：' + (keep.join('、') || '无'));
ok(/AT\.routeFrom\(role, String\(d\.u \|\| ''\), R\.isTabBarPage\)/.test(idx) && !/R\.isTabBarPage\(to\) \? 'switchTab'/.test(idx), 'entGo 走 routeFrom，不再按「是页签就 switchTab」');
ok(/aitoday\.js'\)\.routeFrom/.test(snap) && !/go\('switchTab', this\._t\.url/.test(snap), '拍单页 goAdd 走 routeFrom');
// 反证
const src = fs.readFileSync(path.join(MP, 'pages/aiask/aitoday.js'), 'utf8');
const fsrc = src.slice(src.indexOf('function routeFrom'), src.indexOf('module.exports', src.indexOf('function routeFrom')));
const mutF = new Function(fsrc.replace("{ fn: 'navigateTo', url: u, back: true };\n  if (role", "{ fn: 'switchTab', url: u, back: false };\n  if (role") + '; return routeFrom;')();
ok(mutF('sales', '/pages/salesplan/index', tab).fn !== 'navigateTo', '反证：把非页签原页改回 switchTab，上面的判据会红');
console.log(bad ? '\n❌ d5923 红' : '\n✅ d5923 全过'); process.exit(bad ? 1 : 0);
