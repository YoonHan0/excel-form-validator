const express = require('express');
const multer = require('multer');
const XLSX = require('xlsx');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const router = express.Router();

const DATA_FILE = path.join(__dirname, '../data/templates.json');
const UPLOAD_DIR = path.join(__dirname, '../uploads');

// [보안] 파일명 sanitization 함수
function sanitizeFilename(originalname) {
  const ext = path.extname(originalname).toLowerCase();
  const safeFilename = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
  return safeFilename;
}

// [보안] 파일 타입 검증 강화
const ALLOWED_MIMES = [
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
  'text/csv',
  'application/csv'
];

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => cb(null, sanitizeFilename(file.originalname)),
});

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

// [보안] CSV 수식 인젝션 방지 함수
function sanitizeValue(val) {
  const str = String(val).trim();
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

// POST /api/validate
router.post('/', upload.single('file'), (req, res) => {
  const filePath = req.file?.path;
  
  try {
    if (!req.file) return res.status(400).json({ error: '검증할 파일을 업로드해주세요.' });

    const { templateId } = req.body;
    
    // [보안] 입력값 검증 (UUID 형식)
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    
    if (!templateId || typeof templateId !== 'string' || !uuidRegex.test(templateId)) {
      throw new Error('INVALID_TEMPLATE_ID');
    }

    const templates = readTemplates();
    const template = templates.find(t => t.id === templateId);
    if (!template) {
      throw new Error('TEMPLATE_NOT_FOUND');
    }

    let uploadedCells;
    try {
      uploadedCells = extractAllCells(filePath);
    } catch (e) {
      console.error('[파일 파싱 오류]', e.message);
      throw new Error('PARSE_ERROR');
    }

    if (uploadedCells.length === 0) {
      throw new Error('EMPTY_FILE');
    }
    
    if (uploadedCells.length > 5000) {
      throw new Error('TOO_MANY_CELLS');
    }

    const uploadedSet = new Set(uploadedCells);
    const missingColumns = template.headers.filter(h => !uploadedSet.has(h));
    const isValid = missingColumns.length === 0;

    res.json({
      isValid,
      templateName: template.name,
      templateHeaders: template.headers,
      missingColumns,
    });
  } catch (error) {
    // [보안] 에러 메시지 generic하게 처리
    const errorMap = {
      'INVALID_TEMPLATE_ID': '템플릿을 선택해주세요.',
      'TEMPLATE_NOT_FOUND': '선택한 템플릿을 찾을 수 없습니다.',
      'PARSE_ERROR': '파일을 처리할 수 없습니다.',
      'EMPTY_FILE': '파일에 값이 없습니다.',
      'TOO_MANY_CELLS': '파일의 셀이 너무 많습니다.',
    };
    const statusMap = {
      'INVALID_TEMPLATE_ID': 400,
      'TEMPLATE_NOT_FOUND': 404,
      'PARSE_ERROR': 422,
      'EMPTY_FILE': 422,
      'TOO_MANY_CELLS': 422,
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

module.exports = router;
