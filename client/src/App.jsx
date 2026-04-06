import React from 'react';
import { Routes, Route, NavLink } from 'react-router-dom';
import TemplatePage from './pages/TemplatePage';
import ValidatePage from './pages/ValidatePage';
import './App.css';

function App() {
  return (
    <div className="app">
      <header className="header">
        <h1>📊 Excel 양식 검증기</h1>
        <nav>
          <NavLink to="/" end className={({ isActive }) => isActive ? 'active' : ''}>
            템플릿 관리
          </NavLink>
          <NavLink to="/validate" className={({ isActive }) => isActive ? 'active' : ''}>
            파일 검증
          </NavLink>
        </nav>
      </header>
      <main className="main">
        <Routes>
          <Route path="/" element={<TemplatePage />} />
          <Route path="/validate" element={<ValidatePage />} />
        </Routes>
      </main>
    </div>
  );
}

export default App;
