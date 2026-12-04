// ============================================================================
// LeaderPortraitBadge.tsx — Live Real-World Leader Portrait + Heraldic Fallback
// Fetches real leader photo via /api/leader-portrait (Wikipedia REST proxy)
// and displays deterministic command emblem initials when offline/story-mod.
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { resolveCountryLeader } from '../sim/leadersData';
import type { StoryThemeId } from '../sim/types';

interface LeaderPortraitBadgeProps {
  countryId: number;
  countryName: string;
  year: number;
  storyTheme?: StoryThemeId;
  isAiTechnocracy?: boolean;
  accentRgb?: [number, number, number];
  size?: 'sm' | 'md';
  showExtract?: boolean;
}

const clientPortraitCache = new Map<string, { url: string | null; extract: string | null }>();

export const LeaderPortraitBadge: React.FC<LeaderPortraitBadgeProps> = ({
  countryId,
  countryName,
  year,
  storyTheme,
  isAiTechnocracy = false,
  accentRgb = [56, 189, 248],
  size = 'md',
  showExtract = false,
}) => {
  const leader = useMemo(
    () => resolveCountryLeader(countryId, countryName, year, storyTheme, isAiTechnocracy),
    [countryId, countryName, year, storyTheme, isAiTechnocracy]
  );

  const [photoUrl, setPhotoUrl] = useState<string | null>(() =>
    leader.wikiSlug ? clientPortraitCache.get(leader.wikiSlug)?.url ?? null : null
  );
  const [extract, setExtract] = useState<string | null>(() =>
    leader.wikiSlug ? clientPortraitCache.get(leader.wikiSlug)?.extract ?? null : null
  );

  useEffect(() => {
    const slug = leader.wikiSlug;
    if (!slug) {
      setPhotoUrl(null);
      setExtract(null);
      return;
    }
    const cached = clientPortraitCache.get(slug);
    if (cached) {
      setPhotoUrl(cached.url);
      setExtract(cached.extract);
      return;
    }

    let cancelled = false;
    fetch(`/api/leader-portrait?slug=${encodeURIComponent(slug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { thumbnailUrl?: string | null; extract?: string | null } | null) => {
        if (cancelled) return;
        const url = data?.thumbnailUrl ?? null;
        const ext = data?.extract ?? null;
        clientPortraitCache.set(slug, { url, extract: ext });
        setPhotoUrl(url);
        setExtract(ext);
      })
      .catch(() => {
        if (!cancelled) setPhotoUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [leader.wikiSlug]);

  const initials = leader.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase() ?? '')
    .join('');

  const accent = `rgb(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]})`;
  const boxCls = size === 'sm' ? 'h-10 w-10 text-xs' : 'h-14 w-14 text-sm';

  return (
    <div className="flex items-center gap-2.5">
      <div
        className={`${boxCls} relative shrink-0 overflow-hidden rounded-sm border bg-[#0c1422]`}
        style={{ borderColor: accent }}
      >
        {photoUrl ? (
          <img
            src={photoUrl}
            alt={leader.name}
            className="h-full w-full object-cover object-top"
            loading="lazy"
          />
        ) : (
          <div
            className="flex h-full w-full flex-col items-center justify-center font-bold tracking-wider text-white"
            style={{
              background: `linear-gradient(155deg, rgba(${accentRgb[0]}, ${accentRgb[1]}, ${accentRgb[2]}, 0.35), #090e18 78%)`,
            }}
          >
            <span>{initials || 'HQ'}</span>
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate text-xs font-bold text-[#f1f5f9]">{leader.name}</span>
          <span className="shrink-0 text-[10px] font-semibold text-[#9db4d0]">
            &middot; {leader.eraLabel}
          </span>
        </div>
        <div className="truncate text-[11px] text-[#94a8c4]">{leader.title}</div>
        {leader.traitName && (
          <div className="mt-0.5 truncate text-[10px] text-amber-300/95">
            {leader.traitName}
            {leader.traitSummary ? ` · ${leader.traitSummary}` : ''}
          </div>
        )}
        {showExtract && (extract || leader.fallbackQuote) && (
          <div className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-[#7e94b3]">
            {leader.fallbackQuote ?? extract}
          </div>
        )}
      </div>
    </div>
  );
};
