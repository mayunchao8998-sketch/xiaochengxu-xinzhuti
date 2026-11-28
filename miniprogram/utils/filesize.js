// 选文件之后、上传之前的大小闸（2026-09-20）。**全项目只留这一份。**
//
// 由来：七处 `wx.chooseMessageFile` 一处都没查过大小。选了一个几十兆的文件会怎样——
// 上传那一步慢得像卡死，真传上去了云函数解析时也会超时，**而他看到的只是转圈然后一句解析失败**，
// 不知道是文件太大、还是表格格式不对、还是网断了。三种原因一个说法，他只能一遍遍重试。
//
// 限额为什么是 10MB 而不是云存储那个 50MB：**卡口要卡在"还能办成"的那条线上，不是接口的物理上限**。
// 这几张表（建龙结算单、发货表、发票清单）正常都是几十 KB 到几百 KB；
// 超过 10MB 的基本只有两种：选错文件了（选成视频/安装包），或者表里嵌了一堆图片。
// 两种都不是"传上去就能办成"的，早说比晚说好。
const MAX_MB = 20;   // 与服务端 settle 表格闸一致（2026-10-04 由 10 改 20）
const MAX = MAX_MB * 1024 * 1024;

// f：wx.chooseMessageFile 回的 tempFiles[0]（有 size、name）
// 返回 true = 可以往下走；返回 false = 已经当面说过话了，调用方直接 return
// onOver（可选，问088补 L348）：传了回调就不弹「文件太大」，改把 { mb, max } 交给页面报具体数字；不传＝老行为
function okSize(f, what, onOver) {
  const n = Number(f && f.size) || 0;
  // 取不到 size 就放行：宁可让他试一次，也不要因为读不到一个字段就把路堵死
  if (!n || n <= MAX) return true;
  if (typeof onOver === 'function') { onOver({ mb: Math.round(n / 1048576 * 10) / 10, max: MAX_MB }); return false; }
  wx.showToast({ title: '文件太大', icon: 'none' });
  return false;
}

module.exports = { okSize: okSize, MAX_MB: MAX_MB };
