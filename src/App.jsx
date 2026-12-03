import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.jsx';
import OverviewPage from './pages/OverviewPage.jsx';
import InvestigationsPage from './pages/InvestigationsPage.jsx';
import EvidenceVaultPage from './pages/EvidenceVaultPage.jsx';
import ArtifactAnalysisPage from './pages/ArtifactAnalysisPage.jsx';
import IocDetectionPage from './pages/IocDetectionPage.jsx';
import FindingsPage from './pages/FindingsPage.jsx';
import TimelinePage from './pages/TimelinePage.jsx';
import ReportsPage from './pages/ReportsPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/investigations" element={<InvestigationsPage />} />
          <Route path="/evidence" element={<EvidenceVaultPage />} />
          <Route path="/artifacts" element={<ArtifactAnalysisPage />} />
          <Route path="/ioc-detection" element={<IocDetectionPage />} />
          <Route path="/findings" element={<FindingsPage />} />
          <Route path="/timeline" element={<TimelinePage />} />
          <Route path="/reports" element={<ReportsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}
