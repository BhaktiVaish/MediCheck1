import { useEffect, useState, useCallback } from 'react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { LogoSplashPage } from './pages/LogoSplashPage';
import { HomePage } from './pages/HomePage';
import { AuthPage } from './pages/AuthPages';
import { DashboardPage } from './pages/DashboardPage';
import { MedicinesPage } from './pages/MedicinesPage';
import { TestingPage } from './pages/TestingPage';
import { AnalysisPage } from './pages/AnalysisPage';
import { ReportsPage } from './pages/ReportsPage';
import { VerifyPage } from './pages/VerifyPage';
import { ExpiryPage } from './pages/ExpiryPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { AuditPage } from './pages/AuditPage';
import { FlaskProjectPage } from './pages/FlaskProjectPage';
import { DemoVideoPage } from './pages/DemoVideoPage';

function parseLocation() {
  return {
    pathname: window.location.pathname || '/',
    search: window.location.search || '',
  };
}

function RouterView() {
  const { user, loading } = useAuth();
  const [loc, setLoc] = useState(parseLocation);

  useEffect(() => {
    const onPop = () => setLoc(parseLocation());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((to: string) => {
    if (to === window.location.pathname + window.location.search) return;
    window.history.pushState({}, '', to);
    setLoc(parseLocation());
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const { pathname, search } = loc;
  const params = new URLSearchParams(search);

  // Public entry flow: Logo page -> Login -> Dashboard
  if (pathname === '/') return <LogoSplashPage onNavigate={navigate} />;
  if (pathname === '/home') return <HomePage onNavigate={navigate} />;
  if (pathname === '/login') return <AuthPage mode="login" onNavigate={navigate} />;
  if (pathname === '/register') return <AuthPage mode="register" onNavigate={navigate} />;
  if (pathname === '/forgot-password') return <AuthPage mode="forgot" onNavigate={navigate} />;
  if (pathname === '/flask-project') return <FlaskProjectPage onNavigate={navigate} />;
  if (pathname === '/demo-video') return <DemoVideoPage onNavigate={navigate} />;
  if (pathname === '/verify') return <VerifyPage onNavigate={navigate} />;
  if (pathname.startsWith('/verify/')) {
    const code = decodeURIComponent(pathname.slice('/verify/'.length));
    return <VerifyPage code={code} onNavigate={navigate} />;
  }

  // Protected workspace routes
  if (loading) {
    return (
      <div className="min-h-screen bg-[#F5F8F8] flex items-center justify-center text-sm text-[#526675]">
        Loading MediCheck...
      </div>
    );
  }

  if (!user) {
    return <AuthPage mode="login" onNavigate={navigate} />;
  }

  if (pathname === '/dashboard') return <DashboardPage onNavigate={navigate} />;

  if (pathname === '/medicines') {
    return (
      <MedicinesPage
        selectedId={null}
        initialQuery={params.get('q') || ''}
        openCreateInitially={params.get('new') === '1'}
        onNavigate={navigate}
      />
    );
  }

  const medMatch = pathname.match(/^\/medicines\/(\d+)$/);
  if (medMatch) {
    return <MedicinesPage selectedId={Number(medMatch[1])} onNavigate={navigate} />;
  }

  if (pathname === '/testing') {
    const bid = Number(params.get('batchId') || 0);
    return <TestingPage initialBatchId={bid || null} onNavigate={navigate} />;
  }

  if (pathname === '/analysis') {
    const bid = Number(params.get('batchId') || 0);
    return <AnalysisPage initialBatchId={bid || null} onNavigate={navigate} />;
  }

  if (pathname === '/reports') {
    return <ReportsPage selectedId={null} onNavigate={navigate} />;
  }

  const repMatch = pathname.match(/^\/reports\/(\d+)$/);
  if (repMatch) {
    return <ReportsPage selectedId={Number(repMatch[1])} onNavigate={navigate} />;
  }

  if (pathname === '/expiry') return <ExpiryPage onNavigate={navigate} />;
  if (pathname === '/analytics') return <AnalyticsPage onNavigate={navigate} />;
  if (pathname === '/audit') return <AuditPage onNavigate={navigate} />;

  // Fallback to Dashboard for signed-in users on unknown paths
  return <DashboardPage onNavigate={navigate} />;
}

export default function App() {
  return (
    <AuthProvider>
      <RouterView />
    </AuthProvider>
  );
}
