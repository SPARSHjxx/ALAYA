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
  Usb,
  Wifi,
  Cpu,
  Copy,
  Check,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Square,
  Radar,
  Power,
} from 'lucide-react';
import { VacuumIntegrationState } from '../types';
import {
  Esp32Transport,
  Esp32TelemetryState,
  ESP32_SAMPLE_SKETCH,
  isWebBluetoothSupported,
  isWebSerialSupportedEsp32,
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
  esp32Transport: Esp32Transport;
  onChangeEsp32Transport: (t: Esp32Transport) => void;
  esp32WifiUrl: string;
  onChangeEsp32WifiUrl: (url: string) => void;
  esp32BleName: string | null;
  esp32SerialConnected: boolean;
  esp32Telemetry: Esp32TelemetryState;
  onSendEsp32Command: (cmd: string) => void;
  onConnectEsp32Ble: () => void;
  onDisconnectEsp32Ble: () => void;
  onConnectEsp32Serial: () => void;
  onDisconnectEsp32Serial: () => void;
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
  esp32Transport,
  onChangeEsp32Transport,
  esp32WifiUrl,
  onChangeEsp32WifiUrl,
  esp32BleName,
  esp32SerialConnected,
  esp32Telemetry,
  onSendEsp32Command,
  onConnectEsp32Ble,
  onDisconnectEsp32Ble,
  onConnectEsp32Serial,
  onDisconnectEsp32Serial,
}) => {
  const [showGuide, setShowGuide] = useState(false);
  const [copiedSketch, setCopiedSketch] = useState(false);

  const isFloorWet = wet === 1;
  const isEsp32Mode = mopTargetMode === 'esp32';

  const formatCooldown = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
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
                ? 'DIY ESP32 Robot Mop Bridge (Free / No Subscription)'
                : 'Agaro Alpha Pro Auto-Mop Bridge'}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#9AA3B5] mt-0.5 font-mono">
              {isEsp32Mode ? (
                <span>
                  Direct Browser → ESP32 ({esp32Transport.toUpperCase()}) · Zero Cloud Cost
                </span>
              ) : (
                <>
                  <span>
                    {vacuumState.configured
                      ? `Tuya Cloud (${vacuumState.mode === 'scene' ? 'Smart Life Scene' : 'Device DP'})`
                      : 'Dry-Run Mode (Tuya .env keys pending)'}
                  </span>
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

        {/* Mode Switch + Auto-Mop Arm Toggle */}
        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
          {/* ESP32 Free vs Tuya Switch */}
          <div className="inline-flex rounded-lg bg-[#060B1C] p-1 border border-[#2F86FF]/30">
            <button
              type="button"
              onClick={() => onChangeMopTargetMode('esp32')}
              className={`px-2.5 py-1.5 rounded-md text-xs font-mono font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                isEsp32Mode ? 'bg-[#C6F432] text-[#060B1C]' : 'text-[#9AA3B5] hover:text-white'
              }`}
            >
              DIY ESP32 (Free)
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
            <button
              type="button"
              onClick={onRefreshStatus}
              className="px-3 py-2 rounded-lg text-xs font-mono text-[#9AA3B5] hover:text-white bg-[#0A1433] border border-[#2F86FF]/25 hover:border-[#2F86FF]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sync Status
            </button>
          )}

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
        </div>
      </div>

      {/* ESP32 Transport Connection Strip */}
      {isEsp32Mode && (
        <div className="p-4 rounded-xl bg-[#0A1433] border border-[#C6F432]/30 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'ble', label: 'Bluetooth BLE (HTTPS Ready)', icon: Bluetooth },
                { id: 'serial', label: 'ESP32 USB Serial', icon: Usb },
                { id: 'arduino_relay', label: 'Via Arduino TX', icon: Cpu },
                { id: 'wifi', label: 'Local Wi-Fi IP', icon: Wifi },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = esp32Transport === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeEsp32Transport(opt.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono border transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#2F86FF]/25 text-white border-[#2F86FF]'
                      : 'bg-[#060B1C] text-[#9AA3B5] border-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 text-[#C6F432]" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {esp32Transport === 'ble' && (
              <>
                {esp32BleName ? (
                  <button
                    type="button"
                    onClick={onDisconnectEsp32Ble}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-mono font-bold bg-[#3BB54A]/20 text-[#3BB54A] border border-[#3BB54A]/50 cursor-pointer"
                  >
                    <Bluetooth className="w-3.5 h-3.5" />
                    <span>Paired: {esp32BleName} (Disconnect)</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!isWebBluetoothSupported()}
                    onClick={onConnectEsp32Ble}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-heading font-bold bg-[#C6F432] text-[#060B1C] hover:bg-[#b5e227] disabled:opacity-45 cursor-pointer"
                  >
                    <Bluetooth className="w-3.5 h-3.5" />
                    <span>
                      {isWebBluetoothSupported()
                        ? 'Pair ESP32 BLE'
                        : 'Use Chrome/Edge for BLE'}
                    </span>
                  </button>
                )}
              </>
            )}

            {esp32Transport === 'serial' && (
              <>
                {esp32SerialConnected ? (
                  <button
                    type="button"
                    onClick={onDisconnectEsp32Serial}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-mono font-bold bg-[#3BB54A]/20 text-[#3BB54A] border border-[#3BB54A]/50 cursor-pointer"
                  >
                    <Usb className="w-3.5 h-3.5" />
                    <span>ESP32 USB Connected (Disconnect)</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!isWebSerialSupportedEsp32()}
                    onClick={onConnectEsp32Serial}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-heading font-bold bg-[#2F86FF] text-white hover:bg-[#2570d8] disabled:opacity-45 cursor-pointer"
                  >
                    <Usb className="w-3.5 h-3.5" />
                    <span>Connect ESP32 USB</span>
                  </button>
                )}
              </>
            )}

            {esp32Transport === 'wifi' && (
              <input
                type="url"
                value={esp32WifiUrl}
                onChange={(e) => onChangeEsp32WifiUrl(e.target.value)}
                placeholder="http://192.168.1.50"
                className="px-3 py-1.5 rounded-lg bg-[#060B1C] border border-[#2F86FF]/40 text-xs font-mono text-white w-52 outline-none focus:border-[#C6F432]"
              />
            )}

            {esp32Transport === 'arduino_relay' && (
              <span className="text-xs font-mono text-[#C6F432]">
                Sends MOP_START / MOP_DOCK straight to your connected Arduino Serial
              </span>
            )}
          </div>
        </div>
      )}

      {/* DIY Roomba Bluetooth Live Ultrasonic + Manual Drive Strip */}
      {isEsp32Mode && (
        <div className="p-4 rounded-xl bg-[#0A1433] border border-[#2F86FF]/25 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
          <div className="lg:col-span-5 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono">
              <span className="inline-flex items-center gap-1.5 text-[#9AA3B5]">
                <Radar className="w-3.5 h-3.5 text-[#2F86FF]" />
                <span>Ultrasonic (Trig 5 / Echo 18)</span>
              </span>
              <span
                className={`font-bold tabular-nums ${
                  esp32Telemetry.distanceCm === null
                    ? 'text-[#9AA3B5]'
                    : esp32Telemetry.distanceCm > 0 && esp32Telemetry.distanceCm < 10
                    ? 'text-[#E0525A]'
                    : esp32Telemetry.distanceCm > 0 && esp32Telemetry.distanceCm <= 25
                    ? 'text-[#F5B301]'
                    : esp32Telemetry.distanceCm === 0
                    ? 'text-[#9AA3B5]'
                    : 'text-[#3BB54A]'
                }`}
              >
                {esp32Telemetry.distanceCm !== null ? `${esp32Telemetry.distanceCm} cm` : '-- cm'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span className="px-2 py-0.5 rounded bg-[#060B1C] border border-white/10 text-white">
                Mode: {esp32Telemetry.robotState}
              </span>
              <span
                className={`px-2 py-0.5 rounded border ${
                  esp32Telemetry.mopRelayOn
                    ? 'bg-[#C6F432]/15 border-[#C6F432]/50 text-[#C6F432]'
                    : 'bg-[#060B1C] border-white/10 text-[#9AA3B5]'
                }`}
              >
                Relay 27: {esp32Telemetry.mopRelayOn ? 'ON (LOW)' : 'OFF (HIGH)'}
              </span>
            </div>

            <div className="text-[10px] font-mono text-[#9AA3B5]">
              Pins: IN1=26, IN2=25, IN3=33, IN4=32 · Danger &lt;10cm · Obstacle ≤25cm · Clear &gt;35cm
            </div>
          </div>

          <div className="lg:col-span-7 flex flex-wrap items-center justify-between lg:justify-end gap-3">
            {/* Relay 27 Direct Toggle */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSendEsp32Command(esp32Telemetry.mopRelayOn ? 'MOP_OFF' : 'MOP_ON')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono font-bold border transition-colors cursor-pointer ${
                  esp32Telemetry.mopRelayOn
                    ? 'bg-[#C6F432] text-[#060B1C] border-[#C6F432]'
                    : 'bg-[#060B1C] text-white border-[#2F86FF]/40 hover:border-[#C6F432]'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{esp32Telemetry.mopRelayOn ? 'Mop Relay OFF' : 'Mop Relay ON'}</span>
              </button>
            </div>

            {/* Bluetooth Drive D-Pad */}
            <div className="flex items-center gap-1.5 bg-[#060B1C] p-1.5 rounded-xl border border-[#2F86FF]/25">
              <button
                type="button"
                onClick={() => onSendEsp32Command('LEFT')}
                title="Turn Left (BLE)"
                className="p-2 rounded-lg bg-[#101C40] hover:bg-[#2F86FF] text-white transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onSendEsp32Command('FWD')}
                title="Forward (BLE)"
                className="p-2 rounded-lg bg-[#101C40] hover:bg-[#2F86FF] text-white transition-colors cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onSendEsp32Command('STOP')}
                title="Stop All (BLE)"
                className="p-2 rounded-lg bg-[#E0525A]/20 hover:bg-[#E0525A] text-[#E0525A] hover:text-white border border-[#E0525A]/40 transition-colors cursor-pointer"
              >
                <Square className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onSendEsp32Command('BACK')}
                title="Backward (BLE)"
                className="p-2 rounded-lg bg-[#101C40] hover:bg-[#2F86FF] text-white transition-colors cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onSendEsp32Command('RIGHT')}
                title="Turn Right (BLE)"
                className="p-2 rounded-lg bg-[#101C40] hover:bg-[#2F86FF] text-white transition-colors cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Status + Action Grid */}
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
                    ? isEsp32Mode
                      ? 'Auto-dispatch rule active for your DIY ESP32 mop.'
                      : 'Auto-dispatch rule active for Agaro Alpha Pro.'
                    : 'Auto-Mop is paused — enable toggle to auto-start.'
                  : 'When wet transitions 0 to 1, mop starts automatically.'}
              </p>
            </div>
          </div>

          {/* Cooldown & Safety Row */}
          <div className="pt-2.5 border-t border-white/10 flex items-center justify-between gap-2 text-xs font-mono">
            <span className="text-[#9AA3B5] tabular-nums">
              {cooldownRemainingSec > 0
                ? `Cooldown lock: ${formatCooldown(cooldownRemainingSec)}`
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

            {/* Duration Segmented Selector */}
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
              {isEsp32Mode
                ? 'Sends MOP_START:<sec> directly to your ESP32 with zero subscription, then sends MOP_DOCK automatically when the timer ends.'
                : 'Runs in gentle suction + low cistern mode, then automatically sends Return-to-Dock after the timer.'}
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

      {/* Error banner */}
      {vacuumState.lastError && !(isEsp32Mode && vacuumState.lastError.includes('/api/vacuum')) && (
        <div className="p-3 rounded-lg bg-[#E0525A]/15 border border-[#E0525A]/40 text-xs font-mono text-[#E0525A] flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{vacuumState.lastError}</span>
        </div>
      )}

      {/* Collapsible Setup Checklist */}
      <div className="pt-2 border-t border-white/10">
        <button
          type="button"
          onClick={() => setShowGuide((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-mono text-[#2F86FF] hover:text-white transition-colors cursor-pointer"
        >
          {showGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          <span>
            {isEsp32Mode
              ? 'DIY ESP32 Setup & Custom Domain (GitHub / Vercel Free) Guide + Code'
              : 'Agaro Alpha Pro Tuya Cloud & Zone Safety Tips'}
          </span>
        </button>

        {showGuide && isEsp32Mode && (
          <div className="mt-3 space-y-3 bg-[#0A1433] p-4 rounded-xl border border-[#2F86FF]/20">
            <ol className="space-y-1.5 text-xs text-[#9AA3B5] list-decimal list-inside font-sans">
              <li>
                <strong className="text-white">Zero Subscription Hosting:</strong> Connect your GitHub repo to{' '}
                <strong className="text-white">Vercel Hobby (Free)</strong> or <strong className="text-white">GitHub Pages</strong> and attach your custom <code className="font-mono text-[#C6F432]">https://</code> domain for ₹0/month. (Vercel Free also keeps the AI Chatbot &amp; Indian languages live with a free Gemini key.)
              </li>
              <li>
                <strong className="text-white">Why Bluetooth BLE is Best on Live Domains:</strong> Browsers block <code className="font-mono text-[#C6F432]">http://192.168.x.x</code> Wi-Fi calls from an <code className="font-mono text-[#C6F432]">https://</code> domain (Mixed Content).{' '}
                <strong className="text-[#C6F432]">Bluetooth BLE</strong>, <strong className="text-[#C6F432]">ESP32 USB Serial</strong>, and <strong className="text-[#C6F432]">Arduino TX Relay</strong> work 100% natively on live HTTPS custom domains!
              </li>
              <li>
                <strong className="text-white">Your Exact DIY Roomba Sketch Ready:</strong> Includes your L298N motor pins (<code className="font-mono text-[#C6F432]">26, 25, 33, 32</code>), Ultrasonic (<code className="font-mono text-[#C6F432]">TRIG 5 / ECHO 18</code>), active-LOW Mop Relay (<code className="font-mono text-[#C6F432]">27</code>), emergency reverse, and corner escape rotation + <strong className="text-[#C6F432]">Bluetooth BLE</strong>.
              </li>
              <li>
                Flash the sketch below to your <strong className="text-white">ESP32 Dev Module</strong>, then click <strong className="text-white">Pair ESP32 BLE</strong> above and select <code className="font-mono text-[#C6F432]">ALAYA-MOP-ESP32</code>.
              </li>
            </ol>

            <div className="rounded-lg bg-[#060B1C] border border-white/10 overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-white/10">
                <span className="text-[11px] font-mono text-[#C6F432]">
                  ALAYA_Roomba_ESP32_BLE.ino (Pins 26/25/33/32 · Trig 5 / Echo 18 · Relay 27)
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
