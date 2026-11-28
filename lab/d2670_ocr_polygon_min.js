// d2670 · ocr.readText 的坐标取多边形真实最小值，toLines 才能按行分开
// 旧写法 Math.min(...xs, 0) || 0 对正坐标恒得 0，整页每格 y 都是 0，toLines 把整页并成一行。
// 正例：多行 Polygon 桩（每行两格、三行、坐标全为正），readText 的 x、y 是真实最小值，toLines 得 3 行且每行按 x 排；空 Polygon 取 0；负坐标取真实负值
// 反证：用 D2670_MUT=<k> 重跑本文件（child），撤掉修复，必须有断言变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const MUT = process.env.D2670_MUT || '';
const root = path.join(__dirname, '..');
const OCR = 'cloudfunctions/ai/ocr.js';
const MUTS = {
  old_x: [OCR, 'x: xs.length ? Math.min(...xs) : 0,', 'x: Math.min(...xs, 0) || 0,'],
  old_y: [OCR, 'y: ys.length ? Math.min(...ys) : 0,', 'y: Math.min(...ys, 0) || 0,']
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
require('./load');
const { stub } = require('./load');
const ocr = require(path.join(root, OCR));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const box = (t, x, y, w, h) => ({ DetectedText: t, Polygon: [{ X: x, Y: y }, { X: x + w, Y: y }, { X: x + w, Y: y + h }, { X: x, Y: y + h }] });
(async () => {
  stub.downloadFile = async () => ({ fileContent: Buffer.from('x') });
  // 三行，每行两格，坐标全为正；故意把后一行的格排在前面，toLines 要自己按 y、x 排
  const dets = [
    box('规格', 300, 140, 80, 24), box('第三行', 40, 140, 80, 24),
    box('数量', 300, 20, 80, 24), box('第一行', 40, 20, 80, 24),
    box('重量', 300, 80, 80, 24), box('第二行', 40, 80, 80, 24)
  ];
  ocr._setClient({ GeneralBasicOCR: async () => ({ TextDetections: dets }) });
  const cells = await ocr.readText('cloud://x/1.jpg');
  const by = t => cells.find(c => c.text === t) || {};
  ok(by('第一行').x === 40 && by('第一行').y === 20 && by('第三行').y === 140 && by('数量').x === 300, '1 readText 的 x、y 是多边形真实最小值（正坐标不再恒为 0；实得 第一行 ' + by('第一行').x + ',' + by('第一行').y + '、第三行 y ' + by('第三行').y + '）');
  ok(by('第一行').w === 80 && by('第一行').h === 24, '2 宽高照旧（最大减最小）');
  const lines = ocr.toLines(cells);
  ok(lines.length === 3 && lines[0] === '第一行  数量' && lines[1] === '第二行  重量' && lines[2] === '第三行  规格', '3 toLines 按行分开、行内按 x 排（实得 ' + JSON.stringify(lines) + '）');
  // 空 Polygon 取 0，不抛错
  ocr._setClient({ GeneralBasicOCR: async () => ({ TextDetections: [{ DetectedText: '无坐标' }, { DetectedText: '空多边形', Polygon: [] }] }) });
  const e = await ocr.readText('cloud://x/2.jpg');
  ok(e.length === 2 && e.every(c => c.x === 0 && c.y === 0 && c.w === 0 && c.h === 0), '4 没有 Polygon 或为空：x、y、宽、高都取 0');
  // 负坐标（略微越界的识别框）取真实负值，不被夹成 0
  ocr._setClient({ GeneralBasicOCR: async () => ({ TextDetections: [box('越界', -6, -4, 50, 20)] }) });
  const n = await ocr.readText('cloud://x/3.jpg');
  ok(n.length === 1 && n[0].x === -6 && n[0].y === -4 && n[0].w === 50 && n[0].h === 20, '5 负坐标取真实最小值（实得 ' + n[0].x + ',' + n[0].y + '）');
  if (MUT) { console.log(bad ? '\n有失败 ' + bad : '\n全部通过'); process.exit(bad ? 1 : 0); }
  if (bad) { console.log('\n正例有失败 ' + bad + '，不跑反证'); process.exit(1); }
  console.log('\n--- 反证（撤掉修复，必须有断言变红）---');
  const names = Object.keys(MUTS); let red = 0;
  for (const k of names) {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2670_MUT: k }), cwd: root, encoding: 'utf8' });
    const isRed = r.status !== 0 && /❌/.test(r.stdout || '');
    if (isRed) red++;
    console.log((isRed ? '  ✅ ' : '  ❌ ') + '反证 ' + k + (isRed ? ' → 变红：' + r.stdout.split('\n').filter(l => /❌/.test(l)).map(l => l.replace(/^\s*❌\s*/, '')).join('；').slice(0, 120) : '（没变红）' + String(r.stdout).slice(-120)));
  }
  console.log((red === names.length ? '✅' : '❌') + ' d2670 反证 ' + red + '/' + names.length + ' 全红');
  process.exit(red === names.length ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
