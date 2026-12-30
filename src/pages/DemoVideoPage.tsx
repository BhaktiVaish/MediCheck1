import { useRef, useState } from 'react';
import {
  Download,
  Play,
  Copy,
  Check,
  ArrowLeft,
  ArrowRight,
  Film,
  Share2,
} from 'lucide-react';
import { AppShell } from '../components/AppShell';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';

interface DemoVideoPageProps {
  onNavigate: (path: string) => void;
}

interface Chapter {
  time: number;
  label: string;
  title: string;
  description: string;
}

const CHAPTERS: Chapter[] = [
  {
    time: 0,
    label: '00:00',
    title: 'Brand Intro',
    description: 'MediCheck splash screen and mission overview.',
  },
  {
    time: 4.9,
    label: '00:05',
    title: 'Role-Based Sign In',
    description: 'Admin, Laboratory Staff, and Public Viewer access.',
  },
  {
    time: 9.8,
    label: '00:10',
    title: 'Quality Dashboard',
    description: 'Live KPIs, pass-rate ring, and monthly activity charts.',
  },
  {
    time: 14.7,
    label: '00:15',
    title: 'Screening & AI Analysis',
    description: 'Reference-limit checks and automated decision support.',
  },
  {
    time: 19.6,
    label: '00:20',
    title: 'PDF & QR Verification',
    description: 'Downloadable A4 reports with scannable public QR codes.',
  },
  {
    time: 24.5,
    label: '00:25',
    title: 'Closing Summary',
    description: 'Expiry watch, audit trail, and Flask source package.',
  },
];

export function DemoVideoPage({ onNavigate }: DemoVideoPageProps) {
  const { user } = useAuth();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [activeChapter, setActiveChapter] = useState(0);
  const [copiedPage, setCopiedPage] = useState(false);
  const [copiedMp4, setCopiedMp4] = useState(false);

  const jumpTo = (index: number, time: number) => {
    setActiveChapter(index);
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = time;
    void v.play().catch(() => {});
  };

  const handleTimeUpdate = () => {
    const v = videoRef.current;
    if (!v) return;
    const t = v.currentTime;
    let found = 0;
    for (let i = CHAPTERS.length - 1; i >= 0; i--) {
      if (t >= CHAPTERS[i].time - 0.15) {
        found = i;
        break;
      }
    }
    setActiveChapter(found);
  };

  const copyLink = async (kind: 'page' | 'mp4') => {
    const url =
      kind === 'page'
        ? `${window.location.origin}/demo-video`
        : `${window.location.origin}/api/demo-video?download=1`;
    try {
      await navigator.clipboard.writeText(url);
      if (kind === 'page') {
        setCopiedPage(true);
        window.setTimeout(() => setCopiedPage(false), 2000);
      } else {
        setCopiedMp4(true);
        window.setTimeout(() => setCopiedMp4(false), 2000);
      }
    } catch {
      // Clipboard blocked in some iframe contexts; ignore silently
    }
  };

  const content = (
    <div className="space-y-6">
      {/* Intro & Primary Actions */}
      <section className="bg-white border border-[#DCE6E8] rounded-2xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#087F82] mb-2">
            <Film className="w-4 h-4" />
            Ready-Made Walkthrough Video · 1280×720 HD MP4
          </div>
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#142B3B]">
            See How MediCheck Works in 30 Seconds
          </h2>
          <p className="mt-2 text-sm sm:text-[15px] text-[#506676] leading-relaxed">
            Share this crisp H.264 walkthrough directly with clients, evaluators, or family on WhatsApp, email, or presentations. It plays anywhere with zero login required.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <a
            href="/api/demo-video?download=1"
            download="MediCheck-Demo-Video.mp4"
            className="mc-btn-tactile inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] rounded-xl transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F82] focus-visible:ring-offset-2"
          >
            <Download className="w-4 h-4" />
            Download MP4 Video
          </a>
          <button
            type="button"
            onClick={() => void copyLink('page')}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold text-[#142B3B] bg-white border border-[#C2D0D4] hover:border-[#142B3B] rounded-xl transition-colors whitespace-nowrap"
          >
            {copiedPage ? <Check className="w-4 h-4 text-[#16845B]" /> : <Share2 className="w-4 h-4" />}
            {copiedPage ? 'Link Copied' : 'Copy Share Link'}
          </button>
        </div>
      </section>

      {/* Main Player + Chapters */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 space-y-4">
          <div className="bg-[#0E1F2B] rounded-2xl overflow-hidden border border-[#1E3647] shadow-[0_24px_60px_-24px_rgba(16,36,50,0.45)] aspect-video">
            <video
              ref={videoRef}
              controls
              playsInline
              preload="metadata"
              onTimeUpdate={handleTimeUpdate}
              className="w-full h-full object-contain bg-[#0E1F2B]"
              src="/api/demo-video"
            >
              Your browser does not support inline video playback.{' '}
              <a href="/api/demo-video?download=1" className="underline text-[#58D2D4]">
                Download the MP4 file
              </a>
              .
            </video>
          </div>

          <div className="bg-white border border-[#DCE6E8] rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4 text-xs text-[#506676]">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-mono tabular-nums">
              <span>Format: <strong className="text-[#142B3B]">MP4 (H.264)</strong></span>
              <span>Resolution: <strong className="text-[#142B3B]">1280×720 HD</strong></span>
              <span>Length: <strong className="text-[#142B3B]">00:30</strong></span>
              <span>Size: <strong className="text-[#142B3B]">~1.3 MB</strong></span>
            </div>
            <button
              type="button"
              onClick={() => void copyLink('mp4')}
              className="inline-flex items-center gap-1.5 font-semibold text-[#087F82] hover:text-[#06696C] transition-colors whitespace-nowrap"
            >
              {copiedMp4 ? <Check className="w-3.5 h-3.5 text-[#16845B]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedMp4 ? 'Direct MP4 URL Copied' : 'Copy Direct MP4 URL'}
            </button>
          </div>
        </div>

        {/* Interactive Chapters Panel */}
        <aside className="xl:col-span-4 bg-white border border-[#DCE6E8] rounded-2xl p-5">
          <div className="mb-4">
            <h3 className="text-base font-bold text-[#142B3B]">Jump to Scene</h3>
            <p className="text-xs text-[#506676] mt-0.5">Select any chapter to preview that part of the workflow.</p>
          </div>

          <div className="space-y-2">
            {CHAPTERS.map((chapter, idx) => {
              const active = activeChapter === idx;
              return (
                <button
                  key={chapter.label}
                  type="button"
                  onClick={() => jumpTo(idx, chapter.time)}
                  className={`w-full text-left px-3.5 py-3 rounded-xl border transition-all flex items-start gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F82] ${
                    active
                      ? 'bg-[#E8F4F4] border-[#087F82] text-[#142B3B]'
                      : 'bg-[#F8FAFA] border-[#DCE6E8] hover:border-[#9EB4BA] text-[#142B3B]'
                  }`}
                >
                  <span
                    className={`mt-0.5 inline-flex items-center justify-center w-7 h-7 rounded-lg shrink-0 ${
                      active ? 'bg-[#087F82] text-white' : 'bg-white text-[#506676] border border-[#DCE6E8]'
                    }`}
                  >
                    <Play className="w-3.5 h-3.5 ml-0.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold truncate">{chapter.title}</span>
                      <span className="text-[11px] font-mono tabular-nums text-[#506676] shrink-0">
                        {chapter.label}
                      </span>
                    </div>
                    <p className="text-xs text-[#506676] mt-0.5 leading-snug">{chapter.description}</p>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-5 pt-4 border-t border-[#DCE6E8] flex items-center justify-between gap-3">
            <span className="text-xs text-[#506676]">Want to try the live system?</span>
            <button
              type="button"
              onClick={() => onNavigate(user ? '/dashboard' : '/login')}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#087F82] hover:text-[#06696C] whitespace-nowrap"
            >
              {user ? 'Open Dashboard' : 'Open Live App'}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </aside>
      </div>
    </div>
  );

  if (user) {
    return (
      <AppShell
        currentPath="/demo-video"
        pageTitle="Demo Video"
        pageSubtitle="Watch and download the ready-made 30-second MediCheck walkthrough"
        onNavigate={onNavigate}
        headerAction={
          <a
            href="/api/demo-video?download=1"
            download="MediCheck-Demo-Video.mp4"
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] rounded-lg transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            Download MP4
          </a>
        }
      >
        {content}
      </AppShell>
    );
  }

  return (
    <div className="min-h-screen bg-[#F3F7F7] text-[#142B3B] flex flex-col">
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-[#DCE6E8]">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => onNavigate('/home')}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#087F82] rounded-lg"
          >
            <Logo />
          </button>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/home')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium text-[#506676] hover:text-[#142B3B] transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              Overview
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/verify')}
              className="hidden sm:inline-flex px-3.5 py-2 text-sm font-medium text-[#506676] hover:text-[#142B3B] transition-colors whitespace-nowrap"
            >
              Verify Batch
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/login')}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#142B3B] hover:bg-[#1E3D52] rounded-lg transition-colors whitespace-nowrap"
            >
              Sign In
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 mc-enter">
        {content}
      </main>

      <footer className="border-t border-[#DCE6E8] bg-white px-4 sm:px-6 lg:px-8 py-4 mt-auto">
        <p className="text-xs text-[#506676] max-w-[1280px] mx-auto">
          MediCheck · Software-based medicine quality intelligence and transparent verification walkthrough.
        </p>
      </footer>
    </div>
  );
}
