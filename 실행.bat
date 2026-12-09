@echo off
rem 후프 듀얼 실행: 이 폴더에서 작은 웹 서버를 켜고 브라우저로 연다.
rem 창을 닫으면 서버도 꺼진다.
cd /d "%~dp0"
start "" http://localhost:8765/
python -m http.server 8765 --bind 127.0.0.1
