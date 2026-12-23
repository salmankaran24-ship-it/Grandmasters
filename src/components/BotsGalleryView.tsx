import React, { useState } from 'react';
import {
  ADAPTIVE_ARCHETYPES,
  BOT_ROSTER,
  type AdaptiveProfile,
  type BotTier,
  type ChessBot,
} from '../data/bots';
import { BotAvatar } from './BotAvatar';
import { RadarChart } from './RadarChart';
import { Play } from 'lucide-react';

interface BotsGalleryViewProps {
  selectedBotId: string;
  adaptiveProfile: AdaptiveProfile;
  onToggleAdaptive: () => void;
  onSelectBotAndPlay: (bot: ChessBot) => void;
}

const TIERS: (BotTier | 'All')[] = ['All', 'Beginner', 'Intermediate', 'Advanced', 'Master', 'Grandmaster'];

export const BotsGalleryView: React.FC<BotsGalleryViewProps> = ({
  selectedBotId,
  adaptiveProfile,
  onToggleAdaptive,
  onSelectBotAndPlay,
}) => {
  const [tierFilter, setTierFilter] = useState<BotTier | 'All'>('All');
  const [activeArchId, setActiveArchId] = useState(ADAPTIVE_ARCHETYPES[1].id);
  const activeArch = ADAPTIVE_ARCHETYPES.find((a) => a.id === activeArchId) ?? ADAPTIVE_ARCHETYPES[0];

  const visibleBots =
    tierFilter === 'All' ? BOT_ROSTER : BOT_ROSTER.filter((b) => b.tier === tierFilter);

  return (
    <div className="space-y-10">
      {/* Header & Adaptive Scaling Control */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-white/8">
        <div>
          <h1 className="font-serif text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            AI Archetypes & Bot Roster
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Challenge personalities calibrated from 450 to 3150 Elo. Adaptive scaling nudges evaluation noise and blunder frequency from your recent win streak and ACPL.
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleAdaptive}
          className={`inline-flex items-center gap-2.5 px-4 py-2 rounded-lg border text-sm font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
            adaptiveProfile.enabled
              ? 'border-emerald-500/60 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
              : 'border-slate-300 dark:border-white/15 text-slate-600 dark:text-slate-300'
          }`}
        >
          <span>Adaptive Scaling: {adaptiveProfile.enabled ? 'On' : 'Off'}</span>
        </button>
      </div>

      {/* 5 Adaptive Archetypes + Radar Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-6 items-stretch">
        <div className="bg-white dark:bg-[#151A20] border border-slate-200 dark:border-white/8 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap gap-1.5">
            {ADAPTIVE_ARCHETYPES.map((arch) => (
              <button
                key={arch.id}
                type="button"
                onClick={() => setActiveArchId(arch.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap shrink-0 ${
                  arch.id === activeArch.id
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-950'
                    : 'bg-slate-100 text-slate-700 dark:bg-[#1E252D] dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#28313C]'
                }`}
              >
                {arch.name.replace('The ', '')}
              </button>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-6 items-center">
            <div className="shrink-0">
              <RadarChart
                metrics={activeArch.metrics}
                color={activeArch.accentHex}
                label={activeArch.name}
              />
            </div>
            <div className="space-y-2.5 flex-1">
              <h2 className="font-serif text-2xl font-semibold text-slate-900 dark:text-slate-50">
                {activeArch.name}
              </h2>
              <p className="text-sm text-slate-700 dark:text-slate-200">{activeArch.tagline}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{activeArch.strengths}</p>
              <div className="grid grid-cols-5 gap-2 pt-3 border-t border-slate-200 dark:border-white/8 text-center tabular-nums">
                {Object.entries(activeArch.metrics).map(([k, v]) => (
                  <div key={k}>
                    <div className="font-mono text-sm font-semibold text-slate-900 dark:text-white">
                      {v}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 capitalize">
                      {k}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Player Adaptive Telemetry Snapshot */}
        <div className="bg-white dark:bg-[#151A20] border border-slate-200 dark:border-white/8 rounded-xl p-6 flex flex-col justify-between space-y-4">
          <div>
            <h3 className="font-serif text-lg font-semibold text-slate-900 dark:text-slate-100">
              Your Adaptive Profile
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Updated automatically after every match and persisted offline.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 tabular-nums">
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F1419] border border-slate-200 dark:border-white/6">
              <div className="text-xs text-slate-500 dark:text-slate-400">Record (W–D–L)</div>
              <div className="font-mono text-lg font-semibold text-slate-900 dark:text-slate-50 mt-1">
                {adaptiveProfile.wins}–{adaptiveProfile.draws}–{adaptiveProfile.losses}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F1419] border border-slate-200 dark:border-white/6">
              <div className="text-xs text-slate-500 dark:text-slate-400">Current streak</div>
              <div className="font-mono text-lg font-semibold text-slate-900 dark:text-slate-50 mt-1">
                {adaptiveProfile.streak >= 0 ? `+${adaptiveProfile.streak}` : adaptiveProfile.streak}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F1419] border border-slate-200 dark:border-white/6">
              <div className="text-xs text-slate-500 dark:text-slate-400">Avg. ACPL</div>
              <div className="font-mono text-lg font-semibold text-slate-900 dark:text-slate-50 mt-1">
                {adaptiveProfile.avgAcpl}
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-[#0F1419] border border-slate-200 dark:border-white/6">
              <div className="text-xs text-slate-500 dark:text-slate-400">Noise offset</div>
              <div className="font-mono text-lg font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
                {adaptiveProfile.noiseAdjustment >= 0 ? '+' : ''}
                {(adaptiveProfile.noiseAdjustment * 100).toFixed(0)}%
              </div>
            </div>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Repertoire focus: {adaptiveProfile.favoriteOpening}
          </p>
        </div>
      </section>

      {/* Full Bot Gallery */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="font-serif text-xl font-semibold text-slate-900 dark:text-slate-100">
            Bot & Grandmaster Gallery
          </h2>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {TIERS.map((tier) => (
              <button
                key={tier}
                type="button"
                onClick={() => setTierFilter(tier)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  tierFilter === tier
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 text-slate-700 dark:bg-[#192027] dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-[#232C36]'
                }`}
              >
                {tier}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {visibleBots.map((bot) => {
            const isSelected = bot.id === selectedBotId;
            return (
              <article
                key={bot.id}
                className={`bg-white dark:bg-[#151A20] border rounded-xl p-5 flex flex-col justify-between gap-4 transition-colors ${
                  isSelected
                    ? 'border-emerald-500/70'
                    : 'border-slate-200 dark:border-white/8 hover:border-slate-300 dark:hover:border-white/20'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <BotAvatar
                    name={bot.name}
                    avatarUrl={bot.avatarUrl}
                    archetype={bot.archetype}
                    initials={bot.initials}
                    size="md"
                  />
                  <div className="min-w-0">
                    <h3 className="font-serif text-lg font-semibold text-slate-900 dark:text-slate-50 leading-tight">
                      {bot.name}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                      {bot.tier} · {bot.elo} Elo · Skill {bot.stockfishSkillLevel}
                    </p>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {bot.bio}
                </p>

                <div className="flex items-center justify-between pt-3 border-t border-slate-200 dark:border-white/8">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate pr-2">
                    {bot.preferredOpenings[0]}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectBotAndPlay(bot)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Play className="w-3 h-3" /> Challenge
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
