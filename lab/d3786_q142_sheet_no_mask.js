// d3786 · 问142：半屏不要存在遮罩（用户原话「再次检查遮罩。半屏不要存在遮罩」）
// 静态扫：全站每个半屏的遮罩层——无 backdrop-filter、背景透明、无渐变盖内容；半屏自己的中性玻璃（.sheet 本体、::before 折射环、::after 顶高光）还在；
// 底部渐进模糊（fade-blur）在半屏开着时不出层（sheetgate 计数＋各页自挂 fade-blur 的 wx:if 排除半屏开着）；
// 与居中对话框共用遮罩类的三处（aimem .scrim、aiask/hist .hmk、loss-confirm .lc-mask）：半屏用的基础类透明，对话框用修饰类 sdg／hdim／lc-dm 保留压暗；
// 冻结：pages/wxtask、pages/millstock 与 utils/role.js 零差异（只列不改）。
// 反证：每一类遮罩各把 模糊／压暗／渐变 加回一次，必须红（子进程环境变量 D3786_MUT）。
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const MUT = process.env.D3786_MUT || '';

// 变异表：[名, 文件, 在该文件内追加的 CSS 或 [旧, 新]]
const MUTS = [];
const addCss = (name, file, css) => MUTS.push([name, file, css]);
// 每个遮罩类的反证：compute 在下面 MASKS 生成后补
const MASKS = [
  // [文件, 选择器正则（整条选择器文本）, 备注]
  ['components/sheet/index.wxss', /^\.sheet-mask(\.lite|\.tall)?$/, '通用半屏壳（四十多个页面共用）'],
  ['components/ai-confirm/index.wxss', /^\.acf-mask(\.lite)?$/, 'AI 确认半屏'],
  ['pages/aiask/index.wxss', /^(\.page\.v8\.lite )?\.scrim$/, 'AI 问答各半屏'],
  ['pages/aiask/snap/index.wxss', /^\.scrim$/, '快照半屏'],
  ['pages/aiask/hist/sess/index.wxss', /^\.sc3$/, '历史会话半屏'],
  ['pages/aigrant/index.wxss', /^(\.lite )?\.sc3$/, 'AI 额度半屏'],
  ['pages/prices/index.wxss', /^\.bd-dim$/, '价差明细半屏'],
  ['pages/aistats/index.wxss', /^\.(qmask|rsmask)$/, 'AI 成效质检／运行状态半屏'],
  ['pages/aitrade/remind.wxss', /^\.mask$/, '提醒半屏'],
  ['pages/aitrade/detail.wxss', /^\.mask$/, '智能体详情半屏'],
  ['pages/detail/index.wxss', /^\.actconfirm-mask(\.lite)?$/, '详情批准／驳回确认半屏'],
  ['pages/inventory/index.wxss', /^\.mask$/, '库存批次半屏'],
  ['pages/list/index.wxss', /^(\.v2 )?\.(dmask|xmask)$/, '流水页半屏'],
  ['pages/plandraft/index.wxss', /^\.mask$/, '提计划草稿半屏'],
  ['pages/stock/index.wxss', /^\.kmask$/, '看板 KPI 半屏（遮罩可改，首屏不动）'],
  ['pages/import/index.wxss', /^\.ovr-mask$/, '导入覆盖半屏'],
  ['pages/docedit/index.wxss', /^\.mask$/, '单据编辑半屏'],
  ['pages/ledgerdraft/index.wxss', /^(\.lite )?\.sc3$/, '流水草稿分享／备注半屏'],
  ['pages/aimem/gate.wxss', /^\.scrim$/, 'AI 记忆闸半屏'],
  // 与对话框共用：基础类（半屏用）必须透明
  ['pages/aimem/index.wxss', /^\.scrim$/, 'AI 记忆半屏（对话框走 .sdg）'],
  ['pages/aiask/hist/index.wxss', /^\.hmk$/, 'AI 历史半屏（删除对话框走 .hdim）'],
  ['components/loss-confirm/index.wxss', /^\.lc-mask(\.lite)?$/, '亏损确认半屏（对话框走 .lc-dm）'],
];
// 对话框修饰类：这些不是半屏，保留压暗，但必须带修饰类，且 wxml 里只有对话框那一处用
const DLG = [
  ['pages/aimem/index.wxss', '.scrim.sdg', 'pages/aimem/index.wxml', 'class="scrim sdg"'],
  ['pages/aiask/hist/index.wxss', '.hmk.hdim', 'pages/aiask/hist/index.wxml', 'class="hmk hdim"'],
  ['components/loss-confirm/index.wxss', '.lc-mask.lc-dm', 'components/loss-confirm/index.wxml', 'lc-dm'],
];
// 页自挂 fade-blur 的 wx:if 里必须排除半屏开着
const FADE_PAGES = [
  ['pages/aiask/index.wxml', /<block wx:if="\{\{seg !== 'today' && (?:seg !== 'mine' && )?!panel && !exportOpen && !drawer && !snapSheet && !plusSheet && !upSheet && !srcSheet\}\}"/],
  ['pages/detail/index.wxml', /wx:if="\{\{ready && !actConfirmOpen &&/],
  ['pages/aitrade/detail.wxml', /wx:if="\{\{!df && !vf &&/],
  ['pages/import/index.wxml', /wx:if="\{\{step === 'ocrConfirm' && !ovrShow\}\}"/],
];

let hit = 0;
const MUTDEF = {
  // 名: [文件, 变换]
  S_BLUR: ['components/sheet/index.wxss', s => s + '\n.sheet-mask{ backdrop-filter:blur(8px); }'],
  S_DIM: ['components/sheet/index.wxss', s => s + '\n.sheet-mask{ background:rgba(36,40,44,.30); }'],
  S_TALL: ['components/sheet/index.wxss', s => s + '\n.sheet-mask.tall{ background:rgba(36,40,44,.46); }'],
  S_FADE: ['components/sheet/index.wxss', s => s + '\n.sheet-mask{ background:linear-gradient(to top,#fff,rgba(255,255,255,0)); }'],
  K_DIM: ['pages/stock/index.wxss', s => s.replace('z-index:50; background:transparent;', 'z-index:50; background:rgba(40,34,28,.28);')],
  D_DIM: ['pages/list/index.wxss', s => s + '\n.dmask{ background:rgba(30,26,22,.40); }'],
  X_BLUR: ['pages/list/index.wxss', s => s + '\n.xmask{ backdrop-filter:blur(8px); }'],
  Q_DIM: ['pages/aistats/index.wxss', s => s + '\n.qmask{ background:rgba(30,26,22,.42); }'],
  A_BLUR: ['components/ai-confirm/index.wxss', s => s + '\n.acf-mask{ backdrop-filter:blur(6px); }'],
  L_DIM: ['pages/ledgerdraft/index.wxss', s => s + '\n.sc3{ background:rgba(30,34,38,.32); }'],
  SC_DIM: ['pages/aiask/index.wxss', s => s + '\n.scrim{ background:rgba(30,26,22,.4); }'],
  M_DIM: ['pages/inventory/index.wxss', s => s + '\n.mask{ background:rgba(0,0,0,.3); }'],
  LC_DIM: ['components/loss-confirm/index.wxss', s => s + '\n.lc-mask{ background:rgba(37,39,42,.40); }'],
  G_OFF: ['components/fade-blur/index.js', s => s.replace('gate.n === 0 && ', '')],
  F_DET: ['pages/detail/index.wxml', s => s.replace('!actConfirmOpen && ', '')],
  F_ASK: ['pages/aiask/index.wxml', s => s.replace(' && !srcSheet}}', '}}')],
  SH_NOGATE: ['components/sheet/index.js', s => s.replace('this._gHold(); ', '')],
  DLG_NOMOD: ['pages/aimem/index.wxml', s => s.replace('class="scrim sdg"', 'class="scrim"')],
  FROZEN_WX: null, // 冻结类反证由 git 子进程单独做，见下
};

if (!MUT && !process.env.D3786_CHILD) {
  let F = 0;
  // 问1081-44-06 退补二：任何一次子进程红，原始 stdout／stderr／退出码／信号整份落盘到 日志目录，并把路径打出来（下次红凭原文追根因）
  const LOGDIR = process.env.D3786_LOGDIR || '/Volumes/尿袋/草稿/日志';
  const keep = [];
  const run = m => { const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D3786_CHILD: '1', D3786_MUT: m }), encoding: 'utf8', timeout: 240000 }); keep.push({ m, r }); return r; };
  const dump = () => {
    try { fs.mkdirSync(LOGDIR, { recursive: true }); } catch (e) {}
    const f = LOGDIR + '/d3786-' + new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + process.pid + '.txt';
    fs.writeFileSync(f, keep.map(x => '══ 子进程 MUT=' + JSON.stringify(x.m) + ' status=' + x.r.status + ' signal=' + x.r.signal + (x.r.error ? ' error=' + x.r.error.message : '') + ' ══\n--stdout--\n' + (x.r.stdout || '') + '\n--stderr--\n' + (x.r.stderr || '') + '\n').join('\n'));
    return f;
  };
  const g = run(''); process.stdout.write(g.stdout + g.stderr); if (g.status !== 0) F++;
  if (process.env.D3786_SELFTEST) { process.stdout.write('\n❌ 故意红（自检）\n'); keep[0].r.stdout += '\n❌ 故意红（自检）\n'; F++; }
  console.log('\n══ 反证（把模糊／压暗／渐变／漏闸加回去，必须红）══');
  Object.keys(MUTDEF).filter(k => MUTDEF[k]).forEach(k => {
    const m = run(k), o = m.stdout + m.stderr, red = (o.match(/❌/g) || []).length, miss = /MUT_HIT=0/.test(o);
    const good = red > 0 && !miss && m.status !== 0; if (!good) F++;
    console.log((good ? '  ✅ ' : '  ❌ ') + k + ' → 必须红：' + red + ' 条红' + (miss ? '（没找到要改的那处）' : ''));
  });
  const lf = F ? dump() : '';
  console.log(F ? '\n❌ d3786 有 ' + F + ' 处不对' + (lf ? '；原始输出已落盘：' + lf : '') : '\n✅ d3786 全过'); process.exit(F ? 1 : 0);
}

let fail = 0;
const ok = (n, c) => { if (!c) fail++; console.log((c ? '  ✅ ' : '  ❌ ') + n); };
const read = f => {
  let s = fs.readFileSync(path.join(MP, f), 'utf8');
  const d = MUTDEF[MUT];
  if (d && d[0] === f) { const t = d[1](s); if (t !== s) hit++; s = t; }
  return s;
};
const rules = css => { const out = []; css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/([^{}]+)\{([^{}]*)\}/g, (_, sel, body) => { sel.split(',').forEach(x => out.push({ sel: x.trim().replace(/\s+/g, ' '), body: body.trim() })); return ''; }); return out; };

console.log('══ 一、遮罩层：无模糊、背景透明、无渐变 ══');
MASKS.forEach(([f, re, note]) => {
  const rs = rules(read(f)).filter(r => re.test(r.sel));
  const bad = [];
  rs.forEach(r => {
    if (/backdrop-filter\s*:\s*(?!none)/.test(r.body) || /-webkit-backdrop-filter\s*:\s*(?!none)/.test(r.body)) bad.push(r.sel + ' 有模糊');
    if (/gradient\s*\(/.test(r.body)) bad.push(r.sel + ' 有渐变');
    const bg = (r.body.match(/(?:^|;)\s*background(?:-color)?\s*:\s*([^;]+)/) || [])[1];
    if (bg !== undefined && !/^(transparent|none|rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0?\.?0*\s*\))\s*(!important)?$/.test(bg.trim())) bad.push(r.sel + ' 背景 ' + bg.trim());
  });
  ok(f + '（' + note + '）：命中 ' + rs.length + ' 条遮罩规则，' + (bad.length ? '越界：' + bad.join('；') : '均无模糊、无压暗、无渐变'), rs.length > 0 && bad.length === 0);
});

console.log('\n══ 二、壳的中性玻璃本体还在（问110／111 不退）══');
{
  const w = read('components/sheet/index.wxss'), rs = rules(w);
  const sh = rs.filter(r => r.sel === '.sheet');
  ok('.sheet 本体有 backdrop-filter 模糊', sh.some(r => /backdrop-filter\s*:\s*[^;]*blur/.test(r.body)));
  ok('.sheet::before 折射环在', rs.some(r => /^\.sheet(\.\w+)*::before$/.test(r.sel)));
  ok('.sheet::after 顶高光在', rs.some(r => /^\.sheet(\.\w+)*::after$/.test(r.sel)));
  ok('壳没有 tone 染色回流（半屏不加底色，问110）', !/\.sheet\.neutral\.tone-cer\s*\.sheet-band\s*\{[^}]*gradient/.test(w));
  const x = read('components/sheet/index.wxml');
  ok('壳 wxml：遮罩仍在且保留点空白处关闭（bindtap=onMask）与防穿透（catchtouchmove）', /<view class="sheet-mask[^"]*"[^>]*bindtap="onMask"[^>]*catchtouchmove="noop"/.test(x));
  ok('壳 wxml 内没有挂 fade-blur 或任何渐变层', !/fade-blur|gradient/.test(x));
}

console.log('\n══ 三、与对话框共用遮罩类：半屏透明，对话框走修饰类保留压暗 ══');
DLG.forEach(([cf, sel, wf, mark]) => {
  const rs = rules(read(cf)).filter(r => r.sel === sel);
  ok(cf + ' 对话框修饰类 ' + sel + ' 有压暗', rs.length > 0 && rs.some(r => /background\s*:\s*rgba/.test(r.body)));
  ok(wf + ' 对话框处用到 ' + mark, read(wf).indexOf(mark) >= 0);
});

console.log('\n══ 四、底部渐进模糊不盖半屏 ══');
{
  const gate = fs.readFileSync(path.join(MP, 'utils/sheetgate.js'), 'utf8');
  ok('utils/sheetgate.js 计数器在', /module\.exports\s*=\s*\{\s*n:\s*0\s*\}/.test(gate));
  const fj = read('components/fade-blur/index.js');
  ok('fade-blur：半屏开着（gate.n>0）不出层', /require\('\.\.\/\.\.\/utils\/sheetgate\.js'\)/.test(fj) && /gate\.n === 0 &&/.test(fj));
  const sj = read('components/sheet/index.js');
  ok('sheet：显示时挂闸、收起／卸载放闸', /vis\(v\) \{ if \(v\) \{ this\._tbHold\(\); this\._gHold\(\); \}/.test(sj) && /detached\(\) \{[^}]*this\._gRelease\(\)/.test(sj) && /gate\.n \+= 1/.test(sj) && /gate\.n = Math\.max\(0, gate\.n - 1\)/.test(sj));
  FADE_PAGES.forEach(([f, re]) => ok(f + '：页自挂 fade-blur 的条件已排除半屏开着', re.test(read(f))));
}

console.log('\n══ 五、封闭世界：除白名单外，全站再没有半屏遮罩带压暗／模糊 ══');
{
  // 非半屏白名单：居中对话框、全屏层；以及冻结区
  const SKIP_FILE = /^(pages\/wxtask|pages\/millstock)\//;
  const NOT_HALF = [/\.okmask/, /\.lc-dlg/, /\.hdg/, /\.es\b/, /\.fulle/, /\.recv/, /\.sdg\b/, /\.hdim\b/, /\.lc-dm\b/];
  const MASKNAME = /(^|[ .])(?:[\w-]*mask|scrim|sc3|bd-dim|hmk)(?![\w-])/;
  const covered = new Set(MASKS.map(m => m[0]));
  const walk = d => fs.readdirSync(path.join(MP, d), { withFileTypes: true }).flatMap(x => x.isDirectory() ? (x.name === 'node_modules' ? [] : walk(d ? d + '/' + x.name : x.name)) : [d ? d + '/' + x.name : x.name]);
  const files = walk('').filter(f => /\.wxss$/.test(f) && !SKIP_FILE.test(f));
  const strays = [];
  files.forEach(f => {
    rules(read(f)).forEach(r => {
      if (!MASKNAME.test(r.sel) || NOT_HALF.some(re => re.test(r.sel))) return;
      if (covered.has(f) && MASKS.some(m => m[0] === f && m[1].test(r.sel))) return;
      const dim = /backdrop-filter\s*:\s*(?!none)/.test(r.body) || /background(?:-color)?\s*:\s*rgba\(\s*\d+\s*,\s*\d+\s*,\s*\d+\s*,\s*0?\.\d*[1-9]/.test(r.body) || /gradient\s*\(/.test(r.body);
      if (dim) strays.push(f + ' ' + r.sel);
    });
  });
  ok('扫 ' + files.length + ' 个 wxss，名字带 mask／scrim 且带压暗或模糊的非白名单规则：' + (strays.length ? strays.join('；') : '无'), strays.length === 0);
}

console.log('\n══ 六、冻结区零差异（只列不改）══');
{
  const dif = p => cp.execFileSync('git', ['--no-optional-locks', 'diff', '--stat', 'HEAD', '--', p], { cwd: ROOT, encoding: 'utf8', timeout: 60000 }).trim();
  // 问1081-44-06 防闪：并行跑时 git diff 顺手刷新索引会争 index.lock（本机加锁实测旧版也过，未能复现红）；只读查询改 --no-optional-locks，子进程限时 120→240 秒防整机满载误超时
  ['miniprogram/pages/wxtask', 'miniprogram/pages/millstock', 'miniprogram/utils/role.js'].forEach(p => ok(p + ' 相对 HEAD 零差异', dif(p) === ''));
}

if (MUT && hit === 0) console.log('  ❌ MUT_HIT=0');
console.log(fail ? '\n❌ d3786 有 ' + fail + ' 项不对' : '\n✅ d3786 正例全过');
process.exit(fail ? 1 : 0);
