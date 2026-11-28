// -*- coding: utf-8 -*-
// 本克隆没装 xlsx-js-style；只测 Word 导出（运营报告）的演练用这个空壳让 export/index.js 能加载。凡走 xlsx 的结论都不作数。
module.exports = { utils: { book_new() { return {}; }, aoa_to_sheet() { return {}; }, book_append_sheet() {}, decode_range() { return { s: { r: 0, c: 0 }, e: { r: 0, c: 0 } }; }, encode_cell() { return 'A1'; } }, write() { return Buffer.alloc(0); }, read() { return { SheetNames: [], Sheets: {} }; } };
