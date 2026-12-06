import { useEffect, useState } from 'react';
import { Bike, Package, MapPin, IndianRupee } from 'lucide-react';

const SARCASTIC_JOKES = [
  {
    tag: 'Porter Booking',
    text: 'Waking up the Render server… it is currently stuck behind an auto at a railway crossing.',
  },
  {
    tag: 'Live Location',
    text: 'Customer pin says "Main Road", actual building is behind 4 narrow gullies. Loading your earnings anyway…',
  },
  {
    tag: 'Bike Taxi',
    text: 'Rapido rider said "2 mins sir" 15 minutes ago. Our server promises it is actually 20 seconds.',
  },
  {
    tag: 'App Wallet',
    text: 'Shadowfax wallet payout is coming faster than that customer who refuses to pick up the OTP call.',
  },
  {
    tag: 'Fuel Check',
    text: 'Calculating petrol expenses vs profit… spoiler: your scooter drinks faster than Render wakes up.',
  },
  {
    tag: 'Partner Ledger',
    text: 'Counting Cash Yash & Cash Vaibhav… please do not spend it on cutting chai before the dashboard loads.',
  },
  {
    tag: 'Kick-Start Mode',
    text: 'Free-tier server is doing a cold winter kick-start. 3–4 kicks and the dashboard will purr.',
  },
  {
    tag: 'Extra Tip?',
    text: '"Bhaiya 4th floor without lift hai, ₹10 extra de dunga" — server is verifying if that tip ever arrived.',
  },
];

export default function WakeupLoader({
  title = 'Hold up, Dashboard is loading...',
  subtitle = 'Waking up backend server & syncing live deliveries',
  delayMs = 250,
}) {
  const [visible, setVisible] = useState(delayMs === 0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [jokeIndex, setJokeIndex] = useState(() => Math.floor(Math.random() * SARCASTIC_JOKES.length));

  useEffect(() => {
    if (delayMs === 0) return undefined;
    const t = setTimeout(() => setVisible(true), delayMs);
    return () => clearTimeout(t);
  }, [delayMs]);

  useEffect(() => {
    const secTimer = setInterval(() => {
      setElapsedSec((s) => s + 1);
    }, 1000);
    const jokeTimer = setInterval(() => {
      setJokeIndex((prev) => (prev + 1) % SARCASTIC_JOKES.length);
    }, 3800);
    return () => {
      clearInterval(secTimer);
      clearInterval(jokeTimer);
    };
  }, []);

  if (!visible) return null;

  const joke = SARCASTIC_JOKES[jokeIndex];
  const progressPct = Math.min(94, Math.round(18 + elapsedSec * 2.1));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-50/95 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-xl overflow-hidden">
        {/* Top Navy Header */}
        <div className="bg-navy-800 px-5 py-3.5 text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-lg bg-white/15 flex items-center justify-center font-bold text-xs">
              PE
            </div>
            <div>
              <div className="text-sm font-semibold leading-tight">{title}</div>
              <div className="text-[11px] text-slate-200">{subtitle}</div>
            </div>
          </div>
          <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-medium tabular-nums shrink-0">
            {elapsedSec}s
          </span>
        </div>

        {/* Animated Delivery Highway SVG Scene */}
        <div className="relative bg-gradient-to-b from-slate-50 to-slate-100/80 px-4 pt-5 pb-2 border-b border-slate-200 overflow-hidden">
          {/* Floating App Pills */}
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 mb-2 px-1">
            <span className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-2 py-0.5 text-navy-800 shadow-2xs">
              <Package className="w-3 h-3 text-teal-600" />
              Porter
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-2 py-0.5 text-slate-700 shadow-2xs">
              <Bike className="w-3 h-3 text-amber-600" />
              Rapido
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-white border border-slate-200 px-2 py-0.5 text-orange-800 shadow-2xs">
              <MapPin className="w-3 h-3 text-orange-600" />
              Shadowfax
            </span>
          </div>

          <svg
            viewBox="0 0 420 135"
            className="w-full h-32 sm:h-36 select-none"
            aria-label="Delivery scooter animation"
          >
            {/* Distant skyline silhouettes */}
            <g fill="#E2E8F0">
              <rect x="20" y="54" width="24" height="44" rx="2" />
              <rect x="52" y="38" width="32" height="60" rx="2" />
              <rect x="96" y="60" width="20" height="38" rx="2" />
              <rect x="290" y="44" width="28" height="54" rx="2" />
              <rect x="328" y="32" width="34" height="66" rx="2" />
              <rect x="372" y="56" width="26" height="42" rx="2" />
            </g>

            {/* Road Surface */}
            <rect x="0" y="98" width="420" height="37" fill="#1E293B" />
            <rect x="0" y="96" width="420" height="3" fill="#CBD5E1" />

            {/* Moving Road Dashes */}
            <g className="animate-road-scroll">
              {[0, 80, 160, 240, 320, 400, 480, 560].map((x) => (
                <rect key={x} x={x} y="114" width="42" height="4" rx="2" fill="#F8FAFC" opacity="0.75" />
              ))}
            </g>

            {/* Wind Speed Lines */}
            <g stroke="#37608F" strokeWidth="2.5" strokeLinecap="round" className="animate-wind-dash">
              <line x1="95" y1="54" x2="128" y2="54" />
              <line x1="78" y1="68" x2="118" y2="68" />
              <line x1="102" y1="81" x2="132" y2="81" />
            </g>

            {/* Scooter + Rider + Delivery Box */}
            <g className="animate-bike-bounce" transform="translate(135, 16)">
              {/* Delivery Box on Back */}
              <rect x="14" y="28" width="36" height="30" rx="4" fill="#37608F" stroke="#1E3A5F" strokeWidth="2" />
              <rect x="20" y="34" width="24" height="6" rx="1.5" fill="#3FBF8B" />
              <text x="32" y="51" textAnchor="middle" fill="#FFFFFF" fontSize="9" fontWeight="bold">
                ₹
              </text>

              {/* Rider */}
              <path
                d="M58 40 L73 53 L88 53"
                stroke="#0F172A"
                strokeWidth="5"
                strokeLinecap="round"
                fill="none"
              />
              <path
                d="M54 34 C54 27, 66 27, 68 38 L66 56 L52 56 Z"
                fill="#1E3A5F"
              />
              {/* Helmet */}
              <circle cx="64" cy="20" r="10" fill="#F59E0B" stroke="#1E293B" strokeWidth="2" />
              <rect x="65" y="16" width="9" height="6" rx="1" fill="#1E293B" />

              {/* Scooter Body */}
              <path
                d="M22 64 L54 64 L66 76 L92 76 L88 46 L96 42"
                stroke="#1E3A5F"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
              />
              <path d="M22 64 Q42 54 62 62 L56 76 L26 76 Z" fill="#37608F" />
              {/* Headlight beam */}
              <polygon points="96,46 132,36 132,58" fill="#FDE68A" opacity="0.45" />
              <circle cx="94" cy="46" r="4" fill="#FBBF24" />

              {/* Rear Wheel */}
              <g className="animate-wheel-spin">
                <circle cx="34" cy="80" r="13" fill="#0F172A" stroke="#64748B" strokeWidth="3" />
                <circle cx="34" cy="80" r="5" fill="#E2E8F0" />
                <line x1="34" y1="68" x2="34" y2="92" stroke="#94A3B8" strokeWidth="1.5" />
                <line x1="22" y1="80" x2="46" y2="80" stroke="#94A3B8" strokeWidth="1.5" />
              </g>

              {/* Front Wheel */}
              <g className="animate-wheel-spin">
                <circle cx="94" cy="80" r="13" fill="#0F172A" stroke="#64748B" strokeWidth="3" />
                <circle cx="94" cy="80" r="5" fill="#E2E8F0" />
                <line x1="94" y1="68" x2="94" y2="92" stroke="#94A3B8" strokeWidth="1.5" />
                <line x1="82" y1="80" x2="106" y2="80" stroke="#94A3B8" strokeWidth="1.5" />
              </g>
            </g>
          </svg>
        </div>

        {/* Joke + Progress Section */}
        <div className="p-5 space-y-4">
          {/* Progress Bar */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-medium text-slate-700 inline-flex items-center gap-1.5">
                <IndianRupee className="w-3.5 h-3.5 text-emerald-600" />
                {elapsedSec >= 8
                  ? 'Render free server is waking up (usually takes 20–45s)...'
                  : 'Connecting to MongoDB & loading trips...'}
              </span>
              <span className="tabular-nums font-medium">{progressPct}%</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full rounded-full bg-navy-600 transition-all duration-700"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* Rotating Sarcastic Joke Card */}
          <div
            key={jokeIndex}
            className="animate-joke-fade rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 space-y-1"
          >
            <div className="text-[11px] font-bold uppercase tracking-wide text-amber-800">
              Delivery Dispatch Note • {joke.tag}
            </div>
            <p className="text-xs sm:text-sm text-slate-800 leading-relaxed">{joke.text}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
