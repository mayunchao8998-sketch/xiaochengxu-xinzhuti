// 问908＋问979：专家观点块（外部参考）。数据只读 expertList（问981：Muse 推送、hy4 提炼、程序自动上架，7 天过期，运维只能下架）；不进 AI 问答、不影响方向判断。
// 外部参考：kind=公众号 → 整卡点击直接打开原文（wx.openOfficialAccountArticle，基础库 ≥ 3.4.8，问1159 照官方文档；基础库不够或打开失败 → 回退复制链接）；kind=网页 → 复制链接并提示「链接已复制」；没有 url 的保持不可点旧样。
'use strict';
const { askFull } = require('../../utils/ai.js');
const MIN_LIB = '3.4.8';   // wx.openOfficialAccountArticle 的最低基础库版本
function viewOf(it) {
  const link = it.url && (it.kind === '公众号' || it.kind === '网页') ? it.kind : '';
  return { id: it.id, text: it.text, title: it.title || '', excerpt: it.excerpt || '', source: it.source, org: it.org, pubText: it.pubText, url: link ? it.url : '', kind: link, gz: link === '公众号', web: link === '网页' };
}
// 空列表＝整块不出（页上 wx:if 看长度）
function load() {
  return askFull('expertList', {}).then(r => (r && r.ok && r.data && Array.isArray(r.data.items) ? r.data.items.map(viewOf) : [])).catch(() => []);
}
// 复制链接（网页卡、公众号回退共用）
function copyUrl(url, w) {
  w.setClipboardData({ data: url, success: () => { const t = () => w.showToast({ title: '链接已复制', icon: 'success' }); if (typeof w.hideToast === 'function') w.hideToast({ complete: t }); else t(); } });   // 系统自带的「内容已复制」先收掉，换成我们的
}
// 打开公众号文章：必须在点击回调里直接调用；基础库不够（canIUse 为假）或接口 fail → 回退复制链接。返回 'open'／'copy'
function openOa(url, wxApi) {
  const w = wxApi || wx;
  const can = typeof w.openOfficialAccountArticle === 'function' && (typeof w.canIUse !== 'function' || w.canIUse('openOfficialAccountArticle'));
  if (!can) { copyUrl(url, w); return 'copy'; }
  w.openOfficialAccountArticle({ url: url, fail: () => copyUrl(url, w) });
  return 'open';
}
// 点卡片／链接：返回 'open'／'copy'／''（没有链接不响应）
function tapRef(it, wxApi) {
  const w = wxApi || wx;
  if (!it || !it.url) return '';
  if (it.kind === '公众号') return openOa(it.url, w);
  copyUrl(it.url, w);
  return 'copy';
}
module.exports = { viewOf, load, tapRef, openOa, MIN_LIB };
