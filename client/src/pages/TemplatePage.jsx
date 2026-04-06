import React, { useState, useEffect } from 'react';
import api from '../api';

export default function TemplatePage() {
  const [templates, setTemplates] = useState([]);
  const [name, setName] = useState('');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const fetchTemplates = async () => {
    try {
      const res = await api.get('/templates');
      setTemplates(res.data);
    } catch {
      setError('템플릿 목록을 불러오지 못했습니다.');
    }
  };

  useEffect(() => { fetchTemplates(); }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    if (!name.trim()) return setError('템플릿 이름을 입력해주세요.');
    if (!file) return setError('파일을 선택해주세요.');

    const formData = new FormData();
    formData.append('name', name.trim());
    formData.append('file', file);

    setLoading(true);
    try {
      await api.post('/templates', formData);
      setSuccess('템플릿이 등록되었습니다.');
      setName('');
      setFile(null);
      e.target.reset();
      fetchTemplates();
    } catch (err) {
      setError(err.response?.data?.error || '등록에 실패했습니다.');
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id, templateName) => {
    if (!window.confirm(`"${templateName}" 템플릿을 삭제할까요?`)) return;
    try {
      await api.delete(`/templates/${id}`);
      setTemplates(prev => prev.filter(t => t.id !== id));
    } catch {
      setError('삭제에 실패했습니다.');
    }
  };

  return (
    <div className="page">
      <h2>📋 템플릿 관리</h2>

      <form className="card" onSubmit={handleSubmit}>
        <h3>양식 템플릿 등록</h3>
        <label>
          템플릿 이름
          <input
            type="text"
            placeholder="예: 월별 보고서 양식"
            value={name}
            onChange={e => setName(e.target.value)}
          />
        </label>
        <label>
          엑셀 / CSV 파일 (.xlsx / .xls / .csv)
          <input
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={e => setFile(e.target.files[0])}
          />
        </label>
        {error && <p className="msg error">❌ {error}</p>}
        {success && <p className="msg success">✅ {success}</p>}
        <button type="submit" disabled={loading}>
          {loading ? '등록 중...' : '템플릿 등록'}
        </button>
      </form>

      <div className="card">
        <h3>등록된 템플릿 ({templates.length}개)</h3>
        {templates.length === 0 ? (
          <p className="empty">등록된 템플릿이 없습니다.</p>
        ) : (
          <ul className="template-list">
            {templates.map(t => (
              <li key={t.id} className="template-item">
                <div>
                  <strong>{t.name}</strong>
                  <span className="meta">헤더 {t.headers.length}개 · {new Date(t.createdAt).toLocaleDateString('ko-KR')}</span>
                  <div className="headers">
                    {t.headers.slice(0, 5).map((h, i) => <span key={i} className="badge">{h}</span>)}
                    {t.headers.length > 5 && <span className="badge">...</span>}
                  </div>
                </div>
                <button className="btn-delete" onClick={() => handleDelete(t.id, t.name)}>삭제</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
