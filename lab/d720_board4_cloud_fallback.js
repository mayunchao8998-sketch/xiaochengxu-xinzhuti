// d720 · 看板首屏四幕（白塔、上海三件套、乔家大院、平遥古城）＋建筑外轮廓光带
// 2026-10-06 改写（原因）：用户原话「首页这两个轮播图已经明确不要，为什么还在？还有原来定的乔家大院和平遥，还有外轮廓的灯，怎么都没有」。
//   原 d720 守的是 10-04 方案 d「三张图走云存储，载入成功才换、不然留鹳雀楼／木塔原两幕」。云存储一直没传上，线上永远停在原两幕，
//   正是用户说的毛病。现改为三张图压缩后打进本包（images/board4），原两幕从 pages/stock 删净、不留回退。
//   旧断言「原两幕留在 !b4.on 里」「三张 bindload 才换」「出错退回」随方案作废；换成反方向更严的断言：
//   原两幕一处都不许出现、不许有云地址、不许有载入开关；四幕顺序、本地图、光带、降级、叠法、选择器都逐条守，且每条都做变异。
// ① 页面真本（mkPage）：b4.lite 只看 utils/board4.js 的 lite()，进页就定，不调云、不等图
// ② 静态：wxml／js／utils／wxss／本地图文件
// ③ 死样式清理：lab/deadcss.py 一条都扫不出
// ④ 变异：每个都必须红
const fs = require('fs'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(MP, p), 'utf8');
const W = globalThis.wx;
W.getStorageSync = k => (k === 'user_role' ? 'boss' : '');
W.setStorageSync = () => {}; W.removeStorageSync = () => {}; W.pageScrollTo = () => {};
W.createSelectorQuery = () => ({ select: () => ({ boundingClientRect: () => ({ exec: cb => cb([null]) }) }) });
let cloudFileCalls = 0;
W.cloud.callFunction = async () => ({ result: { ok: false } });
W.cloud.getTempFileURL = async () => { cloudFileCalls++; return { fileList: [] }; };
W.cloud.downloadFile = async () => { cloudFileCalls++; return {}; };

async function page(lite) {
  const pg = mkPage('pages/stock/index.js', { board4Lite: lite, call: async () => [], alert: () => {}, askNotice: async () => true });
  pg.onLoad && pg.onLoad({}); const b4AtLoad = JSON.stringify(pg.data.b4);
  pg.onShow && pg.onShow(); await sleep(60);
  return { pg, b4AtLoad };
}

const IMGS = ['qj.png', 'pj-ink.png', 'pj-b.png'];   // 2026-10-11 真机反馈：真机不渲染本地 webp，三张图改 PNG，下面文件名、文件头、体积上限同步
function scene(wxml, cls) {   // 取某一幕的 wxml 片段（到下一幕或文字层为止）
  const a = wxml.indexOf('<view class="sjh-sc ' + cls); if (a < 0) return '';
  const rest = wxml.slice(a + 10); const n = rest.search(/<view class="sjh-sc |<view class="sjh-txt">/);
  return n < 0 ? rest : rest.slice(0, n);
}
function blockOf(wxss, a, b) { const i = wxss.indexOf(a), j = wxss.indexOf(b); return i >= 0 && j > i ? wxss.slice(i, j) : ''; }

// 2026-10-10：只看文件头 RIFF/WEBP 不够（头对、内容截断照样白图）。真解码一次：python3 + PIL（本机 11.3.0），读回宽高；
// 解不出返回 null；PIL 不在则直接抛，报「环境缺 PIL」而不是悄悄放过。
function decodeWebp(buf) {
  // 审核 10-19：原来走 stdin 灌图，偶发 python 一直卡在 read 等不到 EOF（10 次挂 2 次，整轮全量卡住）；改成写临时文件、传路径，另加 60 秒上限，超时直接报错（算红，不放过）
  const tmp = path.join(require('os').tmpdir(), 'd720_' + process.pid + '_' + Date.now() + '.webp'); fs.writeFileSync(tmp, buf);
  let r; try {
    r = cp.spawnSync('python3', ['-c', 'import sys\ntry:\n from PIL import Image\nexcept Exception:\n sys.stdout.write("NOPIL"); sys.exit(0)\ntry:\n im=Image.open(sys.argv[1]); im.load(); sys.stdout.write("%d,%d"%im.size)\nexcept Exception:\n sys.stdout.write("BAD")', tmp], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 60000, cwd: path.join(MP, 'images/board4') });
  } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
  if (r.error) throw new Error('d720：python3 解码图片超时或起不来（' + r.error.message + '）');   // cwd 放在只有图片的目录，python 不会从当前目录误加载同名模块
  const o = String(r.stdout || '').trim();
  if (o === 'NOPIL') throw new Error('d720：本机 python3 没有 PIL，无法解码图片，请先装 Pillow');
  const m = /^(\d+),(\d+)$/.exec(o); return m ? { w: +m[1], h: +m[2] } : null;
}

function staticChecks(wxml, js, wxss, util, files) {
  const r = [];
  const hero = wxml.slice(wxml.indexOf('<view class="sjhero'), wxml.indexOf('<view class="sjh-txt">'));
  r.push(['首屏一处都没有鹳雀楼、应县木塔（sjh-pav／sjh-pagoda／鹳雀／木塔 类名）', hero.length > 500 && !/sjh-pav|sjh-pagoda|sjh-gq|sjh-mt\b/.test(hero) && !/sjh-pav|sjh-pagoda/.test(wxml)]);
  r.push(['不再有载入开关、预载、云地址（b4.on／b4pre／b4.ids／cloud://／bindload／binderror）', !/b4\.on|b4pre|b4\.ids|cloud:\/\/|bindload=|binderror=/.test(wxml)]);
  const sc = [...hero.matchAll(/<view class="sjh-sc (sjh-s\d)/g)].map(m => m[1]);
  r.push(['恰好四幕，顺序 s1 白塔、s2 上海、s3 乔家、s6 平遥（8 秒一幕节拍沿用原幕序类）', JSON.stringify(sc) === '["sjh-s1","sjh-s2","sjh-s3","sjh-s6"]']);
  const s1 = scene(hero, 'sjh-s1'), s2 = scene(hero, 'sjh-s2'), s3 = scene(hero, 'sjh-s3'), s6 = scene(hero, 'sjh-s6');
  r.push(['第一幕白塔：sjh-ta、sjh-talit、光带 sjh-bd-ta', /sjh-b sjh-ta"/.test(s1) && /sjh-talit/.test(s1) && /sjh-band sjh-bd-ta"/.test(s1)]);
  r.push(['第二幕上海：金茂、环球、上海中心三栋＋三条光带', ['jinmao', 'swfc', 'shtower'].every(k => new RegExp('sjh-b sjh-' + k + '"').test(s2) && new RegExp('sjh-band sjh-bd-' + k + '"').test(s2))]);
  r.push(['第三幕乔家：幕上带 sjh-sc-qj 类（让 .sjh-sc.sjh-sc-qj{transform:none} 命中，不放大 1.18）、本地图 /images/board4/qj.png',
    /^sjh-s3 sjh-sc-qj"/.test(hero.slice(hero.indexOf('<view class="sjh-sc sjh-s3') + 20)) && /<image class="sjh-qj-img" src="\/images\/board4\/qj\.png"/.test(s3)]);
  r.push(['第四幕平遥：本地图 pj-ink、pj-b，驼队、光带 sjh-bd-pj', /<image class="sjh-ink-pj" src="\/images\/board4\/pj-ink\.png"/.test(s6) && /<image class="sjh-pj-b" src="\/images\/board4\/pj-b\.png"/.test(s6) && /sjh-cmr/.test(s6) && /sjh-band sjh-bd-pj"/.test(s6)]);
  r.push(['低端机：.sjhero 带 lite 类', /class="sjhero \{\{b4\.lite \? 'lite' : ''\}\}"/.test(wxml)]);
  r.push(['js：进页就定 b4.lite（只看 board4.lite()），不再有 _b4load／b4Loaded／b4Failed',
    /this\.setData\(\{ b4: \{ lite: require\('\.\.\/\.\.\/utils\/board4\.js'\)\.lite\(\) \} \}\)/.test(js) && !/_b4load|b4Loaded|b4Failed|\.ids\(\)/.test(js)]);
  r.push(['utils/board4.js：只导出 lite，没有云地址表 IDS', /module\.exports\s*=\s*\{\s*lite:\s*lite\s*\}/.test(util) && !/IDS|cloud:\/\//.test(util)]);
  r.push(['三张图在本包 images/board4，都是 PNG（真机不渲染本地 webp）、各不超过 100KB', IMGS.every(n => files[n] && files[n].size > 5000 && files[n].size <= 102400 && files[n].head === 'PNG' && files[n].dec && files[n].dec.w > 0 && files[n].dec.h > 0)]);   // 2026-10-10：dec = 真解码结果
  const blk = blockOf(wxss, '/* ===== BOARD4 begin', '/* ===== BOARD4 end');
  r.push(['wxss：BOARD4 块不带位图、小于 25KB', blk.length > 1000 && blk.length < 25000 && !/data:image\/(webp|png|jpe?g)/.test(blk)]);
  r.push(['wxss：lite 关动效、藏光带', /\.lite \.sjh-band,\.lite \.sjh-qj-bd\{ display:none; \}/.test(blk) && /\.lite \.sjh-qj,\.lite \.sjh-pj-b,\.lite \.sjh-ln\{ animation:none; \}/.test(blk)]);
  r.push(['wxss：乔家图叠法 A（mix-blend-mode:multiply）', /\.sjh-qj-img\{[^}]*mix-blend-mode:multiply/.test(blk)]);
  r.push(['wxss：乔家幕不放大（.sjh-sc.sjh-sc-qj{ transform:none; }）', /\.sjh-sc\.sjh-sc-qj\{ transform:none; \}/.test(blk)]);
  r.push(['wxss：光带底样式 .sjh-band 绝对定位、不吃点击', /\.sjh-band\{ position:absolute; pointer-events:none;/.test(blk)]);
  r.push(['wxss：红灯笼关键帧 sjhqjswing，不与 app.wxss 的 sjhswing 撞', /@keyframes sjhqjswing/.test(blk) && !/@keyframes sjhswing/.test(blk)]);
  const bd = blockOf(wxss, '/* ━━ 看板首屏建筑轮廓（', '/* ━━ 看板首屏建筑轮廓 完');
  const rule = k => { const m = bd.match(new RegExp('\\.sjh-bd-' + k + '\\{[^}]*\\}')); return m ? decodeURIComponent(m[0].replace(/%(?![0-9A-F]{2})/g, '%25')) : ''; };
  r.push(['轮廓块：白塔＋上海四条光带都有，各三层（stroke-dashoffset 动画 3 处），14 秒一圈',
    ['ta', 'jinmao', 'swfc', 'shtower'].every(k => { const t = rule(k); return (t.match(/attributeName='stroke-dashoffset'/g) || []).length === 3 && /dur='14s'/.test(t); })]);
  r.push(['轮廓块：外轮廓线 #9A9285（白塔、上海四栋都换色）', ['sjh-ta', 'sjh-jinmao', 'sjh-swfc', 'sjh-shtower'].every(k => { const m = bd.match(new RegExp('\\.sjhero \\.' + k + '\\{[^}]*\\}')); return m && /%239A9285/.test(m[0]); })]);
  r.push(['轮廓块：减弱动态时不出光带', /prefers-reduced-motion: reduce\)\{ \.sjhero \.sjh-band\{ display:none; \} \}/.test(bd)]);
  return r;
}

(async () => {
  console.log('\n【d720】看板首屏四幕（白塔、上海、乔家、平遥）＋外轮廓光带；原两幕已撤、图在本包');
  console.log('\n══ ① 页面真本 ══');
  let x = await page(false);
  ok(x.b4AtLoad === '{"lite":false}', '普通机：onLoad 当场 b4={lite:false}（' + x.b4AtLoad + '）');
  x = await page(true);
  ok(x.b4AtLoad === '{"lite":true}', '低端机：onLoad 当场 b4={lite:true}（' + x.b4AtLoad + '），和取不取图无关');
  ok(cloudFileCalls === 0, '进页不向云存储取图（getTempFileURL／downloadFile 0 次）');
  ok(typeof x.pg.b4Loaded !== 'function' && typeof x.pg.b4Failed !== 'function', '页面上已没有载入／失败回调');

  console.log('\n══ ② 静态 ══');
  const W0 = rd('pages/stock/index.wxml'), J0 = rd('pages/stock/index.js'), S0 = rd('pages/stock/index.wxss'), U0 = rd('utils/board4.js');
  const F0 = {}; IMGS.forEach(n => { const p = path.join(MP, 'images/board4', n); if (fs.existsSync(p)) { const b = fs.readFileSync(p); F0[n] = { size: b.length, head: b.slice(1, 4).toString(), dec: decodeWebp(b) }; } });
  staticChecks(W0, J0, S0, U0, F0).forEach(([m, c]) => ok(c, m));

  console.log('\n══ ③ 死样式 ══');
  const dc = cp.spawnSync('python3', [path.join(__dirname, 'deadcss.py')], { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8', timeout: 120000 });   // 审核 10-19：同上，不留 stdin、加上限
  if (dc.error) throw new Error('d720：deadcss.py 超时或起不来（' + dc.error.message + '）');
  const out = dc.stdout || '';
  ok(/合计 0 条/.test(out), 'lab/deadcss.py 扫不出死样式（' + out.trim().split('\n').pop() + '）');

  console.log('\n══ ④ 变异：每个都必须红 ══');
  const muts = [
    ['加回鹳雀楼一幕', (w, j, s, u, f) => [w.replace('<view class="sjh-sc sjh-s3', '<view class="sjh-sc sjh-s4"><view class="sjh-b sjh-pav"></view></view>\n    <view class="sjh-sc sjh-s3'), j, s, u, f]],
    ['加回应县木塔类', (w, j, s, u, f) => [w.replace('sjh-talit"></view>', 'sjh-talit"></view><view class="sjh-pagoda"></view>'), j, s, u, f]],
    ['乔家图改回云地址', (w, j, s, u, f) => [w.replace('src="/images/board4/qj.png"', 'src="cloud://e/board4/qj.webp"'), j, s, u, f]],
    ['加回 b4.on 开关', (w, j, s, u, f) => [w.replace('<view class="sjh-sc sjh-s3', '<block wx:if="{{b4.on}}"></block><view class="sjh-sc sjh-s3'), j, s, u, f]],
    ['乔家幕丢 sjh-sc-qj 类（会放大 1.18）', (w, j, s, u, f) => [w.replace('sjh-s3 sjh-sc-qj', 'sjh-s3'), j, s, u, f]],
    ['上海少一条光带', (w, j, s, u, f) => [w.replace('<view class="sjh-band sjh-bd-swfc"></view>', ''), j, s, u, f]],
    ['白塔光带删掉', (w, j, s, u, f) => [w.replace('<view class="sjh-band sjh-bd-ta"></view>', ''), j, s, u, f]],
    ['平遥光带删掉', (w, j, s, u, f) => [w.replace('<view class="sjh-band sjh-bd-pj"></view>', ''), j, s, u, f]],
    ['去掉 lite 类', (w, j, s, u, f) => [w.replace("{{b4.lite ? 'lite' : ''}}", ''), j, s, u, f]],
    ['lite 又挂回载图（加 _b4load）', (w, j, s, u, f) => [w, j + '\n_b4load(){}', s, u, f]],
    ['lite 不在 onLoad 定', (w, j, s, u, f) => [w, j.replace("this.setData({ b4: { lite: require('../../utils/board4.js').lite() } });", ''), s, u, f]],
    ['utils 加回 IDS', (w, j, s, u, f) => [w, j, s, u.replace('module.exports', 'var IDS = {};\nmodule.exports'), f]],
    ['乔家图丢失', (w, j, s, u, f) => [w, j, s, u, Object.assign({}, f, { 'qj.png': undefined })]],
    ['平遥远景图超 100KB', (w, j, s, u, f) => [w, j, s, u, Object.assign({}, f, { 'pj-ink.png': { size: 120000, head: 'PNG', dec: { w: 1, h: 1 } } })]],
    ['头对但解不出（截断的 PNG）', (w, j, s, u, f) => [w, j, s, u, Object.assign({}, f, { 'qj.png': Object.assign({}, f['qj.png'], { dec: decodeWebp(fs.readFileSync(path.join(MP, 'images/board4/qj.png')).slice(0, 2000)) }) })]],
    ['wxss 带回位图', (w, j, s, u, f) => [w, j, s.replace('/* ===== BOARD4 end', '.x{background:url("data:image/webp;base64,AAAA")}\n/* ===== BOARD4 end'), u, f]],
    ['去掉 multiply', (w, j, s, u, f) => [w, j, s.replace('mix-blend-mode:multiply', 'mix-blend-mode:normal'), u, f]],
    ['乔家幕选择器改回不命中', (w, j, s, u, f) => [w, j, s.replace('.sjh-sc.sjh-sc-qj{ transform:none; }', '.sjh-sc-qj{ transform:none; }'), u, f]],
    ['lite 不藏光带', (w, j, s, u, f) => [w, j, s.replace('.lite .sjh-band,.lite .sjh-qj-bd{ display:none; }', '.lite .sjh-qj-bd{ display:none; }'), u, f]],
    ['灯笼关键帧用回 sjhswing', (w, j, s, u, f) => [w, j, s.replace('@keyframes sjhqjswing', '@keyframes sjhswing'), u, f]],
    ['上海中心光带少一层', (w, j, s, u, f) => { const i = s.indexOf('.sjh-bd-shtower{'); const k = s.indexOf("attributeName='stroke-dashoffset'", i); return [w, j, s.slice(0, k) + "attributeName='x'" + s.slice(k + 33), u, f]; }],
    ['金茂外轮廓换回旧色', (w, j, s, u, f) => { const i = s.indexOf('.sjhero .sjh-jinmao{'), e = s.indexOf('}', i); return [w, j, s.slice(0, i) + s.slice(i, e).replace(/%239A9285/g, '%234A463F') + s.slice(e), u, f]; }],
    ['去掉减弱动态', (w, j, s, u, f) => [w, j, s.replace('@media (prefers-reduced-motion: reduce){ .sjhero .sjh-band{ display:none; } }', ''), u, f]]
  ];
  muts.forEach(([n, fn]) => { const m = fn(W0, J0, S0, U0, F0); const r = staticChecks(m[0], m[1], m[2], m[3], m[4]); ok(r.some(y => !y[1]), '变异红：' + n); });

  console.log('\n【d720】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
