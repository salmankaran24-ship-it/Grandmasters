import React, { useState } from 'react';
import { type BoardTheme } from '../ChessBoard';
import { OpeningsView } from './OpeningsView';
import { MiddlegameStrategyView } from './MiddlegameStrategyView';
import { EndgamesView, MasterGamesView, Sm2TrainerView } from './EndgamesGamesTrainerView';
import { BookOpen, Layers, Target, Trophy, Repeat } from 'lucide-react';

interface LearnHubProps {
  boardTheme: BoardTheme;
  pieceSet: 'staunton' | 'modern';
  soundEnabled: boolean;
  hapticsEnabled: boolean;
}

type LearnSection = 'hub' | 'openings' | 'middlegame' | 'endgames' | 'masters' | 'trainer';

const HUB_CARDS: {
  id: Exclude<LearnSection, 'hub'>;
  title: string;
  meta: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  {
    id: 'openings',
    title: 'Opening Encyclopedia',
    meta: 'ECO A00–E99 · 3 Drill Modes',
    desc: 'Branching move trees with positional rationales, Play vs. Avoid comparisons, Blind Recall, and Sparring.',
    icon: BookOpen,
  },
  {
    id: 'middlegame',
    title: 'Middlegame Strategy',
    meta: 'NEW v3 · 3 Interactive Tabs',
    desc: 'Tactical motifs, positional structure heatmaps with eval slider, and Silman-style planning quizzes.',
    icon: Layers,
  },
  {
    id: 'endgames',
    title: 'Endgame Tablebase Studies',
    meta: 'WDL / DTZ · Optimal Replies',
    desc: 'Lucena, Philidor, Vancura, and opposition studies with live tablebase scoring.',
    icon: Target,
  },
  {
    id: 'masters',
    title: 'Annotated Master Games',
    meta: 'Key-Moment Pause Mode',
    desc: 'Classic masterpieces with evaluation swings, pause quizzes, and rejected alternatives.',
    icon: Trophy,
  },
  {
    id: 'trainer',
    title: 'Tactical Trainer (SM-2)',
    meta: 'Spaced-Repetition Queue',
    desc: 'Daily motif-tagged puzzles scheduled using the SM-2 algorithm to lock in pattern recognition.',
    icon: Repeat,
  },
];

export const LearnHub: React.FC<LearnHubProps> = ({
  boardTheme,
  pieceSet,
  soundEnabled,
  hapticsEnabled,
}) => {
  const [section, setSection] = useState<LearnSection>('hub');

  if (section === 'openings') {
    return (
      <OpeningsView
        boardTheme={boardTheme}
        pieceSet={pieceSet}
        soundEnabled={soundEnabled}
        hapticsEnabled={hapticsEnabled}
        onBack={() => setSection('hub')}
      />
    );
  }
  if (section === 'middlegame') {
    return (
      <MiddlegameStrategyView
        boardTheme={boardTheme}
        pieceSet={pieceSet}
        soundEnabled={soundEnabled}
        hapticsEnabled={hapticsEnabled}
        onBack={() => setSection('hub')}
      />
    );
  }
  if (section === 'endgames') {
    return (
      <EndgamesView
        boardTheme={boardTheme}
        pieceSet={pieceSet}
        soundEnabled={soundEnabled}
        hapticsEnabled={hapticsEnabled}
        onBack={() => setSection('hub')}
      />
    );
  }
  if (section === 'masters') {
    return (
      <MasterGamesView
        boardTheme={boardTheme}
        pieceSet={pieceSet}
        soundEnabled={soundEnabled}
        hapticsEnabled={hapticsEnabled}
        onBack={() => setSection('hub')}
      />
    );
  }
  if (section === 'trainer') {
    return (
      <Sm2TrainerView
        boardTheme={boardTheme}
        pieceSet={pieceSet}
        soundEnabled={soundEnabled}
        hapticsEnabled={hapticsEnabled}
        onBack={() => setSection('hub')}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-serif text-3xl font-semibold text-white tracking-tight">
          Learn
        </h1>
        <p className="text-sm text-neutral-400 mt-1">
          Interactive pedagogy from ECO A00–E99 openings to middlegame strategy, endgames, master games, and SM-2 tactics.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {HUB_CARDS.map((card) => {
          const Icon = card.icon;
          const isNew = card.id === 'middlegame';
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setSection(card.id)}
              className={`text-left p-5 rounded-xl bg-[#262421] border transition-colors cursor-pointer space-y-3 ${
                isNew
                  ? 'border-[#81B64C]/55 hover:border-[#81B64C]'
                  : 'border-white/8 hover:border-white/25'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-[#34312C] flex items-center justify-center text-[#81B64C]">
                  <Icon className="w-5 h-5" />
                </div>
                <span className="text-[11px] font-medium text-neutral-400">
                  {card.meta}
                </span>
              </div>
              <div>
                <h2 className="font-serif text-lg font-semibold text-white">
                  {card.title}
                </h2>
                <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                  {card.desc}
                </p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
