#!/bin/bash

# Excel 양식 검증기 실행 스크립트
# 사용법: bash start.sh  (또는 chmod +x start.sh 후 ./start.sh)
PROJECT_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "================================================"
echo "  📊 Excel 양식 검증기 시작"
echo "================================================"

# Node.js 확인
if ! command -v node &>/dev/null; then
  echo "❌ Node.js가 설치되어 있지 않습니다."
  echo "   https://nodejs.org 에서 설치 후 다시 시도해주세요."
  exit 1
fi

echo "✅ Node.js $(node --version) 감지"

# 포트 사용 중 확인
check_port() {
  lsof -iTCP:"$1" -sTCP:LISTEN -n -P 2>/dev/null | grep -q LISTEN
}

if check_port 4000; then
  echo "⚠️  포트 4000이 이미 사용 중입니다. 기존 프로세스를 종료하거나 포트를 비워주세요."
  exit 1
fi
if check_port 5173; then
  echo "⚠️  포트 5173이 이미 사용 중입니다. 기존 프로세스를 종료하거나 포트를 비워주세요."
  exit 1
fi

# 초기 데이터 파일 보장
mkdir -p "$PROJECT_DIR/server/data" "$PROJECT_DIR/server/uploads"
if [ ! -f "$PROJECT_DIR/server/data/templates.json" ]; then
  echo "[]" > "$PROJECT_DIR/server/data/templates.json"
fi

# 루트 의존성 설치
if [ ! -d "$PROJECT_DIR/node_modules" ]; then
  echo "📦 루트 패키지 설치 중... (최초 1회)"
  cd "$PROJECT_DIR" && npm install
  if [ $? -ne 0 ]; then
    echo "❌ 패키지 설치 실패. 네트워크 연결을 확인해주세요."
    exit 1
  fi
fi

# 클라이언트 의존성 설치
if [ ! -d "$PROJECT_DIR/client/node_modules" ]; then
  echo "📦 클라이언트 패키지 설치 중... (최초 1회)"
  cd "$PROJECT_DIR/client" && npm install
  if [ $? -ne 0 ]; then
    echo "❌ 클라이언트 패키지 설치 실패."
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

# 서버 시작
echo ""
echo "🚀 백엔드 서버 시작 중... (포트 4000)"
cd "$PROJECT_DIR"
node server/index.js &
SERVER_PID=$!

# 서버 기동 대기 (최대 10초)
for i in $(seq 1 10); do
  sleep 1
  if check_port 4000; then
    echo "   ✅ 백엔드 서버 준비 완료"
    break
  fi
  if [ $i -eq 10 ]; then
    echo "❌ 서버 기동 실패. 로그를 확인해주세요."
    exit 1
  fi
done

# 클라이언트 시작
echo "🚀 프론트엔드 시작 중... (포트 5173)"
cd "$PROJECT_DIR/client"
npm run dev &
CLIENT_PID=$!

# 프론트엔드 기동 대기 (최대 15초)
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
echo "  종료하려면 Ctrl+C 를 누르세요."
echo "================================================"

# macOS에서 브라우저 자동 열기
if command -v open &>/dev/null; then
  open http://localhost:5173
fi

wait "$SERVER_PID" "$CLIENT_PID"

