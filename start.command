#!/bin/bash

# macOS 더블클릭 실행용 (.command 파일)
PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "================================================"
echo "  📊 Excel 양식 검증기 시작"
echo "================================================"

check_port() {
  lsof -iTCP:"$1" -sTCP:LISTEN -n -P 2>/dev/null | grep -q LISTEN
}

if ! command -v node &>/dev/null; then
  echo "❌ Node.js가 설치되어 있지 않습니다."
  echo "   https://nodejs.org 에서 설치 후 다시 시도해주세요."
  read -p "엔터를 누르면 닫힙니다..."
  exit 1
fi

echo "✅ Node.js $(node --version) 감지"

if check_port 4000; then
  echo "⚠️  포트 4000이 이미 사용 중입니다."
  read -p "엔터를 누르면 닫힙니다..."
  exit 1
fi
if check_port 5173; then
  echo "⚠️  포트 5173이 이미 사용 중입니다."
  read -p "엔터를 누르면 닫힙니다..."
  exit 1
fi

mkdir -p "$PROJECT_DIR/server/data" "$PROJECT_DIR/server/uploads"
if [ ! -f "$PROJECT_DIR/server/data/templates.json" ]; then
  echo "[]" > "$PROJECT_DIR/server/data/templates.json"
fi

if [ ! -d "$PROJECT_DIR/node_modules" ]; then
  echo "📦 루트 패키지 설치 중... (최초 1회)"
  cd "$PROJECT_DIR" && npm install
  if [ $? -ne 0 ]; then
    echo "❌ 패키지 설치 실패."
    read -p "엔터를 누르면 닫힙니다..."
    exit 1
  fi
fi

if [ ! -d "$PROJECT_DIR/client/node_modules" ]; then
  echo "📦 클라이언트 패키지 설치 중... (최초 1회)"
  cd "$PROJECT_DIR/client" && npm install
  if [ $? -ne 0 ]; then
    echo "❌ 클라이언트 패키지 설치 실패."
    read -p "엔터를 누르면 닫힙니다..."
    exit 1
  fi
fi

cleanup() {
  echo ""
  echo "🛑 서버를 종료합니다..."
  kill "$SERVER_PID" "$CLIENT_PID" 2>/dev/null
  exit 0
}
trap cleanup SIGINT SIGTERM

echo ""
echo "🚀 백엔드 서버 시작 중... (포트 4000)"
cd "$PROJECT_DIR"
node server/index.js &
SERVER_PID=$!

for i in $(seq 1 10); do
  sleep 1
  if check_port 4000; then
    echo "   ✅ 백엔드 서버 준비 완료"
    break
  fi
done

echo "🚀 프론트엔드 시작 중... (포트 5173)"
cd "$PROJECT_DIR/client"
npm run dev &
CLIENT_PID=$!

for i in $(seq 1 15); do
  sleep 1
  if check_port 5173; then
    echo "   ✅ 프론트엔드 준비 완료"
    break
  fi
done

echo ""
echo "================================================"
echo "  ✅ 실행 완료!"
echo "  🌐 브라우저: http://localhost:5173"
echo "  🔌 API 서버: http://localhost:4000"
echo "  이 창을 닫으면 서버가 종료됩니다."
echo "================================================"

open http://localhost:5173

wait "$SERVER_PID" "$CLIENT_PID"
