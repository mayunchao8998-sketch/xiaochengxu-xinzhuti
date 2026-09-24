// A3 凭证质检的规则部分（不依赖大模型）：
//   · 模糊：灰度图拉普拉斯方差，越小越糊；
//   · 疑似无章：OCR 文字里没有「章」类字样，且红色像素占比很低；
// 章清不清楚、照片里的车和单是否对应，靠看图模型（visionOk 才做），规则层只给「疑似」。
let Jimp = null;
function jimp() {
  if (!Jimp) { const m = require('jimp'); Jimp = m.Jimp || m.default || m; }
  return Jimp;
}

const BLUR_MIN = Number(process.env.AI_BLUR_MIN || 60);      // 方差低于它判「可能模糊」
const RED_MIN = Number(process.env.AI_RED_MIN || 0.0015);   // 红色像素占比低于它，且无章字样 → 疑似无章

async function imageStats(buf) {
  const J = jimp();
  const img = await J.read(buf);
  const w0 = img.bitmap.width;
  if (w0 > 480) img.resize(480, J.AUTO === undefined ? -1 : J.AUTO);
  const { width: W, height: H, data } = img.bitmap;
  const g = new Float32Array(W * H);
  let red = 0;
  for (let i = 0, p = 0; i < W * H; i++, p += 4) {
    const r = data[p], gg = data[p + 1], b = data[p + 2];
    g[i] = 0.299 * r + 0.587 * gg + 0.114 * b;
    if (r > 150 && gg < 110 && b < 110 && r - gg > 60) red++;
  }
  let sum = 0, sq = 0, n = 0;
  for (let y = 1; y < H - 1; y++) {
    for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const lap = g[i - W] + g[i + W] + g[i - 1] + g[i + 1] - 4 * g[i];
      sum += lap; sq += lap * lap; n++;
    }
  }
  const mean = n ? sum / n : 0;
  const variance = n ? sq / n - mean * mean : 0;
  return { width: W, height: H, blurVar: Math.round(variance * 10) / 10, redRatio: Math.round(red / (W * H) * 100000) / 100000 };
}

const STAMP_WORDS = /出库专用章|专用章|公章|业务章|发货专用|合同专用|有限公司.{0,4}章|\(章\)|（章）/;

// kind：'stamp'（盖章单据）/ 'bill'（提货单等单据）/ 'truck'（车头车尾照）
function judge(kind, stats, texts) {
  const issues = [];
  // 走查 M28：技术参数（清晰度方差、分辨率）不给用户看，只说人话；数值仍进日志和留痕
  if (stats.blurVar < BLUR_MIN) issues.push({ code: 'blur', text: '照片有点糊，看不清字，请重拍一张', v: stats.blurVar });
  if (Math.min(stats.width, stats.height) < 300) issues.push({ code: 'small', text: '照片太小看不清，请离近点重拍', v: Math.min(stats.width, stats.height) });
  if (kind === 'stamp') {
    const hasWord = STAMP_WORDS.test((texts || []).join(''));
    if (!hasWord && stats.redRatio < RED_MIN) issues.push({ code: 'nostamp', text: '这张上面没看到红章，请确认拍的是盖过章的出库单' });
  }
  if ((kind === 'stamp' || kind === 'bill') && (texts || []).join('').length < 10) issues.push({ code: 'notext', text: '这张照片上看不到字，请确认拍的是单子，重拍一张' });
  return issues;
}

module.exports = { imageStats, judge, BLUR_MIN, RED_MIN, STAMP_WORDS };
