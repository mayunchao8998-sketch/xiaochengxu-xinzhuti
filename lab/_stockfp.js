// 问1082-08：看板 pages/stock 零差异探针对「盘螺出超入」那一笔的精确指纹登记（只放这一个目录指纹，其余照旧零差异）。
// 做法：pages/stock 整个目录（文件名＋内容 sha1）的指纹必须恰好等于登记值；再动任何一个字，指纹变，各探针照红。
// 不是整文件忽略，也不改各探针的零差异判据；与 d869 的 W1_DIR_1017（wxtask 目录指纹）同一做法。
// 问1082-08 本身的改动（审核令许可）：pages/stock/index.js 行里加 over／ovIn／ovOut／ovT／ovPm 五个只展示字段、index.wxml 加「出超入」小标记与行下数格、index.wxss 末尾加 .svo 一族；看板首屏、闻喜库、ROLE_TABS 零改。
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..');
const DIR = 'miniprogram/pages/stock';
// [问1096 前的钉] FP_1082_08 = '56ed88dc1c135931b1f6e241febb4409a0ee445a'（问1094-01）
// 问1132：问909续（32fcbeef0，看板 load 参数不是函数则置空一行，审核准、问1112 补落）后重钉；上一登记值 bfc5df98557b5838e6212fcd9eff14d67212ed52
// 问1125 退回一：问1125（63f58ebf2 库管看板三卡 wxml）、问1147（624eed7a2 取数两行）两笔 pages/stock 提交已登记在 _stock_pin.js REG，重钉；上一登记值 5f44bc582ea2e232d8c66466f238f47cfb032d87
// 问1153-01：问1153（b7a60d4f2，stock/index.js 一行，已登记 REG）后重钉，只换哈希；上一登记值 e6367043c4ced57d27b3b405a0e67c1c3a314615
const FP_1082_08 = '62e0048ddc7b6b9f7ed6fdcebeb1e39cae7cc71a';   // 问1253 审核已核（11-21 照问1082-08 先例只换登记、判据不放宽）；上一登记值 6506497f3c4ce4b3b18431abd139c7179cb34b13
// ↓ 以下为更早的登记注记
//   // 问1104-01：stock/index.wxss 末尾只加一条 KPI 青瓷玻璃上字色改深灰 #4A4F4E（问1028），版式零改；上一登记值 96310538f3ea186f8d0e88ee282a3bbd9fb858b3；   // 问1096-01/02：stock onShow 第一行加底栏刷新（try 包住），其余未动；   // 问1094-01：stock 只把 require('../prices/brief.js') 换成 require('../../utils/marketbrief.js')（跨分包同步引用致真机看板空白），其余与问1082-08 一致；重钉登记值
function dirFp() {
  const h = crypto.createHash('sha1'), fl = [];
  (function walk(d) { if (!fs.existsSync(path.join(ROOT, d))) return; fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).forEach(x => { const r = d + '/' + x.name; if (x.isDirectory()) walk(r); else fl.push(r); }); })(DIR);
  fl.sort().forEach(f => h.update(f + '\t' + crypto.createHash('sha1').update(fs.readFileSync(path.join(ROOT, f))).digest('hex') + '\n'));
  return h.digest('hex');
}
// 返回 true＝pages/stock 目录指纹恰好等于问1082-08 登记值
function only1082() { try { return dirFp() === FP_1082_08; } catch (e) { return false; } }
module.exports = { only1082, dirFp, FP_1082_08 };
if (require.main === module) { console.log(dirFp(), only1082()); }
