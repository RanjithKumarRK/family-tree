import { Route, Routes, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import LoginPage from './pages/LoginPage';
import HomePage from './pages/HomePage';
import TreePage from './pages/TreePage';
import PersonPage from './pages/PersonPage';
import PersonFormPage from './pages/PersonFormPage';
import AddPersonPage from './pages/AddPersonPage';
import LinkParentsPage from './pages/LinkParentsPage';
import ListPage from './pages/ListPage';
import TamilNamesPage from './pages/TamilNamesPage';
import AddMePage from './pages/AddMePage';
import AddRelativePage from './pages/AddRelativePage';
import ChangeRequestsPage from './pages/ChangeRequestsPage';
import SettingsPage from './pages/SettingsPage';
import ReportsPage from './pages/ReportsPage';
import ImportPage from './pages/ImportPage';

export default function App() {
  const { session, loading } = useAuth();
  if (loading) return <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>Loading...</div>;

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<Layout />}>
        {/* Public routes — no login required */}
        <Route path="/tree" element={<TreePage />} />
        <Route path="/tree/:rootId" element={<TreePage />} />
        <Route path="/person/:id" element={<PersonPage />} />

        {/* Authenticated routes */}
        {session && (
          <>
            <Route path="/home" element={<HomePage />} />
            <Route path="/person/:id/edit" element={<PersonFormPage />} />
            <Route path="/person/:id/add-relative" element={<AddRelativePage />} />
            <Route path="/add-person" element={<AddPersonPage />} />
            <Route path="/family/:id" element={<LinkParentsPage />} />
            <Route path="/link-parents" element={<LinkParentsPage />} />
            <Route path="/list/:kind" element={<ListPage />} />
            <Route path="/tamil-names" element={<TamilNamesPage />} />
            <Route path="/add-me" element={<AddMePage />} />
            <Route path="/change-requests" element={<ChangeRequestsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/reports" element={<ReportsPage />} />
            <Route path="/import" element={<ImportPage />} />
          </>
        )}

        <Route path="/" element={<Navigate to="/tree" replace />} />
        <Route path="*" element={<Navigate to="/tree" replace />} />
      </Route>
    </Routes>
  );
}
