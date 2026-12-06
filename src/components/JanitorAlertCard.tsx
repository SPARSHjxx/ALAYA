import React, { useState } from 'react';
import {
  BellRing,
  Send,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertTriangle,
  Smartphone,
  RotateCcw,
} from 'lucide-react';
import { JanitorAlertConfig, JanitorAlertRecord } from '../types';

interface JanitorAlertCardProps {
  cus: number;
  band: 0 | 1 | 2;
  config: JanitorAlertConfig;
  onChangeConfig: (next: JanitorAlertConfig) => void;
  onSendTestAlert: () => void;
  isSending: boolean;
  lastError: string | null;
  history: JanitorAlertRecord[];
  cooldownRemainingSec: number;
  onResetCooldown: () => void;
}

export const JanitorAlertCard: React.FC<JanitorAlertCardProps> = ({
  cus,
  band,
  config,
  onChangeConfig,
  onSendTestAlert,
  isSending,
  lastError,
  history,
  cooldownRemainingSec,
  onResetCooldown,
}) => {
  const [showGuide, setShowGuide] = useState(false);

  const bandStatusLabel =
    band === 2 ? 'RED (Urgent)' : band === 1 ? 'YELLOW (Plan Clean)' : 'GREEN (Clean)';

  const bandBadgeClass =
    band === 2
      ? 'text-[#E0525A] bg-[#E0525A]/15 border-[#E0525A]/45'
      : band === 1
      ? 'text-[#F5B301] bg-[#F5B301]/15 border-[#F5B301]/45'
      : 'text-[#3BB54A] bg-[#3BB54A]/15 border-[#3BB54A]/45';

  const formatCooldown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="alaya-card p-6 space-y-5 border-[#F5B301]/35">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#2F86FF]/20 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#F5B301]/15 border border-[#F5B301]/40 flex items-center justify-center text-[#F5B301] shrink-0">
            <BellRing className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-heading font-black text-lg text-white">
                Janitor Phone Alert (ntfy)
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-[#C6F432]/15 text-[#C6F432] border border-[#C6F432]/40">
                <Smartphone className="w-3 h-3" />
                Free Unlimited Push
              </span>
            </div>
            <p className="text-xs text-[#9AA3B5] mt-0.5 font-mono">
              Automatically alerts janitor&apos;s phone when CUS Score turns Yellow (40+) or Red (70+)
            </p>
          </div>
        </div>

        {/* Trigger Level + Armed Switch */}
        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
          <div className="inline-flex rounded-lg bg-[#060B1C] p-1 border border-[#2F86FF]/30">
            <button
              type="button"
              onClick={() => onChangeConfig({ ...config, triggerMinBand: 1 })}
              className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-semibold transition-colors cursor-pointer ${
                config.triggerMinBand === 1
                  ? 'bg-[#F5B301] text-[#060B1C]'
                  : 'text-[#9AA3B5] hover:text-white'
              }`}
            >
              Yellow + Red (40+)
            </button>
            <button
              type="button"
              onClick={() => onChangeConfig({ ...config, triggerMinBand: 2 })}
              className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-semibold transition-colors cursor-pointer ${
                config.triggerMinBand === 2
                  ? 'bg-[#E0525A] text-white'
                  : 'text-[#9AA3B5] hover:text-white'
              }`}
            >
              Red Only (70+)
            </button>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={config.enabled}
            onClick={() => onChangeConfig({ ...config, enabled: !config.enabled })}
            className={`px-4 py-2 rounded-lg font-heading font-bold text-xs border transition-colors cursor-pointer ${
              config.enabled
                ? 'bg-[#C6F432]/15 text-[#C6F432] border-[#C6F432]/60 hover:bg-[#C6F432]/25'
                : 'bg-[#0A1433] text-[#9AA3B5] border-white/15 hover:text-white'
            }`}
          >
            {config.enabled ? 'Auto-Alert Armed' : 'Alerts Paused'}
          </button>
        </div>
      </div>

      {/* Simple 2-Field Config + Recent Alerts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 p-4 rounded-xl bg-[#0A1433] border border-[#2F86FF]/25 flex flex-col justify-between space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-mono text-[#9AA3B5] mb-1">
                Washroom Name / Floor
              </label>
              <input
                type="text"
                value={config.washroomLabel}
                onChange={(e) =>
                  onChangeConfig({ ...config, washroomLabel: e.target.value })
                }
                placeholder="Ground Floor Washroom"
                className="w-full px-3 py-2 rounded-lg bg-[#060B1C] border border-[#2F86FF]/35 text-xs font-mono text-white outline-none focus:border-[#C6F432]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-mono text-[#9AA3B5] mb-1">
                ntfy Topic Name (Same as Phone App)
              </label>
              <input
                type="text"
                value={config.ntfyTopic}
                onChange={(e) =>
                  onChangeConfig({ ...config, ntfyTopic: e.target.value })
                }
                placeholder="alaya-janitor-alert-01"
                className="w-full px-3 py-2 rounded-lg bg-[#060B1C] border border-[#2F86FF]/35 text-xs font-mono text-white outline-none focus:border-[#C6F432]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
              <span className="text-[#9AA3B5]">Live CUS:</span>
              <span className={`px-2 py-0.5 rounded border font-bold tabular-nums ${bandBadgeClass}`}>
                {Math.round(cus)} · {bandStatusLabel}
              </span>
              {cooldownRemainingSec > 0 && (
                <button
                  type="button"
                  onClick={onResetCooldown}
                  className="inline-flex items-center gap-1 text-[#2F86FF] hover:text-white cursor-pointer"
                  title="Reset 5-minute anti-spam cooldown"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span className="tabular-nums">Lock {formatCooldown(cooldownRemainingSec)}</span>
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={isSending}
              onClick={onSendTestAlert}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5B301] hover:bg-[#e0a400] text-[#060B1C] font-heading font-bold text-xs transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSending ? 'Sending...' : 'Send Test Alert Now'}</span>
            </button>
          </div>
        </div>

        {/* Recent Alert Log */}
        <div className="lg:col-span-5 p-4 rounded-xl bg-[#0A1433] border border-[#2F86FF]/25 flex flex-col justify-between space-y-2">
          <div className="text-xs font-mono text-[#9AA3B5]">Recent Phone Alerts</div>
          {history.length === 0 ? (
            <div className="text-xs text-[#9AA3B5]/80 py-3 font-mono">
              No phone alerts sent yet. Alerts fire automatically when CUS enters Yellow/Red or via Test button.
            </div>
          ) : (
            <div className="space-y-2 max-h-32 overflow-y-auto pr-1">
              {history.slice(0, 4).map((item) => (
                <div
                  key={item.id}
                  className="text-[11px] font-mono border-b border-white/5 pb-1.5 last:border-b-0 last:pb-0"
                >
                  <div className="flex items-center justify-between text-white">
                    <span className="flex items-center gap-1">
                      {item.ok ? (
                        <CheckCircle2 className="w-3 h-3 text-[#3BB54A]" />
                      ) : (
                        <AlertTriangle className="w-3 h-3 text-[#E0525A]" />
                      )}
                      <span>
                        CUS {item.cus} ({item.band === 2 ? 'RED' : item.band === 1 ? 'YELLOW' : 'TEST'})
                      </span>
                    </span>
                    <span className="text-[#9AA3B5] tabular-nums">{item.timestamp}</span>
                  </div>
                  <div className="text-[10px] text-[#9AA3B5] truncate mt-0.5">{item.message}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {lastError && (
        <div className="p-3 rounded-lg bg-[#E0525A]/15 border border-[#E0525A]/40 text-xs font-mono text-[#E0525A] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{lastError}</span>
        </div>
      )}

      {/* Simple ntfy Phone Connect Guide */}
      <div className="pt-2 border-t border-white/10">
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-mono text-[#F5B301] hover:text-white transition-colors cursor-pointer"
        >
          {showGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>How to Connect Phone with ntfy App (3 Simple Steps)</span>
        </button>

        {showGuide && (
          <ol className="mt-3 space-y-1.5 text-xs text-[#9AA3B5] list-decimal list-inside font-sans bg-[#0A1433] p-4 rounded-xl border border-[#2F86FF]/20">
            <li>
              Install the free <strong className="text-white">ntfy</strong> app on the janitor&apos;s Android/iPhone and allow notifications.
            </li>
            <li>
              Tap <strong className="text-white">+</strong> in the ntfy app, subscribe to a unique topic name like{' '}
              <code className="font-mono text-[#C6F432]">{config.ntfyTopic || 'alaya-janitor-alert-01'}</code>, and match that exact topic above.
            </li>
            <li>
              Tap <strong className="text-white">Send Test Alert Now</strong> to ring the phone instantly — works for ₹0 even on GitHub Pages / custom domains.
            </li>
          </ol>
        )}
      </div>
    </div>
  );
};
