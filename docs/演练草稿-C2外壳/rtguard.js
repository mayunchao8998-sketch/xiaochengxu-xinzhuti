// rtguard · 演练运行时守卫（审核 5y 第 62 条「导航演练假绿」，设计 09-26 草稿，代码抄进 lab/）
// 由来：d269 跑的时候页面打出「查流水失败 TypeError: (data || []).map is not a function」，仍判全绿——
//   ① 桩一律回 {}，列表接口真形状是数组，7 / 9 个逻辑页其实都停在「读取失败」态；
//   ② 页面自己 catch 住、console.error 一句、弹「读取失败」（alert 桩是空函数），演练只数 ok()，这些一概不计；
//   ③ runall 只看退出码、把 stderr 扔掉，console.error 永远红不了；
//   ④ mpload 的 wx.navigateTo / switchTab 是空函数，跳到不存在的页、switchTab 到非页签页都「成功」。
// 用法（放在 require('./mpload') 之后）：
//   const RT = require('./rtguard'); RT.installRouter(sink);   // sink(fn, url) 收跳转，可不传
//   RT.at('boss · 流水');                // 标一下现在在测哪一格，出错时报在哪
//   RT.expect(/查流水失败/);             // 本段**预期**会出的错先声明（故障注入段用），不声明的一律计红
//   const e = RT.take();                 // 取走到现在为止的错（数组），ok(e.length === 0, …)
//   结尾：RT.final(ok) —— 还没被取走的错整体计一条红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const APP = JSON.parse(fs.readFileSync(path.join(MP, 'app.json'), 'utf8'));
const SUB = (APP.subpackages || APP.subPackages || []).flatMap(s => (s.pages || []).map(p => s.root.replace(/\/$/, '') + '/' + p));
const PAGES = new Set((APP.pages || []).concat(SUB).map(p => '/' + p));
const TABBAR = new Set(((APP.tabBar && APP.tabBar.list) || []).map(t => '/' + t.pagePath));

const errs = [];
let expects = [], where = '', allowConsole = false;
const txt = a => Array.from(a).map(x => (x && x.message) ? String(x.message) : (typeof x === 'string' ? x : (() => { try { return JSON.stringify(x); } catch (e) { return String(x); } })())).join(' ').slice(0, 200);
function rec(kind, msg) {
  if (expects.some(re => re.test(msg))) return;
  if (kind === 'console.error' && allowConsole) return;
  errs.push({ where, kind, msg });
}
const origError = console.error;
console.error = function () { rec('console.error', txt(arguments)); };
process.on('unhandledRejection', e => rec('Promise 没接住', String((e && e.message) || e)));
process.on('uncaughtException', e => rec('未捕获异常', String((e && e.message) || e)));

// 真机路由规则（微信基础库：目标页没注册 / navigateTo·redirectTo 到 tabBar 页 / switchTab 到非 tabBar 页 → fail，且不抛、不报）
function routeErr(fn, url) {
  const u = String(url || ''), p = u.split('?')[0];
  if (!p || p[0] !== '/') return fn + ':fail url 不是绝对路径「' + u + '」';
  if (!PAGES.has(p)) return fn + ':fail page "' + p.slice(1) + '" is not found';
  if ((fn === 'navigateTo' || fn === 'redirectTo') && TABBAR.has(p)) return fn + ':fail can not ' + fn + ' a tabbar page';
  if (fn === 'switchTab' && !TABBAR.has(p)) return 'switchTab:fail can not switch to no-tabBar page';
  if (fn === 'switchTab' && u.indexOf('?') >= 0) return 'switchTab:fail url 带参数（真机丢参数）「' + u + '」';
  return '';
}
function installRouter(sink) {
  ['navigateTo', 'redirectTo', 'reLaunch', 'switchTab'].forEach(fn => {
    globalThis.wx[fn] = function (o) {
      o = o || {};
      const e = routeErr(fn, o.url);
      if (sink) sink(fn, String(o.url || ''), e);
      if (e) { rec('跳转失败', e); o.fail && o.fail({ errMsg: e }); }
      else o.success && o.success({ errMsg: fn + ':ok' });
      o.complete && o.complete({});
    };
  });
}
module.exports = {
  PAGES, TABBAR, routeErr, installRouter, origError,
  at(w) { where = w; },
  expect(re) { expects.push(re); },
  clearExpect() { expects = []; allowConsole = false; },
  allowConsoleError(on) { allowConsole = !!on; },     // 只给故障注入段：页面失败时打 console.error 是本分
  take() { return errs.splice(0); },
  show(list) { return list.slice(0, 3).map(e => e.kind + '：' + e.msg.slice(0, 80)).join('；') + (list.length > 3 ? ' …共 ' + list.length + ' 条' : ''); },
  final(ok) { const left = errs.splice(0); ok(left.length === 0, '运行时守卫：收尾时没有漏记的错（' + (left.length ? left.map(e => e.where + ' ' + e.kind + '：' + e.msg.slice(0, 60)).slice(0, 3).join('；') : '0 条') + '）'); }
};
