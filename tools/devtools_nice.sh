#!/bin/bash
# 问1032：微信开发者工具 GPU／渲染进程降优先级＋占用过高提醒。只在本机、只调 nice 值，不碰小程序代码和系统安全设置。
# 开：bash tools/devtools_nice.sh on　关：bash tools/devtools_nice.sh off　状态：bash tools/devtools_nice.sh status
PLIST="$HOME/Library/LaunchAgents/com.shanjin.devtools-nice.plist"
LABEL="com.shanjin.devtools-nice"
SELF="$(cd "$(dirname "$0")" && pwd)/devtools_nice.sh"
case "${1:-run}" in
  on)
    cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key><string>$LABEL</string>
<key>ProgramArguments</key><array><string>/bin/bash</string><string>$SELF</string><string>run</string></array>
<key>RunAtLoad</key><true/><key>KeepAlive</key><true/>
<key>ProcessType</key><string>Background</string><key>Nice</key><integer>10</integer>
</dict></plist>
EOF
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null; launchctl bootstrap "gui/$(id -u)" "$PLIST" && echo "已开" ;;
  off) launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null; rm -f "$PLIST"; echo "已关" ;;
  status) launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1 && echo "开" || echo "关" ;;
  run)
    HOT=0
    while true; do
      # 只找开发者工具自己的 Helper（GPU／Renderer），排除本脚本
      LINES=$(ps -axo pid=,pcpu=,ni=,command= | grep -iE "(wechatwebdevtools|微信开发者工具).*Helper \\((GPU|Renderer)\\)" | grep -v grep)
      TOP=0
      while read -r PID CPU NI REST; do
        [ -z "$PID" ] && continue
        [ "${NI:-0}" -lt 10 ] && renice -n 10 -p "$PID" >/dev/null 2>&1
        C=${CPU%.*}; [ "${C:-0}" -gt "$TOP" ] && TOP=$C
      done <<< "$LINES"
      if [ "$TOP" -ge 80 ]; then HOT=$((HOT+1)); else HOT=0; fi
      if [ "$HOT" -eq 6 ]; then   # 连续约 2 分钟高占用才提醒一次
        osascript -e 'display notification "开发者工具的 GPU／渲染进程持续占满，已降优先级；可关掉模拟器面板或重开工具" with title "开发者工具占用过高"' >/dev/null 2>&1
      fi
      sleep 20
    done ;;
esac
