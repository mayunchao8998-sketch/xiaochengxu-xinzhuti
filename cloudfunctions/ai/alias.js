// -*- coding: utf-8 -*-
// 2026-10-19 问088 L155：别名表（服务端一张表，人工维护）。规格别名、仓库简称在这里登记，匹配前先归一成主名；
// 工具说明里不再堆同义词，只留主名。表的覆盖率由 lab/d3230_l155_alias.js 守：每个别名都得归一到主名，主名不在规范名单里报错。
// 只增不删；新增别名先想清楚会不会和别的主名撞（validate 会报重复）。
'use strict';
const specs = require('./specs.js');

// 规格：主名（同 specs.js 的标准名）→ 别名
const SPEC_ALIAS = {
  'Φ12×12000': ['12*12', '12×12', 'Φ12十二米', '螺纹12十二米'],
  'Φ12×9000': ['12*9', '12×9', 'Φ12九米', '螺纹12九米'],
  'Φ14×12000': ['14*12', '14×12', 'Φ14十二米', '螺纹14十二米'],
  'Φ14×9000': ['14*9', '14×9', 'Φ14九米', '螺纹14九米'],
  'Φ16×12000': ['16*12', '16×12', 'Φ16十二米', '螺纹16十二米'],
  'Φ16×9000': ['16*9', '16×9', 'Φ16九米', '螺纹16九米'],
  'Φ18×12000': ['18*12', '18×12', 'Φ18十二米', '螺纹18十二米'],
  'Φ18×9000': ['18*9', '18×9', 'Φ18九米', '螺纹18九米'],
  'Φ20×12000': ['20*12', '20×12', 'Φ20十二米', '螺纹20十二米'],
  'Φ20×9000': ['20*9', '20×9', 'Φ20九米', '螺纹20九米'],
  'Φ22×12000': ['22*12', '22×12', 'Φ22十二米', '螺纹22十二米', 'Φ22', '螺纹22'],
  'Φ25×12000': ['25*12', '25×12', 'Φ25十二米', '螺纹25十二米'],
  'Φ25×9000': ['25*9', '25×9', 'Φ25九米', '螺纹25九米'],
  'Φ28×12000': ['28*12', '28×12', 'Φ28十二米', '螺纹28十二米'],
  'Φ28×9000': ['28*9', '28×9', 'Φ28九米', '螺纹28九米'],
  'Φ32×12000': ['32*12', '32×12', 'Φ32十二米', '螺纹32十二米'],
  'Φ32×9000': ['32*9', '32×9', 'Φ32九米', '螺纹32九米'],
  '盘螺Φ10': ['盘螺10', '盘螺 10', '盘螺10mm'],
  '盘螺Φ12': ['盘螺12', '盘螺 12', '盘螺12mm'],
  '盘螺Φ6': ['盘螺6', '盘螺 6', '盘螺6mm'],
  '盘螺Φ8': ['盘螺8', '盘螺 8', '盘螺8mm'],
  '高线Φ10': ['高线10', '高线 10', '高线10mm', '线材10', '高速线材10'],
  '高线Φ6': ['高线6', '高线 6', '高线6mm', '线材6', '高速线材6'],
  '高线Φ8': ['高线8', '高线 8', '高线8mm', '线材8', '高速线材8']
};
// 回考修二 项2：口语「NN九米」「NN十二米」（不带品名）也归到同一主名；「螺纹NN九米」上面已有
Object.keys(SPEC_ALIAS).forEach(m => { const g = /^Φ(\d+)×(9000|12000)$/.exec(m); if (g) SPEC_ALIAS[m].push(g[1] + (g[2] === '9000' ? '九米' : '十二米')); });

// 仓库简称：主名 → { 全称, 别名 }。主名只有两个：mill＝建龙厂库存（getMillStock），own＝本公司在库（getStock）
const WAREHOUSE_ALIAS = {
  mill: { name: '建龙厂库存', alias: ['建龙厂', '建龙厂库', '厂库', '厂库存'] },
  own: { name: '本公司在库', alias: ['本公司在库', '本公司库存', '自家库存', '咱们在库', '闻喜承岳库'] }
};

const own = Object.prototype.hasOwnProperty;
const keyOf = s => specs.normSpec(String(s == null ? '' : s));
const buildIndex = (table, mainOk) => {
  const idx = Object.create(null), errs = [];
  Object.keys(table).forEach(main => {
    if (mainOk && !mainOk(main)) errs.push('主名不在规范名单：' + main);
    const put = (a, kind) => {
      const k = keyOf(a);
      if (idx[k] && idx[k] !== main) errs.push(kind + '「' + a + '」同时指向 ' + idx[k] + ' 和 ' + main);
      idx[k] = main;
    };
    put(main, '主名');
    (Array.isArray(table[main]) ? table[main] : table[main].alias || []).forEach(a => put(a, '别名'));
  });
  return { idx, errs };
};
const SPEC_NAMES = specs.SPEC_NAMES;
const specIx = buildIndex(SPEC_ALIAS, m => SPEC_NAMES.indexOf(m) >= 0);
const whIx = buildIndex(WAREHOUSE_ALIAS, m => m === 'mill' || m === 'own');

// 规格写法 → 主名；表里没有返回 null（调用方再走原来的宽松识别）
function spec(text) { const k = keyOf(text); return k && specIx.idx[k] ? specIx.idx[k] : null; }
// 仓库简称 → 'mill' | 'own' | null（整词归一）
function warehouse(text) { const k = keyOf(text); return k && whIx.idx[k] ? whIx.idx[k] : null; }
// 主名必须在表里，不在就报错（给程序里写死的主名用）
function mustMain(kind, main) {
  const t = kind === 'spec' ? SPEC_ALIAS : kind === 'warehouse' ? WAREHOUSE_ALIAS : null;
  if (!t || !own.call(t, main)) throw new Error('主名不在别名表：' + kind + '/' + main);
  return main;
}
// 某主名的全部叫法拼成正则（路由关键词用，名单一处维护）
function reOf(kind, main) {
  mustMain(kind, main);
  const list = kind === 'spec' ? SPEC_ALIAS[main].concat([main]) : WAREHOUSE_ALIAS[main].alias;
  return new RegExp(list.map(s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'));
}
// 体检：返回问题清单（空＝全过）。tables 可传别的表做反证
function validate(tables) {
  const t = tables || { spec: SPEC_ALIAS, warehouse: WAREHOUSE_ALIAS };
  const errs = [];
  if (t.spec) {
    const ix = buildIndex(t.spec, m => SPEC_NAMES.indexOf(m) >= 0); errs.push.apply(errs, ix.errs);
    Object.keys(t.spec).forEach(m => t.spec[m].forEach(a => { if (ix.idx[keyOf(a)] !== m) errs.push('别名「' + a + '」归一不到 ' + m); }));
    SPEC_NAMES.forEach(n => { if (!own.call(t.spec, n)) errs.push('规范规格没进别名表：' + n); });
  }
  if (t.warehouse) {
    const ix = buildIndex(t.warehouse, m => m === 'mill' || m === 'own'); errs.push.apply(errs, ix.errs);
    Object.keys(t.warehouse).forEach(m => t.warehouse[m].alias.forEach(a => { if (ix.idx[keyOf(a)] !== m) errs.push('仓库简称「' + a + '」归一不到 ' + m); }));
  }
  return errs;
}

module.exports = { SPEC_ALIAS, WAREHOUSE_ALIAS, spec, warehouse, mustMain, reOf, validate, keyOf };
