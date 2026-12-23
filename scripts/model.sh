#!/usr/bin/env bash
# Ubuntu x86-64 runner only. Model, credentials and CLI stay outside the checkout.
set -euo pipefail
umask 077
original_home=$HOME
token=${NIGHTGUARD_GITHUB_TOKEN:-}
unset NIGHTGUARD_GITHUB_TOKEN
base=$(mktemp -d "${RUNNER_TEMP:?}/model.XXXXXXXX")
repo=$PWD
export HOME="$base/home"
export TIRION_HOME="$HOME/.tirion"
export TIRION_INSTALL_DIR="$base/bin"
export PATH="$TIRION_INSTALL_DIR:$PATH"
mkdir -p "$TIRION_HOME/config"
cd "$base"

download() {
  curl -fsSL --proto '=https' --retry 3 --connect-timeout 20 --max-time 480 "$1" -o "$2"
  printf '%s  %s\n' "$3" "$2" | sha256sum --check
}

# Pin both the published archive and the previously verified executable.
# No shell installer, background services or shell profile changes are needed.
mkdir -p "$TIRION_INSTALL_DIR"
download 'https://github.com/tirioncode/tirion/releases/download/v0.5.0.983/tirion-x86_64-unknown-linux-musl.tar.gz' \
  tirion.tar.gz 1f6485f557e6669a2d766d57c0500490cc8fe2ecbd40a606ba7b7773d5b0529e
tar -xzf tirion.tar.gz -C "$TIRION_INSTALL_DIR" tirion
echo '22a1619cc370d24c17693130c14bf692a53ee1a862beb4b0b7d73aa11a35b919  bin/tirion' | sha256sum --check
download 'https://github.com/ggml-org/llama.cpp/releases/download/b13432/llama-b13432-bin-ubuntu-x64.tar.gz' \
  llama.tar.gz ee23fa6e0a32f9f5f6ffe9d3f8fb7cf638d4ec9c5df76a4bdae9b61b1f31c37f
tar -xzf llama.tar.gz
if [[ "${1:-}" == worker-status-escalation ]]; then
  download 'https://huggingface.co/Qwen/Qwen2.5-Coder-3B-Instruct-GGUF/resolve/b052da96e84324589544585e439f410ccae19904/qwen2.5-coder-3b-instruct-q4_k_m.gguf' \
    coder.gguf 724fb256bec1ff062b2f65e4569e871ad2e95ab2a3989723d1769c54294730b7
else
  download 'https://huggingface.co/Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF/resolve/main/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf' \
  coder.gguf cc324af070c2ecbfd324a30884d2f951a7ff756aba85cb811a6ec436933bb046
fi
cat > "$TIRION_HOME/config/user-settings.toml" <<'SETTINGS'
[provider_profiles.llamacpp]
base_url = "http://127.0.0.1:9931/v1"
authentication = { primary = { source = "none" } }

[model_profiles.local]
provider_profile = "llamacpp"
base_model = "qwen2.5-coder"

[roles]
build = "local"
ask = "local"
plan = "local"
SETTINGS

export TIRION_OFFLINE=1
export NO_PROXY=localhost,127.0.0.1
export no_proxy="$NO_PROXY"
primary_grammar='root ::= "KEEP" | "UPGRADE" | "REVIEW"'
if [[ "${1:-}" == worker-status-escalation ]]; then
  primary_grammar=$(cd "$repo" && node scripts/worker-status-repair.mjs --reviewer-grammar)
elif [[ "${1:-}" == worker-status-repair ]]; then
  primary_grammar=$(cd "$repo" && node scripts/worker-status-repair.mjs --writer-grammar)
elif [[ "${1:-}" == tx-type-repair || "${1:-}" == tx-type-rereview ]]; then
  primary_grammar='root ::= "0" | "1" | "2" | "3"'
elif [[ "${1:-}" == incident ]]; then
  primary_grammar='root ::= "PIN" | "TEST" | "QUALITY" | "AGENT" | "ARTIFACT" | "SETUP" | "OTHER" | "MULTIPLE" | "WAIT" | "NO_FAILURE"'
fi
./llama-b13432/llama-server --model coder.gguf --alias qwen2.5-coder --host 127.0.0.1 --port 9931 \
  --ctx-size 24576 --parallel 1 --threads 3 --threads-batch 3 --temp 0.1 --jinja --grammar "$primary_grammar" --no-webui --no-warmup >server.log 2>&1 &
pid=$!
servers=("$pid")
cleanup() {
  if [[ -f "$base/reviewer.log" ]] && grep -Eiq '(context.{0,80}(exceed|too (large|small|long)|limit)|exceed.{0,80}context)' "$base/reviewer.log"; then
    echo 'Reviewer server diagnostic: context boundary reported'
  fi
  kill "${servers[@]}" 2>/dev/null || true
}
trap cleanup EXIT
case "${1:-}" in
  drill|repair|real-repair|real-repair-strong|checkpoint-repair|repair-arena|sonar-context|sonar-context-panel|draft-publication)
    target=examples/legacy
    if [[ "$1" == repair ]]; then target=${2:?Expected a project root}; fi
    if [[ "$1" == real-repair || "$1" == real-repair-strong || "$1" == repair-arena ]]; then
      grammar='root ::= "if WINDOW " cmp " 0 " conj " FIELD " cmp " 0: sys.exit(\"window and field must be positive integers\")"
cmp ::= "<" | "<=" | ">" | ">=" | "=="
conj ::= "or" | "and"'
    elif [[ "$1" == sonar-context || "$1" == sonar-context-panel ]]; then
      grammar=$(cd "$repo" && node scripts/sonar-context-pilot.mjs --grammar)
    elif [[ "$1" == draft-publication ]]; then
      grammar=$(cd "$repo" && node scripts/draft-publication-pilot.mjs --grammar)
    elif [[ "$1" == checkpoint-repair ]]; then
      # The grammar includes single quotes in generated JS; use a literal heredoc.
      grammar=$(cat <<'GRAMMAR'
root ::= lazybefore "\n" (lazyafter | eagerafter) | eagerbefore "\n" lazyafter
lazybefore ::= "const before = await once(dir,'before',()=>check(source));"
lazyafter ::= "const after = await once(dir,'after-'+attempt,()=>check(candidate));"
eagerbefore ::= "const before = receipt(dir,'before',check(source));"
eagerafter ::= "const after = receipt(dir, 'after-'+attempt, check(candidate));"
GRAMMAR
)
    else
      grammar=$(cd "$repo" && cd -- "$target" && node "$repo/scripts/writer-grammar.mjs")
    fi
    export NIGHTGUARD_WRITER_HOME="$base/writer"
    mkdir -p "$NIGHTGUARD_WRITER_HOME/config"
    sed 's/:9931/:9933/' "$TIRION_HOME/config/user-settings.toml" >"$NIGHTGUARD_WRITER_HOME/config/user-settings.toml"
    ./llama-b13432/llama-server --model coder.gguf --alias qwen2.5-coder --host 127.0.0.1 --port 9933 \
      --ctx-size 24576 --parallel 1 --threads 3 --threads-batch 3 --temp 0.1 --jinja \
      --grammar "$grammar" --no-webui --no-warmup >writer.log 2>&1 &
    servers+=("$!")
    ;;
esac
if [[ "${1:-}" == real-repair-strong || "${1:-}" == checkpoint-repair || "${1:-}" == repair-arena || "${1:-}" == sonar-context || "${1:-}" == sonar-context-panel || "${1:-}" == draft-publication || "${1:-}" == tx-type-repair || "${1:-}" == worker-status-repair || "${1:-}" == worker-status-escalation ]]; then
  # Separate larger, Apache-2.0 coding model: no shared reviewer weights or endpoint.
  download 'https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF/resolve/f0d2d3bb1a8cbc83ff1f890f98ac35ac5f219b2c/qwen2.5-coder-7b-instruct-q4_k_m-00001-of-00002.gguf' \
    reviewer-00001-of-00002.gguf 89f120544682078148c5a86117de9af3a65c339111262f2d3ff01d80d48b14be
  download 'https://huggingface.co/Qwen/Qwen2.5-Coder-7B-Instruct-GGUF/resolve/a5c0a364b47c2427191f9eb97e9fd0dc8d1d1df9/qwen2.5-coder-7b-instruct-q4_k_m-00002-of-00002.gguf' \
    reviewer-00002-of-00002.gguf 0183b3c850cfa96c31082c3af0123115300d3f62798c4448fa8f57bd0eac05e0
  export NIGHTGUARD_REVIEWER_HOME="$base/reviewer"
  mkdir -p "$NIGHTGUARD_REVIEWER_HOME/config"
  sed -e 's/:9931/:9935/' -e 's/qwen2.5-coder/qwen2.5-coder-reviewer/' "$TIRION_HOME/config/user-settings.toml" >"$NIGHTGUARD_REVIEWER_HOME/config/user-settings.toml"
  review_grammar='root ::= "KEEP" | "REVIEW"'
  if [[ "${1:-}" == worker-status-escalation ]]; then
    review_grammar=$(cd "$repo" && node scripts/worker-status-repair.mjs --writer-grammar)
  elif [[ "${1:-}" == worker-status-repair ]]; then
    review_grammar=$(cd "$repo" && node scripts/worker-status-repair.mjs --reviewer-grammar)
  elif [[ "${1:-}" == tx-type-repair ]]; then
    review_grammar=$(cd "$repo" && node scripts/tx-type-repair.mjs --grammar)
    export NIGHTGUARD_TX_WRITER_HOME="$NIGHTGUARD_REVIEWER_HOME"
  fi
  ./llama-b13432/llama-server --model reviewer-00001-of-00002.gguf --alias qwen2.5-coder-reviewer --host 127.0.0.1 --port 9935 \
    --ctx-size 24576 --parallel 1 --threads 3 --threads-batch 3 --temp 0.1 --jinja \
    --grammar "$review_grammar" --no-webui --no-warmup >reviewer.log 2>&1 &
  servers+=("$!")
fi
for i in {1..90}; do
  kill -0 "${servers[@]}"
  if [[ "${1:-}" != tx-type-repair && "${1:-}" != worker-status-repair && "${1:-}" != worker-status-escalation ]] && (( ${#servers[@]} > 1 )) && ! curl -fsS --max-time 2 http://127.0.0.1:9933/health >/dev/null 2>&1; then
    sleep 1
    continue
  fi
  if { (( ${#servers[@]} > 2 )) || [[ "${1:-}" == tx-type-repair || "${1:-}" == worker-status-repair || "${1:-}" == worker-status-escalation ]]; } && ! curl -fsS --max-time 2 http://127.0.0.1:9935/health >/dev/null 2>&1; then
    sleep 1
    continue
  fi
  if curl -fsS --max-time 2 http://127.0.0.1:9931/health >/dev/null 2>&1; then
    echo "Loopback model ready"
    cd "$repo"
    case "${1:-}" in
      drill) node scripts/writer-drill.mjs ;;
      real-repair|real-repair-strong) shift; node scripts/real-repair.mjs "$@" ;;
      checkpoint-repair) node scripts/checkpoint-repair.mjs ;;
      repair-arena) node scripts/repair-arena.mjs --live ;;
      sonar-context) node scripts/sonar-context-pilot.mjs --live ;;
      sonar-context-panel) node scripts/sonar-context-panel.mjs ;;
      draft-publication) node scripts/draft-publication-pilot.mjs ;;
      tx-type-repair) node scripts/tx-type-repair.mjs ;;
      tx-type-rereview) node scripts/tx-type-rereview.mjs ;;
      worker-status-repair) node scripts/worker-status-repair.mjs ;;
      worker-status-escalation) node scripts/worker-status-escalation.mjs ;;
      competitive) NIGHTGUARD_GITHUB_TOKEN="$token" node scripts/competitive.mjs ;;
      incident) NIGHTGUARD_GITHUB_TOKEN="$token" node scripts/incident.mjs --pilot ;;
      qualify) shift; NIGHTGUARD_GITHUB_TOKEN="$token" node scripts/qualify.mjs --agent "$@" ;;
      handover) shift; node scripts/handover.mjs "$@" ;;
      repair) shift; HOME="$original_home" NIGHTGUARD_GITHUB_TOKEN="$token" node scripts/repair.mjs "$@" ;;
      *) NIGHTGUARD_GITHUB_TOKEN="$token" node src/shift.mjs "$@" ;;
    esac
    exit 0
  fi
  sleep 1
done
echo "Model server unavailable" >&2
exit 1
