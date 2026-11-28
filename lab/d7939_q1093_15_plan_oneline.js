// d7939 · 问1093-15（问990）提计划一句话：①问 AI 入口自动发的那句带上页里已填的货 ②客户需求表列名别名（所属公司／分公司名称）③四列拼规格（产品名称／材质／规格／米数）④只有表头时提示具体
// 夹具表头＝审核给的「物资需用周计划表-钢材」原样。反证 MUT=1：入口退回空泛句、别名删掉、不拼四列、提示退回泛泛，必须红。
'use strict';
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
const MP = path.join(__dirname, '..', 'miniprogram'), MUT = process.env.MUT === '1';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const origRead = fs.readFileSync;
if (MUT) fs.readFileSync = function (f, ...a) {
  let s = origRead.call(this, f, ...a);
  if (/pages\/plan\/index\.js$/.test(String(f))) s = s.replace('encodeURIComponent(aiDraftAsk(this.data))', "encodeURIComponent('帮我把这次提货整理成一份计划草稿')");
  if (/ai\/planbatch\.js$/.test(String(f))) s = s.replace(", '所属公司', '分公司名称'", '').replace('specOf(g(\'spec\'), g(\'breed\'), g(\'material\'), g(\'lengthM\'))', "cell(g('spec'))").replace('表里只有表头、没有数据行', '表里没有可起草的行');
  return s;
};
const PB = (() => { const k = require.resolve(path.join(__dirname, '..', 'cloudfunctions/ai/planbatch.js')); delete require.cache[k]; return require(k); })();
const tick = () => new Promise(r => setImmediate(r));
(async () => {
  console.log('\n【d7939】问1093-15 提计划一句话' + (MUT ? '（反证）' : ''));
  // ① 入口
  wx._store.user_role = 'sales';
  const pp = mkPage('pages/plan/index.js', { me: { _id: 'x', role: 'sales', status: 'active' }, call: async () => ({}), modal() {}, alert() {} });
  try { pp.onLoad && pp.onLoad({}); await pp.onShow(); } catch (e) {}
  await tick();
  let url = ''; wx.navigateTo = o => { url = o.url; };
  const q = () => { pp.askAiDraft(); const m = url.match(/q=([^&]*)/); return m ? decodeURIComponent(m[1]) : ''; };
  ok(q() === '帮我把这次提货整理成一份计划草稿', '什么都没填：退回通用一句');
  pp.setData({ customerName: '山西建投', planDate: '2026-11-20', cars: [{ prov: '晋', plateBody: 'A12345', rows: [{ cat: '螺纹钢', dia: 20, lengthM: 9, weight: 30 }, { cat: '盘螺', dia: 8, lengthM: 0, weight: 12.5 }] }] });
  const t = q();
  ok(/山西建投/.test(t) && /晋A12345/.test(t) && /螺纹钢Φ20×9米30\.000吨/.test(t) && /盘螺Φ812\.500吨/.test(t) && /2026-11-20/.test(t), '填了客户、车牌、两种货、日期：自动发的那句带全（' + t + '）');
  ok(/skill=planDraft/.test(url) && !/byButton/.test(url), '仍带 skill=planDraft、不带 byButton');
  // ② ③ 表头原样
  const H = ['序号', '产品名称', '材质', '规格', '米数', '计量方式', '数量', '生产厂家', '项目名称', '到货日期', '所属公司', '分公司名称'];
  const r = PB.parse([['物资需用周计划表-钢材'], H, [1, '螺纹钢', 'HRB400E', 20, 9, '理论', 30, '', 'A项目', '2026-11-20', '山西建投', '太原分公司']]);
  ok(r.ok && r.drafts[0] && r.drafts[0].customer === '山西建投', '客户列认「所属公司」（' + (r.ok ? r.drafts[0].customer : r.msg) + '）');
  ok(r.ok && r.drafts[0].date === '2026-11-20', '到货日期按提货日期用');
  ok(r.ok && r.drafts[0].items[0].specRaw === '螺纹钢 HRB400E Φ20 9米', '四列拼规格：螺纹钢 HRB400E Φ20 9米（' + (r.ok ? r.drafts[0].items[0].specRaw : '') + '）');
  const H2 = H.filter(x => x !== '所属公司');
  const r2 = PB.parse([H2, [1, '螺纹钢', 'HRB400E', 20, 9, '理论', 30, '', 'A项目', '2026-11-20', '太原分公司']]);
  ok(r2.ok && r2.drafts[0].customer === '太原分公司', '只有「分公司名称」也认作客户');
  // 米数缺：螺纹钢交页内规格对照，9／12 都有就给候选、不替人猜
  const LG = require(path.join(MP, 'pages/plandraft/logic.js'));
  const r3 = PB.parse([H, [1, '螺纹钢', 'HRB400E', 20, '', '理论', 30, '', 'A', '2026-11-20', '甲', '']]);
  const sr = r3.ok ? LG.resolveSpec(r3.drafts[0].items[0].specRaw) : { spec: 'x', cands: [] };
  ok(r3.ok && !sr.spec && sr.cands.length >= 2, '米数缺：不替人定，给候选（' + sr.cands.join('、') + '）');
  const sr9 = r.ok ? LG.resolveSpec(r.drafts[0].items[0].specRaw) : { spec: '' };
  ok(/^螺纹钢Φ20×9000$|Φ20×9000/.test(sr9.spec), '拼出的规格能对上库里规格名（' + sr9.spec + '）');
  // 老表（没有产品名称列）不受影响
  const r4 = PB.parse([['客户名称', '规格', '吨数'], ['甲', 'Φ25×9000', 10]]);
  ok(r4.ok && r4.drafts[0].items[0].specRaw === 'Φ25×9000', '老表照旧：规格列原样');
  // ④ 只有表头
  const r5 = PB.parse([['物资需用周计划表-钢材'], H]);
  ok(!r5.ok && /只有表头、没有数据行/.test(r5.msg), '只有表头：提示「' + r5.msg + '」');
  const r6 = PB.parse([['乱七八糟']]);
  ok(!r6.ok && /没认出表头/.test(r6.msg), '认不出表头照旧提示');
  console.log(bad ? 'd7939 ❌ ' + bad + ' 项不过' : 'd7939 ✅ 全过'); process.exit(bad ? 1 : 0);
})();
