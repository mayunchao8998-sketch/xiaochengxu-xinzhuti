// 他页子号图：取页面真实 wxss＋真实 wxml 里的控件（真类名、真文案），渲染在页面根类（vN page）下；改后只追加预览覆盖层。
// 非整页渲染（整页需逐页造数据，lenient 占位渲染命中不到条件分支里的按钮）——清单里如实写明。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MP = path.resolve(__dirname, '../../../../../miniprogram'); const K = require('./kover.js'); const SC = K.SCHEME.B;
const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
// [子号, 页面名, 路由, [控件需要的类名组...], 兜底文案[]]
const ITEMS = require('./ksub_items.js');
const css = f => { try { return fs.readFileSync(path.join(MP, f), 'utf8'); } catch (e) { return ''; } };
const clean = s => s.replace(/\{\{[^}]*\}\}/g, ' ').replace(/\s+/g, ' ').trim();
function textOf(inner, fb) {
  const m = inner.replace(/\s+/g, ' ');
  return m.replace(/\{\{([^}]*)\}\}/g, (_, e) => { const q = [...e.matchAll(/'([^']*)'/g)].map(x => x[1]); return q.length ? q[q.length - 1] : (fb || '示例'); }).trim();
}
function pick(wxml, classes, fb) {
  const re = /<(view|button|text)\b([^>]*)>/g; let m;
  while ((m = re.exec(wxml))) {
    const cm = m[2].match(/class="([^"]*)"/); if (!cm) continue; const cls = clean(cm[1]).split(' ');
    if (!classes.every(c => cls.includes(c))) continue;
    if (/\/\s*$/.test(m[2])) continue;
    let depth = 1, pos = re.lastIndex; const t = m[1]; const rr = new RegExp('<(/?)' + t + '\\b[^>]*>', 'g'); rr.lastIndex = pos; let x;
    while ((x = rr.exec(wxml))) { depth += x[1] ? -1 : 1; if (!depth) break; }
    const inner = wxml.slice(pos, x ? x.index : pos).replace(/<!--[\s\S]*?-->/g, '');
    return { tag: t, cls: cls.join(' '), html: textOf(inner, fb) };
  }
  return null;
}
const jobs = [], meta = [];
const CNT = { K08: 2 }; const DEAD = [];
for (const [id0, name, route, groups, fbs, opts0] of ITEMS) {
  const opts = opts0 || {};
  const isComp = route.startsWith('components/');
  const wxml = fs.readFileSync(path.join(MP, route + (route.endsWith('index') || route.includes('opsfix') || route.includes('aitrade') ? '' : '') + '.wxml'), 'utf8');
  const rootM = wxml.match(/<view class="([^"]*)"/); const root = opts.root != null ? opts.root : isComp ? '' : clean(rootM ? rootM[1] : 'page').replace(/\blite\b/, '');
  let els = groups.map((g, i) => pick(wxml, g, (fbs || [])[i])).filter(Boolean);
  if (opts.force) { const on = els.map(e => Object.assign({}, e, { cls: e.cls + ' ' + opts.force.join(' ') })); els = opts.off ? [].concat(els.map(e => Object.assign({}, e, { nok: 1 })), on) : on; }
  if (!els.length) { console.error('页内无该类节点', route, JSON.stringify(groups)); DEAD.push([route, groups]); continue; }
  const pf = id0.split('-')[0]; CNT[pf] = (CNT[pf] || 1) + 1; const id = pf + '-' + CNT[pf];
  const style = css('app.wxss') + '\n' + css(route + '.wxss');
  const one1 = (e, i) => { const tag = e.tag === 'button' ? 'button' : 'div'; const one = `<${tag} ${e.nok ? '' : 'data-k="1"'} class="${e.cls}" style="margin-bottom:${i + 1 < els.length ? 56 : 0}px">${e.html}</${tag}>`; return opts.wrap ? `<div class="${opts.wrap} kwq" style="background:none;border:0;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none;display:flex;overflow:visible">${one}</div>` : one; };
  // 实机祖先链：opts.chain=[{for:[类名…],open,close}]，命中的元素按原顺序放进同一层祖先里（如 import 的 .pick>.pmain、.import-dock）
  const used = new Set(); const parts = [];
  els.forEach((e, i) => {
    if (used.has(i)) return;
    const ch = (opts.chain || []).find(c => c.for.some(k => e.cls.split(' ').includes(k)));
    if (!ch) { parts.push(one1(e, i)); return; }
    const mem = els.map((x, k) => [x, k]).filter(([x, k]) => !used.has(k) && ch.for.some(c => x.cls.split(' ').includes(c)));
    mem.forEach(([, k]) => used.add(k));
    parts.push(`<div style="margin-bottom:${i + 1 < els.length ? 56 : 0}px">${ch.open}${mem.map(([x, k]) => { const tag = x.tag === 'button' ? 'button' : 'div'; return `<${tag} ${x.nok ? '' : 'data-k="1"'} class="${x.cls}">${x.html}</${tag}>`; }).join('')}${ch.close}</div>`);
  });
  const body = parts.join('');
  const base = `<!doctype html><meta charset=utf-8><style>${style.replace(/rpx/g, 'px').replace(/(^|\}|\*\/)\s*page\s*(,|\{)/g, '$1body$2')}
body{margin:0;width:${process.env.KW||750}px;--tc:168,128,66;--td:122,92,42;background:radial-gradient(circle at 18% 30%,rgba(214,190,140,.55),transparent 42%),radial-gradient(circle at 82% 70%,rgba(150,170,200,.5),transparent 44%),#EFEDE9}#k{padding:72px 36px 40px;box-sizing:border-box}#k>*{box-sizing:border-box}button{width:100%;box-sizing:border-box}.kwq::before,.kwq::after{display:none!important}</style><body><div id="k"><div class="${root}" style="background:none;min-height:0;padding:0;display:block;position:static">${body}</div></div></body>`;
  const sel = (els.filter(e => !e.nok).map(e => '.' + e.cls.split(' ').join('.')).join(','));
  // 逐元素档位：opts.kinds={类名:档}，如 {dbtn:'C'}＝该元素按白玻璃次档；其余按 opts.kind／主档
  const kk = opts.kinds || {}; const live = els.filter(e => !e.nok);
  const kOf = e => { for (const c of Object.keys(kk)) if (e.cls.split(' ').includes(c)) return kk[c]; return opts.kind || 'P'; };
  const ov = [...new Set(live.map(kOf))].map(k => K.sub(SC, live.filter(e => kOf(e) === k).map(e => '.' + e.cls.split(' ').join('.')).join(','), k)).join('\n').replace(/rpx/g, 'px');
  for (const [v, extra] of [['before', ''], ['B', '<style>' + ov + '</style>']]) { const f = path.join(OUT, `${id}__${v}.html`); fs.writeFileSync(f, base + extra); jobs.push(f, f.replace(/\.html$/, '.png')); }
  meta.push({ id, name, route, els: els.map(e => ({ cls: e.cls, label: e.html.replace(/<[^>]*>/g, '') })) });
}
fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify({ meta, DEAD }, null, 1));
for (let i = 0; i < jobs.length; i += 12) cp.spawnSync('node', [path.join(__dirname, 'kshot.js'), ...jobs.slice(i, i + 12)], { stdio: 'inherit', env: Object.assign({}, process.env, { E5C_W: process.env.KW||'750', E5C_H: '300', E5C_RECTS: '#k|[data-k]', E5C_CHECK: '1' }) });
console.log('done', jobs.length / 2);
