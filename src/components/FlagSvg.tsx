import React from 'react';
import { getIdeologyFlagUrl, getRealFlagUrl, normalizeCountryFlagKey } from '../data/flagAssets';
import { CountryRecord, CwIdeology } from '../sim/types';

interface FlagSvgProps {
  country: Pick<CountryRecord, 'id' | 'name' | 'colorRgb' | 'isRoguePmc' | 'pmcHostCountryId'>;
  className?: string;
}

const IDEOLOGY_BADGE_META: Array<[RegExp, { color: string; ideology: CwIdeology }]> = [
  [/\(Communist(?:\s+Front)?\)/i, { color: '#dc2626', ideology: CwIdeology.Communist }],
  [/\(Fascist(?:\s+Front)?\)/i, { color: '#78350f', ideology: CwIdeology.Fascist }],
  [/\(Monarchist(?:\s+Front)?\)/i, { color: '#a855f7', ideology: CwIdeology.Monarchist }],
  [/\(Democratic(?:\s+Front)?\)/i, { color: '#2563eb', ideology: CwIdeology.Democratic }],
  [/\(Neutrality(?:\s+Front)?\)/i, { color: '#64748b', ideology: CwIdeology.Neutrality }],
];

const SvgNationalFlagFallback: React.FC<FlagSvgProps> = ({ country, className = 'w-8 h-5' }) => {
  const key = normalizeCountryFlagKey(country.name);

  if (key === 'czechia') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="10" fill="#ffffff" />
        <rect y="10" width="32" height="10" fill="#d7141a" />
        <polygon points="0,0 16,10 0,20" fill="#11457e" />
      </svg>
    );
  }
  if (key === 'romania') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="10.67" height="20" fill="#002b7f" />
        <rect x="10.67" width="10.67" height="20" fill="#fcd116" />
        <rect x="21.33" width="10.67" height="20" fill="#ce1126" />
      </svg>
    );
  }
  if (key === 'hungary') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="6.67" fill="#ce2939" />
        <rect y="6.67" width="32" height="6.67" fill="#ffffff" />
        <rect y="13.34" width="32" height="6.66" fill="#477050" />
      </svg>
    );
  }
  if (key === 'bosniaandherzegovina') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="20" fill="#002395" />
        <polygon points="8,0 24,0 24,20" fill="#fecb00" />
        {[2, 5, 8, 11, 14, 17].map((y, idx) => (
          <circle key={idx} cx={6.2 + idx * 2.7} cy={y} r="1.05" fill="#ffffff" />
        ))}
      </svg>
    );
  }
  if (key === 'southkorea') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="20" fill="#ffffff" />
        <circle cx="16" cy="10" r="4.6" fill="#cd2e3a" />
        <path d="M 11.4 10 A 4.6 4.6 0 0 0 20.6 10 A 2.3 2.3 0 0 0 16 10 A 2.3 2.3 0 0 1 11.4 10 Z" fill="#0047a0" />
        <line x1="6" y1="4.5" x2="9" y2="2.5" stroke="#111827" strokeWidth="1.1" />
        <line x1="23" y1="2.5" x2="26" y2="4.5" stroke="#111827" strokeWidth="1.1" />
        <line x1="6" y1="15.5" x2="9" y2="17.5" stroke="#111827" strokeWidth="1.1" />
        <line x1="23" y1="17.5" x2="26" y2="15.5" stroke="#111827" strokeWidth="1.1" />
      </svg>
    );
  }
  if (key === 'laos') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="5" fill="#ce1126" />
        <rect y="5" width="32" height="10" fill="#002868" />
        <rect y="15" width="32" height="5" fill="#ce1126" />
        <circle cx="16" cy="10" r="3.6" fill="#ffffff" />
      </svg>
    );
  }
  if (key === 'afghanistan') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="10.67" height="20" fill="#111827" />
        <rect x="10.67" width="10.67" height="20" fill="#bf0000" />
        <rect x="21.33" width="10.67" height="20" fill="#007a36" />
        <circle cx="16" cy="10" r="3" fill="none" stroke="#f8fafc" strokeWidth="0.9" />
      </svg>
    );
  }
  if (key === 'eswatini') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="4" fill="#3e5eb9" />
        <rect y="4" width="32" height="1.5" fill="#ffd900" />
        <rect y="5.5" width="32" height="9" fill="#b10c0c" />
        <rect y="14.5" width="32" height="1.5" fill="#ffd900" />
        <rect y="16" width="32" height="4" fill="#3e5eb9" />
        <ellipse cx="16" cy="10" rx="4.2" ry="2.6" fill="#111827" stroke="#ffffff" strokeWidth="0.7" />
      </svg>
    );
  }
  if (key === 'republicofthecongo') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="20" fill="#fbde4a" />
        <polygon points="0,0 23,0 0,20" fill="#009543" />
        <polygon points="32,0 32,20 9,20" fill="#dc241f" />
      </svg>
    );
  }
  if (key === 'sirialeon' || key === 'sierraleone') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="6.67" fill="#1eb53a" />
        <rect y="6.67" width="32" height="6.67" fill="#ffffff" />
        <rect y="13.34" width="32" height="6.66" fill="#0072c6" />
      </svg>
    );
  }
  if (key === 'burkinafaso') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="10" fill="#ef2b2d" />
        <rect y="10" width="32" height="10" fill="#009e49" />
        <polygon points="16,6.8 16.9,9.3 19.5,9.3 17.4,10.8 18.2,13.3 16,11.8 13.8,13.3 14.6,10.8 12.5,9.3 15.1,9.3" fill="#fcd116" />
      </svg>
    );
  }
  if (key === 'newzealand') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="20" fill="#012169" />
        <rect width="16" height="10" fill="#012169" />
        <line x1="0" y1="0" x2="16" y2="10" stroke="#ffffff" strokeWidth="2" />
        <line x1="16" y1="0" x2="0" y2="10" stroke="#ffffff" strokeWidth="2" />
        <line x1="0" y1="0" x2="16" y2="10" stroke="#c8102e" strokeWidth="1" />
        <line x1="16" y1="0" x2="0" y2="10" stroke="#c8102e" strokeWidth="1" />
        <rect x="6.2" width="3.6" height="10" fill="#ffffff" />
        <rect y="3.5" width="16" height="3" fill="#ffffff" />
        <rect x="7" width="2" height="10" fill="#c8102e" />
        <rect y="4.2" width="16" height="1.6" fill="#c8102e" />
        <circle cx="24" cy="4.2" r="1.15" fill="#c8102e" stroke="#ffffff" strokeWidth="0.45" />
        <circle cx="20.6" cy="8.8" r="1.1" fill="#c8102e" stroke="#ffffff" strokeWidth="0.45" />
        <circle cx="27.2" cy="8.4" r="1.05" fill="#c8102e" stroke="#ffffff" strokeWidth="0.45" />
        <circle cx="24" cy="15.2" r="1.25" fill="#c8102e" stroke="#ffffff" strokeWidth="0.45" />
      </svg>
    );
  }
  if (key === 'slovakia') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="6.67" fill="#ffffff" />
        <rect y="6.67" width="32" height="6.67" fill="#0b4ea2" />
        <rect y="13.34" width="32" height="6.66" fill="#ee1c25" />
        <path d="M 6.5 4.2 H 13.5 V 11.2 C 13.5 14 10 15.8 10 15.8 C 10 15.8 6.5 14 6.5 11.2 Z" fill="#ee1c25" stroke="#ffffff" strokeWidth="0.8" />
        <line x1="10" y1="5.8" x2="10" y2="12.5" stroke="#ffffff" strokeWidth="1.2" />
        <line x1="8" y1="7.8" x2="12" y2="7.8" stroke="#ffffff" strokeWidth="1" />
        <line x1="7.4" y1="9.8" x2="12.6" y2="9.8" stroke="#ffffff" strokeWidth="1" />
      </svg>
    );
  }
  if (key === 'oman') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="6.67" fill="#ffffff" />
        <rect y="6.67" width="32" height="6.67" fill="#db161b" />
        <rect y="13.34" width="32" height="6.66" fill="#008000" />
        <rect width="9" height="20" fill="#db161b" />
        <circle cx="4.5" cy="4.2" r="1.6" fill="none" stroke="#ffffff" strokeWidth="0.9" />
      </svg>
    );
  }
  if (key === 'nepal') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="20" fill="#0f172a" />
        <polygon points="4,1.5 22,9.5 11.5,9.5 24,18.5 4,18.5" fill="#dc143c" stroke="#003893" strokeWidth="1.4" strokeLinejoin="round" />
        <circle cx="9.2" cy="6.6" r="1.6" fill="#ffffff" />
        <circle cx="9.2" cy="14.4" r="2.0" fill="#ffffff" />
      </svg>
    );
  }
  if (key === 'mozambique') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="6" fill="#007168" />
        <rect y="6" width="32" height="1" fill="#ffffff" />
        <rect y="7" width="32" height="6" fill="#111827" />
        <rect y="13" width="32" height="1" fill="#ffffff" />
        <rect y="14" width="32" height="6" fill="#fce100" />
        <polygon points="0,0 13.5,10 0,20" fill="#d21034" />
        <circle cx="5.2" cy="10" r="2.3" fill="#fce100" />
      </svg>
    );
  }
  if (key === 'yemen') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="6.67" fill="#ce1126" />
        <rect y="6.67" width="32" height="6.67" fill="#ffffff" />
        <rect y="13.34" width="32" height="6.66" fill="#111827" />
      </svg>
    );
  }
  if (key === 'westernsahara') {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="6.67" fill="#111827" />
        <rect y="6.67" width="32" height="6.67" fill="#ffffff" />
        <rect y="13.34" width="32" height="6.66" fill="#007a3d" />
        <polygon points="0,0 13,10 0,20" fill="#c4111b" />
        <circle cx="17" cy="10" r="2.2" fill="#c4111b" />
        <circle cx="17.8" cy="10" r="1.7" fill="#ffffff" />
      </svg>
    );
  }

  if (key === 'combineuniversalunion' || /combine/i.test(country.name)) {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-cyan-300/60 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="20" fill="#0f172a" />
        <rect x="0" y="0" width="8" height="20" fill="#1e293b" />
        <rect x="24" y="0" width="8" height="20" fill="#1e293b" />
        <polygon points="16,3 22,8 22,14 16,17 10,14 10,8" fill="none" stroke="#38bdf8" strokeWidth="1.5" />
        <circle cx="16" cy="10" r="2.7" fill="#38bdf8" />
        <line x1="16" y1="3" x2="16" y2="7.3" stroke="#e2e8f0" strokeWidth="1.2" />
      </svg>
    );
  }
  if (/lambda/i.test(country.name)) {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-orange-300/70 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="20" fill="#18181b" />
        <rect y="15" width="32" height="5" fill="#ea580c" />
        <circle cx="16" cy="9" r="6" fill="none" stroke="#f97316" strokeWidth="1.4" />
        <path d="M13.5 5.2 H15.8 L18.8 12.8 M16.1 8.4 L13.2 12.8" fill="none" stroke="#f8fafc" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (/vcpd|police|troopers|patrol|fib leonida/i.test(country.name)) {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-sky-300/65 shadow-sm`} aria-label={`${country.name} badge`}>
        <rect width="32" height="20" fill="#0f2347" />
        <rect y="14" width="32" height="3" fill="#38bdf8" />
        <path d="M16 3 L21.5 5.5 V10.5 C21.5 13.8 16 16.5 16 16.5 C16 16.5 10.5 13.8 10.5 10.5 V5.5 Z" fill="#1e3a8a" stroke="#facc15" strokeWidth="1.1" />
        <circle cx="16" cy="9.5" r="2" fill="#facc15" />
      </svg>
    );
  }
  if (/sheriff/i.test(country.name)) {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-300/70 shadow-sm`} aria-label={`${country.name} badge`}>
        <rect width="32" height="20" fill="#3b2814" />
        <rect y="15" width="32" height="5" fill="#1e293b" />
        <polygon points="16,3 17.8,7.4 22.5,7.4 18.8,10.4 20.2,15 16,12.2 11.8,15 13.2,10.4 9.5,7.4 14.2,7.4" fill="#facc15" stroke="#fde047" strokeWidth="0.6" />
      </svg>
    );
  }
  if (/cartel|syndicate|haitian|zoe|ocean beach|dredgers/i.test(country.name)) {
    const [cr, cg, cb] = country.colorRgb;
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-fuchsia-400/70 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="20" fill="#1a0b24" />
        <rect y="7" width="32" height="6" fill={`rgb(${cr}, ${cg}, ${cb})`} />
        <polygon points="10,12 12,6 16,9.5 20,6 22,12" fill="#f8fafc" />
      </svg>
    );
  }
  if (/outlaws|ambrosia|thrillbillies|renegades/i.test(country.name)) {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-orange-400/70 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="20" fill="#1c1917" />
        <line x1="7" y1="4" x2="25" y2="16" stroke="#f97316" strokeWidth="2.2" />
        <line x1="25" y1="4" x2="7" y2="16" stroke="#f97316" strokeWidth="2.2" />
        <circle cx="16" cy="10" r="3.6" fill="#fef3c7" stroke="#1c1917" strokeWidth="1" />
      </svg>
    );
  }
  if (/dreadnought/i.test(country.name)) {
    return (
      <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-slate-400/70 shadow-sm`} aria-label={`${country.name} flag`}>
        <rect width="32" height="20" fill="#111827" />
        <polygon points="16,3 23,10 16,17 9,10" fill="none" stroke="#94a3b8" strokeWidth="1.6" />
        <circle cx="16" cy="10" r="2.2" fill="#ef4444" />
      </svg>
    );
  }

  // Fallback for unnamed micro-slots
  const [r, g, b] = country.colorRgb;
  const primary = `rgb(${r}, ${g}, ${b})`;
  const dark = `rgb(${Math.max(15, Math.round(r * 0.45))}, ${Math.max(15, Math.round(g * 0.45))}, ${Math.max(15, Math.round(b * 0.45))})`;
  return (
    <svg viewBox="0 0 32 20" className={`${className} shrink-0 rounded-[2px] border border-amber-200/40 shadow-sm`} aria-label={`${country.name} flag`}>
      <rect width="32" height="20" fill={primary} />
      <rect y="6.6" width="32" height="6.8" fill="#f1f5f9" />
      <rect y="13.4" width="32" height="6.6" fill={dark} />
    </svg>
  );
};

export const FlagSvg: React.FC<FlagSvgProps> = ({ country, className = 'w-8 h-5' }) => {
  const realUrl = getRealFlagUrl(country.name, {
    isRoguePmc: country.isRoguePmc,
    pmcHostCountryId: country.pmcHostCountryId,
  });
  const badgeMeta = IDEOLOGY_BADGE_META.find(([re]) => re.test(country.name))?.[1];
  const badgeUrl = badgeMeta ? getIdeologyFlagUrl(badgeMeta.ideology) : null;

  if (realUrl) {
    return (
      <span className={`relative inline-flex shrink-0 overflow-hidden rounded-[2px] border border-[#c8a557]/55 bg-[#0a0f16] shadow-sm ${className}`}>
        <img
          src={realUrl}
          alt={`${country.name} flag`}
          className="w-full h-full object-fill"
          loading="lazy"
          draggable={false}
        />
        {badgeMeta && (
          badgeUrl ? (
            <img
              src={badgeUrl}
              alt=""
              className="absolute bottom-0 right-0 w-[44%] h-[44%] object-fill border-t border-l border-black/85 shadow"
              draggable={false}
            />
          ) : (
            <span
              className="absolute bottom-0 right-0 w-2 h-2 border-t border-l border-black/70"
              style={{ backgroundColor: badgeMeta.color }}
            />
          )
        )}
      </span>
    );
  }

  return <SvgNationalFlagFallback country={country} className={className} />;
};
