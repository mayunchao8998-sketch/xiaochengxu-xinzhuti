// 2026-10-18 问084-⑨⑩：api 云函数的「路由静态表」生成器。
//   ROUTE_ACTS  ：exports.main 分发里出现的动作名（原来冷启动时读自己 1.5MB 源码做正则抽取，现在读本脚本生成的静态文件）。
//                 抽取规则与原运行时代码逐字相同（取最后一处定位串之间的 case '…': 和 action === '…'）。
//   NO_PEOPLE_ACTS：这些动作跑完全程（公共段＋自己的 case/分支）都碰不到名录 PEOPLE（lbl、withByLabel 及一切直接或间接引用它们的函数），
//                 所以 main 里可以不为它们读 users 全表。分析用 acorn 做真作用域解析（局部同名不算引用），保守：拿不准一律不免读。
// 用法：node --expose-internals tools/gen_route_meta.js          写出 cloudfunctions/api/route_meta.js
//       node --expose-internals tools/gen_route_meta.js --check  只核对，不一致退出码 1
//       node --expose-internals tools/gen_route_meta.js --explain [动作名]  列出不能免读的动作及挡路的引用
// （acorn 取 node 自带的那份，需要 --expose-internals；仓库里不放第三方包）
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'cloudfunctions/api/index.js');
const OUT = path.join(ROOT, 'cloudfunctions/api/route_meta.js');

function routeActs(src) {
  const set = {};
  const main = src.slice(src.lastIndexOf('exports.main = async'), src.lastIndexOf("default:               return fail('未知操作 ' + action);"));
  main.replace(/case '([A-Za-z0-9_]+)':/g, function (m, a) { set[a] = 1; return m; });
  main.replace(/action === '([A-Za-z0-9_]+)'/g, function (m, a) { set[a] = 1; return m; });
  return set;
}

function loadAcorn() {
  try { return require('internal/deps/acorn/acorn/dist/acorn'); }
  catch (e) { console.error('取不到 node 自带的 acorn：请用 node --expose-internals 运行（' + e.message + '）'); process.exit(2); }
}

// ---------- 作用域解析 ----------
const FN = { FunctionDeclaration: 1, FunctionExpression: 1, ArrowFunctionExpression: 1 };
function patNames(p, out) {
  if (!p) return out;
  switch (p.type) {
    case 'Identifier': out.push(p.name); break;
    case 'ObjectPattern': p.properties.forEach(function (q) { patNames(q.type === 'RestElement' ? q.argument : q.value, out); }); break;
    case 'ArrayPattern': p.elements.forEach(function (q) { patNames(q, out); }); break;
    case 'RestElement': patNames(p.argument, out); break;
    case 'AssignmentPattern': patNames(p.left, out); break;
  }
  return out;
}
function hoistVars(node, out) {   // 函数作用域里的 var 与（块外层的）函数声明，不跨函数
  if (!node || typeof node.type !== 'string') return;
  if (node.type === 'VariableDeclaration' && node.kind === 'var') node.declarations.forEach(function (d) { patNames(d.id, out); });
  if (FN[node.type]) return;
  Object.keys(node).forEach(function (k) {
    const v = node[k];
    if (Array.isArray(v)) v.forEach(function (c) { if (c && typeof c.type === 'string') hoistVars(c, out); });
    else if (v && typeof v.type === 'string') hoistVars(v, out);
  });
}
function blockDecls(stmts, out) {
  stmts.forEach(function (s) {
    if (s.type === 'VariableDeclaration' && s.kind !== 'var') s.declarations.forEach(function (d) { patNames(d.id, out); });
    else if (s.type === 'FunctionDeclaration' || s.type === 'ClassDeclaration') out.push(s.id.name);
    else if (s.type === 'ExportNamedDeclaration' && s.declaration) blockDecls([s.declaration], out);
  });
  return out;
}

// walk(node, scope, sink)：scope＝{ names:Set, up }；遇到自由引用且在顶层声明表里，调用 sink.ref(name)
function analyze(src) {
  const acorn = loadAcorn();
  const ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'script', allowReturnOutsideFunction: true });
  const topNames = new Set();
  const top = { names: topNames, up: null };
  ast.body.forEach(function (s) {
    if (s.type === 'VariableDeclaration') s.declarations.forEach(function (d) { patNames(d.id, []).forEach(function (n) { topNames.add(n); }); });
    else if (s.type === 'FunctionDeclaration' || s.type === 'ClassDeclaration') topNames.add(s.id.name);
  });
  const hv = []; hoistVars({ type: 'Program', body: ast.body }, hv); hv.forEach(function (n) { topNames.add(n); });
  const resolveTop = function (scope, name) {
    for (let s = scope; s; s = s.up) if (s.names.has(name)) return s === top ? name : null;
    return null;
  };
  const sinkStack = [];
  const cur = function () { return sinkStack[sinkStack.length - 1]; };
  const hooks = { switchCase: null, ifBranch: null };   // main 分析时才设
  const newScope = function (up, names) { return { names: new Set(names), up: up }; };

  function walk(node, scope) {
    if (!node || typeof node.type !== 'string') return;
    switch (node.type) {
      case 'Identifier': { const n = resolveTop(scope, node.name); if (n) cur().add(n); return; }
      case 'MemberExpression': walk(node.object, scope); if (node.computed) walk(node.property, scope); return;
      case 'Property': if (node.computed) walk(node.key, scope); walk(node.value, scope); return;
      case 'MethodDefinition': case 'PropertyDefinition': if (node.computed) walk(node.key, scope); walk(node.value, scope); return;
      case 'LabeledStatement': walk(node.body, scope); return;
      case 'BreakStatement': case 'ContinueStatement': return;
      case 'FunctionDeclaration': case 'FunctionExpression': case 'ArrowFunctionExpression': {
        const names = [];
        node.params.forEach(function (p) { patNames(p, names); });
        if (node.type === 'FunctionExpression' && node.id) names.push(node.id.name);
        if (node.body.type === 'BlockStatement') hoistVars(node.body, names);
        names.push('arguments');
        const sc = newScope(scope, names);
        node.params.forEach(function (p) { walkPatDefaults(p, sc); });
        if (node.body.type === 'BlockStatement') walkBlock(node.body.body, sc); else walk(node.body, sc);
        return;
      }
      case 'ClassDeclaration': case 'ClassExpression': {
        const sc = newScope(scope, node.id ? [node.id.name] : []);
        walk(node.superClass, scope); walk(node.body, sc); return;
      }
      case 'BlockStatement': walkBlock(node.body, newScope(scope, [])); return;
      case 'StaticBlock': walkBlock(node.body, newScope(scope, [])); return;
      case 'CatchClause': {
        const sc = newScope(scope, node.param ? patNames(node.param, []) : []);
        walkBlock(node.body.body, newScope(sc, [])); return;
      }
      case 'ForStatement': case 'ForInStatement': case 'ForOfStatement': {
        const init = node.type === 'ForStatement' ? node.init : node.left;
        const names = init && init.type === 'VariableDeclaration' && init.kind !== 'var' ? init.declarations.reduce(function (a, d) { return patNames(d.id, a); }, []) : [];
        const sc = newScope(scope, names);
        Object.keys(node).forEach(function (k) { if (k !== 'type') walkAny(node[k], sc); });
        return;
      }
      case 'SwitchStatement': {
        walk(node.discriminant, scope);
        const sc = newScope(scope, blockDecls([].concat.apply([], node.cases.map(function (c) { return c.consequent; })), []));
        if (hooks.switchCase && node.discriminant.type === 'Identifier' && node.discriminant.name === 'action') hooks.switchCase(node, sc);
        else node.cases.forEach(function (c) { walk(c.test, sc); c.consequent.forEach(function (s) { walk(s, sc); }); });
        return;
      }
      case 'IfStatement': {
        walk(node.test, scope);
        const acts = hooks.ifBranch ? hooks.ifBranch(node) : null;
        if (acts) { hooks.ifBranch.seg(acts, function () { walk(node.consequent, scope); }); walk(node.alternate, scope); return; }
        walk(node.consequent, scope); walk(node.alternate, scope); return;
      }
      case 'VariableDeclaration': node.declarations.forEach(function (d) { walkPatDefaults(d.id, scope); walk(d.init, scope); }); return;
      default:
        Object.keys(node).forEach(function (k) { if (k !== 'type') walkAny(node[k], scope); });
    }
  }
  function walkAny(v, scope) { if (Array.isArray(v)) v.forEach(function (c) { walkAny(c, scope); }); else if (v && typeof v.type === 'string') walk(v, scope); }
  function walkPatDefaults(p, scope) {   // 解构默认值、计算键里可能有引用
    if (!p) return;
    switch (p.type) {
      case 'ObjectPattern': p.properties.forEach(function (q) { if (q.type === 'RestElement') walkPatDefaults(q.argument, scope); else { if (q.computed) walk(q.key, scope); walkPatDefaults(q.value, scope); } }); break;
      case 'ArrayPattern': p.elements.forEach(function (q) { walkPatDefaults(q, scope); }); break;
      case 'RestElement': walkPatDefaults(p.argument, scope); break;
      case 'AssignmentPattern': walkPatDefaults(p.left, scope); walk(p.right, scope); break;
    }
  }
  // main 分析：读名录那句（await loadPeople()）之前已经跑完的语句，对「读不读名录」没影响，不算；只留其中定义的函数（之后可能被调用）
  let loadPos = -1;
  const isFnInit = function (d) { return d.init && FN[d.init.type]; };
  const stmtOk = function (s, scope) {
    if (loadPos < 0 || s.end > loadPos || s.type === 'FunctionDeclaration') return true;
    if (s.type === 'VariableDeclaration') { s.declarations.forEach(function (d) { if (isFnInit(d)) walk(d.init, scope); }); }
    return false;
  };
  function walkBlock(stmts, scope) {
    blockDecls(stmts, []).forEach(function (n) { scope.names.add(n); });
    stmts.forEach(function (s) { if (stmtOk(s, scope)) walk(s, scope); });
  }
  const refsOf = function (node) { const set = new Set(); sinkStack.push(set); walk(node, top); sinkStack.pop(); return set; };

  // ---------- 顶层节点与引用图 ----------
  const nodes = {};   // name -> Set(refs)
  const addRefs = function (name, set) { (nodes[name] = nodes[name] || new Set()); set.forEach(function (r) { nodes[name].add(r); }); };
  let mainFn = null;
  ast.body.forEach(function (s) {
    if (s.type === 'FunctionDeclaration') addRefs(s.id.name, refsOf(s));
    else if (s.type === 'ClassDeclaration') addRefs(s.id.name, refsOf(s));
    else if (s.type === 'VariableDeclaration') {
      s.declarations.forEach(function (d) {
        const r = new Set(); sinkStack.push(r); walkPatDefaults(d.id, top); walk(d.init, top); sinkStack.pop();
        patNames(d.id, []).forEach(function (n) { addRefs(n, r); });
      });
    } else if (s.type === 'ExpressionStatement' && s.expression.type === 'AssignmentExpression' && /^exports\.main$/.test(src.slice(s.expression.left.start, s.expression.left.end))) {
      mainFn = s.expression.right;
    } else {
      // 其他顶层语句（块、赋值、调用）：运行在加载期；它改了哪个顶层名（x.y = …、x = …、x.y.z = …）就把引用记到那个名下
      const r = refsOf(s);
      const roots = new Set();
      (function find(n) {
        if (!n || typeof n.type !== 'string') return;
        if (n.type === 'AssignmentExpression') { let t = n.left; while (t && t.type === 'MemberExpression') t = t.object; if (t && t.type === 'Identifier' && topNames.has(t.name)) roots.add(t.name); }
        Object.keys(n).forEach(function (k) { const v = n[k]; if (Array.isArray(v)) v.forEach(find); else if (v && typeof v.type === 'string') find(v); });
      })(s);
      roots.forEach(function (n) { addRefs(n, r); });
    }
  });
  if (!mainFn) throw new Error('没找到 exports.main');

  // ---------- 污染：直接读 PEOPLE 的（loadPeople 本身与 PEOPLE 声明除外）及一切引用到它们的 ----------
  const tainted = new Map();   // name -> 为什么（引用链上的下一个）
  Object.keys(nodes).forEach(function (n) { if (n !== 'loadPeople' && n !== 'PEOPLE' && n !== 'PEOPLE_AT' && n !== 'PEOPLE_TTL' && nodes[n].has('PEOPLE')) tainted.set(n, 'PEOPLE'); });
  for (let ch = true; ch;) {
    ch = false;
    Object.keys(nodes).forEach(function (n) {
      if (tainted.has(n) || n === 'loadPeople') return;
      for (const r of nodes[n]) if (tainted.has(r)) { tainted.set(n, r); ch = true; break; }
    });
  }

  // ---------- main 分段 ----------
  const common = new Set();
  const segs = {};   // 动作名 -> Set(refs)
  const segFor = function (a) { return (segs[a] = segs[a] || new Set()); };
  const actOf = function (t) {   // 测试表达式纯粹是 action === 'x' 的 || 组合 → 动作名列表，否则 null
    if (!t) return null;
    if (t.type === 'BinaryExpression' && (t.operator === '===' || t.operator === '==') && t.left.type === 'Identifier' && t.left.name === 'action' && t.right.type === 'Literal' && typeof t.right.value === 'string') return [t.right.value];
    if (t.type === 'LogicalExpression' && t.operator === '||') { const a = actOf(t.left), b = actOf(t.right); return a && b ? a.concat(b) : null; }
    return null;
  };
  hooks.switchCase = function (node, sc) {
    let pend = [];
    node.cases.forEach(function (c) {
      if (c.test) { if (c.test.type === 'Literal' && typeof c.test.value === 'string') pend.push(c.test.value); else { walk(c.test, sc); pend.push(null); } }
      else pend.push(null);   // default：不是明确动作
      if (!c.consequent.length) return;
      const set = new Set(); sinkStack.push(set); c.consequent.forEach(function (s) { walk(s, sc); }); sinkStack.pop();
      const sinks = pend.filter(function (a) { return a !== null; });
      if (pend.indexOf(null) >= 0) set.forEach(function (r) { common.add(r); });   // 与 default 或非字面量标签共用一段 → 并进公共段，保守
      sinks.forEach(function (a) { set.forEach(function (r) { segFor(a).add(r); }); });
      pend = [];
    });
  };
  hooks.ifBranch = function (node) { return actOf(node.test); };
  hooks.ifBranch.seg = function (acts, fn) {
    const set = new Set(); sinkStack.push(set); fn(); sinkStack.pop();
    acts.forEach(function (a) { set.forEach(function (r) { segFor(a).add(r); }); });
  };
  (function find(n) {   // 读名录那句的位置
    if (!n || typeof n.type !== 'string' || loadPos >= 0) return;
    if (n.type === 'ExpressionStatement' && n.expression.type === 'AwaitExpression' && n.expression.argument.type === 'CallExpression' && n.expression.argument.callee.name === 'loadPeople') { loadPos = n.start; return; }
    Object.keys(n).forEach(function (k) { const v = n[k]; if (Array.isArray(v)) v.forEach(find); else if (v && typeof v.type === 'string') find(v); });
  })(mainFn);
  if (loadPos < 0) throw new Error('main 里没找到 await loadPeople()');
  sinkStack.push(common);
  walk(mainFn, top);
  sinkStack.pop();
  hooks.switchCase = null; hooks.ifBranch = null;

  const blockers = function (set) { const out = []; set.forEach(function (r) { if (r === 'PEOPLE' || tainted.has(r)) out.push(r); }); return out; };
  const commonBlock = blockers(common);
  const clean = [], explain = {};
  Object.keys(segs).forEach(function (a) {
    const b = commonBlock.concat(blockers(segs[a]));
    if (WENXI_CHAIN.test(a)) { explain[a] = ['闻喜库链路：照旧读名录（问084-⑬）']; return; }
    if (!b.length) clean.push(a); else explain[a] = b;
  });
  return { clean: clean.sort(), commonBlock: commonBlock, explain: explain, tainted: tainted, nActs: Object.keys(segs).length };
}

// 2026-10-18 问084-⑬：闻喜库（wxtask、millstock 链）的动作一律不进免读名单，运行路径也照旧读名录
const WENXI_CHAIN = /wenxi|wxtask|millstock|warehousebill/i;

function render(src) {
  const acts = routeActs(src);
  const an = analyze(src);
  const lines = [];
  lines.push('// 由 tools/gen_route_meta.js 生成，请勿手改。重新生成：node --expose-internals tools/gen_route_meta.js；核对：加 --check。');
  lines.push('// 2026-10-18 问084-⑨⑩：ROUTE_ACTS＝分发里的动作名（审计动作名白名单）；NO_PEOPLE_ACTS＝跑全程都碰不到名录 PEOPLE 的动作（main 不为它们读 users 全表）。');
  lines.push('module.exports = {');
  lines.push('  ROUTE_ACTS: {');
  Object.keys(acts).sort().forEach(function (a, i, arr) { lines.push("    " + a + ': 1' + (i < arr.length - 1 ? ',' : '')); });
  lines.push('  },');
  lines.push('  NO_PEOPLE_ACTS: {');
  an.clean.forEach(function (a, i) { lines.push('    ' + a + ': 1' + (i < an.clean.length - 1 ? ',' : '')); });
  lines.push('  }');
  lines.push('};');
  return { text: lines.join('\n') + '\n', an: an, acts: acts };
}

if (require.main === module) {
  const src = fs.readFileSync(SRC, 'utf8');
  const r = render(src);
  const argv = process.argv.slice(2);
  if (argv.indexOf('--explain') >= 0) {
    const want = argv[argv.indexOf('--explain') + 1];
    console.log('公共段挡路：' + (r.an.commonBlock.join('、') || '无'));
    Object.keys(r.an.explain).filter(function (a) { return !want || want[0] === '-' || a === want; }).forEach(function (a) { console.log(a + ' <- ' + r.an.explain[a].map(function (n) { return n + (r.an.tainted.get(n) ? '→' + r.an.tainted.get(n) : ''); }).join('、')); });
    console.log('动作 ' + r.an.nActs + ' 个，可免读名录 ' + r.an.clean.length + ' 个');
  } else if (argv.indexOf('--check') >= 0) {
    let cur = ''; try { cur = fs.readFileSync(OUT, 'utf8'); } catch (e) { /* 缺文件按不一致 */ }
    if (cur !== r.text) { console.error('✗ route_meta.js 和 index.js 对不上，请重新生成：node --expose-internals tools/gen_route_meta.js'); process.exit(1); }
    console.log('✓ route_meta.js 与 index.js 一致（动作 ' + Object.keys(r.acts).length + ' 个，免读名录 ' + r.an.clean.length + ' 个）');
  } else {
    fs.writeFileSync(OUT, r.text);
    console.log('已写 ' + path.relative(ROOT, OUT) + '：动作 ' + Object.keys(r.acts).length + ' 个，免读名录 ' + r.an.clean.length + ' 个');
  }
}
module.exports = { routeActs: routeActs, render: render };
