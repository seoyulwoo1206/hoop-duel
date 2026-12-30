#!/bin/bash
# git에 없는 원본(models_src/, _백업/)을 Google Drive로 복사하고 똑같은지 검사.  bash tools/backup.sh [백업폴더]
#   파일/                그대로 복사한 원본. 내용이 바뀐 파일의 옛것은 이름 뒤에 .날짜시각.이전 을 붙여 남김
#   목록/목록_날짜.txt   그때 있던 파일과 해시(sha256). 파일이 바뀌거나 늘거나 줄었을 때만 새로 만듦
# 백업 쪽 파일은 지우지 않음: 원본을 실수로 지워도 백업은 남음.  되살리기: bash tools/restore.sh <새 폴더>
# 주의: 공개하면 안 되는 자료(남의 3D 원본, 예전 기록). 백업 폴더를 공유하거나 공개 저장소에 올리지 말 것
cd "$(dirname "$0")/.." || exit 1
SRC=(models_src _백업)
B="${1:-/g/내 드라이브/후프듀얼_백업}"
die() { echo "NG $1"; echo "백업하지 않았습니다"; exit 1; }
hash() { sha256sum < "$1" 2>/dev/null | cut -c1-64; }

# ---------------- 시작하기 전에 확인 ----------------
[ -d "$(dirname "$B")" ] || die "백업할 드라이브가 없습니다: $B"
case "$B/" in *"/공유 드라이브/"* | *"/Shared drives/"* | *"/.shortcut-targets-by-id/"* | *"/공유 문서함/"*) die "공유되는 곳에는 백업하지 않습니다: $B" ;; esac
git -C "$(dirname "$B")" rev-parse --git-dir >/dev/null 2>&1 && die "git 저장소 안에는 백업하지 않습니다: $B"
for d in "${SRC[@]}"; do
  [ -d "$d" ] && [ -n "$(find "$d" -type f -print -quit)" ] || die "원본 폴더가 없거나 비었습니다: $d"
done
need=$(du -scb "${SRC[@]}" | tail -1 | cut -f1); free=$(($(df -Pk "$(dirname "$B")" | tail -1 | awk '{print $4}') * 1024))
for d in "${SRC[@]}"; do echo "$d: 파일 $(find "$d" -type f | wc -l)개, $(($(du -sb "$d" | cut -f1) / 1000000))MB"; done
echo "Drive에 남은 공간: $((free / 1000000000))GB"
[ "$free" -gt "$need" ] || die "Drive에 남은 공간이 모자랍니다"

# ---------------- 복사 ----------------
F="$B/파일"; mkdir -p "$F" "$B/목록" || die "백업 폴더를 만들지 못했습니다: $B"
L=$(mktemp) && trap 'rm -f "$L"' EXIT
now=$(date +%Y%m%d_%H%M%S); n=0; new=0; changed=0; bad=0
while IFS= read -r -d '' f; do
  n=$((n + 1)); h=$(hash "$f")
  [ ${#h} = 64 ] || { echo "NG 원본을 읽지 못했습니다: $f"; bad=$((bad + 1)); continue; }
  echo "$h *$f" >> "$L"
  [ -f "$F/$f" ] && [ "$h" = "$(hash "$F/$f")" ] && continue
  # 다른 이름으로 복사해 해시가 맞을 때만 제 이름으로 바꿈: 복사하다 멈춰도 있던 백업은 그대로
  mkdir -p "$(dirname "$F/$f")"
  if cp "$f" "$F/$f.복사중" && [ "$h" = "$(hash "$F/$f.복사중")" ]; then
    if [ -f "$F/$f" ]; then mv -n "$F/$f" "$F/$f.$now.이전" && changed=$((changed + 1)); fi
    [ ! -e "$F/$f" ] && mv -n "$F/$f.복사중" "$F/$f" && new=$((new + 1)) || { echo "NG 옮기지 못함: $f"; bad=$((bad + 1)); }
  else
    echo "NG 복사한 것이 원본과 다릅니다: $f"; bad=$((bad + 1))
  fi
done < <(find "${SRC[@]}" -type f -print0 | sort -z)

# ---------------- 다시 한 번 전부 견줌 ----------------
if [ $bad = 0 ]; then (cd "$F" && sha256sum --quiet -c "$L") || { echo "NG 백업과 원본의 해시가 다릅니다"; bad=$((bad + 1)); }; fi
if [ $bad = 0 ]; then
  last=$(find "$B/목록" -name '목록_*.txt' | sort | tail -1)
  if [ -n "$last" ] && cmp -s "$L" "$last"; then echo "목록: 바뀐 것이 없어 그대로 둠 ($(basename "$last"))"
  else cp "$L" "$B/목록/목록_$now.txt" && cmp -s "$L" "$B/목록/목록_$now.txt" && echo "목록: 목록_$now.txt" || { echo "NG 목록을 쓰지 못했습니다"; bad=$((bad + 1)); }; fi
fi
echo "원본 $n개 가운데 새로 복사 $new개 (그중 내용이 바뀌어 옛것을 남긴 파일 $changed개)"
[ $bad = 0 ] && echo "백업 끝: $n개 모두 원본과 해시가 같음 → $B" || echo "NG 문제 $bad개. 백업이 끝나지 않았습니다"
[ $bad = 0 ]
