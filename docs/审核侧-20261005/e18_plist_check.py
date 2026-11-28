#!/usr/bin/env python3
"""E18 plist 静态检查（只读）。拟放 lab/audit/e18_plist_check.py（落地由代码会话做）。
用法：python3 e18_plist_check.py [plist 路径 ...]
  不带参数：检查 ~/Library/LaunchAgents/com.shanjin.*.plist（不含 .bak）
            和 厂边库/04-库存台账/ 下名字含「待加载」的 plist。
规则（任务书 16.1：18:10 继续只对账）：
  R1 已加载目录（LaunchAgents）里的 plist 不得带 --apply
  R2 待加载的 plist（带 --apply）只报告，不得被加载：若 launchctl 里实际在跑它的参数含 --apply 则红
  R3 入口必须是 /usr/bin/python3 + fetch_cloud_exports.py，定时 18:10
  R4 入口脚本存在，并打印 sha256
只读：不写文件、不调 launchctl load/unload，只调 launchctl print。退出码 0 全绿，1 有红。
"""
import sys, os, glob, hashlib, plistlib, subprocess

HOME = os.path.expanduser("~")
LA = os.path.join(HOME, "Library/LaunchAgents")
KB = os.path.join(HOME, "Desktop/厂边库/04-库存台账")
LABEL = "com.shanjin.daily-recon"

def sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        h.update(f.read())
    return h.hexdigest()

def live_args():
    try:
        out = subprocess.run(["launchctl", "print", "gui/%d/%s" % (os.getuid(), LABEL)],
                             capture_output=True, text=True, timeout=10).stdout
    except Exception:
        return None
    a, on = [], False
    for ln in out.splitlines():
        s = ln.strip()
        if s.startswith("arguments = {"):
            on = True
            continue
        if on:
            if s == "}":
                break
            a.append(s)
    return a or None

def check(path, loaded):
    red = []
    raw = open(path, "rb").read()
    try:
        d = plistlib.loads(raw)
    except Exception:
        # 注释里写了「--apply」的 plist 严格 XML 不合法（plutil/launchd 宽容放行，
        # plistlib 不放行），先剥掉注释再解析；是否带 --apply 只看解析后的 ProgramArguments，不看注释文字
        import re
        d = plistlib.loads(re.sub(rb"<!--.*?-->", b"", raw, flags=re.S))
        print("注意   : 注释里含「--」，严格 XML 不合法（plutil -lint 仍 OK）")
    args = d.get("ProgramArguments", [])
    print("文件   :", path)
    print("sha256 :", sha(path))
    print("Label  :", d.get("Label"))
    print("参数   :", args)
    print("定时   :", d.get("StartCalendarInterval"))
    print("工作目录:", d.get("WorkingDirectory"))
    has_apply = any(x.lstrip("-") == "apply" for x in args)
    print("带 --apply:", has_apply, "（已加载位置）" if loaded else "（待加载件，仅报告）")
    if loaded and has_apply:
        red.append("R1 已加载目录里的 plist 带 --apply")
    if len(args) < 2 or args[0] != "/usr/bin/python3" or os.path.basename(args[1]) != "fetch_cloud_exports.py":
        red.append("R3 入口不是 /usr/bin/python3 fetch_cloud_exports.py")
    cal = d.get("StartCalendarInterval") or {}
    if cal.get("Hour") != 18 or cal.get("Minute") != 10:
        red.append("R3 定时不是 18:10")
    if len(args) > 1:
        if os.path.exists(args[1]):
            print("入口脚本 sha256:", sha(args[1]))
        else:
            red.append("R4 入口脚本不存在")
    for r in red:
        print("  [红]", r)
    if not red:
        print("  [绿]")
    print()
    return red

def main():
    paths = sys.argv[1:]
    if paths:
        items = [(p, os.path.dirname(os.path.abspath(p)) == LA) for p in paths]  # 副本一律按「非已加载」报告
    else:
        items = [(p, True) for p in sorted(glob.glob(os.path.join(LA, "com.shanjin.*.plist")))]
        items += [(p, False) for p in sorted(glob.glob(os.path.join(KB, "*待加载*")))]
    red = []
    for p, loaded in items:
        red += check(p, loaded)
    la = live_args()
    print("launchctl 当前运行参数:", la)
    if la and any(x.lstrip("-") == "apply" for x in la):
        red.append("R2 launchctl 当前 job 参数含 --apply")
    print("\n结论:", "全绿" if not red else "有红 %d 项" % len(red))
    sys.exit(1 if red else 0)

if __name__ == "__main__":
    main()
