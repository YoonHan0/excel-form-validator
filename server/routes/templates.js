const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const crypto = require('crypto');

const router = express.Router();

const DATA_FILE = path.join(__dirname, '../data/templates.json');
const UPLOAD_DIR = path.join(__dirname, '../uploads');

// [보안] 디렉토리 권한 설정 (0o700: 소유자만 접근 가능)
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true, mode: 0o700 });

// [보안] 파일명 sanitization 함수
function sanitizeFilename(originalname) {
  const ext = path.extname(originalname).toLowerCase();
  // Random hash + 확장자로 파일명 생성 (경로 트래버설 방지)
  const safeFilename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
  return safeFilename;
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, sanitizeFilename(file.originalname)),
});

// [보안] 파일 타입 검증 강화
const ALLOWED_MIMES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/csv'
];

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // [보안] 파일 크기 제한: 50MB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    
    // [보안] 확장자 검증
    if (!['.xlsx', '.xls', '.csv'].includes(ext)) {
      return cb(new Error('Excel/CSV 파일(.xlsx, .xls, .csv)만 업로드 가능합니다.'));
    }
    
    // [보안] MIME 타입 검증
    if (!ALLOWED_MIMES.includes(file.mimetype)) {
      console.warn(`[보안] MIME 타입 불일치 감지: ${file.mimetype}, 확장자: ${ext}`);
      // CSV는 text/plain일 수도 있으므로 조건부 허용
      if (ext !== '.csv') {
        return cb(new Error('유효하지 않은 파일 형식입니다.'));
      }
    }
    
    cb(null, true);
  },
});

function readTemplates() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'));
  } catch {
    return [];
  }
}

function writeTemplates(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// [보안] CSV 수식 인젝션 방지 함수
function sanitizeValue(val) {
  const str = String(val).trim();
  // 수식으로 시작할 수 있는 문자 앞에 작은 따옴표 추가
  if (/^[=+\-@%]/.test(str)) {
    return "'" + str;
  }
  return str;
}

function extractAllCells(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const workbook = ext === '.csv'
    ? XLSX.readFile(filePath, { type: 'file', raw: false })
    : XLSX.readFile(filePath);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
  const cells = new Set();
  for (const row of rows) {
    for (const cell of row) {
      const sanitized = sanitizeValue(cell);
      if (sanitized !== '') cells.add(sanitized);
    }
  }
  return [...cells];
}

// GET /api/templates
router.get('/', (req, res) => {
  res.json(readTemplates());
});

// POST /api/templates
router.post('/', upload.single('file'), (req, res) => {
  const filePath = req.file?.path;
  
  try {
    if (!req.file) return res.status(400).json({ error: '파일을 업로드해주세요.' });

    const { name } = req.body;
    
    // [보안] 입력값 검증
    if (!name || typeof name !== 'string' || !name.trim()) {
      throw new Error('INVALID_NAME');
    }
    
    if (name.trim().length > 100) {
      throw new Error('NAME_TOO_LONG');
    }

    const templates = readTemplates();
    if (templates.some(t => t.name === name.trim())) {
      throw new Error('DUPLICATE_NAME');
    }

    let headers;
    try {
      headers = extractAllCells(filePath);
    } catch (e) {
      console.error('[파일 파싱 오류]', e.message);
      throw new Error('PARSE_ERROR');
    }

    if (headers.length === 0) {
      throw new Error('EMPTY_FILE');
    }
    
    if (headers.length > 1000) {
      throw new Error('TOO_MANY_HEADERS');
    }

    const newTemplate = {
      id: uuidv4(),
      name: name.trim(),
      headers,
      filename: req.file.filename,
      createdAt: new Date().toISOString(),
    };

    templates.push(newTemplate);
    writeTemplates(templates);

    res.status(201).json(newTemplate);
  } catch (error) {
    // [보안] 에러 메시지 generic하게 처리
    const errorMap = {
      'INVALID_NAME': '템플릿 이름을 입력해주세요.',
      'NAME_TOO_LONG': '템플릿 이름이 너무 깁니다.',
      'DUPLICATE_NAME': '이미 같은 이름의 템플릿이 존재합니다.',
      'PARSE_ERROR': '파일을 처리할 수 없습니다.',
      'EMPTY_FILE': '파일에 값이 없습니다.',
      'TOO_MANY_HEADERS': '파일의 셀이 너무 많습니다.',
    };
    const statusMap = {
      'INVALID_NAME': 400,
      'NAME_TOO_LONG': 400,
      'DUPLICATE_NAME': 409,
      'PARSE_ERROR': 422,
      'EMPTY_FILE': 422,
      'TOO_MANY_HEADERS': 422,
    };
    const status = statusMap[error.message] || 500;
    const message = errorMap[error.message] || '요청을 처리할 수 없습니다.';
    
    res.status(status).json({ error: message });
  } finally {
    // [보안] 임시 파일 정리
    if (filePath && fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch (err) {
        console.error('[임시 파일 삭제 실패]', err.message);
      }
    }
  }
});

// DELETE /api/templates/:id
router.delete('/:id', (req, res) => {
  try {
    // [보안] 입력값 검증 (UUID 형식)
    const id = req.params.id;
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    
    if (!uuidRegex.test(id)) {
      return res.status(400).json({ error: '유효하지 않은 요청입니다.' });
    }
    
    const templates = readTemplates();
    const idx = templates.findIndex(t => t.id === id);
    if (idx === -1) return res.status(404).json({ error: '템플릿을 찾을 수 없습니다.' });

    const [removed] = templates.splice(idx, 1);
    const filePath = path.join(UPLOAD_DIR, removed.filename);
    
    if (fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch (err) {
        console.error('[파일 삭제 실패]', err.message);
      }
    }

    writeTemplates(templates);
    res.json({ message: '삭제되었습니다.' });
  } catch (error) {
    console.error('[삭제 오류]', error);
    res.status(500).json({ error: '요청을 처리할 수 없습니다.' });
  }
});

module.exports = router;
