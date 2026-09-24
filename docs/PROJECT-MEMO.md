# 山晋国贸·闻喜库 — 项目记忆 / 交接

## 是什么
山晋国贸闻喜厂边库的**钢材(螺纹钢/盘螺/高线)出入库 + 库存 + 结算**微信小程序。
- 技术:wxml/wxss/js + wx.cloud(env `cloud1`)。三个云函数:`api` / `settle` / `export`。
- 角色:boss(领导) / keeper(库管) / settle(结算) / admin(运维)。**注册审批制**——不是谁注册都能用,要审批;面板不对外。

## 安全加固（核心)
- 所有数据**读**都走云函数 + `isActive(me)` 门禁;云控制台里集合设为**仅管理端可读写**。客户端零直接 db 读。
- 本轮又修的严重漏洞(**文件已写回本地,但没部署到线上,需重新上传云函数**):
  1. **export 云函数之前零门禁** → 任何拿到 openid 的人能导出整本账(成本/毛利/往来单位)。已在 main 顶部补 isActive 门禁。
  2. **settle 读/OCR 动作零门禁**(parse/lookupStock/ocrPrice/shipParse) → 能拖走全部采购单、匿名烧 OCR 钱。已在 main 顶部补 `whoami()` 门禁。
  3. **看板"未结算单数"永久虚高** → 销售单(mode=out)建单即 none 且永不结算,被永久算进未结算。已在 api 计数和 list 页都排除 `mode≠out`。
  4. **actSettleItem 越权** → 加 `mode!=='out'` 守卫,防止把采购成本写到销售单。

## 测试
`/tmp/settle_test/`(容器临时,已随文档归档到项目):
- `run.js`(54) + `run2.js`(11) + `xlsx_e2e.js`(28) + `auth_test.js`(21,本轮新增,专锁 export/settle 门禁)。
- 共 **114 条全绿**。归档后 require 路径需按新位置调整。

## 部署待办（用户回来做）
1. 微信开发者工具里**重新上传部署** `api` / `settle` / `export` 三个云函数。
2. `list` 页(前端)重新编译。

## 后账 / 待决
- **OCR 密钥**:`settle/index.js` 里硬编码了腾讯 OCR 的 SecretId/SecretKey。安全上必须去**腾讯云控制台轮换**。跟能不能跑通无关,是安全后账。
- **对内保供应收(需 boss 拍板)**:`addOrder` 把对内保供发货标 `payStatus:'unpaid'`(注释"挂应收"),但看板和库存算应收时都只算 `channel='external'`,把对内排除。两页彼此一致,但和注释打架。问题:480 万授信红线要不要占用对内那部分应收?(a)漏了该计入;(b)故意的,对内走集团结算不占这条线。需领导定。

## 技术要点
- 数据上限:client `db.get()` 最多 20;server `get()` 最多 1000(分页 skip/limit);`aggregate` 默认 20(要 `.limit(1000)`)。
- 单据编号:独立 `counters` 集合 + 事务原子取号,防并发撞号。
- 结算:FIFO 扣减 + 加权均价;暂估价(发货当日指导价) vs 结算价;超卖显式标警示。
- 部署工作流(设备连着时):编辑容器副本 → SendUserFile 拿 file_uuid → device_commit_files 到 `~/Desktop/小程序/...`。

## UI
- 设计系统见 `DESIGN-SYSTEM.md`(几十轮打磨的规矩,必读)。已做成 skill `shanjin-ui-design`。
- **看板已定稿**,是所有页样板。库存/流水/出入库/结算/我的 待按系统统一(库存改了一半)。
- 预览文件在 `docs/ui-preview/`。
