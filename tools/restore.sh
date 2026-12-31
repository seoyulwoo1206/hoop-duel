#!/bin/bash
# 백업에서 새 폴더로 되살리고 원본과 같은지 검사.  bash tools/restore.sh <새 폴더> [백업폴더] [목록 이름]
#   새 폴더에만 씀. 이미 무언가 들어 있는 폴더에는 풀지 않음. 원본과 백업은 읽기만 함
#   목록 이름(예: 목록_20261230_120000.txt)을 주면 그때 모습으로 되살림. 안 주면 가장 최근 것
#   원본이 없는 컴퓨터에서는 이 파일만 꺼내 돌리면 됨 (원본과 견주는 부분만 건너뜀)
D="$1"; B="${2:-/g/내 드라이브/후프듀얼_백업}"; S="$(cd "$(dirname "$0")/.." && pwd)"; F="$B/파일"
hash() { sha256sum < "$1" 2>/dev/null | cut -c1-64; }
[ -n "$D" ] || { echo "쓰는 법: bash tools/restore.sh <새 폴더> [백업폴더] [목록 이름]"; exit 1; }
[ -d "$B" ] && B="$(cd "$B" && pwd)" && F="$B/파일" # 상대 경로로 줘도 되게(아래에서 새 폴더로 옮겨 가서 검사함)
[ -e "$D" ] && { [ ! -d "$D" ] || [ -n "$(ls -A "$D")" ]; } && { echo "NG 비어 있지 않은 폴더입니다: $D"; exit 1; }
if [ -n "$3" ]; then L="$B/목록/$3"; else L=$(find "$B/목록" -name '목록_*.txt' 2>/dev/null | sort | tail -1); fi
[ -s "$L" ] || { echo "NG 백업 목록이 없습니다: ${L:-$B/목록}"; exit 1; }
echo "목록: $(basename "$L")"
mkdir -p "$D" && D="$(cd "$D" && pwd)" || exit 1
n=0; bad=0
while IFS= read -r l; do
  h="${l:0:64}"; f="${l:66}"; n=$((n + 1)); from=""
  for c in "$F/$f" "$F/$f".*.이전; do [ -f "$c" ] && [ "$h" = "$(hash "$c")" ] && { from="$c"; break; }; done # 그 뒤에 바뀐 파일이면 남겨 둔 옛것에서 찾음
  [ -n "$from" ] || { echo "NG 백업에 없거나 깨졌습니다: $f"; bad=$((bad + 1)); continue; }
  mkdir -p "$(dirname "$D/$f")" && cp "$from" "$D/$f" || bad=$((bad + 1))
done < "$L"
(cd "$D" && sha256sum --quiet -c "$L") && echo "OK 되살린 파일 $n개의 해시가 목록과 같음" || { echo "NG 되살린 파일이 목록과 다릅니다"; bad=$((bad + 1)); }

mapfile -t top < <(cut -c67- "$L" | cut -d/ -f1 | sort -u)
if [ -z "$3" ] && [ "$S" != "$D" ] && (cd "$S" && ls -d "${top[@]}" >/dev/null 2>&1); then
  list() { (cd "$1" && find "${top[@]}" -type f -print0 | sort -z | xargs -0 sha256sum); }
  a=$(list "$D"); o=$(list "$S")
  if [ "$a" = "$o" ]; then echo "OK 원본($S)과 파일 이름, 개수, 해시가 모두 같음"
  else echo "NG 원본과 다릅니다(백업한 뒤에 원본을 바꿨으면 backup.sh를 다시 돌리세요):"; diff <(echo "$a") <(echo "$o") | grep '^[<>]' | cut -c69- | sort -u | head -10; bad=$((bad + 1)); fi
fi
[ $bad = 0 ] && echo "되살리기 끝 → $D" || echo "NG 문제 $bad개"
[ $bad = 0 ]
