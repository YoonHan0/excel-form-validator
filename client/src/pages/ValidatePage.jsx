import React, { useState, useEffect } from 'react';
import api from '../api';

export default function ValidatePage() {
  const [templates, setTemplates] = useState([]);
  const [templateId, setTemplateId] = useState('');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/templates').then(res => setTemplates(res.data)).catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    if (!templateId) return setError('템플릿을 선택해주세요.');
    if (!file) return setError('검증할 파일을 선택해주세요.');

    const formData = new FormData();
    formData.append('templateId', templateId);
    formData.append('file', file);

    setLoading(true);
    try {
      const res = await api.post('/validate', formData);
      setResult(res.data);
    } catch (err) {
      setError(err.response?.data?.error || '검증에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="page">
      <h2>🔍 파일 검증</h2>

      <form className="card" onSubmit={handleSubmit}>
        <h3>검증할 파일 업로드</h3>
        <label>
          비교할 템플릿 선택
          <select value={templateId} onChange={e => setTemplateId(e.target.value)}>
            <option value="">-- 템플릿 선택 --</option>
            {templates.map(t => (
              <option key={t.id} value={t.id}>{t.name}</option>
            ))}
          </select>
        </label>
        <label>
          검증할 엑셀 / CSV 파일 (.xlsx / .xls / .csv)
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={e => setFile(e.target.files[0])}
          />
        </label>
        {error && <p className="msg error">❌ {error}</p>}
        <button type="submit" disabled={loading}>
          {loading ? '검증 중...' : '검증 시작'}
        </button>
      </form>

      {result && (
        <div className={`card result ${result.isValid ? 'valid' : 'invalid'}`}>
          <h3>
            {result.isValid
              ? '✅ 올바른 양식입니다!'
              : '❌ 양식이 일치하지 않습니다.'}
          </h3>
          <p className="meta">비교 템플릿: <strong>{result.templateName}</strong></p>

          {result.missingColumns.length > 0 && (
            <div className="result-section">
              <h4>🔴 누락된 항목 ({result.missingColumns.length}개)</h4>
              <p className="section-desc">템플릿에 정의된 항목이 업로드 파일에 없습니다.</p>
              <div className="badges">
                {result.missingColumns.map((h, i) => (
                  <span key={i} className="badge missing">{h}</span>
                ))}
              </div>
            </div>
          )}

          <div className="result-section">
            <h4>📋 템플릿 항목 ({result.templateHeaders.length}개)</h4>
            <p className="section-desc">검증 기준이 되는 모든 항목입니다.</p>
            <div className="badges">
              {result.templateHeaders.map((h, i) => (
                <span key={i} className={`badge ${result.missingColumns.includes(h) ? 'missing' : 'found'}`}>
                  {result.missingColumns.includes(h) ? '✗ ' : '✓ '}{h}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
