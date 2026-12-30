import { useEffect, useState } from 'react';
import { ArrowRight, ShieldCheck, FlaskConical, QrCode } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

interface LogoSplashPageProps {
  onNavigate: (path: string) => void;
}

export function LogoSplashPage({ onNavigate }: LogoSplashPageProps) {
  const { user, loading } = useAuth();
  const [exiting, setExiting] = useState(false);

  const proceed = () => {
    setExiting(true);
    window.setTimeout(() => {
      onNavigate(user ? '/dashboard' : '/login');
    }, 280);
  };

  useEffect(() => {
    if (loading) return;
    const timer = window.setTimeout(() => {
      setExiting(true);
      window.setTimeout(() => {
        onNavigate(user ? '/dashboard' : '/login');
      }, 280);
    }, 2700);
    return () => window.clearTimeout(timer);
  }, [loading, user, onNavigate]);

  return (
    <div
      className={`min-h-screen w-full bg-[#102432] bg-clinical-grid text-white flex flex-col items-center justify-center px-6 relative overflow-hidden transition-opacity duration-300 ${
        exiting ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Calibrated Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 60% 50% at 50% 42%, rgba(8, 127, 130, 0.30) 0%, rgba(16, 36, 50, 0) 70%)',
        }}
      />

      {/* Top Subtle Journey Indicator */}
      <div className="absolute top-7 inset-x-0 flex items-center justify-center gap-3 text-[11px] font-medium tracking-wide text-[#9BB4C2] z-10 px-4">
        <span className="text-white font-semibold">01. Welcome</span>
        <span aria-hidden="true" className="w-6 h-px bg-white/20" />
        <span>02. Sign In</span>
        <span aria-hidden="true" className="w-6 h-px bg-white/20" />
        <span>03. Dashboard</span>
      </div>

      {/* Centered Unique Emblem Stage */}
      <main className="relative z-10 flex flex-col items-center text-center max-w-lg">
        <div
          className="relative mb-8 flex items-center justify-center"
          style={{ animation: 'mc-splash-pop 640ms cubic-bezier(0.16, 1, 0.3, 1) both' }}
        >
          {/* Outer precision calibration ring */}
          <svg
            width="148"
            height="148"
            viewBox="0 0 148 148"
            fill="none"
            className="absolute"
            aria-hidden="true"
          >
            <circle cx="74" cy="74" r="71" stroke="rgba(88, 210, 212, 0.16)" strokeWidth="1" />
            <circle
              cx="74"
              cy="74"
              r="71"
              stroke="rgba(88, 210, 212, 0.55)"
              strokeWidth="1.5"
              strokeDasharray="68 380"
              strokeLinecap="round"
              style={{ transformOrigin: '74px 74px', animation: 'mc-orbit 6s linear infinite' }}
            />
            <circle cx="74" cy="74" r="56" stroke="rgba(255, 255, 255, 0.08)" strokeWidth="1" />
          </svg>

          {/* Elevated Emblem Core */}
          <div className="w-24 h-24 rounded-[26px] bg-gradient-to-br from-[#0B9498] to-[#066265] flex items-center justify-center shadow-[0_20px_50px_-10px_rgba(8,127,130,0.55)] border border-white/25">
            <svg
              width="52"
              height="52"
              viewBox="0 0 32 32"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-label="MediCheck Logo"
            >
              <path
                d="M16 5.5L24.5 9.2V16C24.5 21.1 20.85 25.55 16 27C11.15 25.55 7.5 21.1 7.5 16V9.2L16 5.5Z"
                stroke="#FFFFFF"
                strokeWidth="1.75"
                strokeLinejoin="round"
              />
              <path
                d="M12.2 16.2L14.9 18.9L20.1 13.4"
                stroke="#FFFFFF"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </div>

        <h1
          className="text-[clamp(2.5rem,6vw,3.75rem)] leading-none font-bold tracking-tight text-white"
          style={{ animation: 'mc-splash-up 620ms 120ms cubic-bezier(0.16, 1, 0.3, 1) both' }}
        >
          MediCheck
        </h1>

        <p
          className="mt-4 text-base sm:text-[17px] text-[#C8DBE4] font-medium max-w-md leading-relaxed"
          style={{ animation: 'mc-splash-up 620ms 210ms cubic-bezier(0.16, 1, 0.3, 1) both' }}
        >
          Smarter Medicine Quality. Transparent Verification.
        </p>

        {/* Quiet 3-capability signature line */}
        <div
          className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#9BB4C2]"
          style={{ animation: 'mc-splash-up 620ms 280ms cubic-bezier(0.16, 1, 0.3, 1) both' }}
        >
          <span className="inline-flex items-center gap-1.5">
            <FlaskConical className="w-3.5 h-3.5 text-[#58D2D4]" />
            Range Screening
          </span>
          <span aria-hidden="true" className="text-white/20">·</span>
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#58D2D4]" />
            AI Decision Support
          </span>
          <span aria-hidden="true" className="text-white/20">·</span>
          <span className="inline-flex items-center gap-1.5">
            <QrCode className="w-3.5 h-3.5 text-[#58D2D4]" />
            QR Verification
          </span>
        </div>

        {/* Sleek Progress Track */}
        <div
          className="mt-9 w-52 h-[3px] bg-white/15 rounded-full overflow-hidden"
          style={{ animation: 'mc-splash-up 500ms 340ms cubic-bezier(0.16, 1, 0.3, 1) both' }}
        >
          <div
            className="h-full bg-gradient-to-r from-[#45C4C7] to-[#8BE8EA] rounded-full origin-left"
            style={{ animation: 'mc-splash-progress 2650ms linear forwards' }}
          />
        </div>

        <div
          className="mt-8"
          style={{ animation: 'mc-splash-up 500ms 400ms cubic-bezier(0.16, 1, 0.3, 1) both' }}
        >
          <button
            type="button"
            onClick={proceed}
            className="mc-btn-tactile inline-flex items-center gap-2.5 px-6 py-3 text-sm font-semibold text-[#142B3B] bg-white hover:bg-[#E6F3F3] rounded-xl shadow-[0_12px_28px_-10px_rgba(0,0,0,0.45)] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58D2D4] focus-visible:ring-offset-2 focus-visible:ring-offset-[#102432]"
          >
            {user ? 'Open Dashboard' : 'Continue to Login'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </main>

      <footer className="absolute bottom-6 inset-x-0 flex items-center justify-center gap-6 text-xs text-[#95B0BE] z-10">
        <button
          type="button"
          onClick={() => onNavigate('/home')}
          className="hover:text-white transition-colors"
        >
          Explore Overview
        </button>
        <span aria-hidden="true" className="text-white/20">·</span>
        <button
          type="button"
          onClick={() => onNavigate('/demo-video')}
          className="hover:text-white transition-colors"
        >
          Demo Video
        </button>
        <span aria-hidden="true" className="text-white/20">·</span>
        <button
          type="button"
          onClick={() => onNavigate('/verify')}
          className="hover:text-white transition-colors"
        >
          Verify Batch QR
        </button>
      </footer>

      <style>{`
        @keyframes mc-splash-pop {
          from { opacity: 0; transform: scale(0.84) translateY(10px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes mc-splash-up {
          from { opacity: 0; transform: translateY(12px); }
          to { opacity: 1; transform: translateY(0); }
        }
        @keyframes mc-splash-progress {
          from { transform: scaleX(0); }
          to { transform: scaleX(1); }
        }
        @keyframes mc-orbit {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
