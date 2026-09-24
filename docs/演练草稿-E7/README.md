# E7 迁移成套演练草稿（设计 09-24；审核派）

`d245_mig_suite.js`：依据 `演练断言-C7E4E5批` §六（M-1～M-9）、E8 §三 / §四 / §八之二。三个迁移函数（`migrateSalesOwner0923`、`migrateOrgUnit0923`、`migrateCompanyKey0923`）的共同规矩一起核；已有 `d149`、`d206` 不重复。

**现在代码跑（临时目录实跑，没往 lab 写）：22 ✅ / 0 ❌——全绿**

- 三个函数都：空跑一条不写、回清单；口令错不写；小程序端（带 OPENID）调拒；`GO` 真写成功；真写跑两次不重复写；`UNDO` 能跑。
- `migrateCompanyKey0923`：`#` 打头的账号进人工清单、不回填；老客户账号回填 `companyKey`；**`companyKey` 为 `null` 的账号也回填**——隔离返修第 33 条的洞只在 `api` 的 `guestsNoKey`（同名查询漏 `null`），迁移这一侧是好的。

**写演练时注意（踩过）**：lab 的 `load()` 每次调用会给没写的 `phoneVerified / company / orgUnit` 补默认值，造数不写全的话「空跑前后比」会误报「变了」——造数把这三个字段写全。

没覆盖、要在测试环境做的：M-6（新 `api` 已用到 `companyKey` 后再 `UNDO` 要拒或只撤没被用到的）、M-7（造数脚本连正式环境自拒）、M-9（三个函数的先后顺序）。
