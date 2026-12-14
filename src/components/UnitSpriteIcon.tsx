import React from 'react';
import { PetDef, UnitDef } from '../types/game';

export const UnitSpriteIcon: React.FC<{ unit: UnitDef; size?: number }> = ({
  unit,
  size = 32,
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
      className="shrink-0"
    >
      <circle
        cx="20"
        cy="20"
        r="17"
        fill="#F8FAFC"
        stroke={unit.color}
        strokeWidth="2.4"
      />
      {unit.category === 'farm' && (
        <>
          <circle cx="20" cy="20" r="8" fill={unit.color} />
          <circle cx="20" cy="10" r="3.4" fill="#FDE047" />
          <circle cx="29" cy="15" r="3.4" fill="#FDE047" />
          <circle cx="29" cy="25" r="3.4" fill="#FDE047" />
          <circle cx="20" cy="30" r="3.4" fill="#FDE047" />
          <circle cx="11" cy="25" r="3.4" fill="#FDE047" />
          <circle cx="11" cy="15" r="3.4" fill="#FDE047" />
        </>
      )}
      {unit.category === 'plant' && (
        <>
          <circle cx="18" cy="21" r="8" fill={unit.color} />
          <rect x="20" y="17" width="12" height="7" rx="3.5" fill={unit.color} opacity="0.82" />
          <path d="M12 29Q20 24 28 29" stroke="#10B981" strokeWidth="2.6" fill="none" />
        </>
      )}
      {unit.category === 'summoner' && (
        <>
          <polygon
            points="20,9 31,29 9,29"
            fill={unit.color}
            stroke="#0F172A"
            strokeOpacity="0.2"
            strokeWidth="1.2"
          />
          <circle cx="20" cy="22" r="4" fill="#FFFFFF" opacity="0.9" />
        </>
      )}
    </svg>
  );
};

export const PetSpriteIcon: React.FC<{ pet: PetDef; size?: number }> = ({
  pet,
  size = 40,
}) => {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true" className="shrink-0">
      <circle cx="24" cy="24" r="21" fill="#F1F5F9" stroke={pet.color} strokeWidth="2.4" />
      <ellipse cx="24" cy="27" rx="12" ry="10" fill={pet.color} />
      <ellipse cx="20" cy="22" rx="4" ry="2.5" fill={pet.accentColor} opacity="0.85" />
      <circle cx="20" cy="25" r="2" fill="#0F172A" />
      <circle cx="28" cy="25" r="2" fill="#0F172A" />
      <circle cx="20.5" cy="24.5" r="0.8" fill="#FFFFFF" />
      <circle cx="28.5" cy="24.5" r="0.8" fill="#FFFFFF" />
    </svg>
  );
};
