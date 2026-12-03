import React, { useState, useRef, useEffect } from 'react';
import {
  MessageCircle,
  X,
  Send,
  Sparkles,
  Bot,
  Loader2,
  Trash2,
  ImagePlus,
  RotateCcw,
  RefreshCw,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import mascotAvatar from '../assets/images/alaya_mascot_bot_1796193859448.jpg';
import { Alaya3DMascot } from './Alaya3DMascot';
import {
  AlayaTelemetry,
  ConnectionStatus,
  TelemetryHistoryPoint,
  ActiveReportItem,
  EventLogEntry,
  VacuumIntegrationState,
} from '../types';
import { buildPreviousDataSnapshot } from '../services/historyStore';
import { useLanguage } from '../i18n/LanguageContext';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  time: string;
  retryQuery?: string;
}

interface AlayaChatbotProps {
  telemetry: AlayaTelemetry;
  history: TelemetryHistoryPoint[];
  connectionStatus: ConnectionStatus;
  activeReports: ActiveReportItem[];
  eventLogs: EventLogEntry[];
  vacuumState: VacuumIntegrationState;
}

const MASCOT_STORAGE_KEY = 'alaya_mascot_enabled';
const CUSTOM_MASCOT_PHOTO_KEY = 'alaya_custom_mascot_photo_v1';

function formatReadableChatError(rawMsg: string, httpStatus?: number): string {
  const cleaned = String(rawMsg || '').trim();
  if (httpStatus === 403 || /GEMINI_API_KEY|API_KEY_INVALID|PERMISSION_DENIED/i.test(cleaned)) {
    return `${cleaned || 'Gemini API key issue.'} Please verify GEMINI_API_KEY in Settings > Secrets.`;
  }
  if (httpStatus === 503 || /503|UNAVAILABLE|high demand|temporarily busy/i.test(cleaned)) {
    return 'AI server par abhi high demand hai (503). Automatic retry ke baad bhi server busy tha — neeche Retry button dabayein ya 5–10 second mein dobara try karein.';
  }
  if (httpStatus === 429 || /429|RESOURCE_EXHAUSTED|rate limit/i.test(cleaned)) {
    return 'Temporary rate limit reached (429). Thodi der ruk kar Retry karein.';
  }
  return cleaned || 'Request complete nahi ho saki. Please try again.';
}

async function resizeImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected image file'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image format'));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas unavailable'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        resolve(canvas.toDataURL('image/jpeg', 0.86));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export const AlayaChatbot: React.FC<AlayaChatbotProps> = ({
  telemetry,
  history,
  connectionStatus,
  activeReports,
  eventLogs,
  vacuumState,
}) => {
  const { currentLanguage, t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [mascotEnabled, setMascotEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(MASCOT_STORAGE_KEY) !== 'false';
    } catch {
      return true;
    }
  });
  const [customMascotSrc, setCustomMascotSrc] = useState<string | null>(() => {
    try {
      return localStorage.getItem(CUSTOM_MASCOT_PHOTO_KEY);
    } catch {
      return null;
    }
  });
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [show3DStage, setShow3DStage] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'model',
      text: t('botWelcome'),
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeMascotSrc = customMascotSrc || mascotAvatar;
  const using3DMascot = mascotEnabled && !customMascotSrc;

  useEffect(() => {
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome') {
        return [{ ...prev[0], text: t('botWelcome') }];
      }
      return prev;
    });
  }, [t]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOpen, isLoading]);

  const toggleMascot = (forceValue?: boolean) => {
    setMascotEnabled((prev) => {
      const next = typeof forceValue === 'boolean' ? forceValue : !prev;
      try {
        localStorage.setItem(MASCOT_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage error
      }
      return next;
    });
  };

  const handleMascotPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageToDataUrl(file);
      setCustomMascotSrc(dataUrl);
      toggleMascot(true);
      try {
        localStorage.setItem(CUSTOM_MASCOT_PHOTO_KEY, dataUrl);
      } catch {
        // Ignore storage error
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `photo-${Date.now()}`,
          role: 'model',
          text: 'Nayi Mascot photo lag gayi hai aur browser mein save ho gayi hai!',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `photo-err-${Date.now()}`,
          role: 'model',
          text: err?.message || 'Photo upload nahi ho saki. Please try another JPG/PNG image.',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    }
  };

  const resetMascotPhoto = () => {
    setCustomMascotSrc(null);
    try {
      localStorage.removeItem(CUSTOM_MASCOT_PHOTO_KEY);
    } catch {
      // Ignore storage error
    }
    setMessages((prev) => [
      ...prev,
      {
        id: `photo-reset-${Date.now()}`,
        role: 'model',
        text: 'Interactive 3D ALAYA Mascot restore ho gaya hai!',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  const handleSend = async (overrideText?: string) => {
    const query = (overrideText ?? input).trim();
    if (!query || isLoading) return;

    if (!overrideText) setInput('');

    const nowTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: query,
      time: nowTime,
    };

    // Check if user wants to upload/change mascot photo
    const wantsPhotoUpload =
      /\b(photo|pic|picture|image|dp|avatar)\b.*\b(mascot|mascowt)\b|\b(mascot|mascowt)\b.*\b(photo|pic|picture|image|dp|avatar|change|upload|lagao|laga)\b/i.test(
        query
      );

    if (wantsPhotoUpload) {
      toggleMascot(true);
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: 'Bilkul! Aap upar header mein image icon par click karke apni photo abhi mascot par laga sakte hain — ya photo mujhe yahin chat mein bhej dijiye toh main usse permanently code mein add kar dunga.',
          time: nowTime,
        },
      ]);
      fileInputRef.current?.click();
      return;
    }

    // Check if user directly asked in chat to attach/enable or remove the mascot
    const wantsMascotOff =
      /\b(mascot|mascowt)\b.*\b(off|remove|hide|hatado|hatao|band|disable)\b|\b(hide|remove|disable)\b.*\b(mascot|mascowt)\b/i.test(
        query
      );
    const wantsMascotOn =
      !wantsMascotOff &&
      /\b(mascot|mascowt)\b.*\b(on|enable|add|show|lagao|laga|lgado|chalu)\b|\b(add|show|enable|use)\b.*\b(mascot|mascowt)\b/i.test(
        query
      );

    if (wantsMascotOn || wantsMascotOff) {
      const nextState = wantsMascotOn;
      toggleMascot(nextState);
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: nextState
            ? 'ALAYA Mascot enabled! Main ab aapka interactive ALAYA Mascot ban gaya hoon. Aap mujhse ALAYA use karne ka tarika, CUS score, ya previous data pooch sakte ho.'
            : 'ALAYA Mascot turned off. Minimal chat assistant mode active hai — jab chahein header toggle se wapas on kar sakte ho.',
          time: nowTime,
        },
      ]);
      return;
    }

    const updatedHistory = [...messages, userMsg];
    setMessages(updatedHistory);
    setIsLoading(true);

    try {
      const previousData = buildPreviousDataSnapshot(history);
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: query,
          history: updatedHistory
            .filter((m) => m.id !== 'welcome' && !m.retryQuery)
            .slice(-8)
            .map((m) => ({ role: m.role, text: m.text })),
          context: {
            languageName: currentLanguage.name,
            languageNative: currentLanguage.nativeName,
            connectionStatus,
            telemetry,
            previousData,
            reports: activeReports.slice(0, 10),
            vacuumDispatches: vacuumState.history.slice(0, 6),
            recentLogs: eventLogs.slice(0, 10),
          },
        }),
      });

      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        const errText = formatReadableChatError(
          data?.error || `HTTP ${res.status}`,
          res.status
        );
        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: 'model',
            text: errText,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            retryQuery: query,
          },
        ]);
        return;
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.reply,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'model',
          text: formatReadableChatError(err?.message || 'Network error'),
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          retryQuery: query,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const clearChat = () => {
    setMessages([
      {
        id: 'welcome',
        role: 'model',
        text: t('botWelcome'),
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  };

  const previousSummary = buildPreviousDataSnapshot(history);

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end">
      {/* Hidden File Picker for Custom Mascot Photo */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleMascotPhotoChange}
        className="hidden"
      />

      {/* Chat Drawer Panel */}
      {isOpen && (
        <div
          className="mb-3 w-[calc(100vw-2rem)] sm:w-[400px] max-h-[82vh] rounded-2xl bg-[#0A1433] border border-[#2F86FF]/45 shadow-2xl flex flex-col overflow-hidden"
          dir={currentLanguage.rtl ? 'rtl' : 'ltr'}
        >
          {/* Chat Header */}
          <div className="px-4 py-3 bg-[#101C40] border-b border-[#2F86FF]/25 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {mascotEnabled && customMascotSrc ? (
                <div className="w-10 h-10 rounded-xl overflow-hidden border border-[#C6F432]/60 bg-[#0A1433] shrink-0">
                  <img
                    src={customMascotSrc}
                    alt="ALAYA Hygiene Mascot"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                    using3DMascot
                      ? 'bg-[#C6F432]/15 border-[#C6F432]/60 text-[#C6F432]'
                      : 'bg-[#2F86FF]/20 border-[#2F86FF]/50 text-[#2F86FF]'
                  }`}
                >
                  <Bot className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="font-heading font-bold text-sm text-white truncate">
                  {t('botTitle')}
                </div>
                <div className="text-[11px] font-mono text-[#9AA3B5] truncate">
                  {using3DMascot ? '3D Interactive Mascot · ' : ''}
                  {t('botSubtitle')}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {/* Upload Custom Mascot Photo */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Upload custom mascot photo"
                className="p-1.5 rounded-lg text-[#9AA3B5] hover:text-[#C6F432] hover:bg-white/5 transition-colors cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
              </button>

              {customMascotSrc && (
                <button
                  type="button"
                  onClick={resetMascotPhoto}
                  title="Restore 3D ALAYA mascot"
                  className="p-1.5 rounded-lg text-[#9AA3B5] hover:text-[#2F86FF] hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Mascot Toggle Button */}
              <button
                type="button"
                onClick={() => toggleMascot()}
                title="Toggle ALAYA Mascot"
                className={`px-2 py-1 rounded-lg text-[11px] font-mono font-semibold border transition-colors whitespace-nowrap cursor-pointer ${
                  mascotEnabled
                    ? 'bg-[#C6F432]/15 text-[#C6F432] border-[#C6F432]/50'
                    : 'bg-[#0A1433] text-[#9AA3B5] border-white/15 hover:text-white'
                }`}
              >
                {mascotEnabled ? t('botMascotOn') : t('botMascotOff')}
              </button>

              <button
                type="button"
                onClick={clearChat}
                title="Clear conversation"
                className="p-1.5 rounded-lg text-[#9AA3B5] hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close chatbot"
                className="p-1.5 rounded-lg text-[#9AA3B5] hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Live Context Strip */}
          <div className="px-4 py-1.5 bg-[#060B1C] border-b border-white/5 flex items-center justify-between text-[11px] font-mono text-[#9AA3B5] tabular-nums">
            <span>
              CUS: <strong className="text-[#C6F432]">{telemetry.cus.toFixed(1)}</strong> ·{' '}
              {previousSummary.totalRecordedPoints} pts
            </span>
            <span>
              {activeReports.filter((r) => r.status === 'active').length} active reports ·{' '}
              {currentLanguage.shortCode}
            </span>
          </div>

          {/* Interactive 3D ALAYA Mascot Stage */}
          {using3DMascot && (
            <div className="border-b border-[#2F86FF]/25 bg-[#060B1C]">
              <div className="px-3 py-1 flex items-center justify-between text-[10px] font-mono text-[#9AA3B5]">
                <span>3D ALAYA Mascot · Drag to rotate</span>
                <button
                  type="button"
                  onClick={() => setShow3DStage((v) => !v)}
                  className="inline-flex items-center gap-1 text-[#2F86FF] hover:text-[#C6F432] cursor-pointer"
                >
                  <span>{show3DStage ? 'Hide 3D' : 'Show 3D'}</span>
                  {show3DStage ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
              </div>
              {show3DStage && (
                <div
                  className="w-full h-[204px]"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 45%, rgba(47, 134, 255, 0.28) 0%, rgba(16, 28, 64, 0.72) 58%, rgba(6, 11, 28, 1) 100%)',
                  }}
                >
                  <Alaya3DMascot band={telemetry.band} interactive />
                </div>
              )}
            </div>
          )}

          {/* Messages List */}
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-4 py-3 space-y-3 min-h-[180px] max-h-[290px]"
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && mascotEnabled && customMascotSrc && (
                    <img
                      src={activeMascotSrc}
                      alt="ALAYA Mascot"
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover border border-[#C6F432]/50 shrink-0"
                    />
                  )}
                  <div
                    className={`max-w-[82%] px-3.5 py-2.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
                      isUser
                        ? 'bg-[#2F86FF] text-white rounded-br-sm'
                        : 'bg-[#101C40] border border-[#2F86FF]/25 text-white/95 rounded-bl-sm'
                    }`}
                  >
                    <div>{msg.text}</div>
                    {msg.retryQuery && (
                      <button
                        type="button"
                        onClick={() => handleSend(msg.retryQuery)}
                        disabled={isLoading}
                        className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#2F86FF]/20 hover:bg-[#2F86FF]/35 border border-[#2F86FF]/50 text-[11px] font-mono text-[#C6F432] transition-colors cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Retry</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex items-center gap-2 text-xs font-mono text-[#9AA3B5]">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C6F432]" />
                <span>Analyzing telemetry &amp; previous records...</span>
              </div>
            )}
          </div>

          {/* Quick Starter Questions */}
          <div className="px-3 py-2 border-t border-white/10 bg-[#0A1433] flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => handleSend(t('botChipHow'))}
              className="px-2.5 py-1 rounded-lg bg-[#101C40] hover:bg-[#162552] border border-[#2F86FF]/30 text-[11px] font-mono text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {t('botChipHow')}
            </button>
            <button
              type="button"
              onClick={() => handleSend(t('botChipScore'))}
              className="px-2.5 py-1 rounded-lg bg-[#101C40] hover:bg-[#162552] border border-[#2F86FF]/30 text-[11px] font-mono text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {t('botChipScore')}
            </button>
            <button
              type="button"
              onClick={() => handleSend(t('botChipPrev'))}
              className="px-2.5 py-1 rounded-lg bg-[#101C40] hover:bg-[#162552] border border-[#2F86FF]/30 text-[11px] font-mono text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              {t('botChipPrev')}
            </button>
            <button
              type="button"
              onClick={() => toggleMascot()}
              className="px-2.5 py-1 rounded-lg bg-[#101C40] hover:bg-[#162552] border border-[#C6F432]/40 text-[11px] font-mono text-[#C6F432] transition-colors cursor-pointer whitespace-nowrap"
            >
              {t('botChipMascot')}
            </button>
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-2.5 bg-[#060B1C] border-t border-[#2F86FF]/20 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('botPlaceholder')}
              className="flex-1 px-3 py-2 rounded-xl bg-[#0A1433] border border-[#2F86FF]/30 focus:border-[#2F86FF] text-xs text-white placeholder-[#9AA3B5]/70 outline-none"
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              aria-label="Send message"
              className="p-2.5 rounded-xl bg-[#2F86FF] hover:bg-[#2570d8] disabled:opacity-40 text-white transition-colors shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating 3D Mascot / Minimal Chat Launcher Button */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label={isOpen ? 'Close ALAYA Assistant' : 'Open ALAYA Assistant'}
        className="group flex items-center gap-2.5 cursor-pointer focus:outline-none"
      >
        {!isOpen && mascotEnabled && (
          <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#101C40] border border-[#2F86FF]/45 text-xs font-heading font-semibold text-white shadow-xl group-hover:border-[#C6F432]/60 transition-colors whitespace-nowrap">
            <Sparkles className="w-3.5 h-3.5 text-[#C6F432]" />
            <span>{t('botTitle')}</span>
          </span>
        )}

        {isOpen ? (
          <div className="w-12 h-12 rounded-2xl bg-[#101C40] hover:bg-[#162552] border border-[#2F86FF]/50 text-white flex items-center justify-center shadow-[0_8px_25px_rgba(47,134,255,0.45)] transition-transform group-hover:scale-105">
            <X className="w-5 h-5 text-[#C6F432]" />
          </div>
        ) : using3DMascot ? (
          <div
            className="relative w-16 h-16 rounded-2xl overflow-hidden border-2 border-[#C6F432]/85 shadow-[0_8px_28px_rgba(47,134,255,0.5)] group-hover:scale-105 transition-transform"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, rgba(47, 134, 255, 0.35) 0%, rgba(10, 20, 51, 1) 100%)',
            }}
          >
            <Alaya3DMascot band={telemetry.band} compact interactive={false} />
          </div>
        ) : mascotEnabled && customMascotSrc ? (
          <div className="relative w-14 h-14 rounded-2xl overflow-hidden border-2 border-[#C6F432]/80 bg-[#0A1433] shadow-[0_8px_28px_rgba(47,134,255,0.45)] group-hover:scale-105 transition-transform">
            <img
              src={customMascotSrc}
              alt="ALAYA Mascot Assistant"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <div className="w-13 h-13 rounded-2xl bg-[#2F86FF] hover:bg-[#2570d8] border border-white/20 text-white flex items-center justify-center shadow-[0_8px_25px_rgba(47,134,255,0.45)] group-hover:scale-105 transition-transform">
            <MessageCircle className="w-6 h-6" />
          </div>
        )}
      </button>
    </div>
  );
};
