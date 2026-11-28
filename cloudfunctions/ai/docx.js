// 2026-10-19 问088 L099：docx 先转成纯文字再给 AI（xlsx 已在 index.js 的 sheetHead 转行）。
// docx 本质是 zip，正文在 word/document.xml；这里只用 Node 自带 zlib 读 zip 中央目录，不加依赖、不落盘、不另存副本。
// 只取段落文字和表格单元格（单元格之间用两个空格、行之间换行），不取批注、页眉页脚、嵌入图片；超过 MAX 字截断并明说。
'use strict';
const zlib = require('zlib');
const MAX = 20000, MAX_ZIP = 8 * 1024 * 1024, MAX_ENTRY = 4 * 1024 * 1024;

function entry(buf, want) {
  if (!Buffer.isBuffer(buf) || buf.length < 22 || buf.length > MAX_ZIP) throw new Error('文件打不开');
  let e = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) if (buf.readUInt32LE(i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('文件打不开');
  const n = buf.readUInt16LE(e + 10);
  let p = buf.readUInt32LE(e + 16);
  for (let k = 0; k < n; k++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
    const nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8');
    if (name === want) {
      if (usize > MAX_ENTRY) throw new Error('文件太大');
      const lnl = buf.readUInt16LE(off + 26), lxl = buf.readUInt16LE(off + 28), st = off + 30 + lnl + lxl;
      const raw = buf.slice(st, st + csize);
      return method === 0 ? raw : zlib.inflateRawSync(raw, { maxOutputLength: MAX_ENTRY });
    }
    p += 46 + nl + xl + cl;
  }
  return null;
}
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&amp;/g, '&');
// 返回 { text, cut }；cut＝被截掉的字数
function docxText(buf) {
  const xml = entry(buf, 'word/document.xml');
  if (!xml) throw new Error('不是 Word 文档');
  let s = xml.toString('utf8');
  s = s.replace(/<w:tab\s*\/>/g, '\t').replace(/<w:br\s*\/>/g, '\n')
    .replace(/<\/w:p>\s*<\/w:tc>/g, '</w:tc>').replace(/<\/w:tc>/g, '  ').replace(/<\/w:tr>/g, '\n').replace(/<\/w:p>/g, '\n')
    .replace(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g, (m, t) => '\u0001' + t + '\u0002')
    .replace(/<[^>]+>/g, '');
  s = s.replace(/\u0002\u0001/g, '').replace(/[\u0001\u0002]/g, '');
  s = unesc(s).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return s.length > MAX ? { text: s.slice(0, MAX), cut: s.length - MAX } : { text: s, cut: 0 };
}
module.exports = { docxText, MAX };
