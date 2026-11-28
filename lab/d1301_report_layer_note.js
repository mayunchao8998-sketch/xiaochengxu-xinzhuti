// d1301 · 2026-10-10 Pa 路（Codex 0003 第二节第 2 项，P020/P022）：批次明细半屏不加固定说明灰字；
// 「口径」按钮点开可读到「账面成本层，非实物批次」；固定标题不把成本层叫实物/真实批次；分公司（无批次层）不出口径钮。
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
const MP = path.join(__dirname, '..', 'miniprogram');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d1301】批次明细口径');
const W = fs.readFileSync(path.join(MP, 'pages/report/index.wxml'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const lay = (W.match(/<sheet[^>]*show="\{\{dtShow\}\}"[\s\S]*?<\/sheet>/) || [''])[0];
ok(lay && !/账面成本层/.test(lay.replace(/\{\{[\s\S]*?\}\}/g, '')), '半屏里没有写死的「账面成本层」固定灰字');
ok(/wx:if="\{\{dt\.note\}\}"/.test(lay) && /dt\.links/.test(lay), '批次层有「口径」入口，按 dt.note 出口径格');
const pg = mkPage('pages/report/index.js', { call: async () => ({}) });
pg._r = { specs: [{ specKey: 'Φ18', grossFen: 100, quantityMilli: 1000, details: [{ quantityMilli: 1000, grossFen: 100, cogsFen: 400000, saleFen: 400100, inDate: '2026-10-01', outDate: '2026-10-02' }] },
  { specKey: 'Φ20', grossFen: 100, quantityMilli: 1000 }] };
pg.dtOpen({ currentTarget: { dataset: { k: 'spec', i: 0 } } });
const t1 = pg.data.dt.title + pg.data.dt.foldTitle;
ok(pg.data.dt && pg.data.dt.hasFold && !pg.data.dt.note, '打开批次明细：口径默认收着（' + t1 + '）');
ok(!/实物|真实/.test(t1), '固定标题不叫实物/真实批次');
ok(pg.data.dt.links.some(l => l.act === 'lnote'), '有「口径」入口');
pg.dtLink({ currentTarget: { dataset: { act: 'lnote' } } });
const n = pg.data.dt && pg.data.dt.note;
ok(Array.isArray(n) && n.some(c => c.v === '账面成本层，非实物批次'), '点「口径」：读到「账面成本层，非实物批次」');
pg.dtLink({ currentTarget: { dataset: { act: 'lnote' } } });
ok(pg.data.dt && !pg.data.dt.note && pg.data.dt.hasFold, '再点收起，明细不丢');
pg.dtOpen({ currentTarget: { dataset: { k: 'spec', i: 1 } } });
ok(pg.data.dt.hasFold === false && !pg.data.dt.note && !pg.data.dt.links.length, '无批次层（分公司汇总）：不出口径');
console.log(bad === 0 ? '\n✅ d1301 全过' : '\n❌ d1301 有 ' + bad + ' 处不对');
process.exit(bad ? 1 : 0);
