/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  AlayaTelemetry,
  ConnectionStatus,
  EventLogEntry,
  TelemetryHistoryPoint,
  ActiveReportItem,
  VacuumIntegrationState,
  VacuumDispatchRecord,
  JanitorAlertConfig,
  JanitorAlertRecord,
} from './types';
import { serialManager, INITIAL_TELEMETRY, isWebSerialSupported } from './services/serialManager';
import {
  loadJanitorAlertConfig,
  saveJanitorAlertConfig,
  dispatchJanitorAlert,
} from './services/janitorAlertManager';
import {
  esp32MopManager,
  Esp32TelemetryState,
  INITIAL_ESP32_TELEMETRY,
} from './services/esp32MopManager';
import { BackgroundVideo } from './components/BackgroundVideo';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { HomePage } from './pages/HomePage';
import { DashboardPage } from './pages/DashboardPage';
import { ReportPage } from './pages/ReportPage';
import { HowItWorksPage } from './pages/HowItWorksPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { AlayaChatbot } from './components/AlayaChatbot';
import { LanguageProvider } from './i18n/LanguageContext';
import { NavSectionId } from './config/siteContent';
import {
  loadStoredTelemetryHistory,
  saveTelemetryHistory,
  incrementWetEventCount,
  recordSessionSnapshot,
} from './services/historyStore';

function AppContent() {
  const [activeTab, setActiveTab] = useState<'home' | 'dashboard' | 'report' | 'how-it-works' | 'privacy'>('home');
  const [telemetry, setTelemetry] = useState<AlayaTelemetry>(INITIAL_TELEMETRY);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('disconnected');
  const [history, setHistory] = useState<TelemetryHistoryPoint[]>([]);
  const [eventLogs, setEventLogs] = useState<EventLogEntry[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [autoMopEnabled, setAutoMopEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('alaya_auto_mop') !== 'false';
    } catch {
      return true;
    }
  });
  const [mopDurationSec, setMopDurationSec] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('alaya_mop_duration');
      return saved !== null ? Number(saved) : 10;
    } catch {
      return 10;
    }
  });
  const [cooldownUntil, setCooldownUntil] = useState<number>(0);
  const [cooldownRemainingSec, setCooldownRemainingSec] = useState<number>(0);
  const [vacuumState, setVacuumState] = useState<VacuumIntegrationState>({
    configured: false,
    mode: 'unconfigured',
    region: 'in',
    online: false,
    battery: null,
    vacuumState: 'standby_dry_run',
    autoDockRemainingSec: 0,
    isDispatching: false,
    lastError: null,
    history: [],
  });
  const [mopTargetMode, setMopTargetMode] = useState<'esp32' | 'tuya'>(() => {
    try {
      const saved = localStorage.getItem('alaya_mop_target_mode');
      return saved === 'tuya' ? 'tuya' : 'esp32';
    } catch {
      return 'esp32';
    }
  });
  const [esp32BleName, setEsp32BleName] = useState<string | null>(null);
  const [esp32Telemetry, setEsp32Telemetry] = useState<Esp32TelemetryState>(INITIAL_ESP32_TELEMETRY);
  const [serialBaudRate, setSerialBaudRate] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem('alaya_serial_baud'));
      return saved === 9600 ? 9600 : 115200;
    } catch {
      return 115200;
    }
  });
  const prevWetRef = useRef<0 | 1>(INITIAL_TELEMETRY.wet);
  const sampleCounterRef = useRef<number>(0);
  const [janitorAlertConfig, setJanitorAlertConfig] = useState<JanitorAlertConfig>(() =>
    loadJanitorAlertConfig()
  );
  const [janitorAlertHistory, setJanitorAlertHistory] = useState<JanitorAlertRecord[]>([]);
  const [isSendingAlert, setIsSendingAlert] = useState<boolean>(false);
  const [janitorAlertError, setJanitorAlertError] = useState<string | null>(null);
  const [alertCooldownUntil, setAlertCooldownUntil] = useState<number>(0);
  const [alertCooldownRemainingSec, setAlertCooldownRemainingSec] = useState<number>(0);
  const lastAlertedBandRef = useRef<0 | 1 | 2>(0);
  const [activeReports, setActiveReports] = useState<ActiveReportItem[]>([
    {
      id: 'INC-2041',
      category: 'soap',
      categoryLabel: 'Soap Dispenser Empty',
      location: 'Ground Floor - Science Wing',
      notes: 'Left dispenser nozzle empty',
      time: '10:14 AM',
      timestamp: Date.now() - 360000,
      severity: 'medium',
      status: 'active',
    },
    {
      id: 'INC-1988',
      category: 'floor',
      categoryLabel: 'Wet / Slippery Floor',
      location: '1st Floor - Senior School Wing',
      notes: 'Water pooled near washbasin entry',
      time: '09:42 AM',
      timestamp: Date.now() - 1800000,
      severity: 'urgent',
      status: 'resolved',
    },
  ]);

  // Initialize seed or restored telemetry history and event logs
  useEffect(() => {
    const now = Date.now();
    const storedHistory = loadStoredTelemetryHistory();
    if (storedHistory.length > 0) {
      setHistory(storedHistory);
    } else {
      const seedPoints: TelemetryHistoryPoint[] = [];
      const baseCus = 26;

      for (let i = 12; i >= 0; i--) {
        const ptTime = new Date(now - i * 15000);
        const timeStr = ptTime.toTimeString().split(' ')[0];
        const noise = Math.sin(i * 0.8) * 4;
        const ptCus = Number(Math.max(15, Math.min(65, baseCus + noise)).toFixed(1));
        seedPoints.push({
          timeStr,
          timestamp: ptTime.getTime(),
          cus: ptCus,
          air: 28,
          visits: 4,
          band: ptCus >= 70 ? 2 : ptCus >= 40 ? 1 : 0,
        });
      }
      setHistory(seedPoints);
      saveTelemetryHistory(seedPoints);
    }

    // Initial event logs
    const initLogs: EventLogEntry[] = [
      {
        id: 'init-1',
        timestamp: new Date(now - 120000).toTimeString().split(' ')[0],
        rawText: 'ALAYA ready: firmware v2.4 initialized. MQ-135 warmed up.',
        type: 'serial_event',
      },
      {
        id: 'init-2',
        timestamp: new Date(now - 60000).toTimeString().split(' ')[0],
        rawText: 'LCD address 0x27 initialized. 16x2 I2C display online.',
        type: 'serial_event',
      },
      {
        id: 'init-3',
        timestamp: new Date().toTimeString().split(' ')[0],
        rawText: 'OK: Telemetry stream online. Ready for Web Serial host.',
        type: 'serial_event',
      },
    ];
    setEventLogs(initLogs);

    // Configure serial manager callbacks
    serialManager.setCallbacks(
      (data: AlayaTelemetry) => {
        setTelemetry(data);
        const timeStr = new Date().toTimeString().split(' ')[0];
        setHistory((prev) => {
          const next = [
            ...prev,
            {
              timeStr,
              timestamp: Date.now(),
              cus: data.cus,
              air: data.air,
              visits: data.visits,
              band: data.band,
            },
          ].slice(-60);
          saveTelemetryHistory(next);
          sampleCounterRef.current += 1;
          if (sampleCounterRef.current % 10 === 0) {
            recordSessionSnapshot(next);
          }
          return next;
        });
      },
      (logEntry: EventLogEntry) => {
        setEventLogs((prev) => [logEntry, ...prev].slice(0, 80));
      },
      (status: ConnectionStatus) => {
        setConnectionStatus(status);
        if (status === 'connected') {
          showToast('ALAYA box connected via Web Serial!');
        } else if (status === 'simulated') {
          showToast('Demo Simulator active: emulating live Arduino data');
        } else if (status === 'disconnected') {
          showToast('ALAYA box disconnected');
        }
      }
    );

    return () => {
      serialManager.disconnect();
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  }, []);

  const refreshVacuumStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/vacuum/status');
      const text = await res.text();
      let data: any = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        data = null;
      }
      if (!data || res.status === 404) {
        setVacuumState((prev) => ({
          ...prev,
          lastError:
            'Vacuum backend API not reachable on this URL (HTTP ' +
            res.status +
            '). Use the AI Studio Development Preview tab (ais-dev-...), not the static Shared URL.',
        }));
        return;
      }
      setVacuumState((prev) => ({
        ...prev,
        configured: Boolean(data.configured),
        mode: data.mode || 'unconfigured',
        region: data.region || prev.region,
        online: Boolean(data.online),
        battery: typeof data.battery === 'number' ? data.battery : null,
        vacuumState: data.vacuumState || prev.vacuumState,
        autoDockRemainingSec:
          typeof data.autoDockRemainingSec === 'number' && data.autoDockRemainingSec > 0
            ? data.autoDockRemainingSec
            : prev.autoDockRemainingSec,
        lastError: data.error || null,
        history:
          Array.isArray(data.history) && data.history.length > 0 ? data.history : prev.history,
      }));
    } catch {
      // Backend might be restarting
    }
  }, []);

  useEffect(() => {
    if (mopTargetMode === 'tuya') {
      refreshVacuumStatus();
    }
  }, [refreshVacuumStatus, mopTargetMode]);

  const handleChangeMopTargetMode = useCallback((mode: 'esp32' | 'tuya') => {
    setMopTargetMode(mode);
    setVacuumState((prev) => ({ ...prev, lastError: null }));
    try {
      localStorage.setItem('alaya_mop_target_mode', mode);
    } catch {
      // Ignore storage error
    }
  }, []);

  useEffect(() => {
    esp32MopManager.setCallbacks(
      (nextState, rawLine) => {
        setEsp32Telemetry(nextState);
        if (
          nextState.robotState === 'STOPPED' ||
          nextState.robotState === 'COMPLETED' ||
          nextState.robotState === 'ERROR'
        ) {
          setVacuumState((prev) => ({
            ...prev,
            vacuumState: nextState.robotState.toLowerCase(),
            autoDockRemainingSec: 0,
          }));
        }
        if (/STATE:(AUTO_MOP|SCANNING|REVERSING|STOPPED|ERROR|COMPLETED)/i.test(rawLine)) {
          serialManager.logEvent(`ESP32 BLE: ${rawLine}`, 'system');
        }
      },
      () => {
        setEsp32BleName(null);
        setEsp32Telemetry({ ...INITIAL_ESP32_TELEMETRY, robotState: 'STOPPED', remainingTimeSec: 0 });
        setVacuumState((prev) => ({ ...prev, autoDockRemainingSec: 0 }));
        showToast('ESP32 Bluetooth disconnected — robot entered safe STOP');
        serialManager.logEvent('EVENT: ESP32 Bluetooth disconnected (Safe Stop)', 'system');
      }
    );
  }, [showToast]);

  const handleConnectEsp32Ble = useCallback(async () => {
    setVacuumState((prev) => ({ ...prev, isDispatching: true, lastError: null }));
    try {
      const name = await esp32MopManager.connectBle();
      setEsp32BleName(name);
      setVacuumState((prev) => ({ ...prev, isDispatching: false, lastError: null }));
      showToast(`Connected to ${name}`);
      serialManager.logEvent(`EVENT: Connected ESP32 BLE (${name})`, 'system');
    } catch (err: any) {
      const errMsg = err?.message || 'Bluetooth connection cancelled or failed.';
      setVacuumState((prev) => ({ ...prev, isDispatching: false, lastError: errMsg }));
      showToast(errMsg);
    }
  }, [showToast]);

  const handleDisconnectEsp32Ble = useCallback(() => {
    esp32MopManager.disconnectBle();
    setEsp32BleName(null);
    setEsp32Telemetry(INITIAL_ESP32_TELEMETRY);
    showToast('ESP32 Bluetooth disconnected');
    serialManager.logEvent('EVENT: ESP32 Bluetooth disconnected', 'system');
  }, [showToast]);

  const handleStartCleaningEsp32 = useCallback(async () => {
    setVacuumState((prev) => ({ ...prev, isDispatching: true, lastError: null }));
    try {
      const msg = await esp32MopManager.startCleaning(120);
      const deviceName = esp32MopManager.getBleDeviceName() || 'ALAYA-MOP-ESP32';
      setEsp32BleName(deviceName);
      setEsp32Telemetry((prev) => ({
        ...prev,
        robotState: 'AUTO_MOP',
        mopRelayOn: true,
        remainingTimeSec: prev.remainingTimeSec && prev.remainingTimeSec > 0 ? prev.remainingTimeSec : 120,
      }));
      setVacuumState((prev) => ({
        ...prev,
        isDispatching: false,
        vacuumState: 'auto_mop',
        lastError: null,
      }));
      showToast('Cleaning started (120s autonomous mode)');
      serialManager.logEvent(`EVENT: ${msg}`, 'system');
    } catch (err: any) {
      const errMsg = err?.message || 'Failed to connect or start ALAYA-MOP-ESP32.';
      setEsp32BleName(esp32MopManager.getBleDeviceName());
      setVacuumState((prev) => ({ ...prev, isDispatching: false, lastError: errMsg }));
      showToast(errMsg);
      serialManager.logEvent(`ERROR: ${errMsg}`, 'system');
    }
  }, [showToast]);

  const handleStopCleaningEsp32 = useCallback(async () => {
    try {
      const msg = await esp32MopManager.emergencyStop();
      setEsp32Telemetry((prev) => ({
        ...prev,
        robotState: 'STOPPED',
        mopRelayOn: false,
        remainingTimeSec: 0,
      }));
      setVacuumState((prev) => ({
        ...prev,
        isDispatching: false,
        vacuumState: 'stopped',
        autoDockRemainingSec: 0,
        lastError: null,
      }));
      showToast('EMERGENCY STOP confirmed by ESP32');
      serialManager.logEvent(`EVENT: ${msg}`, 'system');
    } catch (err: any) {
      const errMsg = err?.message || 'Failed to send MOP_STOP to ESP32.';
      setVacuumState((prev) => ({ ...prev, isDispatching: false, lastError: errMsg }));
      showToast(errMsg);
    }
  }, [showToast]);

  useEffect(() => {
    if (vacuumState.autoDockRemainingSec <= 0) return;
    const timer = setInterval(() => {
      setVacuumState((prev) => {
        if (prev.autoDockRemainingSec <= 1) {
          setTimeout(async () => {
            if (mopTargetMode === 'esp32') {
              try {
                const msg = await esp32MopManager.emergencyStop();
                const entry: VacuumDispatchRecord = {
                  id: `esp32-${Date.now()}`,
                  timestamp: new Date().toTimeString().split(' ')[0],
                  triggerSource: 'auto_timer',
                  action: 'dock',
                  mode: 'esp32',
                  ok: true,
                  message: msg,
                };
                setVacuumState((s) => ({
                  ...s,
                  vacuumState: 'stopped',
                  history: [entry, ...s.history].slice(0, 10),
                }));
              } catch {
                // Handled by ESP32 hardware 120s timer
              }
              return;
            }
            try {
              const dockRes = await fetch('/api/vacuum/dock', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ triggerSource: 'auto_timer' }),
              });
              const dockData = await dockRes.json().catch(() => null);
              if (dockData?.entry) {
                setVacuumState((s) => ({
                  ...s,
                  history:
                    Array.isArray(dockData.history) && dockData.history.length > 1
                      ? dockData.history
                      : [dockData.entry, ...s.history.filter((h) => h.id !== dockData.entry.id)].slice(0, 10),
                }));
              }
            } catch {
              // Ignore network hiccup
            }
            refreshVacuumStatus();
            showToast('Auto-Dock timer finished: Agaro Alpha Pro returning to dock');
          }, 400);
          return { ...prev, autoDockRemainingSec: 0 };
        }
        return { ...prev, autoDockRemainingSec: prev.autoDockRemainingSec - 1 };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [vacuumState.autoDockRemainingSec, refreshVacuumStatus, showToast, mopTargetMode]);

  useEffect(() => {
    if (cooldownUntil <= Date.now()) {
      setCooldownRemainingSec(0);
      return;
    }
    const updateRemaining = () => {
      const diff = Math.max(0, Math.ceil((cooldownUntil - Date.now()) / 1000));
      setCooldownRemainingSec(diff);
    };
    updateRemaining();
    const timer = setInterval(updateRemaining, 1000);
    return () => clearInterval(timer);
  }, [cooldownUntil]);

  const handleToggleAutoMop = () => {
    setAutoMopEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('alaya_auto_mop', String(next));
      } catch {
        // Ignore storage error
      }
      showToast(next ? 'Auto-Mop on Wet Floor ARMED' : 'Auto-Mop on Wet Floor PAUSED');
      return next;
    });
  };

  const handleChangeMopDuration = (sec: number) => {
    setMopDurationSec(sec);
    try {
      localStorage.setItem('alaya_mop_duration', String(sec));
    } catch {
      // Ignore storage error
    }
  };

  const fetchVacuumApi = useCallback(
    async (url: string, options?: RequestInit, retries = 1): Promise<any> => {
      try {
        const res = await fetch(url, options);
        const text = await res.text();
        let data: any = null;
        try {
          data = text ? JSON.parse(text) : {};
        } catch {
          if (retries > 0 && res.status >= 500) {
            await new Promise((r) => setTimeout(r, 900));
            return fetchVacuumApi(url, options, retries - 1);
          }
          throw new Error(
            `Backend returned HTTP ${res.status} (not JSON). Refresh the Dev Preview page if you just updated the app.`
          );
        }
        return data;
      } catch (err: any) {
        if (retries > 0 && (err?.name === 'TypeError' || /fetch|network/i.test(err?.message || ''))) {
          await new Promise((r) => setTimeout(r, 900));
          return fetchVacuumApi(url, options, retries - 1);
        }
        throw err;
      }
    },
    []
  );

  const triggerMopDispatch = useCallback(
    async (source: 'auto_wet' | 'manual') => {
      setVacuumState((prev) => ({ ...prev, isDispatching: true, lastError: null }));
      if (source === 'auto_wet') {
        setCooldownUntil(Date.now() + 300_000);
      }

      if (mopTargetMode === 'esp32') {
        try {
          const msg = await esp32MopManager.startCleaning(120);
          setEsp32BleName(esp32MopManager.getBleDeviceName());
          setVacuumState((prev) => ({
            ...prev,
            isDispatching: false,
            vacuumState: 'auto_mop',
            lastError: null,
          }));
          showToast('Wet Floor! ALAYA ESP32 Cleaning Started (120s)');
          serialManager.logEvent(`EVENT: ${msg}`, 'system');
        } catch (err: any) {
          const errMsg = err?.message || 'Failed to start ALAYA-MOP-ESP32';
          setVacuumState((prev) => ({ ...prev, isDispatching: false, lastError: errMsg }));
          serialManager.logEvent(`ERROR: ${errMsg}`, 'system');
        }
        return;
      }

      try {
        const data = await fetchVacuumApi(
          '/api/vacuum/mop',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ triggerSource: source, durationSec: mopDurationSec }),
          },
          1
        );

        setVacuumState((prev) => ({
          ...prev,
          isDispatching: false,
          configured: Boolean(data.configured),
          autoDockRemainingSec:
            typeof data.autoDockRemainingSec === 'number' ? data.autoDockRemainingSec : 0,
          lastError: data.ok ? null : data.error || 'Dispatch failed',
          history:
            Array.isArray(data.history) && data.history.length > 1
              ? data.history
              : data.entry
              ? [data.entry, ...prev.history].slice(0, 10)
              : prev.history,
        }));

        if (data.ok) {
          const durSuffix = mopDurationSec > 0 ? ` (${mopDurationSec}s -> Auto-Dock)` : '';
          const msg = data.dryRun
            ? `Agaro Mop triggered${durSuffix} (Dry-Run)`
            : source === 'auto_wet'
            ? `Wet Floor! Agaro Mop Started${durSuffix}`
            : `Agaro Alpha Pro Mop Started${durSuffix}`;
          showToast(msg);
          serialManager.logEvent(
            `EVENT: Agaro Alpha Pro Mop ${data.dryRun ? 'dry-run' : 'dispatched'}${durSuffix} (${source})`,
            'system'
          );
        } else {
          showToast(`Agaro Mop Error: ${data.error || 'Command failed'}`);
          serialManager.logEvent(`ERROR: Agaro Alpha Pro dispatch failed - ${data.error}`, 'system');
        }
      } catch (err: any) {
        const msg = err?.message || 'Failed to reach ALAYA vacuum backend';
        setVacuumState((prev) => ({
          ...prev,
          isDispatching: false,
          lastError: msg,
        }));
        showToast(msg);
        serialManager.logEvent(`ERROR: ${msg}`, 'system');
      }
    },
    [showToast, mopDurationSec, fetchVacuumApi, mopTargetMode]
  );

  const handleReturnDock = async () => {
    setVacuumState((prev) => ({ ...prev, isDispatching: true, lastError: null }));

    if (mopTargetMode === 'esp32') {
      await handleStopCleaningEsp32();
      return;
    }

    try {
      const data = await fetchVacuumApi(
        '/api/vacuum/dock',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ triggerSource: 'manual' }),
        },
        1
      );
      setVacuumState((prev) => ({
        ...prev,
        isDispatching: false,
        autoDockRemainingSec: 0,
        lastError: data.ok ? null : data.error || 'Dock command failed',
        history:
          Array.isArray(data.history) && data.history.length > 1
            ? data.history
            : data.entry
            ? [data.entry, ...prev.history].slice(0, 10)
            : prev.history,
      }));
      showToast(data.dryRun ? 'Return-to-Dock logged (Dry-Run)' : 'Agaro Alpha Pro returning to dock');
      serialManager.logEvent('EVENT: Agaro Alpha Pro Return-to-Dock triggered', 'system');
    } catch (err: any) {
      const msg = err?.message || 'Network error reaching ALAYA vacuum backend';
      setVacuumState((prev) => ({
        ...prev,
        isDispatching: false,
        lastError: msg,
      }));
      showToast(msg);
    }
  };

  // Automatic rising-edge trigger: when floor transitions DRY (0) -> WET (1)
  useEffect(() => {
    const prevWet = prevWetRef.current;
    prevWetRef.current = telemetry.wet;

    if (prevWet === 0 && telemetry.wet === 1) {
      incrementWetEventCount();
      if (autoMopEnabled && Date.now() >= cooldownUntil) {
        triggerMopDispatch('auto_wet');
      }
    }
  }, [telemetry.wet, autoMopEnabled, cooldownUntil, triggerMopDispatch]);

  useEffect(() => {
    if (alertCooldownUntil <= Date.now()) {
      setAlertCooldownRemainingSec(0);
      return;
    }
    const updateAlertRem = () => {
      setAlertCooldownRemainingSec(
        Math.max(0, Math.ceil((alertCooldownUntil - Date.now()) / 1000))
      );
    };
    updateAlertRem();
    const timer = setInterval(updateAlertRem, 1000);
    return () => clearInterval(timer);
  }, [alertCooldownUntil]);

  const handleChangeJanitorAlertConfig = useCallback((next: JanitorAlertConfig) => {
    setJanitorAlertConfig(next);
    setJanitorAlertError(null);
    saveJanitorAlertConfig(next);
  }, []);

  const handleTriggerJanitorAlert = useCallback(
    async (source: 'auto_yellow' | 'auto_red' | 'test', snapshot: AlayaTelemetry) => {
      setIsSendingAlert(true);
      setJanitorAlertError(null);
      if (source !== 'test') {
        setAlertCooldownUntil(Date.now() + 300_000);
      }

      const record = await dispatchJanitorAlert(janitorAlertConfig, snapshot, source);
      setIsSendingAlert(false);
      setJanitorAlertHistory((prev) => [record, ...prev].slice(0, 10));

      if (record.ok) {
        showToast(
          source === 'test'
            ? 'Test alert sent to ntfy phone app!'
            : `Janitor Alert (${snapshot.band === 2 ? 'RED' : 'YELLOW'}): ${record.message}`
        );
        serialManager.logEvent(`ALERT: ${record.message}`, 'system');
      } else {
        setJanitorAlertError(record.message);
        if (source === 'test') {
          showToast(record.message);
        }
        serialManager.logEvent(`ALERT ERROR: ${record.message}`, 'system');
      }
    },
    [janitorAlertConfig, showToast]
  );

  // Automatic Yellow / Red CUS Score Janitor Alert Trigger
  useEffect(() => {
    const band = telemetry.band;
    if (band === 0) {
      lastAlertedBandRef.current = 0;
      return;
    }
    if (!janitorAlertConfig.enabled) return;
    if (band < janitorAlertConfig.triggerMinBand) return;

    const isEscalation = band > lastAlertedBandRef.current;
    const cooldownDone = Date.now() >= alertCooldownUntil;
    if (isEscalation || cooldownDone) {
      lastAlertedBandRef.current = band;
      handleTriggerJanitorAlert(band === 2 ? 'auto_red' : 'auto_yellow', telemetry);
    }
  }, [
    telemetry,
    janitorAlertConfig.enabled,
    janitorAlertConfig.triggerMinBand,
    alertCooldownUntil,
    handleTriggerJanitorAlert,
  ]);

  const handleChangeSerialBaudRate = useCallback((baud: number) => {
    setSerialBaudRate(baud);
    try {
      localStorage.setItem('alaya_serial_baud', String(baud));
    } catch {
      // Ignore storage error
    }
  }, []);

  const handleConnectBox = async () => {
    try {
      await serialManager.connect(serialBaudRate);
    } catch (err: any) {
      showToast(err.message || 'Connection failed');
    }
  };

  const handleDisconnectBox = async () => {
    recordSessionSnapshot(history);
    await serialManager.disconnect();
  };

  const handleStartSimulator = () => {
    serialManager.startSimulator();
  };

  const handleNavigate = (tab: 'home' | 'dashboard' | 'report' | 'how-it-works' | 'privacy') => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectSection = useCallback((sectionId: NavSectionId | 'book-a-demo' | string) => {
    setActiveTab('home');
    requestAnimationFrame(() => {
      setTimeout(() => {
        if (sectionId === 'home') {
          window.scrollTo({ top: 0, behavior: 'smooth' });
          return;
        }
        const target = document.getElementById(sectionId);
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 40);
    });
  }, []);

  const handleClearLogs = () => {
    setEventLogs([]);
  };

  const handleAddReport = (newReport: ActiveReportItem) => {
    setActiveReports((prev) => [newReport, ...prev]);
    showToast(`New Report Logged: ${newReport.categoryLabel}`);
    setTelemetry((prev) => {
      const nextCus = Math.min(100, Number((prev.cus + 25).toFixed(1)));
      const nextBand = nextCus >= 70 ? 2 : nextCus >= 40 ? 1 : 0;
      return {
        ...prev,
        reports: prev.reports + 1,
        cus: nextCus,
        band: nextBand,
      };
    });
  };

  const handleResolveReport = (reportId: string) => {
    setActiveReports((prev) =>
      prev.map((r) => (r.id === reportId ? { ...r, status: 'resolved' as const } : r))
    );
    showToast(`Report #${reportId} marked as resolved!`);
    serialManager.logEvent(`Incident #${reportId} marked RESOLVED by facility staff.`, 'system');
    setTelemetry((prev) => {
      const nextCus = Math.max(10, Number((prev.cus - 15).toFixed(1)));
      const nextBand = nextCus >= 70 ? 2 : nextCus >= 40 ? 1 : 0;
      return {
        ...prev,
        reports: Math.max(0, prev.reports - 1),
        cus: nextCus,
        band: nextBand,
      };
    });
  };

  return (
    <div className="relative min-h-screen text-white flex flex-col font-sans">
      {/* Full-screen Background Video with darker rgba(6, 11, 28, 0.92) overlay */}
      <BackgroundVideo />

      {/* Top Navigation Bar */}
      <Navbar activeTab={activeTab} onSelectSection={handleSelectSection} />

      {/* Toast Notification Banner */}
      {toastMessage && (
        <div className="fixed bottom-6 left-6 z-50 px-4 py-2.5 rounded-xl bg-[#101C40] border border-[#2F86FF]/60 text-white font-mono text-xs shadow-2xl flex items-center gap-2 animate-bounce">
          <span className="w-2 h-2 rounded-full bg-[#C6F432]" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Page Content Body */}
      <main className="flex-1">
        {activeTab === 'home' && (
          <HomePage
            onNavigate={handleNavigate}
            onScrollToSection={handleSelectSection}
          />
        )}

        {activeTab === 'dashboard' && (
          <DashboardPage
            telemetry={telemetry}
            history={history}
            eventLogs={eventLogs}
            connectionStatus={connectionStatus}
            activeReports={activeReports}
            onResolveReport={handleResolveReport}
            onNavigateToReport={() => handleNavigate('report')}
            onConnect={handleConnectBox}
            onDisconnect={handleDisconnectBox}
            onStartSimulator={handleStartSimulator}
            onClearLogs={handleClearLogs}
            autoMopEnabled={autoMopEnabled}
            onToggleAutoMop={handleToggleAutoMop}
            mopDurationSec={mopDurationSec}
            onChangeMopDuration={handleChangeMopDuration}
            cooldownRemainingSec={cooldownRemainingSec}
            onResetCooldown={() => setCooldownUntil(0)}
            onTriggerMop={triggerMopDispatch}
            onReturnDock={handleReturnDock}
            onRefreshVacuumStatus={refreshVacuumStatus}
            vacuumState={vacuumState}
            mopTargetMode={mopTargetMode}
            onChangeMopTargetMode={handleChangeMopTargetMode}
            esp32BleName={esp32BleName}
            esp32Telemetry={esp32Telemetry}
            onConnectEsp32Ble={handleConnectEsp32Ble}
            onDisconnectEsp32Ble={handleDisconnectEsp32Ble}
            onStartCleaningEsp32={handleStartCleaningEsp32}
            onStopCleaningEsp32={handleStopCleaningEsp32}
            serialBaudRate={serialBaudRate}
            onChangeSerialBaudRate={handleChangeSerialBaudRate}
            janitorAlertConfig={janitorAlertConfig}
            onChangeJanitorAlertConfig={handleChangeJanitorAlertConfig}
            onSendTestAlert={() => handleTriggerJanitorAlert('test', telemetry)}
            isSendingAlert={isSendingAlert}
            janitorAlertError={janitorAlertError}
            janitorAlertHistory={janitorAlertHistory}
            alertCooldownRemainingSec={alertCooldownRemainingSec}
            onResetAlertCooldown={() => setAlertCooldownUntil(0)}
          />
        )}

        {activeTab === 'report' && (
          <ReportPage
            connectionStatus={connectionStatus}
            onNavigateToDashboard={() => handleNavigate('dashboard')}
            onSubmitReport={handleAddReport}
          />
        )}

        {activeTab === 'how-it-works' && <HowItWorksPage />}

        {activeTab === 'privacy' && <PrivacyPage />}
      </main>

      {/* Footer */}
      <Footer onSelectSection={handleSelectSection} />

      {/* ALAYA Interactive Chatbot & Toggleable Mascot */}
      <AlayaChatbot
        telemetry={telemetry}
        history={history}
        connectionStatus={connectionStatus}
        activeReports={activeReports}
        eventLogs={eventLogs}
        vacuumState={vacuumState}
      />
    </div>
  );
}

export default function App() {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
}
