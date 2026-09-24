// 几个到处要用的小工具
function pad(n) { return String(n).padStart(2, '0'); }

// 时间一律按北京时间（UTC+8）算，不看手机时区。
// 踩过的坑：计划单下午 5 点半提交，审批页显示成上午 9 点——那是把服务端存的 UTC 瞬间
// 当北京时间直接切了 ISO 串，正好差 8 小时；过了 16:00 之后日期还会退一天
// （00:09 批准显示成前一天）。用手机本地时区也不保险，人出差到别的时区账就跟着跑了。
const CN_OFFSET = 8 * 3600 * 1000;
function cnParts(v) {
  const base = (v === undefined || v === null || v === '') ? new Date() : new Date(v);
  if (isNaN(base.getTime())) return null;
  const t = new Date(base.getTime() + CN_OFFSET);
  return {
    y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(),
    H: t.getUTCHours(), M: t.getUTCMinutes()
  };
}

function today() {
  const c = cnParts();
  return c.y + '-' + pad(c.m) + '-' + pad(c.d);
}

function nowTime() {
  const c = cnParts();
  return pad(c.H) + ':' + pad(c.M);
}

// 本月（北京）'YYYY-MM'。不传就是当前北京月份。
function month(v) {
  const c = cnParts(v);
  return c ? (c.y + '-' + pad(c.m)) : '';
}

// 某月（北京）的起止日 { start:'YYYY-MM-01', end:'YYYY-MM-末日' }。不传=当前北京月。
// 末日按北京年月算，不看设备时区（new Date(y, m, 0) 会掺进本地时区，这里只用它取"当月天数"这个纯数值）。
function monthRange(v) {
  const c = cnParts(v);
  if (!c) return { start: '', end: '' };
  const ym = c.y + '-' + pad(c.m);
  const lastDay = new Date(Date.UTC(c.y, c.m, 0)).getUTCDate();
  return { start: ym + '-01', end: ym + '-' + pad(lastDay) };
}

// a 这个时间（北京日历）是不是"今天"（北京）；也可显式传 b 比较两天
function sameDayCN(a, b) {
  const da = dayOf(a);
  const db = (b === undefined) ? today() : dayOf(b);
  return !!da && da === db;
}

// 云数据库返回的时间，转成 2026-08-13 20:09 这种（北京时间）
function stamp(v) {
  if (!v) return '';
  const c = cnParts(v);
  if (!c) return '';
  return c.y + '-' + pad(c.m) + '-' + pad(c.d) + ' ' + pad(c.H) + ':' + pad(c.M);
}

// 08-27 17:22 —— 列表里省掉年份
function stampShort(v) {
  if (!v) return '';
  const c = cnParts(v);
  if (!c) return '';
  return pad(c.m) + '-' + pad(c.d) + ' ' + pad(c.H) + ':' + pad(c.M);
}

// 2026-08-27 —— 只要日期
function dayOf(v) {
  if (!v) return '';
  const c = cnParts(v);
  if (!c) return '';
  return c.y + '-' + pad(c.m) + '-' + pad(c.d);
}

// 08-27 —— 只要月日
function mdOf(v) {
  const d = dayOf(v);
  return d ? d.slice(5) : '';
}

// 手写千分位（2026-09-18 走查 W6）：toLocaleString 在部分安卓上不出千分位；负号用 U+2212
function money(n) {
  // 认不出的（'abc'、undefined、带千分位的字符串）一律当 0，别把 NaN 显示到页面上（2026-09-18 审查）
  let v = typeof n === 'string' ? Number(String(n).replace(/[,\s，]/g, '')) : Number(n);
  if (!isFinite(v)) v = 0;
  // 跟 price.js 的 r2 同一套：先消掉浮点尾巴再进位，免得「正好半分」少一分（2026-09-18 审查）
  const s = (Math.round(Number((Math.abs(v) * 100).toPrecision(12))) / 100).toFixed(2);
  // −0.00 是负零，显示成「−0.00」很怪
  if (s === '0.00') return '0.00';
  const dot = s.indexOf('.');
  return (v < 0 ? '−' : '') + s.slice(0, dot).replace(/\B(?=(\d{3})+(?!\d))/g, ',') + s.slice(dot);
}

// 隐私显示（2026-09-18 走查 P）：列表/操作记录/审批对比/AI 回复一律打码；导出保留全号
function groupPhone(p) {
  const s = String(p || '').replace(/\s/g, '');
  return /^1\d{10}$/.test(s) ? s.slice(0, 3) + ' ' + s.slice(3, 7) + ' ' + s.slice(7) : String(p || '');
}

// 2026-09-24 设计第六批 ②（审核定）：打码规则搬进 utils/pii.js——小程序和云函数（api/pii.js 镜像）用同一份，服务端下发前就打好
const PII = require('./pii.js');
const { maskPhone, maskId, maskText, piiField, piiVal } = PII;

module.exports = { today, nowTime, month, monthRange, sameDayCN, stamp, stampShort, dayOf, mdOf, money, pad, cnParts,
  maskPhone, groupPhone, maskId, maskText, piiField, piiVal };
