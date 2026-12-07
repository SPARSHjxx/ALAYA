import React, { useState } from 'react';
import {
  Bot,
  Droplets,
  Home,
  Play,
  RotateCcw,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertTriangle,
  Timer,
  Bluetooth,
  Copy,
  Check,
  Square,
  Radar,
} from 'lucide-react';
import { VacuumIntegrationState } from '../types';
import {
  Esp32TelemetryState,
  ESP32_SAMPLE_SKETCH,
  isSecureBleContext,
  isWebBluetoothSupported,
} from '../services/esp32MopManager';

interface AgaroVacuumCardProps {
  wet: 0 | 1;
  autoMopEnabled: boolean;
  onToggleAutoMop: () => void;
  mopDurationSec: number;
  onChangeMopDuration: (sec: number) => void;
  cooldownRemainingSec: number;
  onResetCooldown: () => void;
  onTriggerMop: (source: 'manual') => void;
  onReturnDock: () => void;
  onRefreshStatus: () => void;
  vacuumState: VacuumIntegrationState;
  mopTargetMode: 'esp32' | 'tuya';
  onChangeMopTargetMode: (mode: 'esp32' | 'tuya') => void;
  esp32BleName: string | null;
  esp32Telemetry: Esp32TelemetryState;
  onConnectEsp32Ble: () => void;
  onDisconnectEsp32Ble: () => void;
  onStartCleaningEsp32: () => void;
  onStopCleaningEsp32: () => void;
}

const DURATION_OPTIONS = [
  { label: '10s', value: 10 },
  { label: '30s', value: 30 },
  { label: '60s', value: 60 },
  { label: 'Full', value: 0 },
];

export const AgaroVacuumCard: React.FC<AgaroVacuumCardProps> = ({
  wet,
  autoMopEnabled,
  onToggleAutoMop,
  mopDurationSec,
  onChangeMopDuration,
  cooldownRemainingSec,
  onResetCooldown,
  onTriggerMop,
  onReturnDock,
  onRefreshStatus,
  vacuumState,
  mopTargetMode,
  onChangeMopTargetMode,
  esp32BleName,
  esp32Telemetry,
  onConnectEsp32Ble,
  onDisconnectEsp32Ble,
  onStartCleaningEsp32,
  onStopCleaningEsp32,
}) => {
  const [showGuide, setShowGuide] = useState(false);
  const [copiedSketch, setCopiedSketch] = useState(false);

  const isFloorWet = wet === 1;
  const isEsp32Mode = mopTargetMode === 'esp32';
  const bleSupported = isWebBluetoothSupported();
  const secureOrigin = isSecureBleContext();
  const bleReady = bleSupported && secureOrigin;

  const formatTimer = (sec: number) => {
    const safe = Math.max(0, Math.floor(sec));
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const handleCopySketch = async () => {
    try {
      await navigator.clipboard.writeText(ESP32_SAMPLE_SKETCH);
      setCopiedSketch(true);
      setTimeout(() => setCopiedSketch(false), 2500);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const getRobotStateBadgeClass = (state: string) => {
    switch (state) {
      case 'AUTO_MOP':
        return 'bg-[#C6F432]/15 text-[#C6F432] border-[#C6F432]/50';
      case 'SCANNING':
        return 'bg-[#2F86FF]/20 text-[#2F86FF] border-[#2F86FF]/50';
      case 'REVERSING':
        return 'bg-[#F5B301]/20 text-[#F5B301] border-[#F5B301]/50';
      case 'STOPPED':
      case 'ERROR':
        return 'bg-[#E0525A]/15 text-[#E0525A] border-[#E0525A]/50';
      case 'COMPLETED':
        return 'bg-[#3BB54A]/20 text-[#3BB54A] border-[#3BB54A]/50';
      default:
        return 'bg-[#060B1C] text-[#9AA3B5] border-white/15';
    }
  };

  const esp32RemainingDisplay =
    typeof esp32Telemetry.remainingTimeSec === 'number'
      ? esp32Telemetry.remainingTimeSec
      : 0;

  return (
    <div className="alaya-card p-6 space-y-5 border-[#2F86FF]/35">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[#2F86FF]/20 pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#2F86FF]/15 border border-[#2F86FF]/40 flex items-center justify-center text-[#2F86FF] shrink-0">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-heading font-black text-lg text-white">
              {isEsp32Mode
                ? 'ALAYA — ESP32 Smart Cleaning Robot'
                : 'Agaro Alpha Pro Auto-Mop Bridge'}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#9AA3B5] mt-0.5 font-mono">
              {isEsp32Mode ? (
                <span>Web Bluetooth (Nordic UART) · 2-Minute Autonomous Mop Control</span>
              ) : (
                <>
                  <span>
                    {vacuumState.configured
                      ? `Tuya Cloud (${vacuumState.mode === 'scene' ? 'Smart Life Scene' : 'Device DP'})`
                      : 'Dry-Run Mode (Tuya .env keys pending)'}
                  </span>
                  {vacuumState.configured && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-bold ${
                          vacuumState.online ? 'text-[#3BB54A]' : 'text-[#E0525A]'
                        }`}
                      >
                        {vacuumState.online ? 'Online' : 'Offline (Asleep)'}
                      </span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">State: {vacuumState.vacuumState}</span>
                  {vacuumState.battery !== null && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">Battery: {vacuumState.battery}%</span>
                    </>
                  )}
                </>
              )}
            </div>
          </div>
        </div>

        {/* Mode Switch */}
        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
          <div className="inline-flex rounded-lg bg-[#060B1C] p-1 border border-[#2F86FF]/30">
            <button
              type="button"
              onClick={() => onChangeMopTargetMode('esp32')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                isEsp32Mode ? 'bg-[#C6F432] text-[#060B1C]' : 'text-[#9AA3B5] hover:text-white'
              }`}
            >
              ESP32 Robot (BLE)
            </button>
            <button
              type="button"
              onClick={() => onChangeMopTargetMode('tuya')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                !isEsp32Mode ? 'bg-[#2F86FF] text-white' : 'text-[#9AA3B5] hover:text-white'
              }`}
            >
              Agaro (Tuya)
            </button>
          </div>

          {!isEsp32Mode && (
            <>
              <button
                type="button"
                onClick={onRefreshStatus}
                className="px-3 py-2 rounded-lg text-xs font-mono text-[#9AA3B5] hover:text-white bg-[#0A1433] border border-[#2F86FF]/25 hover:border-[#2F86FF]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sync Status
              </button>
              <button
                type="button"
                role="switch"
                aria-checked={autoMopEnabled}
                onClick={onToggleAutoMop}
                className={`px-4 py-2 rounded-lg font-heading font-bold text-xs border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  autoMopEnabled
                    ? 'bg-[#C6F432]/15 text-[#C6F432] border-[#C6F432]/60 hover:bg-[#C6F432]/25'
                    : 'bg-[#0A1433] text-[#9AA3B5] border-white/15 hover:text-white'
                }`}
              >
                {autoMopEnabled ? 'Auto-Mop Armed' : 'Auto-Mop Paused'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* ESP32 MINIMAL 2-BUTTON CONTROL INTERFACE */}
      {isEsp32Mode ? (
        <div className="space-y-5">
          {!bleReady && (
            <div className="p-3.5 rounded-xl bg-[#F5B301]/15 border border-[#F5B301]/45 text-xs font-mono text-[#F5B301] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {!secureOrigin
                  ? 'Web Bluetooth requires a secure HTTPS or localhost connection. Current origin is insecure.'
                  : 'Web Bluetooth is unavailable in this browser. Open this HTTPS page in Chrome or Edge.'}
              </span>
            </div>
          )}

          {/* Live Automatic Telemetry Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            {/* Bluetooth Connection Status + Explicit Connect/Disconnect Button */}
            <div className="p-4 rounded-xl bg-[#0A1433] border border-[#2F86FF]/25 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#9AA3B5]">
                <span>Bluetooth</span>
                <Bluetooth
                  className={`w-3.5 h-3.5 ${esp32BleName ? 'text-[#3BB54A]' : 'text-[#9AA3B5]'}`}
                />
              </div>
              <div
                className={`font-heading font-bold text-sm truncate ${
                  esp32BleName ? 'text-[#3BB54A]' : 'text-[#9AA3B5]'
                }`}
              >
                {esp32BleName ? `Connected (${esp32BleName})` : 'Disconnected'}
              </div>
              {esp32BleName ? (
                <button
                  type="button"
                  onClick={onDisconnectEsp32Ble}
                  className="w-full py-1.5 px-2.5 rounded-lg text-[11px] font-mono font-semibold bg-[#060B1C] text-[#9AA3B5] hover:text-white border border-white/15 transition-colors cursor-pointer"
                >
                  Disconnect ESP32
                </button>
              ) : (
                <button
                  type="button"
                  disabled={!bleReady || vacuumState.isDispatching}
                  onClick={onConnectEsp32Ble}
                  className="w-full py-1.5 px-2.5 rounded-lg text-[11px] font-mono font-bold bg-[#2F86FF] hover:bg-[#2570d8] text-white transition-colors disabled:opacity-45 cursor-pointer"
                >
                  Connect ESP32 (BLE)
                </button>
              )}
            </div>

            {/* Cleaning Status */}
            <div className="p-4 rounded-xl bg-[#0A1433] border border-[#2F86FF]/25 space-y-1.5">
              <div className="text-[11px] font-mono text-[#9AA3B5]">Cleaning Status</div>
              <div>
                <span
                  className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-mono font-bold border ${getRobotStateBadgeClass(
                    esp32Telemetry.robotState
                  )}`}
                >
                  {esp32Telemetry.robotState}
                </span>
              </div>
            </div>

            {/* Remaining Time */}
            <div className="p-4 rounded-xl bg-[#0A1433] border border-[#2F86FF]/25 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#9AA3B5]">
                <span>Remaining Time</span>
                <Timer className="w-3.5 h-3.5 text-[#2F86FF]" />
              </div>
              <div className="font-mono font-bold text-xl text-white tabular-nums">
                {formatTimer(esp32RemainingDisplay)}
              </div>
            </div>

            {/* Ultrasonic Distance */}
            <div className="p-4 rounded-xl bg-[#0A1433] border border-[#2F86FF]/25 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-[#9AA3B5]">
                <span>Ultrasonic Distance</span>
                <Radar className="w-3.5 h-3.5 text-[#2F86FF]" />
              </div>
              <div
                className={`font-mono font-bold text-xl tabular-nums ${
                  esp32Telemetry.distanceCm === null
                    ? 'text-[#9AA3B5]'
                    : esp32Telemetry.distanceCm < 10
                    ? 'text-[#E0525A]'
                    : esp32Telemetry.distanceCm <= 25
                    ? 'text-[#F5B301]'
                    : 'text-[#3BB54A]'
                }`}
              >
                {esp32Telemetry.distanceCm !== null ? `${esp32Telemetry.distanceCm} cm` : '-- cm'}
              </div>
            </div>
          </div>

          {/* ONLY TWO MAIN BUTTONS */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <button
              type="button"
              disabled={!bleReady || vacuumState.isDispatching}
              onClick={onStartCleaningEsp32}
              className="inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-xl bg-[#C6F432] hover:bg-[#b5e227] text-[#060B1C] font-heading font-black text-base tracking-wide transition-colors disabled:opacity-45 cursor-pointer shadow-[0_0_24px_rgba(198,244,50,0.22)]"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>START CLEANING</span>
            </button>

            <button
              type="button"
              onClick={onStopCleaningEsp32}
              className="inline-flex items-center justify-center gap-2.5 px-6 py-4 rounded-xl bg-[#E0525A] hover:bg-[#c84149] text-white font-heading font-black text-base tracking-wide transition-colors cursor-pointer shadow-[0_0_24px_rgba(224,82,90,0.28)]"
            >
              <Square className="w-5 h-5 fill-current" />
              <span>STOP</span>
            </button>
          </div>
        </div>
      ) : (
        /* AGARO (TUYA) MODE PANEL */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left: Live Wet Floor Trigger State */}
          <div className="lg:col-span-4 flex flex-col justify-between p-4 rounded-xl bg-[#0A1433] border border-[#2F86FF]/25 space-y-3">
            <div className="flex items-center justify-between text-xs font-mono text-[#9AA3B5]">
              <span>Floor Sensor Trigger</span>
              <span className={isFloorWet ? 'text-[#E0525A] font-bold' : 'text-[#3BB54A] font-bold'}>
                {isFloorWet ? 'WET (wet=1)' : 'DRY (wet=0)'}
              </span>
            </div>

            <div className="flex items-center gap-3">
              <Droplets
                className={`w-6 h-6 shrink-0 ${
                  isFloorWet ? 'text-[#E0525A]' : 'text-[#3BB54A]'
                }`}
              />
              <div>
                <div className="font-heading font-bold text-sm text-white">
                  {isFloorWet
                    ? 'Wet floor detected on ALAYA sensor'
                    : 'Monitoring floor conductivity probe'}
                </div>
                <p className="text-xs text-[#9AA3B5] mt-0.5">
                  {isFloorWet
                    ? autoMopEnabled
                      ? 'Auto-dispatch rule active for Agaro Alpha Pro.'
                      : 'Auto-Mop is paused — enable toggle to auto-start.'
                    : 'When wet transitions 0 to 1, mop starts automatically.'}
                </p>
              </div>
            </div>

            <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 text-xs font-mono">
              <span className="text-[#9AA3B5] tabular-nums">
                {cooldownRemainingSec > 0
                  ? `Cooldown lock: ${formatTimer(cooldownRemainingSec)}`
                  : 'Trigger lock: Ready'}
              </span>
              {cooldownRemainingSec > 0 && (
                <button
                  type="button"
                  onClick={onResetCooldown}
                  className="inline-flex items-center gap-1 text-[#2F86FF] hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset Lock</span>
                </button>
              )}
            </div>
          </div>

          {/* Middle: Run Duration + Manual Override */}
          <div className="lg:col-span-5 flex flex-col justify-between p-4 rounded-xl bg-[#0A1433] border border-[#2F86FF]/25 space-y-3">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono text-[#9AA3B5] flex items-center gap-1.5">
                  <Timer className="w-3.5 h-3.5 text-[#2F86FF]" />
                  <span>Mop Run Duration (Auto-Dock)</span>
                </span>
                {vacuumState.autoDockRemainingSec > 0 && (
                  <span className="text-xs font-mono font-bold text-[#C6F432] tabular-nums">
                    Docking in {vacuumState.autoDockRemainingSec}s
                  </span>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1.5 p-1 rounded-lg bg-[#060B1C] border border-white/10">
                {DURATION_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onChangeMopDuration(opt.value)}
                    className={`py-1.5 px-2 rounded-md text-xs font-mono font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      mopDurationSec === opt.value
                        ? 'bg-[#2F86FF] text-white'
                        : 'text-[#9AA3B5] hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={vacuumState.isDispatching}
                  onClick={() => onTriggerMop('manual')}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#2F86FF] hover:bg-[#2570d8] text-white font-heading font-bold text-xs transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>
                    {vacuumState.isDispatching
                      ? 'Sending...'
                      : mopDurationSec > 0
                      ? `Mop ${mopDurationSec}s & Dock`
                      : 'Start Mop Now'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={vacuumState.isDispatching}
                  onClick={onReturnDock}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-lg bg-[#101C40] hover:bg-[#162552] text-white border border-[#2F86FF]/35 font-heading font-semibold text-xs transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                >
                  <Home className="w-3.5 h-3.5 text-[#9AA3B5]" />
                  <span>Dock</span>
                </button>
              </div>
            </div>

            <div className="pt-2.5 border-t border-white/10 flex items-start gap-2 text-[11px] text-[#F5B301]">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Runs in gentle suction + low cistern mode, then automatically sends Return-to-Dock after the timer.
              </span>
            </div>
          </div>

          {/* Right: Recent Dispatch Activity */}
          <div className="lg:col-span-3 flex flex-col justify-between p-4 rounded-xl bg-[#0A1433] border border-[#2F86FF]/25 space-y-2">
            <div className="text-xs font-mono text-[#9AA3B5]">Recent Dispatches</div>
            {vacuumState.history.length === 0 ? (
              <div className="text-xs text-[#9AA3B5]/80 py-3 font-mono">
                No mop commands sent yet. Click Mop 10s &amp; Dock to test.
              </div>
            ) : (
              <div className="space-y-2 max-h-32 overflow-y-auto pr-1">
                {vacuumState.history.slice(0, 4).map((item) => (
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
                          {item.action === 'mop' ? 'Mop' : 'Dock'} (
                          {item.triggerSource === 'auto_wet'
                            ? 'Auto'
                            : item.triggerSource === 'auto_timer'
                            ? 'Timer'
                            : 'Manual'}
                          )
                        </span>
                      </span>
                      <span className="text-[#9AA3B5] tabular-nums">{item.timestamp}</span>
                    </div>
                    <div className="text-[10px] text-[#9AA3B5] truncate mt-0.5">
                      {item.mode === 'dry_run' ? 'Dry-run logged' : item.message}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Error banner */}
      {vacuumState.lastError && !(isEsp32Mode && vacuumState.lastError.includes('/api/vacuum')) && (
        <div className="p-3 rounded-lg bg-[#E0525A]/15 border border-[#E0525A]/40 text-xs font-mono text-[#E0525A] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{vacuumState.lastError}</span>
        </div>
      )}

      {/* Collapsible Firmware / Setup Reference */}
      <div className="pt-2 border-t border-white/10">
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-mono text-[#2F86FF] hover:text-white transition-colors cursor-pointer"
        >
          {showGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>
            {isEsp32Mode
              ? 'ESP32 Firmware Sketch & Hardware Pin Reference'
              : 'Agaro Alpha Pro Tuya Cloud & Zone Safety Tips'}
          </span>
        </button>

        {showGuide && isEsp32Mode && (
          <div className="mt-3 space-y-3 bg-[#0A1433] p-4 rounded-xl border border-[#2F86FF]/20">
            <div className="text-xs font-mono text-[#9AA3B5]">
              Device Name: <span className="text-white">ALAYA-MOP-ESP32</span> · Motors:{' '}
              <span className="text-[#C6F432]">26, 25, 33, 32</span> · HC-SR04:{' '}
              <span className="text-[#C6F432]">TRIG 5 / ECHO 18</span> · Mop Relay:{' '}
              <span className="text-[#C6F432]">GPIO 27 (Active-LOW, HIGH = OFF)</span>
            </div>

            <div className="rounded-lg bg-[#060B1C] border border-white/10 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
                <span className="text-[11px] font-mono text-[#C6F432]">
                  ALAYA_ESP32_Robot.ino
                </span>
                <button
                  type="button"
                  onClick={handleCopySketch}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#2F86FF]/20 hover:bg-[#2F86FF]/35 text-xs font-mono text-white border border-[#2F86FF]/40 cursor-pointer"
                >
                  {copiedSketch ? <Check className="w-3 h-3 text-[#C6F432]" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedSketch ? 'Copied!' : 'Copy Sketch'}</span>
                </button>
              </div>
              <pre className="p-3 text-[11px] font-mono text-[#9AA3B5] overflow-x-auto max-h-56 leading-relaxed">
                {ESP32_SAMPLE_SKETCH}
              </pre>
            </div>
          </div>
        )}

        {showGuide && !isEsp32Mode && (
          <ol className="mt-3 space-y-1.5 text-xs text-[#9AA3B5] list-decimal list-inside font-sans bg-[#0A1433] p-4 rounded-xl border border-[#2F86FF]/20">
            <li>
              Pair your <strong className="text-white">Agaro Alpha Pro</strong> in the{' '}
              <strong className="text-white">Smart Life</strong> mobile app on 2.4 GHz Wi-Fi.
            </li>
            <li>
              Draw a <strong className="text-white">No-Go Zone / Virtual Wall</strong> in Smart Life
              around your washroom or exhibition mat so it stays strictly in the test area.
            </li>
            <li>
              Keep <strong className="text-white">Auto-Dock</strong> at <code className="font-mono text-[#C6F432]">10s</code> or <code className="font-mono text-[#C6F432]">30s</code> for quick demos so it automatically returns to its dock after mopping.
            </li>
          </ol>
        )}
      </div>
    </div>
  );
};
