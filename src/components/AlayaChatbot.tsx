import React, { useState, useRef, useEffect } from 'react';
import {
  MessageCircle,
  X,
  Send,
  Bot,
  Loader2,
  Trash2,
  ImagePlus,
  RotateCcw,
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
import { buildLocalAlayaReply } from '../services/localChatAssistant';
import { useLanguage } from '../i18n/LanguageContext';

interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  time: string;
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

function renderInlineSegments(text: string): React.ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 rounded bg-[#060B1C] border border-white/10 font-mono text-[11px] text-[#C6F432]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedMessageText({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 break-words">
      {lines.map((line, i) => {
        const trimmed = line.trim();
        if (!trimmed) {
          return <div key={i} className="h-1" />;
        }
        const bulletMatch = trimmed.match(/^(?:[•*-])\s+(.*)$/);
        if (bulletMatch) {
          return (
            <div key={i} className="flex items-start gap-2 pl-0.5">
              <span className="text-[#C6F432] leading-relaxed select-none">•</span>
              <span className="flex-1 leading-relaxed">
                {renderInlineSegments(bulletMatch[1])}
              </span>
            </div>
          );
        }
        return (
          <p key={i} className="leading-relaxed">
            {renderInlineSegments(trimmed)}
          </p>
        );
      })}
    </div>
  );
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
          text: 'Nayi Mascot photo lag gayi hai aur browser mein save ho gayi hai.',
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
        text: 'Interactive 3D ALAYA Mascot restore ho gaya hai.',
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
          text: 'Aap header mein image icon par click karke apni custom mascot photo upload kar sakte hain.',
          time: nowTime,
        },
      ]);
      fileInputRef.current?.click();
      return;
    }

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
            ? 'ALAYA Mascot enabled! Aap mujhse ALAYA use karne ka tarika, CUS score, ya previous data pooch sakte ho.'
            : 'ALAYA Mascot turned off. Minimal chat assistant mode active hai.',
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
            .filter((m) => m.id !== 'welcome')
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
      if (res.ok && data?.ok && data?.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `m-${Date.now()}`,
            role: 'model',
            text: data.reply,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          },
        ]);
        return;
      }

      const localReply = buildLocalAlayaReply({
        query,
        languageName: currentLanguage.name,
        connectionStatus,
        telemetry,
        history,
        reports: activeReports,
        vacuumState,
        recentLogs: eventLogs,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: localReply,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch {
      const localReply = buildLocalAlayaReply({
        query,
        languageName: currentLanguage.name,
        connectionStatus,
        telemetry,
        history,
        reports: activeReports,
        vacuumState,
        recentLogs: eventLogs,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: localReply,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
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

  const activeReportCount = activeReports.filter((r) => r.status === 'active').length;

  return (
    <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex flex-col items-end">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleMascotPhotoChange}
        className="hidden"
      />

      {/* Chat Panel */}
      {isOpen && (
        <div
          className="mb-3 w-[calc(100vw-2rem)] sm:w-[408px] h-[min(620px,calc(100vh-6rem))] rounded-2xl bg-[#081026] border border-[#2F86FF]/35 shadow-2xl flex flex-col overflow-hidden"
          dir={currentLanguage.rtl ? 'rtl' : 'ltr'}
        >
          {/* Header */}
          <div className="shrink-0 px-4 py-3 bg-[#0E1A3A] border-b border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              {mascotEnabled && customMascotSrc ? (
                <img
                  src={activeMascotSrc}
                  alt="ALAYA Assistant"
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-xl object-cover border border-[#C6F432]/50 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-xl bg-[#2F86FF]/15 border border-[#2F86FF]/40 text-[#C6F432] flex items-center justify-center shrink-0">
                  <Bot className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0">
                <div className="font-heading font-bold text-sm text-white truncate">
                  {t('botTitle')}
                </div>
                <div className="text-[11px] font-mono text-[#9AA3B5] truncate tabular-nums">
                  CUS {telemetry.cus.toFixed(1)} · {activeReportCount} issues · {currentLanguage.shortCode}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Upload custom mascot photo"
                aria-label="Upload custom mascot photo"
                className="p-2 rounded-lg text-[#9AA3B5] hover:text-[#C6F432] hover:bg-white/5 transition-colors cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
              </button>

              {customMascotSrc && (
                <button
                  type="button"
                  onClick={resetMascotPhoto}
                  title="Restore 3D ALAYA mascot"
                  aria-label="Restore 3D ALAYA mascot"
                  className="p-2 rounded-lg text-[#9AA3B5] hover:text-[#2F86FF] hover:bg-white/5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}

              <button
                type="button"
                onClick={() => toggleMascot()}
                title="Toggle 3D Mascot"
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-mono font-semibold border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mascotEnabled
                    ? 'bg-[#C6F432]/15 text-[#C6F432] border-[#C6F432]/45'
                    : 'bg-[#081026] text-[#9AA3B5] border-white/15 hover:text-white'
                }`}
              >
                {mascotEnabled ? '3D On' : '3D Off'}
              </button>

              <button
                type="button"
                onClick={clearChat}
                title="Clear chat"
                aria-label="Clear chat"
                className="p-2 rounded-lg text-[#9AA3B5] hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close chatbot"
                className="p-2 rounded-lg text-[#9AA3B5] hover:text-white hover:bg-white/5 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Collapsible 3D Mascot Stage */}
          {using3DMascot && (
            <div className="shrink-0 border-b border-white/10 bg-[#060B1C]">
              <button
                type="button"
                onClick={() => setShow3DStage((v) => !v)}
                className="w-full px-4 py-1.5 flex items-center justify-between text-[11px] font-mono text-[#9AA3B5] hover:text-white transition-colors cursor-pointer"
              >
                <span>ALAYA 3D Mascot · Drag to rotate</span>
                <span className="inline-flex items-center gap-1 text-[#2F86FF]">
                  <span>{show3DStage ? 'Hide' : 'Show'}</span>
                  {show3DStage ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>
              {show3DStage && (
                <div
                  className="w-full h-[136px]"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 48%, rgba(47, 134, 255, 0.24) 0%, rgba(12, 22, 52, 0.7) 58%, rgba(6, 11, 28, 1) 100%)',
                  }}
                >
                  <Alaya3DMascot band={telemetry.band} interactive />
                </div>
              )}
            </div>
          )}

          {/* Scrollable Messages Area */}
          <div
            ref={scrollRef}
            className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3.5 bg-[#081026]"
          >
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              return (
                <div
                  key={msg.id}
                  className={`flex items-end gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                >
                  {!isUser && (
                    mascotEnabled && customMascotSrc ? (
                      <img
                        src={activeMascotSrc}
                        alt="ALAYA"
                        referrerPolicy="no-referrer"
                        className="w-7 h-7 rounded-lg object-cover border border-[#C6F432]/40 shrink-0"
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-lg bg-[#101C40] border border-[#2F86FF]/35 text-[#C6F432] flex items-center justify-center shrink-0">
                        <Bot className="w-3.5 h-3.5" />
                      </div>
                    )
                  )}

                  <div className={`max-w-[82%] flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`px-3.5 py-2.5 text-[13px] rounded-2xl ${
                        isUser
                          ? 'bg-[#2F86FF] text-white rounded-br-md'
                          : 'bg-[#101C40] border border-[#2F86FF]/25 text-white/95 rounded-bl-md'
                      }`}
                    >
                      <FormattedMessageText text={msg.text} />
                    </div>
                    <span className="mt-1 px-1 text-[10px] font-mono text-[#9AA3B5]/70 tabular-nums">
                      {msg.time}
                    </span>
                  </div>
                </div>
              );
            })}

            {isLoading && (
              <div className="flex items-center gap-2 text-xs font-mono text-[#9AA3B5] pl-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#C6F432]" />
                <span>Thinking...</span>
              </div>
            )}
          </div>

          {/* Single-Row Quick Prompts Rail */}
          <div className="shrink-0 px-3 py-2 border-t border-white/10 bg-[#0B1533] flex items-center gap-2 overflow-x-auto">
            <button
              type="button"
              onClick={() => handleSend(t('botChipHow'))}
              className="px-3 py-1.5 rounded-lg bg-[#12204A] hover:bg-[#1B2E66] border border-[#2F86FF]/30 text-xs font-sans text-white/90 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {t('botChipHow')}
            </button>
            <button
              type="button"
              onClick={() => handleSend(t('botChipScore'))}
              className="px-3 py-1.5 rounded-lg bg-[#12204A] hover:bg-[#1B2E66] border border-[#2F86FF]/30 text-xs font-sans text-white/90 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {t('botChipScore')}
            </button>
            <button
              type="button"
              onClick={() => handleSend(t('botChipPrev'))}
              className="px-3 py-1.5 rounded-lg bg-[#12204A] hover:bg-[#1B2E66] border border-[#2F86FF]/30 text-xs font-sans text-white/90 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {t('botChipPrev')}
            </button>
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="shrink-0 p-3 bg-[#060B1C] border-t border-white/10 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t('botPlaceholder')}
              className="min-w-0 flex-1 h-10 px-3.5 rounded-xl bg-[#0D1838] border border-[#2F86FF]/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2F86FF] text-[13px] text-white placeholder-[#9AA3B5]/70"
            />
            <button
              type="submit"
              disabled={!input.trim() || isLoading}
              aria-label="Send message"
              className="h-10 w-10 rounded-xl bg-[#2F86FF] hover:bg-[#2570d8] disabled:opacity-40 text-white flex items-center justify-center transition-colors shrink-0 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Launcher */}
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label={isOpen ? 'Close ALAYA Assistant' : 'Open ALAYA Assistant'}
        className="group flex items-center gap-2.5 cursor-pointer focus-visible:outline-none"
      >
        {!isOpen && mascotEnabled && (
          <span className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-xl bg-[#0E1A3A] border border-[#2F86FF]/40 text-xs font-heading font-semibold text-white shadow-xl group-hover:border-[#C6F432]/60 transition-colors whitespace-nowrap">
            {t('botTitle')}
          </span>
        )}

        {isOpen ? (
          <div className="w-12 h-12 rounded-2xl bg-[#0E1A3A] hover:bg-[#162552] border border-[#2F86FF]/45 text-white flex items-center justify-center shadow-lg transition-transform group-hover:scale-105">
            <X className="w-5 h-5 text-[#C6F432]" />
          </div>
        ) : using3DMascot ? (
          <div
            className="relative w-14 h-14 rounded-2xl overflow-hidden border-2 border-[#C6F432]/85 shadow-lg group-hover:scale-105 transition-transform"
            style={{
              background:
                'radial-gradient(circle at 50% 45%, rgba(47, 134, 255, 0.35) 0%, rgba(10, 20, 51, 1) 100%)',
            }}
          >
            <Alaya3DMascot band={telemetry.band} compact interactive={false} />
          </div>
        ) : mascotEnabled && customMascotSrc ? (
          <div className="relative w-14 h-14 rounded-2xl overflow-hidden border-2 border-[#C6F432]/80 bg-[#0A1433] shadow-lg group-hover:scale-105 transition-transform">
            <img
              src={customMascotSrc}
              alt="ALAYA Mascot Assistant"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>
        ) : (
          <div className="w-12 h-12 rounded-2xl bg-[#2F86FF] hover:bg-[#2570d8] border border-white/20 text-white flex items-center justify-center shadow-lg group-hover:scale-105 transition-transform">
            <MessageCircle className="w-5 h-5" />
          </div>
        )}
      </button>
    </div>
  );
};
