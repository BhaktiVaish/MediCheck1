import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  Pill,
  FlaskConical,
  Sparkles,
  FileText,
  QrCode,
  CalendarClock,
  BarChart3,
  ShieldCheck,
  Code2,
  LogOut,
  Menu,
  X,
  ArrowUpRight,
  Film,
} from 'lucide-react';
import { Logo } from './Logo';
import { useAuth } from '../context/AuthContext';

interface NavItem {
  path: string;
  label: string;
  icon: typeof LayoutDashboard;
  roles?: Array<'Admin' | 'Laboratory Staff' | 'Public Viewer'>;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Core Workspace',
    items: [
      { path: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { path: '/medicines', label: 'Medicines & Batches', icon: Pill },
      { path: '/testing', label: 'Quality Testing', icon: FlaskConical },
      { path: '/analysis', label: 'AI Quality Analysis', icon: Sparkles },
    ],
  },
  {
    title: 'Evidence & Safety',
    items: [
      { path: '/reports', label: 'Testing Reports', icon: FileText },
      { path: '/verify', label: 'QR Verification', icon: QrCode },
      { path: '/expiry', label: 'Expiry & Alerts', icon: CalendarClock },
      { path: '/analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    title: 'Governance',
    items: [
      { path: '/audit', label: 'Audit Log', icon: ShieldCheck, roles: ['Admin'] },
      { path: '/demo-video', label: 'Demo Video', icon: Film },
      { path: '/flask-project', label: 'Flask Source & Docs', icon: Code2 },
    ],
  },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'MC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface AppShellProps {
  currentPath: string;
  pageTitle: string;
  pageSubtitle?: string;
  onNavigate: (path: string) => void;
  headerAction?: ReactNode;
  children: ReactNode;
}

export function AppShell({
  currentPath,
  pageTitle,
  pageSubtitle,
  onNavigate,
  headerAction,
  children,
}: AppShellProps) {
  const { user, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    onNavigate('/login');
  };

  const renderNavLinks = (closeOnClick = false) => (
    <div className="flex flex-col gap-6">
      {NAV_GROUPS.map((group) => {
        const visibleItems = group.items.filter(
          (item) => !item.roles || (user && item.roles.includes(user.role))
        );
        if (visibleItems.length === 0) return null;
        return (
          <div key={group.title}>
            <div className="px-3 mb-2 text-[11px] font-semibold tracking-wider text-[#7A99A8]">
              {group.title}
            </div>
            <ul className="space-y-1">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const active =
                  currentPath === item.path ||
                  (item.path === '/medicines' && currentPath.startsWith('/medicines/')) ||
                  (item.path === '/reports' && currentPath.startsWith('/reports/')) ||
                  (item.path === '/verify' && currentPath.startsWith('/verify/'));
                return (
                  <li key={item.path}>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate(item.path);
                        if (closeOnClick) setMobileOpen(false);
                      }}
                      className={`group w-full flex items-center gap-3 px-3 py-2.5 min-h-[42px] text-[13.5px] font-medium rounded-xl transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#45C4C7] ${
                        active
                          ? 'bg-gradient-to-r from-[#087F82] to-[#076B6E] text-white shadow-[0_6px_16px_-8px_rgba(8,127,130,0.8)]'
                          : 'text-[#C4D5DE] hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      <Icon
                        className={`w-[17px] h-[17px] shrink-0 transition-transform ${
                          active ? 'text-white' : 'text-[#84A4B4] group-hover:text-[#58D2D4]'
                        }`}
                        strokeWidth={1.85}
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen flex">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-[264px] lg:fixed lg:inset-y-0 bg-[#102432] bg-clinical-grid text-white border-r border-[#0B1924] z-30">
        <div className="px-5 h-[68px] flex items-center justify-between border-b border-white/[0.08]">
          <button
            type="button"
            onClick={() => onNavigate('/dashboard')}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#45C4C7] rounded-lg"
          >
            <Logo light size="sm" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3.5 py-5">{renderNavLinks()}</div>

        <div className="p-4 border-t border-white/[0.08] bg-[#0C1C27]/70">
          {user && (
            <div className="mb-3 flex items-center gap-3 px-1">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#0B9498] to-[#066265] text-white font-bold text-xs flex items-center justify-center shrink-0 border border-white/15">
                {getInitials(user.full_name)}
              </div>
              <div className="min-w-0">
                <div className="text-[13px] font-semibold text-white truncate">{user.full_name}</div>
                <div className="text-[11px] text-[#9BB4C2] truncate">{user.role}</div>
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onNavigate('/home')}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-[#C4D5DE] hover:text-white bg-white/[0.05] hover:bg-white/[0.1] rounded-lg transition-colors whitespace-nowrap"
            >
              Overview
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium text-[#F5B7B7] hover:text-white bg-[#C94F4F]/15 hover:bg-[#C94F4F]/40 rounded-lg transition-colors whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="no-print lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-[#0C1C27]/65 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-[86vw] bg-[#102432] bg-clinical-grid text-white flex flex-col h-full shadow-2xl">
            <div className="px-5 h-16 flex items-center justify-between border-b border-white/10">
              <Logo light size="sm" />
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileOpen(false)}
                className="p-2 rounded-lg text-[#C4D5DE] hover:text-white hover:bg-white/10 min-w-[44px] min-h-[44px] flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-3.5 py-5">{renderNavLinks(true)}</div>
            <div className="p-4 border-t border-white/10 space-y-2.5 bg-[#0C1C27]/70">
              {user && (
                <div className="flex items-center gap-3 px-1 pb-1">
                  <div className="w-9 h-9 rounded-xl bg-[#087F82] text-white font-bold text-xs flex items-center justify-center shrink-0">
                    {getInitials(user.full_name)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{user.full_name}</div>
                    <div className="text-xs text-[#9BB4C2] truncate">{user.role}</div>
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 min-h-[44px] text-sm font-medium text-[#F5B7B7] bg-[#C94F4F]/20 hover:bg-[#C94F4F]/40 rounded-xl"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[264px] flex flex-col min-w-0">
        <header className="no-print sticky top-0 z-20 bg-white/92 backdrop-blur-md border-b border-[#DCE6E8] px-4 sm:px-6 lg:px-8 h-[68px] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-xl text-[#142B3B] hover:bg-[#F3F7F7] min-w-[44px] min-h-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F82]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-[19px] font-bold text-[#142B3B] tracking-tight truncate">
                {pageTitle}
              </h1>
              {pageSubtitle && (
                <p className="hidden sm:block text-xs text-[#506676] truncate">{pageSubtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {headerAction}
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto mc-enter">
          {children}
        </main>

        <footer className="no-print border-t border-[#DCE6E8] bg-white/80 px-4 sm:px-6 lg:px-8 py-4 mt-auto">
          <p className="text-xs text-[#506676] max-w-[1440px] mx-auto">
            MediCheck performs software-based range comparison and decision-support analysis on recorded measurements. It does not conduct physical laboratory testing or provide medical or regulatory certification.
          </p>
        </footer>
      </div>
    </div>
  );
}
