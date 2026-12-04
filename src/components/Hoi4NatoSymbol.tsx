import React from 'react';
import { DivisionType } from '../sim/types';

interface Hoi4NatoSymbolProps {
  divisionType: DivisionType;
  isAtSea?: boolean;
  className?: string;
}

export const Hoi4NatoSymbol: React.FC<Hoi4NatoSymbolProps> = ({
  divisionType,
  isAtSea = false,
  className = 'w-5 h-3.5',
}) => {
  if (isAtSea) {
    return (
      <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
        <rect x="1" y="1" width="22" height="14" rx="1" fill="#0c2d48" stroke="#bae6fd" strokeWidth="1.2" />
        <line x1="12" y1="3.5" x2="12" y2="12.5" stroke="#e0f2fe" strokeWidth="1.4" />
        <line x1="8.5" y1="6" x2="15.5" y2="6" stroke="#e0f2fe" strokeWidth="1.2" />
        <path d="M 7.5 9.8 Q 12 14 16.5 9.8" fill="none" stroke="#e0f2fe" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 16" className={className} aria-hidden="true">
      <rect x="1" y="1" width="22" height="14" rx="1" fill="rgba(15,23,42,0.85)" stroke="currentColor" strokeWidth="1.25" />
      {divisionType === DivisionType.Infantry && (
        <>
          <line x1="2.2" y1="2.2" x2="21.8" y2="13.8" stroke="currentColor" strokeWidth="1.4" />
          <line x1="21.8" y1="2.2" x2="2.2" y2="13.8" stroke="currentColor" strokeWidth="1.4" />
        </>
      )}
      {divisionType === DivisionType.Tank && (
        <rect
          x="5.5"
          y="4.2"
          width="13"
          height="7.6"
          rx="3.8"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.45"
        />
      )}
      {divisionType === DivisionType.Artillery && (
        <circle cx="12" cy="8" r="3.2" fill="currentColor" />
      )}
      {divisionType === DivisionType.Motorized && (
        <>
          <line x1="3" y1="2.2" x2="21" y2="11.2" stroke="currentColor" strokeWidth="1.25" />
          <line x1="21" y1="2.2" x2="3" y2="11.2" stroke="currentColor" strokeWidth="1.25" />
          <circle cx="7.5" cy="13" r="1.45" fill="currentColor" />
          <circle cx="16.5" cy="13" r="1.45" fill="currentColor" />
        </>
      )}
      {divisionType === DivisionType.Heli && (
        <>
          <polygon points="4,4.5 12,8 4,11.5" fill="currentColor" />
          <polygon points="20,4.5 12,8 20,11.5" fill="currentColor" />
          <line x1="6" y1="3" x2="18" y2="3" stroke="currentColor" strokeWidth="1.2" />
        </>
      )}
      {divisionType === DivisionType.Mechanized && (
        <>
          <line x1="2.5" y1="2.2" x2="21.5" y2="13.8" stroke="currentColor" strokeWidth="1.25" />
          <line x1="21.5" y1="2.2" x2="2.5" y2="13.8" stroke="currentColor" strokeWidth="1.25" />
          <rect x="6" y="4.5" width="12" height="7" rx="3.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </>
      )}
      {divisionType === DivisionType.HeavyTank && (
        <>
          <rect x="4.5" y="3.8" width="15" height="8.4" rx="4.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
          <line x1="8" y1="8" x2="16" y2="8" stroke="currentColor" strokeWidth="1.8" />
        </>
      )}
      {divisionType === DivisionType.RocketArtillery && (
        <>
          <circle cx="12" cy="9.5" r="2.6" fill="currentColor" />
          <path d="M 7.5 6 L 12 2.4 L 16.5 6" fill="none" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {divisionType === DivisionType.Paratroopers && (
        <>
          <line x1="2.8" y1="2.5" x2="21.2" y2="13.5" stroke="currentColor" strokeWidth="1.2" />
          <line x1="21.2" y1="2.5" x2="2.8" y2="13.5" stroke="currentColor" strokeWidth="1.2" />
          <path d="M 6.5 12 Q 9.2 9.5 12 12 Q 14.8 9.5 17.5 12" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </>
      )}
      {divisionType === DivisionType.SpecialForces && (
        <>
          <line x1="2.5" y1="2.4" x2="21.5" y2="13.6" stroke="currentColor" strokeWidth="1.35" />
          <line x1="21.5" y1="2.4" x2="2.5" y2="13.6" stroke="currentColor" strokeWidth="1.35" />
          <polygon points="12,3.4 13.3,6.6 16.6,6.8 14,8.8 14.8,12 12,10.2 9.2,12 10,8.8 7.4,6.8 10.7,6.6" fill="currentColor" opacity="0.9" />
        </>
      )}
    </svg>
  );
};
