import React from 'react';
import { Clock, Flame, Sun, X, Zap } from 'lucide-react';
import { TIME_CONTROL_PRESETS, type TimeControlPreset } from '../engine/clock';

interface TimeControlModalProps {
  open: boolean;
  selectedPreset: TimeControlPreset;
  onSelect: (preset: TimeControlPreset) => void;
  onClose: () => void;
}

const GROUPS: {
  id: 'Bullet' | 'Blitz' | 'Rapid' | 'Classical';
  label: string;
  color: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'Bullet', label: 'Bullet', color: '#E3A02B', icon: Flame },
  { id: 'Blitz', label: 'Blitz', color: '#F7C631', icon: Zap },
  { id: 'Rapid', label: 'Rapid', color: '#81B64C', icon: Clock },
  { id: 'Classical', label: 'Classical / Daily', color: '#F0B429', icon: Sun },
];

export function formatTimeControlPretty(preset: TimeControlPreset): string {
  if (preset.incrementSeconds === 0) return `${Math.round(preset.baseSeconds / 60)} min`;
  return `${Math.round(preset.baseSeconds / 60)} + ${preset.incrementSeconds}`;
}

export const TimeControlModal: React.FC<TimeControlModalProps> = ({
  open,
  selectedPreset,
  onSelect,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-[#262421] border border-[#3D3B38] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-12 px-4 border-b border-[#3D3B38] flex items-center justify-between">
          <span className="text-sm font-bold text-white">Choose Time Control</span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close time controls"
            className="w-9 h-9 rounded-lg hover:bg-white/8 flex items-center justify-center text-[#BABABA] hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto">
          {GROUPS.map((group) => {
            const items = TIME_CONTROL_PRESETS.filter((p) => p.category === group.id);
            const Icon = group.icon;
            return (
              <div key={group.id} className="space-y-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#BABABA]">
                  <span style={{ color: group.color }}>
                    <Icon className="w-4 h-4" />
                  </span>
                  <span>{group.label}</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {items.map((tc) => {
                    const active = tc.id === selectedPreset.id;
                    return (
                      <button
                        key={tc.id}
                        type="button"
                        onClick={() => {
                          onSelect(tc);
                          onClose();
                        }}
                        className={`h-11 rounded-lg text-xs font-bold cursor-pointer transition-colors border ${
                          active
                            ? 'bg-[#81B64C]/22 border-[#81B64C] text-white'
                            : 'bg-[#383531] border-transparent hover:bg-[#44403B] text-[#E8E6E3]'
                        }`}
                      >
                        {formatTimeControlPretty(tc)}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
