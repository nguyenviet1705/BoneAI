import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { MainLayout } from './components/layout/MainLayout';
import { DashboardPage } from './pages/DashboardPage';
import { AnalyzePage } from './pages/AnalyzePage';
import { ResultPage } from './pages/ResultPage';
import { HistoryPage } from './pages/HistoryPage';
import { ComparePage } from './pages/ComparePage';
import { BatchBenchmarkPage } from './pages/BatchBenchmarkPage';
import { ModelsPage } from './pages/ModelsPage';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<MainLayout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="analyze" element={<AnalyzePage />} />
          <Route path="compare" element={<ComparePage />} />
          <Route path="benchmark" element={<BatchBenchmarkPage />} />
          <Route path="models" element={<ModelsPage />} />
          <Route path="results/:analysisId" element={<ResultPage />} />
          <Route path="results" element={<Navigate to="/analyze" replace />} />
          <Route path="history" element={<HistoryPage />} />
          {/* Fallback */}
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
};

export default App;
