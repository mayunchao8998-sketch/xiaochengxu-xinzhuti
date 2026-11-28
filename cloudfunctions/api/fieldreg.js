// 2026-10-03 V1-3 U24（Codex 定 B）：内部岗位出口「字段登记闸」。不做全局黑名单换白名单——只在 piiScrub 之后、下发之前多过一道登记表：
//   REG[kind][字段] = { c: 'D'|'M'|'S', only?: [岗位] }
//     D 可下发（existing 行为，已看过）　M 下发但已在 piiScrub / 取价等处打码或收窄　S 只服务端用、不许出现在任何下发里
//     only：这个字段只许这些岗位收到（别的岗位收到＝违规）
//   漏登记（字段不在表里）或违规（S 出现、only 之外的岗位收到）→ console.error('[字段未登记]…') 并记进 ALARMS（运维可查）；
//   ENFORCE[kind] 为真的高风险出口（申请列表：79 撤单快照差点外泄的那条）直接把漏登记 / 违规的字段从下发里拿掉（白名单）。
//   新增写库字段的人必须在这里登记 D 或 M 或 S；lab/d521 对着源码里往 requests / plans / orders 写的字段名核登记。
//   ALARMS是兼容缓存；请求结束须await flush落field_registry_alarms。只存规则元数据，不存业务值。
//   基线（2026-10-03）＝当天已有字段的现行行为，没有逐字段重新审过敏感性；新字段不享受这个豁免。
var REG = {};
// 2026-10-05 wc56 U24 第六节 ①⑧（审核定）：电话、证件号按 M 类登记并设 only——only 取 pii.js canFullPii 能给全号的岗位；
//   带 pii 的字段，only 管的是「全号」：打码版谁都能收，only 之外的岗位收到全号＝piiScrub 漏了，字段闸报 pii_full_role 并就地打码（不论 ENFORCE）。
var FULL_PII_ROLES = ['keeper', 'wenxi', 'admin', 'sales'];
var PII_M = function (t) { return { c: 'M', only: FULL_PII_ROLES, pii: t }; };
// ── 基线（2026-10-03 在 d210/d211/d358/d305/d17… 约 50 份演练里实际下发的字段采集；M＝本来就打码 / 取价收窄的；S＝服务端自用）──
REG.order = {
  _id: { c: 'D' }, _openid: { c: 'D', only: ['admin', 'boss', 'keeper', 'sales', 'purchase'] }, _other: { c: 'D' }, _trim: { c: 'D' }, address: { c: 'D' }, carMedia: { c: 'D' }, carTrucks: { c: 'D' },
  channel: { c: 'D' }, code: { c: 'D' }, companyKey: { c: 'D' }, createTime: { c: 'D' }, customer: { c: 'D' }, customerName: { c: 'M' },
  date: { c: 'D' }, diffOpen: { c: 'D' }, diffs: { c: 'D' }, driver: { c: 'M' }, driverIdNo: PII_M('id'), driverPhone: PII_M('phone'),
  editCount: { c: 'D' }, edits: { c: 'D' }, exportBy: { c: 'D' }, exportTime: { c: 'D' }, exported: { c: 'D' }, freight: { c: 'M' },
  fromLock: { c: 'D' }, grade: { c: 'D' }, items: { c: 'D' }, lastEdit: { c: 'D' }, lockPlanDate: { c: 'D' }, logs: { c: 'D' }, lossConfirm: { c: 'D', only: ['admin', 'boss', 'sales'] }, lossPending: { c: 'D', only: ['admin', 'boss', 'sales'] }, scaleDiff: { c: 'D', only: ['admin', 'boss'] }, mode: { c: 'D' },
  noticeAt: { c: 'D' }, noticeNo: { c: 'D' }, opTime: { c: 'D' }, operator: { c: 'D' }, operatorLabel: { c: 'D' }, orderNo: { c: 'D' },
  creditDays: { c: 'D' }, dueDate: { c: 'D' }, payTerm: { c: 'D' },   // 问1212-01：出库单详情钱卡的付款方式／账期／到期日，服务端只给看得到钱的人
  orgUnit: { c: 'D' }, party: { c: 'D' }, payMode: { c: 'D' }, payStatus: { c: 'D' }, phone: PII_M('phone'), photos: { c: 'D' }, planCode: { c: 'D' },
  planId: { c: 'D' }, projectAddress: { c: 'M' }, projectName: { c: 'D' }, region: { c: 'D' }, remark: { c: 'D' }, rev: { c: 'D' }, rows: { c: 'D' },
  saleCode: { c: 'D' }, saleDiffAmount: { c: 'D' }, saleInvoiceDate: { c: 'D' }, saleInvoiceNo: { c: 'D' }, saleInvoiceStatus: { c: 'D' },
  saleInvoiceTotal: { c: 'D' }, saleQuoteTotal: { c: 'D' }, saleSettleBy: { c: 'D' }, saleSettleDate: { c: 'D' }, saleSettleNo: { c: 'D' },
  saleSettlePrice: { c: 'D', only: ['admin', 'boss', 'keeper', 'sales'] }, saleSettleStatus: { c: 'D' }, salesFix: { c: 'D' }, salesLabel: { c: 'D' }, salesManager: { c: 'D' },
  salesMigratedAt: { c: 'D' }, salesOpenid: { c: 'D', only: ['admin', 'boss', 'keeper', 'sales'] }, settleNo: { c: 'D' }, settleStatus: { c: 'D' },
  source: { c: 'D' }, st: { c: 'D' }, stAt: { c: 'D' }, stBy: { c: 'D' }, stByRole: { c: 'D' }, stCode: { c: 'D' }, stHist: { c: 'D' },
  stNext: { c: 'D' }, stPrev: { c: 'D' }, stReason: { c: 'D' }, stRole: { c: 'D' }, stUser: { c: 'D' }, stUserName: { c: 'D' }, status: { c: 'D' },
  supplier: { c: 'D', only: ['admin', 'boss', 'keeper', 'sales', 'purchase'] }, ticketNo: { c: 'D' }, todoReopenAt: { c: 'D' }, todoReopenBy: { c: 'D' }, todoSealed: { c: 'D' }, todoSealedAt: { c: 'D' },
  todoSealedBy: { c: 'D' }, todoSealedWhy: { c: 'D' }, totalCost: { c: 'M' }, totalPieces: { c: 'D' }, totalSale: { c: 'M' }, totalWeight: { c: 'D' },
  truck: { c: 'D' }, trucks: { c: 'D' }, vehicleId: { c: 'D' }, verified: { c: 'D' }, verifyBy: { c: 'D' }, verifyByOpenid: { c: 'D' },
  verifyTime: { c: 'D' }, voided: { c: 'D' }, warehouse: { c: 'D' }, warehouseBill: { c: 'D' }, warehouseBills: { c: 'D' }, wbBills: { c: 'D' },
  wbConfirmBy: { c: 'D' }, wbConfirmByOpenid: { c: 'D' }, wbConfirmTime: { c: 'D' }, wbConfirmed: { c: 'D' }, wbMissing: { c: 'D' },
  wbRequired: { c: 'D' }, wbTrucks: { c: 'D' }, wbWaived: { c: 'D' }, wenxiBills: { c: 'D' }, wxStatus: { c: 'D' }, approvedHead: { c: 'S' },
  changeBossBy: { c: 'S' }, decider: { c: 'S' }, doneReqId: { c: 'S' }, doneReqs: { c: 'S' }, lastReqId: { c: 'S' }, reqId: { c: 'S' },
  reqTrail: { c: 'S' }, undo: { c: 'S' }
};
REG.plan = {
  _id: { c: 'D' }, _openid: { c: 'D' }, _planId: { c: 'D' }, acts: { c: 'D' }, actualRows: { c: 'D' }, address: { c: 'D' }, approvedDate: { c: 'D' },
  byLabel: { c: 'D' }, byName: { c: 'D' }, byRole: { c: 'D' }, cancelBy: { c: 'D' }, cancelTime: { c: 'D' }, carIndex: { c: 'D' }, carInfo: { c: 'D' },
  carTotal: { c: 'D' }, channel: { c: 'D' }, code: { c: 'D' }, codes: { c: 'D' }, companyKey: { c: 'D' }, confirmBy: { c: 'D' },
  confirmTime: { c: 'D' }, contactor: { c: 'M' }, contactorPhone: PII_M('phone'), createTime: { c: 'D' }, createdAt: { c: 'D' }, customerName: { c: 'M' },
  customerOpenid: { c: 'D' }, date: { c: 'D' }, delivery: { c: 'D' }, direction: { c: 'D' }, driver: { c: 'M' }, driverIdNo: PII_M('id'),
  driverPhone: PII_M('phone'), dupAck: { c: 'D' }, exportBy: { c: 'D' }, exportTime: { c: 'D' }, exported: { c: 'D' }, extCode: { c: 'D' },
  prepayShort: { c: 'D', only: ['admin', 'boss'] },   // 2026-10-24 问088 L416 补登记：预付不足事实只给审批的公司领导、运维（index.js piiScrub 包装层已剥）
  freight: { c: 'M' }, g18: { c: 'D', only: ['admin', 'boss', 'sales'] }, pick: { c: 'D', only: ['admin', 'boss', 'sales'] }, decision: { c: 'D', only: ['admin', 'boss', 'sales'] }, handover: { c: 'D' }, intentId: { c: 'D' }, lockAt: { c: 'D' }, lockMode: { c: 'D' }, lockedTime: { c: 'D' }, logs: { c: 'D' }, lossConfirm: { c: 'D', only: ['admin', 'boss', 'sales'] },
  nodeT: { c: 'D' }, tailProg: { c: 'D' },   // 2026-11-08 问773：七节点发生时间（只有时间，没有人名）
  mode: { c: 'D' }, multiCar: { c: 'D' }, noUnitBoss: { c: 'D' }, orderActs: { c: 'D' }, orderId: { c: 'D' }, orderIds: { c: 'D' },
  orgUnit: { c: 'D' }, ovHold: { c: 'D' }, payMode: { c: 'D' }, payProof: { c: 'M' }, priceBy: { c: 'D', only: ['admin', 'boss', 'keeper', 'sales'] }, priceConfirmBy: { c: 'D', only: ['admin', 'boss', 'keeper', 'sales'] }, priceConfirmTime: { c: 'D' }, priceState: { c: 'D' }, priceTime: { c: 'D' },   // 问734 先锁量后补价；补价人／确认人是真名，客户不收 periodCycle: { c: 'D' }, planDate: { c: 'D' }, price: { c: 'D' },
  projectName: { c: 'D' }, region: { c: 'D' }, resubmitCount: { c: 'D' }, retakeReq: { c: 'D' }, rev: { c: 'D' }, review: { c: 'D' }, scaleRemind: { c: 'D', only: ['admin', 'boss'] },
  reviewBy: { c: 'D' }, reviewByOpenid: { c: 'D' }, reviewNote: { c: 'D' }, reviewTime: { c: 'D' }, rows: { c: 'D' }, saleCode: { c: 'D' },
  saleCodes: { c: 'D' }, saleInvoiced: { c: 'D' }, saleSettleNo: { c: 'D' }, saleSettled: { c: 'D' }, salesLabel: { c: 'D' }, salesManager: { c: 'D' },
  salesOpenid: { c: 'D' }, schemeCode: { c: 'D' }, short: { c: 'D' }, st: { c: 'D' }, stAt: { c: 'D' }, stBy: { c: 'D' }, stByRole: { c: 'D' },
  stCode: { c: 'D' }, stHist: { c: 'D' }, stNext: { c: 'D' }, stPrev: { c: 'D' }, stReason: { c: 'D' }, stRole: { c: 'D' }, stUser: { c: 'D' },
  stUserName: { c: 'D' }, status: { c: 'D' }, todoSealed: { c: 'D' }, totalWeight: { c: 'D' }, planTotalWeight: { c: 'D' }, zeroRows: { c: 'D' }, truckNo: { c: 'D' }, trucks: { c: 'D' },
  unitTag: { c: 'D' }, voided: { c: 'D' }, wbAt: { c: 'D' }, wbBy: { c: 'D' }, wbConfirmed: { c: 'D' }, wbDone: { c: 'D' }, wbMissing: { c: 'D' },
  wbNo: { c: 'D' }, wbRequired: { c: 'D' }, wbRows: { c: 'D' }, wbTrucks: { c: 'D' }, wbWaived: { c: 'D' }, wdReq: { c: 'D' },
  withdrawPending: { c: 'D' }, withdrawReq: { c: 'D' }, wxBills: { c: 'D' }, wxStatus: { c: 'D' }, approvedHead: { c: 'S' }, changeBossBy: { c: 'S' },
  decider: { c: 'S' }, doneReqId: { c: 'S' }, doneReqs: { c: 'S' }, lastReqId: { c: 'S' }, reqId: { c: 'S' }, reqTrail: { c: 'S' }, undo: { c: 'S' }
};
REG.request = {
  _id: { c: 'D' }, _openid: { c: 'D' }, acts: { c: 'D' }, base: { c: 'S' }, byLabel: { c: 'D' }, byName: { c: 'D' }, byRole: { c: 'D' },
  changes: { c: 'M' }, company: { c: 'D' }, companyKey: { c: 'D' }, createTime: { c: 'D' }, deciderName: { c: 'D' }, diffs: { c: 'M' },
  exported: { c: 'D' }, fields: { c: 'D' }, handover: { c: 'D' }, kind: { c: 'D' }, label: { c: 'D' }, logs: { c: 'D' }, name: { c: 'D' },
  onBehalfOf: { c: 'D' }, orderCode: { c: 'D' }, orderId: { c: 'D' }, orderIds: { c: 'D' }, orderMode: { c: 'D' }, orgUnit: { c: 'D' },
  plan: { c: 'D' }, planCode: { c: 'D' }, planId: { c: 'D' }, planStatus: { c: 'D' }, profile: { c: 'D' }, reason: { c: 'D' }, result: { c: 'D' },
  rev: { c: 'D' }, reviewBy: { c: 'D' }, reviewByOpenid: { c: 'D' }, reviewNote: { c: 'D' }, reviewTime: { c: 'D' }, sealed: { c: 'D' },
  signed: { c: 'D' }, signers: { c: 'D' }, snap: { c: 'M' }, st: { c: 'D' }, stAt: { c: 'D' }, stByRole: { c: 'D' }, stCode: { c: 'D' },
  stNext: { c: 'D' }, stPrev: { c: 'D' }, stReason: { c: 'D' }, stRole: { c: 'D' }, stUser: { c: 'D' }, status: { c: 'D' }, type: { c: 'D' },
  unit: { c: 'D' }, userId: { c: 'D' }, approvedHead: { c: 'S' }, changeBossBy: { c: 'S' }, decider: { c: 'S' }, doneReqId: { c: 'S' },
  doneReqs: { c: 'S' }, lastReqId: { c: 'S' }, reqId: { c: 'S' }, reqTrail: { c: 'S' }, undo: { c: 'S' }
};
REG.custstock = {
  _id: { c: 'D' }, _openid: { c: 'D' }, acts: { c: 'D' }, actualRows: { c: 'D' }, alloc: { c: 'D' }, batchAlloc: { c: 'D' }, batchChanged: { c: 'D' },
  batchNoReason: { c: 'D' }, batchOptions: { c: 'D' }, batchReason: { c: 'D' }, batchSuggest: { c: 'D' }, batchUnknown: { c: 'D' },
  cancelAgreed: { c: 'D' }, cancelBy: { c: 'D' }, cancelByOpenid: { c: 'D' }, cancelReason: { c: 'D' }, cancelTime: { c: 'D' },
  changePending: { c: 'D' }, changeReturned: { c: 'D' }, code: { c: 'D' }, company: { c: 'D' }, companyKey: { c: 'D' }, confirmBy: { c: 'D' },
  confirmNote: { c: 'D' }, confirmTime: { c: 'D' }, confirmedOnVer: { c: 'D' }, confirming: { c: 'D' }, createTime: { c: 'D' },
  customerName: { c: 'M' }, customerOpenid: { c: 'D' }, date: { c: 'D' }, diffErr: { c: 'D' }, diffOpen: { c: 'D' }, diffs: { c: 'D' },
  direction: { c: 'D' }, driver: { c: 'M' }, driverPhone: PII_M('phone'), excAt: { c: 'D' }, excBy: { c: 'D' }, excByLabel: { c: 'D' },
  excByOpenid: { c: 'D' }, excNote: { c: 'D' }, excType: { c: 'D' }, exportBy: { c: 'D' }, exportTime: { c: 'D' }, exported: { c: 'D' },
  ledgered: { c: 'D' }, logs: { c: 'D' }, mismatch: { c: 'D' }, mismatchText: { c: 'D' }, noticeCars: { c: 'D' }, noticeCode: { c: 'D' },
  noticeFileID: { c: 'D' }, noticeFileName: { c: 'D' }, noticeGenerated: { c: 'D' }, noticeGeneratedAt: { c: 'D' }, noticeGeneratedBy: { c: 'D' },
  noticeType: { c: 'D' }, noticeVer: { c: 'D' }, notices: { c: 'D' }, orgUnit: { c: 'D' }, overdrawW: { c: 'D' }, overrideReason: { c: 'D' },
  ownerKey: { c: 'D' }, ownerType: { c: 'D' }, pauseAgreed: { c: 'D' }, pauseHist: { c: 'D' }, paused: { c: 'D' }, planTime: { c: 'D' },
  plateCheck: { c: 'D' }, plateDiffId: { c: 'D' }, plateNote: { c: 'D' }, plateSeen: { c: 'D' }, prevState: { c: 'D' }, qrScene: { c: 'D' },
  redoOf: { c: 'D' }, remark: { c: 'D' }, rev: { c: 'D' }, reviewBy: { c: 'D' }, reviewByOpenid: { c: 'D' }, reviewNote: { c: 'D' },
  reviewTime: { c: 'D' }, rows: { c: 'D' }, rowsOverridden: { c: 'D' }, st: { c: 'D' }, stAt: { c: 'D' }, stByRole: { c: 'D' }, stCode: { c: 'D' },
  stNext: { c: 'D' }, stPrev: { c: 'D' }, stReason: { c: 'D' }, stRole: { c: 'D' }, stUser: { c: 'D' }, stUserName: { c: 'D' }, status: { c: 'D' },
  truck: { c: 'D' }, vehicleId: { c: 'D' }, versions: { c: 'D' }, warehouse: { c: 'D' }, wenxiBills: { c: 'D' }, wxUploadBy: { c: 'D' },
  wxUploadTime: { c: 'D' }, zone: { c: 'D' }, approvedHead: { c: 'S' }, changeBossBy: { c: 'S' }, decider: { c: 'S' }, doneReqId: { c: 'S' },
  doneReqs: { c: 'S' }, lastReqId: { c: 'S' }, reqId: { c: 'S' }, reqTrail: { c: 'S' }, undo: { c: 'S' }
};
// ── 2026-10-04 U24 接手（审核派）：lab/r2scan 列出的写库字段登记欠账，逐个补登记。
//   可见范围照现行下发：order / plan / custstock 没开 ENFORCE，未登记字段本来就原样下发（只报警），这里登 D 不加 only＝行为不变；
//   request 开着 ENFORCE：autoVoid、cancelBy、cancelTime、correctCode、correctOrderId、orgUnitAt、orgUnitFrom 原先被闸误剥，登 D 恢复下发；
//   stBy、stHist 在申请出口本来就由 dropStRaw 先拿掉、不下发，登 S（照现行，不放宽）。
//   内部字段（tempGrant、gapByOpenid、returnByOpenid 等带 openid 的）10-04 审核第三条按缺陷收窄：挪到下面 INTERNAL_KEYS 统一登 S、出口剥掉（下面三块的个数是挪走之前的）。
Object.assign(REG.request, {   // requests 补 9 个
  autoVoid: { c: 'D' }, cancelBy: { c: 'D' }, cancelTime: { c: 'D' }, correctCode: { c: 'D' }, correctOrderId: { c: 'D' }, orgUnitAt: { c: 'D' },
  orgUnitFrom: { c: 'D' },
  aiHint: { c: 'D', only: ['admin', 'boss'] },   // 2026-10-25 问088补 L411：已处理改单卡的 AI 提示，服务端算，只给公司领导级（actListRequests 另按 unitScope 把关）、运维
  stBy: { c: 'S' }, stHist: { c: 'S' }   // 申请出口在 piiScrub 之前就被 dropStRaw 拿掉（index.js dropStRaw），现行不下发＝登 S，不放宽
});
Object.assign(REG.plan, {   // plans 补 14 个
  stockOwner: { c: 'D' }, stockHost: { c: 'D' },   // 2026-10-17 外部寄存：stockHost 对接单位（审批单位）
  companyKeyAt: { c: 'D' }, issuing: { c: 'D' }, issuingAt: { c: 'D' }, issuingPartialAt: { c: 'D' },
  issuingPrev: { c: 'D' }, issuingSeenAt: { c: 'D' }, lockPlanDate: { c: 'D' }, orgUnitAt: { c: 'D' },
  salesMigratedAt: { c: 'D' }, withdrawn: { c: 'D' },
  ppNum: { c: 'D', only: ['admin', 'boss'] }, outDate: { c: 'D' }, tmr: { c: 'D', only: ['admin', 'keeper'] },   // 问138：预付不足提醒条的数（同 ppLeft，只给公司领导与运维）；出库日（业务经理计划页）
  payTerm: { c: 'D' }, creditTerms: { c: 'D' }, termsSource: { c: 'D' }, arSnap: { c: 'S' }, arPay: { c: 'D', only: ['admin', 'boss'] }, custBook: { c: 'D', only: ['admin', 'boss'] },   // 问597：审批页账本块同 arPay 只给能批的人；2026-11-03 问501：集采付款方式、条件；批准快照带单价不下发（详情出口另删）；审批页的客户应收逾期只给能批的人
  ldr: { c: 'D', only: ['admin', 'boss'] }, pl4: { c: 'D', only: ['admin', 'boss'] }, g01: { c: 'D', only: ['admin', 'boss'] }, ppLeft: { c: 'D', only: ['admin', 'boss'] }   // 问108-10 批准后余预付文字；2026-10-25 问108-37：待审卡随卡带 FIFO 毛利／保本价，只给能批的人（同详情 review）
});
Object.assign(REG.order, {   // orders 补 64 个
  stockOwner: { c: 'D' }, stockHost: { c: 'D' },   // 2026-10-17 外部寄存：stockHost 对接单位（归属权威字段）
  actualAlertAck: { c: 'D' }, actualAlertAckAt: { c: 'D' }, actualAlertAckBy: { c: 'D' }, actualAlertAt: { c: 'D' }, actualAlerts: { c: 'D' },
  arrivalExported: { c: 'D' }, arrivalExportedAt: { c: 'D' }, companyKeyAt: { c: 'D' }, contractNo: { c: 'D' },
  correctedBy: { c: 'D' }, correctedWeight: { c: 'D' }, correctsCode: { c: 'D' }, correctsOrderId: { c: 'D' },
  evidenceGap: { c: 'D' }, excAt: { c: 'D' }, excBy: { c: 'D' }, excClearAt: { c: 'D' }, excClearBy: { c: 'D' },
  excFields: { c: 'D' }, excNote: { c: 'D' }, excType: { c: 'D' }, exception: { c: 'D' }, gapAccepted: { c: 'D' }, gapAt: { c: 'D' },
  gapBy: { c: 'D' }, gapPending: { c: 'D' }, gapReason: { c: 'D' }, handover: { c: 'D' }, holdId: { c: 'D' },
  invoiceStatus: { c: 'D' }, orgUnitAt: { c: 'D' },
  prevState: { c: 'D' }, reexportNeeded: { c: 'D' }, reexportSince: { c: 'D' }, resealBy: { c: 'D' }, resealedAt: { c: 'D' }, retakes: { c: 'D' },
  unsealAt: { c: 'D' }, unsealBy: { c: 'D' }, unsealHistory: { c: 'D' }, unsealReqId: { c: 'D' }, unsealed: { c: 'D' },
  unvoidBy: { c: 'D' }, unvoidReqId: { c: 'D' }, unvoidTime: { c: 'D' }, voidBy: { c: 'D' }, voidKind: { c: 'D' }, voidReqId: { c: 'D' },
  voidTime: { c: 'D' }, wbKeeperFixed: { c: 'D' }, wbUnwaiveAt: { c: 'D' }, wbUnwaiveBy: { c: 'D' }, wbWaivedAt: { c: 'D' }, wbWaivedBy: { c: 'D' },
  wbWaivedWhy: { c: 'D' }
});
Object.assign(REG.custstock, {   // customer_stock_jobs 补 33 个
  applyCode: { c: 'D' }, applyId: { c: 'D' }, batchFixed: { c: 'D' }, cancelWhy: { c: 'D' }, carSeq: { c: 'D' }, carTotal: { c: 'D' },
  companyKeyAt: { c: 'D' }, damaged: { c: 'D' }, evidenceGap: { c: 'D' }, excClearAt: { c: 'D' }, excClearBy: { c: 'D' },
  gapAccepted: { c: 'D' }, gapAt: { c: 'D' }, gapBy: { c: 'D' }, gapPending: { c: 'D' }, gapReason: { c: 'D' },
  neverAccepted: { c: 'D' }, oldSubmits: { c: 'D' }, overPending: { c: 'D' },
  redoneCode: { c: 'D' }, retakes: { c: 'D' }, returnAt: { c: 'D' }, returnBy: { c: 'D' }, returnNote: { c: 'D' },
  returnTo: { c: 'D' }, returnType: { c: 'D' }, stBy: { c: 'D' }, stHist: { c: 'D' }
});
// ── 2026-10-04 审核第三条：openid 不下前端是定死的红线（不需用户定，按缺陷修）。
//   带 openid 的：tempGrant（to / from / fromIds）、gapByOpenid、returnByOpenid、salesMigratedFrom、excByOpenid（原先只对看不了全号的剥）；
//   其余前端没在读的内部记账：correctedId、wenxiBillHist、lineTombs、orgUnitFrom、companyKeyFrom、keysMigratedAt。
//   订单 / 计划 / 客户存货三种出口一律登 S，并由 index.js 里 piiScrub 外层在过闸前剥掉（这三种没开 ENFORCE，光登 S 只报警不拿）——六个岗位都收不到。
//   不在内：correctedBy 是订正单号（不是 openid，详情页「订正」那行在读）；unsealHistory 只有人名和时刻（详情页「曾解封修正」在读）；stBy / stHist 维持现状。
//   申请（request）出口的 orgUnitFrom 不动（上面那块登 D，照现行）。
var INTERNAL_KEYS = ['tempGrant', 'gapByOpenid', 'returnByOpenid', 'salesMigratedFrom', 'excByOpenid', 'correctedId', 'wenxiBillHist', 'lineTombs', 'orgUnitFrom', 'companyKeyFrom', 'keysMigratedAt'];
INTERNAL_KEYS.push('salesOpenid');   // 2026-10-28 隔离审查：业务员 openid 也不下前端（原 only 含领导、库管、业务经理）；业务经理判归属认出口算好的 mine，不再读 openid
var INTERNAL_KINDS = ['order', 'plan', 'custstock'];
INTERNAL_KINDS.forEach(function (k) { INTERNAL_KEYS.forEach(function (f) { REG[k][f] = { c: 'S' }; }); });
// 问250：嵌套对象里（lossConfirm、gapAccepted、retakes[]、warehouseBills[] 等）的 byOpenid 也不下发，其余字段保留；写时复制，不改入参
var NESTED_INTERNAL = ['byOpenid'];
function deepStripKeys(v, keys, depth) {
  if (!v || typeof v !== 'object' || depth > 8 || v instanceof Date) return v;
  if (Array.isArray(v)) { var ch = false, a = v.map(function (x) { var y = deepStripKeys(x, keys, depth + 1); if (y !== x) ch = true; return y; }); return ch ? a : v; }
  var out = v;
  Object.keys(v).forEach(function (k) {
    if (keys.indexOf(k) >= 0) { if (out === v) out = Object.assign({}, v); delete out[k]; return; }
    var y = deepStripKeys(v[k], keys, depth + 1);
    if (y !== v[k]) { if (out === v) out = Object.assign({}, v); out[k] = y; }
  });
  return out;
}
function stripInternal(kind, doc) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc) || INTERNAL_KINDS.indexOf(kind) < 0) return doc;
  var d = doc;
  INTERNAL_KEYS.forEach(function (f) { if (Object.prototype.hasOwnProperty.call(d, f)) { if (d === doc) d = Object.assign({}, doc); delete d[f]; } });
  return deepStripKeys(d, NESTED_INTERNAL, 0);
}
var INTERNAL_ROLES = ['admin', 'boss', 'keeper', 'sales', 'purchase'];
// 2026-10-04 V1-3 U24：非标准命名补强仍属黑名单，不能冒充任意字段全白名单。
var COST_KEY = /cost|cogs|buy_?price|in_?price|pur(chase)?_?price|jinjia|profit|gross|margin|funding|成本|进价|进货价|采购价|买入价|底价|保本价|毛利|盈亏/i;
var COST_LABELS = ['field', 'key', 'label', 'name', 'item'];
function costKeyIn(v, depth) {
  if (!v || typeof v !== 'object' || depth > 6) return '';
  for (var label of COST_LABELS) if (typeof v[label] === 'string' && COST_KEY.test(v[label])) return label;
  var ks = Array.isArray(v) ? v.map(function (_, i) { return i; }) : Object.keys(v);
  for (var i = 0; i < ks.length; i++) {
    var k = ks[i];
    if (typeof k === 'string' && COST_KEY.test(k)) return k;
    var r = costKeyIn(v[k], depth + 1);
    if (r) return r;
  }
  return '';
}
// qTaskIndex 新出口不沿用旧对象基线；仅导航和状态元数据，六岗可见，闻喜库无此出口。
var TASK_ROLES = ['admin', 'boss', 'keeper', 'sales', 'purchase', 'guest'];
REG.task = {
  taskType: { c: 'D', only: TASK_ROLES }, objectId: { c: 'D', only: TASK_ROLES },
  status: { c: 'D', only: TASK_ROLES }, statusLabel: { c: 'D', only: TASK_ROLES },
  ownerRole: { c: 'D', only: TASK_ROLES }, nextAction: { c: 'D', only: TASK_ROLES },
  parent: { c: 'D', only: TASK_ROLES }, rev: { c: 'D', only: TASK_ROLES },
  // 2026-10-12 任务中心 A 版卡面：类型标、单号、客户、规格、吨数、车数、日期、下一步钮字；只取各岗本来看得到的那一版，取不到为空
  tag: { c: 'D', only: TASK_ROLES }, title: { c: 'D', only: TASK_ROLES }, party: { c: 'D', only: TASK_ROLES }, spec: { c: 'D', only: TASK_ROLES },
  tons: { c: 'D', only: TASK_ROLES }, trucks: { c: 'D', only: TASK_ROLES }, day: { c: 'D', only: TASK_ROLES }, nextLabel: { c: 'D', only: TASK_ROLES }, reason: { c: 'D', only: TASK_ROLES }, gap: { c: 'D', only: TASK_ROLES },
  waitH: { c: 'D', only: TASK_ROLES },   // 2026-10-19 问088 L406-2：待审批已等待小时数
  amtFen: { c: 'D', only: ['admin', 'boss'] }, grossFen: { c: 'D', only: ['admin', 'boss'] }   // 2026-10-25 问108-27：金额与 FIFO 毛利（分），只公司领导和运维
};
// 2026-10-04 客户预付台账 qMyCredit：新出口不沿用基线，只客户收；对齐设计预览「预付、已占用、可用、流水」。
// 台账里的 _id、companyKey、idemKey、digest、reverseOf、by、byRole、at 都不下发（不登记＝严格白名单下拿掉并报警）。
var CREDIT_ROLES = ['guest'];
REG.credit = {
  state: { c: 'D', only: CREDIT_ROLES }, prepaidFen: { c: 'D', only: CREDIT_ROLES }, occupiedFen: { c: 'D', only: CREDIT_ROLES },
  availableFen: { c: 'D', only: CREDIT_ROLES }, entries: { c: 'D', only: CREDIT_ROLES }
};
REG.creditEntry = {
  kind: { c: 'D', only: CREDIT_ROLES }, label: { c: 'D', only: CREDIT_ROLES }, amountFen: { c: 'D', only: CREDIT_ROLES },
  date: { c: 'D', only: CREDIT_ROLES }, refCode: { c: 'D', only: CREDIT_ROLES },
  _id: { c: 'S' }, companyKey: { c: 'S' }, idemKey: { c: 'S' }, digest: { c: 'S' }, reverseOf: { c: 'S' }, by: { c: 'S' }, byRole: { c: 'S' }, at: { c: 'S' }
};
// 2026-10-04 E13：统一搜索结果行只下发这几个字段（不带 openid、companyKey、额度）；10-05 搜索-2 图加 tag（类型标）、cells（两格数格 [{k,v}]）、stCode（状态码，前端按 stview.tone 上色）
REG.search = {
  bizType: { c: 'D', only: TASK_ROLES }, bizId: { c: 'D', only: TASK_ROLES }, title: { c: 'D', only: TASK_ROLES },
  sub: { c: 'D', only: TASK_ROLES }, status: { c: 'D', only: TASK_ROLES }, parent: { c: 'D', only: TASK_ROLES },
  tag: { c: 'D', only: TASK_ROLES }, cells: { c: 'D', only: TASK_ROLES }, stCode: { c: 'D', only: TASK_ROLES }
};
// 2026-10-04 乙组 E14：站内通知 qNotices 出口（六岗可见，闻喜库无此出口）；to / stateAtSend / coKey / unit 只服务端用
REG.notice = {
  id: { c: 'D', only: TASK_ROLES }, bizType: { c: 'D', only: TASK_ROLES }, bizId: { c: 'D', only: TASK_ROLES }, title: { c: 'D', only: TASK_ROLES },
  createdAt: { c: 'D', only: TASK_ROLES }, read: { c: 'D', only: TASK_ROLES }, changed: { c: 'D', only: TASK_ROLES },   // 2026-10-05 E14 返修：done → changed（环节变没变，不冒充办完）
  sub: { c: 'D', only: TASK_ROLES }, kind: { c: 'D', only: TASK_ROLES }, ref: { c: 'D', only: TASK_ROLES }, page: { c: 'D', only: TASK_ROLES },   // 2026-10-24 压库提醒：去看库存的页（只 aged 类下发）；2026-10-19 问088 L406／L423：副行、主动提醒类别、信号键
  to: { c: 'S' }, stateAtSend: { c: 'S' }, coKey: { c: 'S' }, unit: { c: 'S' }, pushState: { c: 'S' }, round: { c: 'S' }, event: { c: 'S' },
  aiKind: { c: 'S' }, aiRef: { c: 'S' },
  cells: { c: 'D', only: TASK_ROLES }   // 问108-28：压库／缺货信号的数格 [{k,v}]；压库的金额格服务端只写给公司领导与运维
};
// 2026-10-23 问088 L425：客户档案 custProfile 出口（业务经理、公司领导、运维；userId 只服务端用，不下发）
var PROF_ROLES = ['sales', 'boss', 'admin'];
REG.custprof = {
  name: { c: 'D', only: PROF_ROLES }, specs: { c: 'D', only: PROF_ROLES }, usualQty: { c: 'D', only: PROF_ROLES }, lastPrice: { c: 'D', only: PROF_ROLES },
  interval: { c: 'D', only: PROF_ROLES }, pay: { c: 'D', only: PROF_ROLES }, updatedAt: { c: 'D', only: PROF_ROLES },
  userId: { c: 'S' }, _id: { c: 'S' }
};
var ENFORCE = { request: true, task: true, credit: true, creditEntry: true, search: true, notice: true, custprof: true };
var ALARMS = [];
var SEEN = {};
var DUMPING = typeof process !== 'undefined' && !!(process.env && process.env.FIELDREG_DUMP);
// 2026-10-04 V1-3 U24：冷启动报警持久化，只写规则元数据。
var PENDING_ALARMS = Object.create(null);
var ALARM_COL = 'field_registry_alarms';
function alarm(key, context) {
  if (ALARMS.indexOf(key) < 0 && ALARMS.length < 200) ALARMS.push(key);
  var p = key.split('|');
  var valid = function (s) { return typeof s === 'string' && /^[A-Za-z_][A-Za-z0-9_.]{0,95}$/.test(s) ? s : 'invalid_key'; };
  var data = { kind: valid(p[0]), role: valid(p[1]), field: valid(p[2]), reason: valid(p[3]) };
  if (key === '[字段闸未标种类]') data = { kind: 'unknown', role: 'unknown', field: 'unknown', reason: 'kind_missing' };
  data.action = valid(context && context.action);
  var a = context && context.actor;
  data.scopeClass = a && a.role === 'boss' ? (require('./orgunits').isFullUnit(a.orgUnit) ? 'full' : 'unit') : 'other';
  var id = require('crypto').createHash('sha256').update(JSON.stringify(data)).digest('hex');
  if (Object.keys(PENDING_ALARMS).length < 500 || PENDING_ALARMS[id]) PENDING_ALARMS[id] = data;
  else {
    var overflow = { kind: 'unknown', role: 'unknown', field: 'unknown', reason: 'queue_overflow' };
    PENDING_ALARMS[require('crypto').createHash('sha256').update(JSON.stringify(overflow)).digest('hex')] = overflow;
    console.error('[字段报警队列已满]');
  }
}
async function flush(db) {
  var entries = Object.entries(PENDING_ALARMS), failed = 0;
  for (var i = 0; i < entries.length; i++) {
    var id = entries[i][0], data = entries[i][1];
    try {
      await db.collection(ALARM_COL).doc(id).set({ data: data });
      if (PENDING_ALARMS[id] === data) delete PENDING_ALARMS[id];
    } catch (e) { failed++; console.error('[字段报警持久化失败]', id, JSON.stringify(data)); }   // 2026-10-05 wc56：写库失败时元数据只留在内存队列，冷启动即丢；kind_unregistered／shape_invalid／kind_missing 在 guard 里也没打过日志——这里把六键元数据（不含业务值）打进日志兜底
  }
  return { ok: failed === 0, attempted: entries.length, failed: failed };
}
async function list(actor, db, event) {
  if (!actor || actor.role !== 'admin' || actor.status !== 'active' || actor.loggedOut === true) return { ok: false, code: 'NO_PERMISSION' };
  try {
    var cursor = event && event.cursor, query = db.collection(ALARM_COL);
    if (cursor !== undefined) {
      if (typeof cursor !== 'string' || !/^[a-f0-9]{64}$/.test(cursor)) return { ok: false, code: 'BAD_CURSOR' };
      query = query.where({ _id: db.command.gt(cursor) });
    }
    var r = await query.orderBy('_id', 'asc').limit(101).get(), rows = r.data || [], visible = rows.slice(0, 100);
    return { ok: true, data: visible.map(function (x) { return { kind: x.kind, role: x.role, field: x.field, reason: x.reason, action: x.action, scopeClass: x.scopeClass }; }),
      hasMore: rows.length > 100, nextCursor: rows.length > 100 ? visible[99]._id : null };
  } catch (e) { return { ok: false, code: 'ALARM_READ_FAILED' }; }
}

function scrubCosts(v, depth, seen) {
  if (v === null || typeof v !== 'object') return v;
  if (depth > 32 || seen.has(v)) throw Error('FIELD_SHAPE_INVALID');
  seen.add(v);
  var out;
  if (depth > 0 && !Array.isArray(v) && COST_LABELS.some(function (k) { return typeof v[k] === 'string' && COST_KEY.test(v[k]); })) out = undefined;
  else if (Array.isArray(v)) out = v.map(function (x) { return scrubCosts(x, depth + 1, seen); }).filter(function (x) { return x !== undefined; });
  else {
    out = {};
    Object.keys(v).forEach(function (k) {
      if (!COST_KEY.test(k) && !['__proto__', 'constructor', 'prototype'].includes(k) &&
        !(depth === 0 && COST_LABELS.includes(k) && typeof v[k] === 'string' && COST_KEY.test(v[k]))) {
        var x = scrubCosts(v[k], depth + 1, seen); if (x !== undefined) out[k] = x;
      }
    });
  }
  seen.delete(v); return out;
}
function piiFull(t, v) { return typeof v === 'string' && v.indexOf('*') < 0 && maskPii(t, v) !== v; }
function maskPii(t, v) { var P = require('./pii'); return t === 'id' ? P.maskId(v) : P.maskPhone(v); }
function guard(kind, role, doc, context) {
  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return doc;
  if (!kind) {   // 出口没标种类：不静默放行，报警（d521 d 项另查源码里每处都标了）
    alarm('[字段闸未标种类]', context);
    console.error('[字段闸未标种类]', role);
    return {};
  }
  if (!Object.prototype.hasOwnProperty.call(REG, kind)) {
    if (DUMPING) { var s0 = SEEN[kind] || (SEEN[kind] = {}); Object.keys(doc).forEach(function (k) { s0[k] = (s0[k] || 0) + 1; }); }
    alarm(kind + '|' + role + '|unknown|kind_unregistered', context);
    return {};
  }
  var reg = REG[kind], bad = [];
  var seen = SEEN[kind] || (SEEN[kind] = {});
  Object.keys(doc).forEach(function (k) {
    seen[k] = (seen[k] || 0) + 1;
    var e = Object.prototype.hasOwnProperty.call(reg, k) ? reg[k] : null;
    if (!e) bad.push([k, 'unregistered']);
    else if (e.c === 'S') bad.push([k, 'server_only']);
    else if (Array.isArray(e.only) && e.only.indexOf(role) < 0) {
      if (e.pii) { if (piiFull(e.pii, doc[k])) bad.push([k, 'pii_full_role']); }
      else bad.push([k, 'role_not_allowed']);
    }
  });
  // 2026-10-04 V1-3 U24：单位领导与非内部岗位递归裁成本；公司领导原权限保留。
  var restrictedCost = INTERNAL_ROLES.indexOf(role) < 0 || (role === 'boss' && (!context || !context.actor || !require('./orgunits').isFullUnit(context.actor.orgUnit)));
  if (kind === 'request' && restrictedCost) {
    ['changes', 'snap', 'diffs', 'fields', 'plan', 'profile', 'result'].forEach(function (f) {
      var hit = costKeyIn(doc[f], 0);
      if (hit) bad.push([f + '.' + hit, 'cost_in_subkey']);
    });
  }
  if (!bad.length) {
    if (kind === 'request' && restrictedCost) {
      try { return scrubCosts(doc, 0, new WeakSet()); }
      catch (e) { alarm(kind + '|' + role + '|unknown|shape_invalid', context); return {}; }
    }
    return doc;
  }
  bad.forEach(function (b) {
    var key = kind + '|' + role + '|' + b[0] + '|' + b[1];
    alarm(key, context);
    console.error('[字段未登记]', kind, role, b[0], b[1]);
  });
  var o = Object.assign({}, doc);
  bad.forEach(function (b) { if (b[1] === 'pii_full_role') o[b[0]] = maskPii(reg[b[0]].pii, o[b[0]]); });   // 全号兜底打码，不论 ENFORCE
  if (!ENFORCE[kind]) return bad.some(function (b) { return b[1] === 'pii_full_role'; }) ? o : doc;
  var out = o;
  bad.forEach(function (b) { if (b[1] !== 'cost_in_subkey' && b[1] !== 'pii_full_role') delete out[b[0]]; });
  if (kind === 'request' && restrictedCost) {
    try { out = scrubCosts(out, 0, new WeakSet()); }
    catch (e) { alarm(kind + '|' + role + '|unknown|shape_invalid', context); return {}; }
  }
  return out;
}

if (typeof process !== 'undefined' && process.env && process.env.FIELDREG_DUMP) {
  process.on('exit', function () { try { require('fs').appendFileSync(process.env.FIELDREG_DUMP, JSON.stringify({ seen: SEEN, alarms: ALARMS }) + '\n'); } catch (e) { /* 采集用，失败不影响 */ } });
}

module.exports = { NESTED_INTERNAL_KEYS: NESTED_INTERNAL, REG: REG, ENFORCE: ENFORCE, ALARMS: ALARMS, SEEN: SEEN, guard: guard, flush: flush, list: list, INTERNAL_KEYS: INTERNAL_KEYS, stripInternal: stripInternal };
