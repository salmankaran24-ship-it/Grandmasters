import React from 'react';
import {
  Award,
  Clock,
  Crown,
  Flame,
  GraduationCap,
  Puzzle,
  Shield,
  Sparkles,
  Sun,
  Swords,
  Zap,
} from 'lucide-react';

interface AwardEmblemProps {
  emblem: string;
  earned: boolean;
  flagEmoji?: string;
  size?: 'sm' | 'md' | 'lg';
}

export const AwardEmblem: React.FC<AwardEmblemProps> = ({
  emblem,
  earned,
  flagEmoji,
  size = 'md',
}) => {
  const dim =
    size === 'sm' ? 'w-12 h-12' : size === 'lg' ? 'w-20 h-20' : 'w-14 h-14';
  const iconDim = size === 'sm' ? 'w-6 h-6' : size === 'lg' ? 'w-10 h-10' : 'w-7 h-7';

  // Passport postage stamp flag badge matching video 0:34–1:09
  if (emblem === 'passport') {
    return (
      <div
        className={`${dim} rounded-md flex items-center justify-center relative shrink-0 transition-all ${
          earned
            ? 'bg-[#ECEAE4] shadow-md ring-2 ring-white/80'
            : 'bg-[#3C3935] opacity-40 grayscale'
        }`}
        style={
          earned
            ? {
                border: '2px dashed rgba(38,36,33,0.22)',
                transform: 'rotate(-2deg)',
              }
            : { border: '2px dashed rgba(255,255,255,0.12)' }
        }
      >
        <span className={size === 'lg' ? 'text-4xl leading-none' : 'text-2xl leading-none'}>
          {flagEmoji || '🏳️'}
        </span>
      </div>
    );
  }

  const paletteMap: Record<string, { bg: string; accent: string; label?: string }> = {
    'first-win': { bg: '#4E8232', accent: '#A8DC6B' },
    'first-draw': { bg: '#6F6A62', accent: '#ECEAE4' },
    'first-loss': { bg: '#B53835', accent: '#FFFFFF' },
    'back-rank': { bg: '#3E5F8A', accent: '#8FC8FF' },
    promotion: { bg: '#D46A28', accent: '#58C4DD' },
    'rating-rapid': { bg: '#588F3C', accent: '#FFFFFF', label: '1000' },
    'rating-daily': { bg: '#D49A21', accent: '#FFFFFF', label: '900' },
    'rating-blitz': { bg: '#C68A1E', accent: '#FFF1A6', label: '600' },
    'rating-bullet': { bg: '#A94F2A', accent: '#FFD08A', label: '200' },
    'games-blitz': { bg: '#E39A1A', accent: '#FFF5B8', label: '500' },
    'games-bullet': { bg: '#8C3F27', accent: '#F7C631', label: '50' },
    'games-rapid': { bg: '#4E8232', accent: '#DFF5B0', label: '500' },
    'games-daily': { bg: '#2C7A7B', accent: '#E0F7FA', label: '25' },
    'knight-mate': { bg: '#5D4B8A', accent: '#E2D9F3' },
    'queen-mate': { bg: '#7E3B6B', accent: '#F7D0EA' },
    'rook-mate': { bg: '#45753C', accent: '#D8F0C4' },
    'bishop-mate': { bg: '#2D6B82', accent: '#CBEBF7' },
    'pawn-mate': { bg: '#6D6559', accent: '#F2EDE4' },
    'puzzle-silver': { bg: '#26787B', accent: '#E3ECEE' },
    'puzzle-100': { bg: '#78A83C', accent: '#FFFFFF', label: '100' },
    'puzzle-battle': { bg: '#664B41', accent: '#FFA459', label: '10' },
    'puzzle-rush': { bg: '#B54728', accent: '#F7C631', label: '10' },
    'learn-fund': { bg: '#D49B26', accent: '#FFF4C2' },
    'learn-coach': { bg: '#45753C', accent: '#D8F0C4' },
    'learn-endgame': { bg: '#52657A', accent: '#DDE7F2' },
    'learn-opening': { bg: '#7A5942', accent: '#F5DFCB' },
    'learn-strategy': { bg: '#594E78', accent: '#E2DBF5' },
    'learn-tactics': { bg: '#874141', accent: '#F9D6D6' },
    'streak-1': { bg: '#C96D24', accent: '#FFF2A6' },
    'streak-7': { bg: '#D95B26', accent: '#FFF2A6' },
    'streak-30': { bg: '#B52E32', accent: '#FFE27A' },
  };

  const p = paletteMap[emblem] ?? { bg: '#4E8232', accent: '#FFFFFF' };

  const renderGlyph = () => {
    if (p.label) {
      return (
        <span
          className={`font-black tabular-nums leading-none ${
            size === 'lg' ? 'text-xl' : size === 'sm' ? 'text-[12px]' : 'text-[14px]'
          }`}
          style={{ color: earned ? p.accent : '#8E8B86' }}
        >
          {p.label}
        </span>
      );
    }
    if (emblem.startsWith('streak')) return <Flame className={iconDim} />;
    if (emblem.startsWith('puzzle')) return <Puzzle className={iconDim} />;
    if (emblem.startsWith('learn')) return <GraduationCap className={iconDim} />;
    if (emblem === 'first-win') return <Crown className={iconDim} />;
    if (emblem === 'first-loss') return <Shield className={iconDim} />;
    if (emblem === 'promotion' || emblem === 'back-rank') return <Sparkles className={iconDim} />;
    if (emblem.includes('blitz')) return <Zap className={iconDim} />;
    if (emblem.includes('daily')) return <Sun className={iconDim} />;
    if (emblem.includes('rapid')) return <Clock className={iconDim} />;
    if (emblem.includes('mate')) return <Swords className={iconDim} />;
    return <Award className={iconDim} />;
  };

  return (
    <div
      className={`${dim} rounded-2xl flex items-center justify-center shrink-0 relative transition-all ${
        earned ? 'shadow-md' : 'opacity-45 grayscale'
      }`}
      style={{
        background: earned
          ? `linear-gradient(145deg, ${p.bg}, rgba(0,0,0,0.35))`
          : '#383531',
        border: earned
          ? '1.5px solid rgba(255,255,255,0.22)'
          : '1.5px solid rgba(255,255,255,0.06)',
        color: earned ? p.accent : '#8E8B86',
      }}
    >
      {renderGlyph()}
      {earned && (
        <span
          className="absolute -bottom-1 -right-1 w-4 h-4 rounded-full bg-[#81B64C] border-2 border-[#262421] flex items-center justify-center"
          aria-hidden="true"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-white" />
        </span>
      )}
    </div>
  );
};
