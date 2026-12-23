import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Crown,
  Download,
  Play,
  RotateCcw,
  Search,
  Settings2,
  Sliders,
  Trash2,
} from 'lucide-react';
import {
  BOT_CATEGORIES,
  type BotCategory,
  type BotProfile,
  MODE_PRESETS,
} from '../../types/botTypes';
import { useBotModule } from '../../context/BotModuleContext';
import { BotAvatarBadge, BotCard } from './BotCard';

interface BotSelectorProps {
  selectedBot: BotProfile;
  onSelectBot: (bot: BotProfile) => void;
  onPlayNow: (bot: BotProfile) => void;
  onOpenSettings: (bot: BotProfile) => void;
  onResumeSaved: () => void;
  onDiscardSaved: () => void;
}

const SECTION_DESCRIPTIONS: Partial<Record<BotCategory, string>> = {
  Beginner: '250–850 Elo · 15 bots',
  Intermediate: '1000–1400 Elo · 15 bots',
  Advanced: '1500–2100 Elo · 20 bots',
  Master: '2200–2450 Elo · 10 bots',
  Adaptive: 'Matches your live accuracy each game',
  'Top Players & GMs': '2400–2800+ Elo · Modern icons',
  'World Champions': 'Historic & modern titleholders',
  Coaches: 'Interactive tips · adjustable strength',
  Engine: '250–3200 Elo continuous slider',
  'Seasonal/Special': 'Fun & mythic challengers',
};

export const BotSelector: React.FC<BotSelectorProps> = ({
  selectedBot,
  onSelectBot,
  onPlayNow,
  onOpenSettings,
  onResumeSaved,
  onDiscardSaved,
}) => {
  const {
    bots,
    totalCrownsEarned,
    maxPossibleCrowns,
    settings,
    history,
    activeSavedGame,
    coachElo,
    engineElo,
    adaptiveEloDelta,
    setCoachElo,
    setEngineElo,
    resetAllCrowns,
  } = useBotModule();

  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<BotCategory | 'All'>('All');
  const [expanded, setExpanded] = useState<Record<BotCategory, boolean>>({
    Beginner: true,
    Intermediate: true,
    Advanced: true,
    Master: false,
    Adaptive: true,
    'Top Players & GMs': true,
    'World Champions': true,
    Coaches: true,
    Engine: true,
    'Seasonal/Special': true,
  });
  const [confirmReset, setConfirmReset] = useState(false);

  const filteredBots = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bots.filter((b) => {
      if (activeCategory !== 'All' && b.category !== activeCategory) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.category.toLowerCase().includes(q) ||
        b.playingStyle.toLowerCase().includes(q) ||
        b.bio.toLowerCase().includes(q) ||
        b.flag.toLowerCase().includes(q) ||
        String(b.rating).includes(q)
      );
    });
  }, [bots, search, activeCategory]);

  const savedBot = useMemo(
    () => (activeSavedGame ? bots.find((b) => b.id === activeSavedGame.botId) : null),
    [activeSavedGame, bots]
  );

  const toggleSection = (cat: BotCategory) => {
    setExpanded((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  const handleDownloadPgn = (pgn: string, filename: string) => {
    const blob = new Blob([pgn], { type: 'application/x-chess-pgn' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const modeMeta = MODE_PRESETS[settings.mode];

  return (
    <div className="w-full max-w-[1180px] mx-auto px-3 sm:px-5 py-4 space-y-4">
      {/* Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#262421] rounded-2xl p-4 border border-white/6">
        <div>
          <h1 className="text-[22px] sm:text-[26px] font-black tracking-tight text-white">
            Play vs. Bots
          </h1>
          <p className="text-xs sm:text-[13px] text-[#BABABA] mt-0.5">
            {bots.length} personalities, grandmasters, world champions, coaches &amp; Stockfish engine · All bot matches are unrated
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <div className="px-3.5 py-2 rounded-xl bg-[#302E2B] border border-white/8 inline-flex items-center gap-2">
            <Crown className="w-4 h-4 text-[#F7C631] fill-[#F7C631]" />
            <span className="font-mono text-sm font-extrabold text-white tabular-nums">
              {totalCrownsEarned}
            </span>
            <span className="text-xs text-[#9E9B95] font-mono tabular-nums">
              / {maxPossibleCrowns}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!confirmReset) {
                setConfirmReset(true);
                window.setTimeout(() => setConfirmReset(false), 3500);
                return;
              }
              resetAllCrowns();
              setConfirmReset(false);
            }}
            className={`h-9 px-3 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              confirmReset
                ? 'bg-[#CA3431] border-[#FA412D] text-white'
                : 'bg-[#302E2B] border-white/8 text-[#BABABA] hover:text-white hover:bg-[#3B3935]'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{confirmReset ? 'Tap to Confirm Reset' : 'Reset Bot Crowns'}</span>
          </button>
        </div>
      </div>

      {/* Resume Auto-Saved In-Progress Game Banner */}
      {activeSavedGame && savedBot && (
        <div className="rounded-2xl bg-[#2E3C26] border border-[#81B64C]/50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BotAvatarBadge bot={savedBot} size="sm" />
            <div>
              <div className="text-sm font-extrabold text-white">
                Resume match vs. {savedBot.name} ({savedBot.rating})
              </div>
              <div className="text-xs text-[#C8EA9D]">
                {activeSavedGame.uciMoves.length} half-moves played · {MODE_PRESETS[activeSavedGame.settings.mode].label} Mode
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDiscardSaved}
              className="h-9 px-3 rounded-lg bg-black/25 hover:bg-black/40 text-xs font-bold text-[#E8F5DB] inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" /> Discard
            </button>
            <button
              type="button"
              onClick={onResumeSaved}
              className="h-9 px-4 rounded-lg bg-[#81B64C] hover:bg-[#95BB4A] border-b-2 border-[#45753C] text-xs font-extrabold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-white" /> Resume
            </button>
          </div>
        </div>
      )}

      {/* Main Split-Screen Selector Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-[1fr_330px] gap-4 items-start">
        {/* Left: Search, Filter Chips & Collapsible Bot Sections */}
        <div className="space-y-3 min-w-0 order-2 lg:order-1">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-[#9E9B95] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search bots by name, rating, style, or GM..."
              className="w-full h-11 pl-10 pr-4 rounded-xl bg-[#21201D] border border-white/10 text-sm text-white placeholder-[#7F7C77] outline-none focus:border-[#81B64C]"
            />
          </div>

          {/* Filter Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
            {(['All', ...BOT_CATEGORIES] as const).map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`h-8 px-3 rounded-full text-[11.5px] font-bold whitespace-nowrap shrink-0 cursor-pointer border transition-colors ${
                    active
                      ? 'bg-[#81B64C] border-[#81B64C] text-white'
                      : 'bg-[#262421] border-white/8 text-[#BABABA] hover:text-white hover:bg-[#35332F]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          {/* Collapsible Category Sections */}
          <div className="space-y-3">
            {BOT_CATEGORIES.map((category) => {
              const items = filteredBots.filter((b) => b.category === category);
              if (items.length === 0) return null;
              const sectionCrowns = items.reduce((sum, b) => sum + b.crownsEarned, 0);
              const sectionMax = items.length * 3;
              const isOpen = activeCategory !== 'All' || search.trim().length > 0 || expanded[category];

              return (
                <section
                  key={category}
                  className="rounded-2xl bg-[#262421] border border-white/6 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleSection(category)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-2 hover:bg-white/[0.03] cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-[#BABABA] shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-[#BABABA] shrink-0" />
                      )}
                      <h2 className="text-[14px] font-extrabold text-white truncate">
                        {category}
                      </h2>
                      <span className="text-[11px] text-[#9E9B95] hidden sm:inline truncate">
                        {SECTION_DESCRIPTIONS[category]}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0 font-mono text-[11px] font-bold text-[#F7C631] tabular-nums">
                      <Crown className="w-3.5 h-3.5 fill-[#F7C631]" />
                      <span>
                        {sectionCrowns}/{sectionMax}
                      </span>
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-3 pb-3 pt-1 space-y-3">
                      {category === 'Coaches' && (
                        <div className="rounded-xl bg-[#21201D] border border-white/6 p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-bold text-[#BABABA]">
                              <Sliders className="w-3.5 h-3.5 text-[#FFA459]" />
                              Coach Strength (any Elo ≥ 0)
                            </span>
                            <label className="inline-flex items-center gap-1 font-mono font-extrabold text-[#FFA459] tabular-nums">
                              <input
                                type="number"
                                min={0}
                                step={1}
                                value={coachElo}
                                onChange={(e) => {
                                  const v = Math.max(0, Math.round(Number(e.target.value) || 0));
                                  setCoachElo(v);
                                }}
                                aria-label="Coach Elo"
                                className="w-20 h-7 px-2 rounded-md bg-[#302E2B] border border-white/10 text-right text-[#FFA459] font-mono text-xs focus:outline-none focus:border-[#FFA459]"
                              />
                              <span>Elo</span>
                            </label>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={3500}
                            step={1}
                            value={Math.min(3500, coachElo)}
                            onChange={(e) => setCoachElo(Number(e.target.value))}
                            className="w-full accent-[#FFA459] cursor-pointer"
                          />
                        </div>
                      )}

                      {category === 'Engine' && (
                        <div className="rounded-xl bg-[#21201D] border border-white/6 p-3 space-y-2">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="inline-flex items-center gap-1.5 font-bold text-[#BABABA]">
                              <Sliders className="w-3.5 h-3.5 text-[#81B64C]" />
                              Stockfish Engine Elo (any Elo ≥ 0)
                            </span>
                            <label className="inline-flex items-center gap-1 font-mono font-extrabold text-[#81B64C] tabular-nums">
                              <input
                                type="number"
                                min={0}
                                step={1}
                                value={engineElo}
                                onChange={(e) => {
                                  const v = Math.max(0, Math.round(Number(e.target.value) || 0));
                                  setEngineElo(v);
                                }}
                                aria-label="Engine Elo"
                                className="w-20 h-7 px-2 rounded-md bg-[#302E2B] border border-white/10 text-right text-[#81B64C] font-mono text-xs focus:outline-none focus:border-[#81B64C]"
                              />
                              <span>Elo</span>
                            </label>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={3500}
                            step={1}
                            value={Math.min(3500, engineElo)}
                            onChange={(e) => setEngineElo(Number(e.target.value))}
                            className="w-full accent-[#81B64C] cursor-pointer"
                          />
                        </div>
                      )}

                      {category === 'Adaptive' && adaptiveEloDelta !== 0 && (
                        <div className="text-[11px] text-[#C8EA9D] px-1">
                          Adaptive offset from your recent bot accuracy:{' '}
                          <span className="font-mono font-bold">
                            {adaptiveEloDelta > 0 ? `+${adaptiveEloDelta}` : adaptiveEloDelta} Elo
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                        {items.map((bot) => (
                          <BotCard
                            key={bot.id}
                            bot={bot}
                            selected={selectedBot.id === bot.id}
                            onSelect={onSelectBot}
                            onQuickPlay={onPlayNow}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </section>
              );
            })}

            {filteredBots.length === 0 && (
              <div className="rounded-2xl bg-[#262421] border border-white/6 p-8 text-center text-sm text-[#9E9B95]">
                No bots matched &ldquo;{search}&rdquo;. Try searching by name, rating, or style.
              </div>
            )}
          </div>

          {/* Recent Unrated Bot Game History with PGN Export */}
          {history.length > 0 && (
            <section className="rounded-2xl bg-[#262421] border border-white/6 overflow-hidden">
              <div className="px-4 py-3 border-b border-white/6 flex items-center justify-between">
                <h2 className="text-sm font-extrabold text-white">Recent Bot Matches</h2>
                <span className="text-[11px] text-[#9E9B95]">Unrated · Exportable PGN</span>
              </div>
              <div className="divide-y divide-white/6">
                {history.slice(0, 6).map((rec) => (
                  <div
                    key={rec.id}
                    className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-white truncate">
                        {rec.botName}{' '}
                        <span className="font-mono text-[#BABABA] font-normal">
                          ({rec.botRating})
                        </span>
                      </div>
                      <div className="text-[11px] text-[#9E9B95] truncate">
                        {rec.timeControlLabel} · {rec.accuracy.toFixed(0)}% accuracy · {rec.reason}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-[4px] font-bold uppercase text-[10px] ${
                          rec.result === 'win'
                            ? 'bg-[#81B64C]/20 text-[#C8EA9D]'
                            : rec.result === 'loss'
                              ? 'bg-[#CA3431]/20 text-[#FFB5B3]'
                              : 'bg-white/10 text-[#BABABA]'
                        }`}
                      >
                        {rec.result}
                      </span>
                      {rec.crownsEarned > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[#F7C631] font-mono text-[11px] font-bold">
                          <Crown className="w-3 h-3 fill-[#F7C631]" />
                          {rec.crownsEarned}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          handleDownloadPgn(
                            rec.pgn,
                            `bot-${rec.botId}-${rec.id}.pgn`
                          )
                        }
                        title="Download PGN"
                        className="w-8 h-8 rounded-lg bg-[#35332F] hover:bg-[#45423E] flex items-center justify-center text-[#BABABA] hover:text-white cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Right: Sticky Selected Bot Hero Card */}
        <aside className="order-1 lg:order-2 lg:sticky lg:top-[74px] rounded-2xl bg-[#262421] border border-white/8 p-5 space-y-4 shadow-xl">
          <div className="flex flex-col items-center text-center space-y-2.5">
            <BotAvatarBadge bot={selectedBot} size="xl" showCrowns />
            <div>
              <div className="flex items-center justify-center gap-1.5">
                {selectedBot.title !== 'none' && (
                  <span className="px-1.5 py-0.5 rounded-[4px] bg-[#CA3431] text-white text-[10px] font-extrabold">
                    {selectedBot.title === 'World Champion' ? 'WC' : selectedBot.title}
                  </span>
                )}
                <h2 className="text-xl font-black text-white">{selectedBot.name}</h2>
              </div>
              <div className="text-xs font-mono font-bold text-[#BABABA] mt-0.5 tabular-nums">
                {selectedBot.rating} Elo · {selectedBot.flag} · {selectedBot.category}
              </div>
            </div>

            <blockquote className="rounded-xl bg-[#21201D] border border-white/6 px-3.5 py-2.5 text-[12px] italic text-[#E0DED9] w-full">
              &ldquo;{selectedBot.quote}&rdquo;
            </blockquote>

            <p className="text-[12px] leading-relaxed text-[#BABABA]">
              {selectedBot.bio}
            </p>
          </div>

          {/* Continuous Calibration Engine Specs Grid */}
          <div className="bg-[#21201D] rounded-xl p-3 border border-white/6 space-y-2.5">
            <div className="grid grid-cols-3 gap-2 text-center">
              <div>
                <div className="text-[10px] text-[#9E9B95] uppercase font-bold">Style</div>
                <div className="text-[11px] font-bold text-white capitalize truncate">
                  {selectedBot.playingStyle.replace('-', ' ')}
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#9E9B95] uppercase font-bold">Depth</div>
                <div className="text-[11px] font-mono font-bold text-white tabular-nums">
                  {selectedBot.engineConfig.searchDepth}{' '}
                  <span className="text-[10px] text-[#9E9B95]">
                    ({selectedBot.engineConfig.depthExact.toFixed(2)})
                  </span>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-[#9E9B95] uppercase font-bold">Horizon</div>
                <div className="text-[11px] font-mono font-bold text-white tabular-nums">
                  {selectedBot.engineConfig.tacticalHorizonPlies} ply
                </div>
              </div>
            </div>
            <div className="grid grid-cols-4 gap-1.5 pt-2 border-t border-white/6 text-center">
              <div>
                <div className="text-[9px] text-[#9E9B95] uppercase font-bold">Temp T</div>
                <div className="text-[10px] font-mono font-bold text-[#DFDDD9] tabular-nums">
                  {selectedBot.engineConfig.softmaxTemperatureCp.toFixed(1)}cp
                </div>
              </div>
              <div>
                <div className="text-[9px] text-[#9E9B95] uppercase font-bold">Pool K</div>
                <div className="text-[10px] font-mono font-bold text-[#DFDDD9] tabular-nums">
                  {selectedBot.engineConfig.candidatePoolSize}
                </div>
              </div>
              <div>
                <div className="text-[9px] text-[#9E9B95] uppercase font-bold">Blunder</div>
                <div className="text-[10px] font-mono font-bold text-[#FFA459] tabular-nums">
                  {(selectedBot.engineConfig.blunderRate * 100).toFixed(2)}%
                </div>
              </div>
              <div>
                <div className="text-[9px] text-[#9E9B95] uppercase font-bold">Pacing</div>
                <div className="text-[10px] font-mono font-bold text-[#81B64C] tabular-nums">
                  {selectedBot.engineConfig.thinkPacing.toFixed(2)}×
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between text-[10px] pt-1.5 border-t border-white/6 px-0.5 text-[#9E9B95]">
              <span>
                Inaccuracy:{' '}
                <span className="font-mono font-bold text-[#F7C631] tabular-nums">
                  {(selectedBot.engineConfig.inaccuracyRate * 100).toFixed(2)}%
                </span>
              </span>
              <span>
                Skill Lvl:{' '}
                <span className="font-mono font-bold text-white tabular-nums">
                  {selectedBot.engineConfig.skillLevel}
                </span>
              </span>
            </div>
          </div>

          {selectedBot.engineConfig.openingBookBias.length > 0 && (
            <div className="flex items-center justify-between text-[11px] px-1">
              <span className="text-[#9E9B95] font-semibold">Favorite ECO:</span>
              <span className="font-mono font-bold text-[#DFDDD9]">
                {selectedBot.engineConfig.openingBookBias.slice(0, 3).join(', ')}
              </span>
            </div>
          )}

          {/* Selected Mode Summary + Customize Button */}
          <button
            type="button"
            onClick={() => onOpenSettings(selectedBot)}
            className="w-full h-11 px-3.5 rounded-xl bg-[#3B3935] hover:bg-[#494641] border border-white/8 flex items-center justify-between text-xs font-bold text-white cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <Settings2 className="w-4 h-4 text-[#81B64C]" />
              <span>{modeMeta.label} Mode · Setup</span>
            </span>
            <span className="inline-flex items-center gap-0.5">
              {[1, 2, 3].map((i) => (
                <Crown
                  key={i}
                  className={`w-3 h-3 ${
                    modeMeta.maxCrowns >= i
                      ? 'text-[#F7C631] fill-[#F7C631]'
                      : 'text-white/15'
                  }`}
                />
              ))}
            </span>
          </button>

          {/* Primary Play Button */}
          <button
            type="button"
            onClick={() => onPlayNow(selectedBot)}
            className="w-full h-[52px] rounded-xl bg-[#81B64C] hover:bg-[#95BB4A] active:translate-y-[1px] border-b-[4px] border-[#45753C] text-white font-extrabold text-[17px] tracking-tight cursor-pointer transition-colors flex items-center justify-center gap-2 shadow-lg"
          >
            <Play className="w-5 h-5 fill-white" />
            <span>Play</span>
          </button>
        </aside>
      </div>
    </div>
  );
};
