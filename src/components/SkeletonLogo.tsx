import React from 'react';

interface SkeletonLogoProps {
  size?: number;
  className?: string;
  variant?: 'badge' | 'light' | 'print';
}

/**
 * Emblème anatomique du Squelette Humain Complet (KinéExpert Pro).
 */
export const SkeletonLogo: React.FC<SkeletonLogoProps> = ({
  size = 40,
  className = '',
  variant = 'badge',
}) => {
  const isLight = variant === 'light';
  const isPrint = variant === 'print';

  const bgTop = isPrint ? '#0F2942' : '#0B1F33';
  const bgBottom = isPrint ? '#164E63' : '#0F3D4E';
  const bonePrimary = isLight ? '#0F2942' : '#F8FAFC';
  const boneSecondary = isLight ? '#0D9488' : '#5EEAD4';
  const spineAccent = isLight ? '#0D9488' : '#2DD4BF';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Logo KinéExpert Pro — Squelette humain complet"
    >
      <defs>
        <linearGradient id={`kxBg-${variant}`} x1="16" y1="8" x2="112" y2="120" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor={bgTop} />
          <stop offset="100%" stopColor={bgBottom} />
        </linearGradient>
        <linearGradient id={`kxRing-${variant}`} x1="0" y1="0" x2="128" y2="128" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2DD4BF" stopOpacity="0.65" />
          <stop offset="100%" stopColor="#0EA5E9" stopOpacity="0.25" />
        </linearGradient>
      </defs>

      {!isLight && (
        <>
          <rect width="128" height="128" rx="28" fill={`url(#kxBg-${variant})`} />
          <rect
            x="4"
            y="4"
            width="120"
            height="120"
            rx="24"
            stroke={`url(#kxRing-${variant})`}
            strokeWidth="2"
          />
          <circle cx="64" cy="56" r="40" fill="#14B8A6" fillOpacity="0.08" />
        </>
      )}

      {/* Squelette humain complet — vue antérieure anatomique */}
      <g strokeLinecap="round" strokeLinejoin="round">
        {/* Crâne */}
        <path
          d="M64 13C56.8 13 52 18.2 52 24.4C52 28.4 54 31.4 56.3 33.2L57.2 37.5C57.5 39 58.8 40 60.4 40H67.6C69.2 40 70.5 39 70.8 37.5L71.7 33.2C74 31.4 76 28.4 76 24.4C76 18.2 71.2 13 64 13Z"
          fill={bonePrimary}
          fillOpacity={isLight ? 0.12 : 0.92}
          stroke={bonePrimary}
          strokeWidth="2"
        />
        {/* Orbites & cavité nasale */}
        <circle cx="59.4" cy="25.2" r="2.6" fill={isLight ? bonePrimary : '#0B1F33'} />
        <circle cx="68.6" cy="25.2" r="2.6" fill={isLight ? bonePrimary : '#0B1F33'} />
        <path
          d="M64 28.2L62.5 31.4H65.5L64 28.2Z"
          fill={isLight ? bonePrimary : '#0B1F33'}
        />
        <line x1="59.5" y1="35.6" x2="68.5" y2="35.6" stroke={isLight ? bonePrimary : '#0B1F33'} strokeWidth="1.5" />

        {/* Colonne vertébrale (cervicale, thoracique, lombaire) */}
        <line x1="64" y1="40.5" x2="64" y2="69" stroke={spineAccent} strokeWidth="3.6" />
        {[43, 47, 51, 55, 59, 63, 67].map((y) => (
          <line key={y} x1="60.8" y1={y} x2="67.2" y2={y} stroke={bonePrimary} strokeWidth="1.9" />
        ))}

        {/* Clavicules & Articulations scapulaires */}
        <path
          d="M64 43.2C57 42.5 50 42.5 44.5 44.6M64 43.2C71 42.5 78 42.5 83.5 44.6"
          stroke={bonePrimary}
          strokeWidth="2.8"
        />
        <circle cx="43" cy="45.8" r="2.4" fill={boneSecondary} />
        <circle cx="85" cy="45.8" r="2.4" fill={boneSecondary} />

        {/* Cage thoracique (côtes + sternum) */}
        <line x1="64" y1="43.5" x2="64" y2="57.5" stroke={bonePrimary} strokeWidth="3.1" />
        <path d="M62 46.8C55 46.2 50 48.2 51.5 50.8C53.2 53 58 52.6 62 51.8" stroke={bonePrimary} strokeWidth="1.9" />
        <path d="M66 46.8C73 46.2 78 48.2 76.5 50.8C74.8 53 70 52.6 66 51.8" stroke={bonePrimary} strokeWidth="1.9" />
        <path d="M62 52.5C54 52 49.5 54.4 51.8 57C54 59 58.6 58.2 62 57.4" stroke={bonePrimary} strokeWidth="1.8" />
        <path d="M66 52.5C74 52 78.5 54.4 76.2 57C74 59 69.4 58.2 66 57.4" stroke={bonePrimary} strokeWidth="1.8" />
        <path d="M61.5 58.2C55.5 58.2 52.5 60 54.2 62" stroke={bonePrimary} strokeWidth="1.6" />
        <path d="M66.5 58.2C72.5 58.2 75.5 60 73.8 62" stroke={bonePrimary} strokeWidth="1.6" />

        {/* Bassin (ailes iliaques & sacrum) */}
        <path
          d="M52.5 67.5C49 69 48.5 74.5 52.5 77.6C55.8 80.2 60 79 62.2 75.5L64 78.5L65.8 75.5C68 79 72.2 80.2 75.5 77.6C79.5 74.5 79 69 75.5 67.5C71.5 65.8 67.5 68.5 64 70.5C60.5 68.5 56.5 65.8 52.5 67.5Z"
          fill={bonePrimary}
          fillOpacity={isLight ? 0.14 : 0.88}
          stroke={bonePrimary}
          strokeWidth="1.8"
        />
        <circle cx="55.5" cy="73.2" r="2" fill={isLight ? bonePrimary : '#0B1F33'} />
        <circle cx="72.5" cy="73.2" r="2" fill={isLight ? bonePrimary : '#0B1F33'} />

        {/* Bras gauche (humérus, coude, radius/ulna, main) */}
        <line x1="42.4" y1="47.5" x2="38.2" y2="63.5" stroke={bonePrimary} strokeWidth="3.2" />
        <circle cx="37.6" cy="64.8" r="2" fill={boneSecondary} />
        <line x1="36.6" y1="66.8" x2="32.8" y2="80.5" stroke={bonePrimary} strokeWidth="2.1" />
        <line x1="38.6" y1="67" x2="35.3" y2="80.8" stroke={bonePrimary} strokeWidth="1.8" />
        <path d="M32 82.2L29.5 87M33.8 82.5L32.8 88.2M35.4 82.4L36.2 87.2" stroke={boneSecondary} strokeWidth="1.6" />

        {/* Bras droit (humérus, coude, radius/ulna, main) */}
        <line x1="85.6" y1="47.5" x2="89.8" y2="63.5" stroke={bonePrimary} strokeWidth="3.2" />
        <circle cx="90.4" cy="64.8" r="2" fill={boneSecondary} />
        <line x1="91.4" y1="66.8" x2="95.2" y2="80.5" stroke={bonePrimary} strokeWidth="2.1" />
        <line x1="89.4" y1="67" x2="92.7" y2="80.8" stroke={bonePrimary} strokeWidth="1.8" />
        <path d="M96 82.2L98.5 87M94.2 82.5L95.2 88.2M92.6 82.4L91.8 87.2" stroke={boneSecondary} strokeWidth="1.6" />

        {/* Jambe gauche (fémur, patella, tibia/fibula, pied) */}
        <line x1="54.2" y1="78.8" x2="55.6" y2="96.5" stroke={bonePrimary} strokeWidth="3.8" />
        <circle cx="55.6" cy="98.2" r="2.4" fill={boneSecondary} />
        <line x1="54.6" y1="100.8" x2="53.8" y2="114.2" stroke={bonePrimary} strokeWidth="2.6" />
        <line x1="57" y1="101" x2="56.2" y2="114.2" stroke={bonePrimary} strokeWidth="1.6" />
        <path d="M54.2 115.6L47.5 117.2" stroke={bonePrimary} strokeWidth="3" />

        {/* Jambe droite (fémur, patella, tibia/fibula, pied) */}
        <line x1="73.8" y1="78.8" x2="72.4" y2="96.5" stroke={bonePrimary} strokeWidth="3.8" />
        <circle cx="72.4" cy="98.2" r="2.4" fill={boneSecondary} />
        <line x1="73.4" y1="100.8" x2="74.2" y2="114.2" stroke={bonePrimary} strokeWidth="2.6" />
        <line x1="71" y1="101" x2="71.8" y2="114.2" stroke={bonePrimary} strokeWidth="1.6" />
        <path d="M73.8 115.6L80.5 117.2" stroke={bonePrimary} strokeWidth="3" />
      </g>
    </svg>
  );
};
