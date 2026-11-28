// 问085-d4：降级（.lite）帧里用 !important 把主按钮压回深绿的三处，改走 K 青瓷主档；并加全站守卫：非冻结页不许再有 !important 深绿底。
const fs = require('fs'), path = require('path');
const K = require('./_kcheck.js'); const { ruleSpec } = K;
const NEED = ['background:var(--kbp)', '!important'];
// 11-01 问351（审核裁定）：提货页降级帧主按钮改指定稿黑 #21201C（!important 仍必须在，压过全局），尺度不降
// 11-02 问419 清红二1102 项4：全站黑主钮横扫改青瓷（同 8bf01582），降级帧同向重钉为青瓷实底 #D6E6E0（!important 仍必须在），另钉青瓷字、且不许再有黑底
// 11-15 问1081-38：问1044 主钮中性（35b300c30）降级帧实底改 #FAF8F4，字色 var(--cel-ink) 与底分两条规则，各自钉
const NEEDK = ['background:#FAF8F4', '!important'];
const NEEDKC = ['color:var(--cel-ink)'];
const specs = [
  ruleSpec('pages/pickup-tool/index.wxss', '.page.v22.lite .pbtn.main', NEEDK, 'K05-18 pickup-tool 降级帧主按钮走青瓷实底'),
  ruleSpec('pages/planexport/index.wxss', '.page.v22.lite .pbtn.main', NEEDK, 'K05-19 planexport 降级帧主按钮走青瓷实底'),
  ruleSpec('pages/pickup-tool/index.wxss', '.page.v22.lite .pbtn.main', NEEDKC, 'K05-18 pickup-tool 降级帧主按钮青瓷字'),
  ruleSpec('pages/planexport/index.wxss', '.page.v22.lite .pbtn.main', NEEDKC, 'K05-19 planexport 降级帧主按钮青瓷字'),
  ruleSpec('pages/list/index.wxss', '.page.v2.lite .dsheet .dbtn.in', NEED, 'list 出入库弹层降级帧主按钮走青瓷'),
  ruleSpec('pages/list/index.wxss', '.page.v2.lite .dsheet .dbtn.out', NEED, 'list 出入库弹层降级帧（出）走青瓷'),
];
// 全站守卫：背景是深绿 hex 且带 !important 的规则，非冻结页必须为 0
const DEEP = /background(?:-color)?\s*:\s*#(?:4B5F54|46594E|536C55|486048|5E785E|4E6B4E|3E5A4A|5A7064)\b[^;]*!important/i;
const FROZEN = ['pages/wxtask/', 'pages/millstock/', 'custom-tab-bar/'];
function walk(d, o) { for (const n of fs.readdirSync(d)) { const p = path.join(d, n); if (n === 'node_modules') continue; const st = fs.statSync(p); if (st.isDirectory()) walk(p, o); else if (n.endsWith('.wxss')) o.push(p); } return o; }
const files = walk(K.MP, []).map(p => path.relative(K.MP, p)).filter(f => !FROZEN.some(x => (f + '/').includes(x)));
const bad = (f, t) => K.rules(t === undefined ? K.read(f) : t).filter(r => DEEP.test(r.body)).map(r => f + ' ' + r.sels.join(','));
K.main('d2881', specs, ok => {
  ok(files.length > 100, '扫描面够大：' + files.length + ' 个 wxss');
  const all = files.flatMap(f => bad(f));
  ok(all.length === 0, '全站无 !important 深绿底规则' + (all.length ? '：' + all.join(' ｜ ') : ''));
  ok(bad('x', '.a .b{ background:#536C55 !important; }').length === 1, '反证：注入 !important 深绿底 → 守卫报红');
  ok(bad('x', '.a .b{ background:var(--kbp) !important; }').length === 0, '正例：!important 青瓷主档不误报');
  ok(files.includes('pages/wxtask/index.wxss') === false, '闻喜库 wxtask 不在扫描面');
  // 问419：提货／导出降级帧主钮不许再有定稿黑底
  const LBLK = /#21201C|#3A3935|var\(--sand-12\)/;
  const liteBlack = t => K.rules(t).filter(r => r.sels.some(x => x === '.page.v22.lite .pbtn.main') && LBLK.test(r.body)).length;
  for (const f of ['pages/pickup-tool/index.wxss', 'pages/planexport/index.wxss']) {
    ok(liteBlack(K.read(f)) === 0, f + ' 降级帧主钮无定稿黑底');
    ok(liteBlack(K.read(f) + '\n.page.v22.lite .pbtn.main{ background:#21201C !important; }') === 1, '反证：' + f + ' 注入降级黑底 → 报红');
  }
});
