#!/usr/bin/env bash
set -u
cd "$(dirname "$0")"

clear 2>/dev/null || true
echo "============================================================"
echo "  Pip & Pals · 教室局域网课堂启动器 (Mac)"
echo "============================================================"

# Load classroom.env if present
if [ -f "./classroom.env" ]; then
  while IFS= read -r line || [ -n "$line" ]; do
    line="${line%$'\r'}"
    case "$line" in
      ''|\#*) continue ;;
    esac
    if [[ "$line" == *=* ]]; then
      key="${line%%=*}"
      val="${line#*=}"
      key="$(printf '%s' "$key" | tr -d '[:space:]')"
      val="${val%\"}"
      val="${val#\"}"
      val="${val%\'}"
      val="${val#\'}"
      if [ -n "$key" ] && [ -z "${!key+x}" ]; then
        export "$key=$val"
      fi
    fi
  done < "./classroom.env"
fi

export HOST="${HOST:-0.0.0.0}"
export PORT="${PORT:-4173}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$HOME/.volta/bin:$HOME/.asdf/shims:$HOME/.local/share/mise/shims:$HOME/.fnm:$PATH"

pause_and_exit() {
  local code="${1:-0}"
  echo ""
  read -r -p "按回车键关闭此窗口..." _ || true
  exit "$code"
}

find_node() {
  if [ -n "${NODE_BIN:-}" ] && [ -x "$NODE_BIN" ]; then
    printf '%s\n' "$NODE_BIN"
    return 0
  fi
  if command -v node >/dev/null 2>&1; then
    command -v node
    return 0
  fi
  for candidate in \
    /opt/homebrew/bin/node \
    /usr/local/bin/node \
    "$HOME/.volta/bin/node" \
    "$HOME/.asdf/shims/node" \
    "$HOME/.dsh/dsh-runtimes/dsh-primary-runtime/dependencies/node/bin/node"
  do
    if [ -x "$candidate" ]; then
      printf '%s\n' "$candidate"
      return 0
    fi
  done
  if [ -d "$HOME/.nvm/versions/node" ]; then
    local nvm_node
    nvm_node="$(ls -1d "$HOME"/.nvm/versions/node/v*/bin/node 2>/dev/null | sort -V | tail -n 1 || true)"
    if [ -n "$nvm_node" ] && [ -x "$nvm_node" ]; then
      printf '%s\n' "$nvm_node"
      return 0
    fi
  fi
  return 1
}

NODE_BIN="$(find_node || true)"
if [ -z "$NODE_BIN" ]; then
  echo ""
  echo "未在这台 Mac 上找到 Node.js（需要 18 或更高版本）。"
  echo "请先安装 Node.js：https://nodejs.org/"
  pause_and_exit 1
fi

NODE_VER="$("$NODE_BIN" -v 2>/dev/null || echo 'unknown')"
NODE_MAJOR="$("$NODE_BIN" -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
if [ "$NODE_MAJOR" -lt 18 ]; then
  echo ""
  echo "检测到 Node.js 版本为 ${NODE_VER}，需要 18 或更高版本。"
  echo "请前往 https://nodejs.org/ 更新后再启动。"
  pause_and_exit 1
fi

TEACHER_URL="http://127.0.0.1:${PORT}/#/teacher"

# Check if already running on this port
if curl -fsS --max-time 1 "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
  echo ""
  echo "Pip & Pals 服务已经在运行中（端口 ${PORT}）！"
  echo "正在为你直接打开老师工作台：${TEACHER_URL}"
  open "$TEACHER_URL" >/dev/null 2>&1 || true
  LAN_IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || true)"
  if [ -n "$LAN_IP" ]; then
    echo "同一 Wi-Fi 学生访问地址：http://${LAN_IP}:${PORT}/"
  fi
  echo "（如需查看或投影二维码，请在老师工作台顶部点击 “Project QR full screen”）"
  pause_and_exit 0
fi

# Check if another program is occupying the port
if lsof -iTCP:"${PORT}" -sTCP:LISTEN >/dev/null 2>&1; then
  echo ""
  echo "端口 ${PORT} 已被本机其他程序占用。"
  echo "你可以用文本编辑打开同目录的 classroom.env，把 PORT=4173 改成 PORT=5000 后再双击启动。"
  pause_and_exit 1
fi

echo "Node.js: ${NODE_VER} (${NODE_BIN})"
echo "提示：上课期间请保持此窗口开启（可最小化），已自动开启防休眠。"
echo "下课后按 Ctrl + C 或直接关闭此窗口即可停止服务。"
echo ""

# Open browser automatically once the server responds
(
  for _ in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do
    if curl -fsS --max-time 1 "http://127.0.0.1:${PORT}/api/health" >/dev/null 2>&1; then
      open "$TEACHER_URL" >/dev/null 2>&1 || true
      break
    fi
    sleep 0.4
  done
) &

if command -v caffeinate >/dev/null 2>&1; then
  caffeinate -i "$NODE_BIN" server.mjs
  STATUS=$?
else
  "$NODE_BIN" server.mjs
  STATUS=$?
fi

if [ "$STATUS" -ne 0 ] && [ "$STATUS" -ne 130 ]; then
  echo ""
  echo "服务异常退出（退出码 ${STATUS}）。"
  pause_and_exit "$STATUS"
fi
