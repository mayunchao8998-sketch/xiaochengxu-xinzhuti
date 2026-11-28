// -*- coding: utf-8 -*-
// d7220 撤修反证（问1004 W5）：各撤一处修法，正跑的红演练必须转红
// 问1004-130：d7136 走导出 zip，要真 jszip；取不到判红，不许在空桩下判过（取用助手同 d7374）
if (!require('./d7373_zip_real').realJSZip()) { console.log('  ✗ 找不到真 jszip（JSZIP_DIR／lab/node_modules／cloudfunctions/export/node_modules），d7220 判红'); console.log('d7220 未通过：缺 jszip'); process.exit(1); }
require('./d7200_mut').run('d7220', 'd7136_q1004_export_book_mix_red.js', [
  { file: 'cloudfunctions/export/index.js', from: "(role === 'boss' && bookCan === true)", to: "role === 'boss'", alone: true, why: 'bookCan 放开（inDocOwnerOk 撤 bookCan＋BOOKCAN 对领导放开，并拆遮挡层：问1052-22，ADMIN_BOOKS 滤集采那层会遮住它）',
    also: [{ file: 'cloudfunctions/export/index.js', from: "ADMIN_BOOKS = ADMIN_BOOKS.filter(function (bk) { return bk !== '集采分公司'; });", to: '' },
      { file: 'cloudfunctions/export/index.js', from: "(String(_uD.orgUnit || '') === require('./orgunits.js').TOP_UNIT || _uD.bookAll === true)", to: 'true' }] },
  { file: 'cloudfunctions/export/index.js', from: "(_role === 'boss' && BOOKCAN && !CSU && PAGED_IN.indexOf(type) >= 0)", to: 'false', alone: true, why: '领导撤一家一页' },
  { file: 'cloudfunctions/export/index.js', from: '      if (ADMIN_BOOKS) {   // 问1004-10：一家一页，不三家合页', to: '      if (false) {', alone: true, why: 'pickup 撤分页' },
  { file: 'cloudfunctions/export/index.js', from: '      if (ADMIN_BOOKS) {\n        sheets = ADMIN_BOOKS.map(function (bk) { return [binderRows', to: '      if (false) {\n        sheets = ADMIN_BOOKS.map(function (bk) { return [binderRows', alone: true, why: 'binder 撤分页' }
]);
