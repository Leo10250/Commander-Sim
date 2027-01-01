#!/bin/zsh -f
# Finder launches Terminal outside the project, often with a minimal PATH.
function launcher_error() {
  print -ru2 -- "$1"
  if [[ -t 0 ]]; then read -r 'reply?按回车退出。'; fi
  exit 1
}

cd -- "${0:A:h}" || launcher_error "无法打开游戏文件夹，请检查终端的访问权限。"
[[ -f scripts/lan.mjs && -f scripts/mac.mjs && -f scripts/notices.mjs &&
   -f package.json && -f package-lock.json && -f .nvmrc && -f index.html ]] ||
  launcher_error "请把启动器放回完整的 Commander-Sim 游戏文件夹。"

version=$(<.nvmrc)
for runtime in "${NVM_DIR:-$HOME/.nvm}/versions/node/v$version/bin/node" \
    "${commands[node]}" /opt/homebrew/opt/node@22/bin/node /opt/homebrew/bin/node /usr/local/bin/node; do
  [[ -x "$runtime" ]] && "$runtime" -e '
    const [major, minor] = process.versions.node.split(".").map(Number)
    process.exit(major > 22 || (major === 22 && minor >= 12) ? 0 : 1)
  ' && break
  runtime=''
done
[[ -n "$runtime" ]] || launcher_error "请先安装 Node.js 22.12 或更新版本，再双击启动。"
[[ -f node_modules/vite/package.json && -f node_modules/peer/package.json && -f node_modules/peerjs/package.json ]] ||
  launcher_error "缺少游戏依赖。请在游戏文件夹中打开终端，运行 npm ci 后重试。"

case "${1:-}" in
  --local) mode=local; shift ;;
  --lan) mode=lan; shift ;;
  *)
    mode=lan
    if [[ -t 0 ]]; then
      print '军团统帅 · 双人试玩'
      print '1  只在本机试玩，打开两个窗口，可选单人关卡'
      print '2  两台电脑，同一可信 Wi-Fi（默认）'
      read -r 'choice?选择 1 或 2，按回车启动：' || exit 1
      case "$choice" in
        1) mode=local ;;
        ''|2) ;;
        *) launcher_error "请选择 1 或 2。" ;;
      esac
    fi ;;
esac

exec "$runtime" scripts/lan.mjs --mac "$mode" "$@"
