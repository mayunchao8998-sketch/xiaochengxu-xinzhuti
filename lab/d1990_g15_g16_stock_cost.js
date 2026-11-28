// d1990 · G15 挂牌低于在库成本 / G16 压库利息超过毛利
const { F, ok, day, specs, run } = require('./remind_h');
const CODE = { '2026-09-15': 'A', '2026-09-25': 'B', '2026-10-05': 'C', '2026-10-01': 'D', '2026-09-20': 'E' };
const coded = () => specs().map(sp => Object.assign({}, sp, { layers: sp.layers.map(l => Object.assign({}, l, { code: CODE[l.date] })) }));   // 实时在库层带入库单号；封存快照没有
const suite = async R => {
  const b = R.build({ specs: coded(), todayNo: day('2026-10-31') }, 'boss');
  const g15 = b.items.filter(x => x.id === 'G15'), g16 = b.items.filter(x => x.id === 'G16');
  const p20 = g15.filter(x => x.spec === F.P20)[0];
  ok(p20 && p20.totalFen === -785000 && p20.title === '挂牌价已低于在库成本，这批货在浮亏' && !/\d/.test(p20.title) && p20.grid.map(c => c.v).join() === '910.00,972.80,62.80,7,850.00' && p20.grid.map(c => c.label).join() === '挂牌（元/吨）,在库成本（元/吨）,每吨浮亏（元/吨）,合计（元）', '1 Φ20 挂牌 910 对加权成本 972.8，浮亏 7,850 元（实得 ' + (p20 && p20.grid.map(c => c.v)) + '）');
  ok(!g15.some(x => x.spec === F.P25), '2 Φ25 挂牌 920 高于成本 900，不提醒（G15 共 ' + g15.length + ' 条）');
  const q20 = R.build({ specs: specs(), todayNo: day('2026-10-31') }, 'boss').items.filter(x => x.id === 'G15' && x.spec === F.P20)[0];
  ok(q20 && q20.source === '在库 125 吨 · 先进先出加权' && q20.advice === '看测算' && !/账面成本层|实物批次|（/.test(q20.source), '3 出处「在库 … · 先进先出加权」，没有括号说明（无单号时写吨数；实得 ' + (q20 && q20.source) + '）');
  const c20 = R.build({ specs: coded(), todayNo: day('2026-10-31') }, 'boss').items.filter(x => x.id === 'G15' && x.spec === F.P20)[0];
  ok(c20 && c20.source === '在库 A / B / C · 先进先出加权' && c20.inTons === '125' && c20.srcShort === '在库三批', '3b 有入库单号：出处写「在库 A / B / C · 先进先出加权」（实得 ' + (c20 && c20.source) + '；' + (c20 && c20.srcShort) + '）');
  const many = coded().map(sp => sp.specKey === F.P20 ? Object.assign({}, sp, { layers: sp.layers.concat([{ code: 'Dd', date: '2026-10-06', dayNo: sp.layers[0].dayNo + 21, leftMilli: 1000, leftFen: 90000 }]) }) : sp);
  const m20 = R.build({ specs: many, todayNo: day('2026-10-31') }, 'boss').items.filter(x => x.id === 'G15' && x.spec === F.P20)[0];
  ok(m20 && /^在库 A \/ B \/ C 等 4 批 · 先进先出加权$/.test(m20.source), '3c 超过 3 批：只列前 3 个，余写「等 4 批」（实得 ' + (m20 && m20.source) + '）');
  const x = g16[0];
  ok(g16.length === 1 && x.ageDays === 46 && x.grid.map(c => c.v).join() === '46,400.00,828.00,428.00' && x.grid.map(c => c.label).join() === '库龄（天）,按现价毛利（元）,累计利息（元）,超出（元）', '4 G16 只提醒毛利为正、利息超过毛利的 A 层：46 天/毛利 400/利息 828/超出 428（实得 ' + g16.length + ' 条 ' + (x && x.grid.map(c => c.v)) + '）');
  ok(x && x.source === '批次 A · 0.45 元/吨/天×40 吨×46 天' && x.title === '批次 A 利息已超过毛利', '5 标题和出处写真实批次号、费率×吨×天（实得 ' + (x && x.source) + '）');
  const early = R.build({ specs: specs(), todayNo: day('2026-10-13') }, 'boss').items.filter(y => y.id === 'G16');
  ok(early.length === 0, '6 库龄没到 30 天不提醒（实得 ' + early.length + ' 条）');
  const u = R.build({ specs: specs(), todayNo: day('2026-10-31') }, 'unit').items;
  ok(u.length === 1 && u[0].band && u[0].grid.map(c => c.label).join() === '库龄档,在库（吨）,累计利息（元）' && !('excessFen' in u[0]) && !/\d+ 天\b(?!以上)/.test(u[0].grid[0].v), '7 分公司领导只见库龄档/在库/累计利息，没有精确库龄和毛利（实得 ' + JSON.stringify(u[0] && u[0].grid) + '）');
  const na = R.build({ specs: [{ specKey: 'X', markFen: 91000, layers: [{ dayNo: 1, leftMilli: 1000, leftFen: null }] }], todayNo: 99 }, 'boss').items;
  ok(na.length === 0, '8 成本层读不到就不出提醒、不编数（实得 ' + na.length + ' 条）');
};
run('d1990 G15/G16', suite, [
  ['不判挂牌低于成本', 'if (dFen >= 0) return;', 'if (false) return;'],
  ['G16 不排除负毛利', 'if (grossFen < 0 || intFen <= grossFen) return;', 'if (intFen <= grossFen) return;'],
  ['G16 不看库龄门槛', 'if (age < c.holdAgeDays) return;', ''],
  ['单位领导给精确库龄', "if (role === 'unit') {", 'if (false) {']
]);
