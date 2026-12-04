import React from 'react';
import { Faction, UnitCategory } from '../game/types';

interface NatoSymbolProps {
  category: UnitCategory;
  faction: Faction;
  isCommand?: boolean;
  size?: number;
  selected?: boolean;
  className?: string;
}

export const NatoSymbol: React.FC<NatoSymbolProps> = ({
  category,
  faction,
  isCommand = false,
  size = 22,
  selected = false,
  className = '',
}) => {
  const height = Math.round((size * 24) / 32);
  const strokeColor = selected
    ? '#fbbf24'
    : faction === 'NATO'
      ? '#38bdf8'
      : '#f87171';
  const fillColor = selected
    ? 'rgba(251, 191, 36, 0.2)'
    : faction === 'NATO'
      ? 'rgba(12, 42, 64, 0.88)'
      : 'rgba(64, 18, 22, 0.88)';
  const iconColor = selected
    ? '#fef08a'
    : faction === 'NATO'
      ? '#e0f2fe'
      : '#fee2e2';

  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 32 24"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      {/* APP-6 Frame: Rectangle for NATO, Diamond for PACT */}
      {faction === 'NATO' ? (
        <rect
          x="2"
          y="3"
          width="28"
          height="18"
          rx="1"
          fill={fillColor}
          stroke={strokeColor}
          strokeWidth="1.75"
        />
      ) : (
        <polygon
          points="16,1.5 30.5,12 16,22.5 1.5,12"
          fill={fillColor}
          stroke={strokeColor}
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      )}

      {/* Command Star / Echelon Marker */}
      {isCommand && (
        <circle cx="16" cy="5.5" r="1.4" fill="#fbbf24" />
      )}

      {/* Role Symbology */}
      {category === 'TNK' && (
        <rect
          x="9.5"
          y="8"
          width="13"
          height="8"
          rx="4"
          stroke={iconColor}
          strokeWidth="1.5"
        />
      )}

      {category === 'INF' && (
        <g stroke={iconColor} strokeWidth="1.5" strokeLinecap="round">
          <line x1="10" y1="8" x2="22" y2="16" />
          <line x1="22" y1="8" x2="10" y2="16" />
        </g>
      )}

      {category === 'IFV' && (
        <g stroke={iconColor} strokeWidth="1.4" strokeLinecap="round">
          <rect x="9.5" y="8" width="13" height="8" rx="4" />
          <line x1="11.5" y1="9" x2="20.5" y2="15" />
          <line x1="20.5" y1="9" x2="11.5" y2="15" />
        </g>
      )}

      {category === 'REC' && (
        <line
          x1="10"
          y1="16"
          x2="22"
          y2="8"
          stroke={iconColor}
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}

      {category === 'ART' && (
        <circle cx="16" cy="12" r="2.75" fill={iconColor} />
      )}

      {category === 'HEL' && (
        <g fill={iconColor}>
          <polygon points="9.5,9 16,12 9.5,15" />
          <polygon points="22.5,9 16,12 22.5,15" />
        </g>
      )}

      {category === 'LOG' && (
        <g stroke={iconColor} strokeWidth="1.5" strokeLinecap="round">
          <line x1="9" y1="15.5" x2="23" y2="15.5" />
          {isCommand ? (
            <path d="M12 13V8.5L19 10.2L12 12" fill={iconColor} strokeWidth="1" />
          ) : (
            <rect x="12.5" y="8.5" width="7" height="4.5" rx="0.5" />
          )}
        </g>
      )}
    </svg>
  );
};
