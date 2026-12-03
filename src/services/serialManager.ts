import { AlayaTelemetry, ConnectionStatus, EventLogEntry } from '../types';

export const isWebSerialSupported = (): boolean => {
  return typeof navigator !== 'undefined' && 'serial' in (navigator as any);
};

export const CLEANING_RESULTS: Record<number, { title: string; description: string; isVerified: boolean }> = {
  0: {
    title: 'No Clean Logged Yet',
    description: 'Awaiting scheduled sanitation cycle',
    isVerified: false,
  },
  1: {
    title: 'VERIFIED',
    description: 'Chemical VOC spike confirmed & settled. Genuine disinfection achieved.',
    isVerified: true,
  },
  2: {
    title: 'Too Quick (Rejected)',
    description: 'Mop action was under 45s minimum contact threshold. Sanitizer contact time insufficient.',
    isVerified: false,
  },
  3: {
    title: "Didn't Settle (Rejected)",
    description: 'Chemical vapour dispersal did not stabilize. Room may not have been properly aired or mopped.',
    isVerified: false,
  },
  4: {
    title: 'Register Tick Only (Rejected)',
    description: 'Manual clean marked without any chemical disinfectant detected by the sensor array.',
    isVerified: false,
  },
};

// Default initial state
export const INITIAL_TELEMETRY: AlayaTelemetry = {
  cus: 24.5,
  band: 0,
  air: 28,
  gas: 410,
  visits: 4,
  reports: 0,
  wet: 0,
  supply: 90,
  mop: 0,
  verified: 1,
  check: 0,
  result: 1,
  mins: -1,
  timestamp: Date.now(),
};

export const ALAYA_HARDWARE_SKETCH = `// ALAYA Sensor Box Sketch (MQ-137 Ammonia + Water Sensor)
// Wiring: MQ-137 AO -> A0 | Water Sensor S -> A1 | Baud: 115200
#define MQ137_PIN A0
#define WATER_PIN A1

int baselineGas = 180; // Adjust or click "Recalibrate clean air" in Dashboard
int reports = 0;

void setup() {
  Serial.begin(115200); // If your board uses 9600, switch Baud dropdown to 9600
  delay(800);
  Serial.println("ALAYA ready: MQ-137 + Water Sensor online");
}

void loop() {
  if (Serial.available()) {
    String cmd = Serial.readStringUntil('\\n');
    cmd.trim();
    if (cmd == "RECAL") { baselineGas = analogRead(MQ137_PIN); }
    else if (cmd == "REPORT") { reports++; }
    else if (cmd == "RESETREPORTS") { reports = 0; }
  }

  int gasRaw = analogRead(MQ137_PIN);      // 0..1023 (or 0..4095 on ESP32)
  int waterRaw = analogRead(WATER_PIN);    // >180 means floor/sensor is wet
  int wet = (waterRaw >= 180) ? 1 : 0;

  int air = map(constrain(gasRaw - baselineGas, 0, 500), 0, 500, 10, 100);
  float cus = 0.25 * air + 0.20 * min(100, reports * 25) + 0.15 * (wet * 100);
  int band = (cus >= 70) ? 2 : (cus >= 40) ? 1 : 0;

  Serial.print("{\\"cus\\":"); Serial.print(cus, 1);
  Serial.print(",\\"band\\":"); Serial.print(band);
  Serial.print(",\\"air\\":"); Serial.print(air);
  Serial.print(",\\"gas\\":"); Serial.print(gasRaw);
  Serial.print(",\\"wet\\":"); Serial.print(wet);
  Serial.print(",\\"reports\\":"); Serial.print(reports);
  Serial.println("}");

  delay(800);
}`;

export class SerialManager {
  private port: any = null;
  private reader: any = null;
  private readableStreamClosed: Promise<void> | null = null;
  private keepReading = false;
  private onTelemetryCallback: ((data: AlayaTelemetry) => void) | null = null;
  private onEventCallback: ((entry: EventLogEntry) => void) | null = null;
  private onStatusChangeCallback: ((status: ConnectionStatus) => void) | null = null;

  // Live hardware tracking
  private liveConnectedAt = Date.now();
  private liveGasBaseline: number | null = null;
  private lastBaudRate = 115200;

  // Simulator state
  private isSimulating = false;
  private simTimer: any = null;
  private simState: AlayaTelemetry = { ...INITIAL_TELEMETRY };
  private lastLiveTelemetry: AlayaTelemetry = { ...INITIAL_TELEMETRY };
  private simTimeMinutes = 18;

  constructor() {
    this.simState = { ...INITIAL_TELEMETRY };
  }

  public setCallbacks(
    onTelemetry: (data: AlayaTelemetry) => void,
    onEvent: (entry: EventLogEntry) => void,
    onStatusChange: (status: ConnectionStatus) => void
  ) {
    this.onTelemetryCallback = onTelemetry;
    this.onEventCallback = onEvent;
    this.onStatusChangeCallback = onStatusChange;
  }

  public async connect(baudRate = 115200): Promise<boolean> {
    if (!isWebSerialSupported()) {
      throw new Error('Web Serial API is not supported in this browser. Please use Chrome or Edge on desktop.');
    }

    try {
      this.onStatusChangeCallback?.('connecting');
      const navSerial = (navigator as any).serial;
      this.port = await navSerial.requestPort();
      await this.port.open({ baudRate });

      this.lastBaudRate = baudRate;
      this.liveConnectedAt = Date.now();
      this.liveGasBaseline = null;
      this.lastLiveTelemetry = {
        ...INITIAL_TELEMETRY,
        cus: 12.0,
        band: 0,
        air: 15,
        gas: 200,
        visits: 0,
        reports: 0,
        wet: 0,
        supply: 100,
        mop: 0,
        verified: 0,
        check: 0,
        result: 0,
        mins: 30,
        timestamp: Date.now(),
      };

      this.keepReading = true;
      this.onStatusChangeCallback?.('connected');
      this.logEvent(`ALAYA ready: Web Serial port opened at ${baudRate} baud`, 'system');

      // Stop simulator if it was active
      this.stopSimulator();

      this.startReadingLoop();
      return true;
    } catch (err: any) {
      this.onStatusChangeCallback?.('disconnected');
      if (err.name === 'NotFoundError') {
        this.logEvent('Serial port selection cancelled by user', 'system');
        return false;
      }
      this.logEvent(`Serial connection error: ${err.message || err}`, 'system');
      throw err;
    }
  }

  private async startReadingLoop() {
    let lineBuffer = '';

    while (this.port?.readable && this.keepReading) {
      const textDecoder = new (window as any).TextDecoderStream();
      this.readableStreamClosed = this.port.readable.pipeTo(textDecoder.writable);
      this.reader = textDecoder.readable.getReader();

      try {
        while (true) {
          const { value, done } = await this.reader.read();
          if (done) break;
          if (value) {
            lineBuffer += value;
            const lines = lineBuffer.split(/\r?\n/);
            lineBuffer = lines.pop() || ''; // Keep unfinished chunk

            for (const line of lines) {
              const cleanLine = line.trim();
              if (cleanLine) {
                this.processIncomingLine(cleanLine);
              }
            }
          }
        }
      } catch (err: any) {
        if (this.keepReading) {
          this.logEvent(`Read stream warning: ${err.message}`, 'system');
        }
      } finally {
        try {
          this.reader?.releaseLock();
        } catch {
          // Ignore
        }
      }
    }
  }

  private parseBinaryFlag(val: unknown): 0 | 1 | null {
    if (val === undefined || val === null) return null;
    if (typeof val === 'boolean') return val ? 1 : 0;
    if (typeof val === 'number') return val > 0 ? 1 : 0;
    if (typeof val === 'string') {
      const s = val.trim().toLowerCase();
      if (['1', 'true', 'wet', 'yes', 'on', 'high'].includes(s)) return 1;
      if (['0', 'false', 'dry', 'no', 'off', 'low'].includes(s)) return 0;
      const num = Number(s);
      if (!Number.isNaN(num)) return num > 0 ? 1 : 0;
    }
    return null;
  }

  /**
   * Handles both digital (0/1 or WET/DRY) and analog (0..1023 / 0..4095) water sensors.
   */
  private parseWaterValue(val: unknown): 0 | 1 | null {
    if (val === undefined || val === null) return null;
    if (typeof val === 'number') {
      if (val === 0 || val === 1) return val;
      return val >= 180 ? 1 : 0;
    }
    if (typeof val === 'string') {
      const s = val.trim().toLowerCase();
      if (['wet', 'true', 'yes', 'on', 'high'].includes(s)) return 1;
      if (['dry', 'false', 'no', 'off', 'low'].includes(s)) return 0;
      const num = Number(s);
      if (!Number.isNaN(num)) {
        if (num === 0 || num === 1) return num as 0 | 1;
        return num >= 180 ? 1 : 0;
      }
    }
    return this.parseBinaryFlag(val);
  }

  private gasToAirScore(gasRaw: number): number {
    const maxAdc = gasRaw > 1023 ? 4095 : 1023;
    const baseline =
      this.liveGasBaseline !== null ? this.liveGasBaseline : Math.round(maxAdc * 0.18);
    const span = Math.round(maxAdc * 0.55);
    const ratio = Math.max(0, gasRaw - baseline) / Math.max(1, span);
    return Math.min(100, Math.max(8, Math.round(12 + ratio * 88)));
  }

  private computeCusAndBand(telemetry: AlayaTelemetry): AlayaTelemetry {
    const elapsedMins = Math.min(45, (Date.now() - this.liveConnectedAt) / 60000);
    const airTerm = telemetry.air;
    const reportsTerm = Math.min(100, telemetry.reports * 25);
    const floorTerm = telemetry.wet * 100;
    const soapTerm = Math.max(0, 100 - telemetry.supply);
    const visitsTerm = Math.min(100, telemetry.visits * 8);
    const timeTerm = Math.min(100, elapsedMins * 1.6);

    const calculatedCus =
      0.25 * airTerm +
      0.2 * reportsTerm +
      0.15 * timeTerm +
      0.15 * visitsTerm +
      0.15 * floorTerm +
      0.1 * soapTerm;

    const cusVal = Number(Math.min(100, Math.max(0, calculatedCus)).toFixed(1));
    const band: 0 | 1 | 2 = cusVal >= 70 ? 2 : cusVal >= 40 ? 1 : 0;
    const mins =
      band === 2
        ? 0
        : band === 1
        ? Math.max(1, Math.round((70 - cusVal) * 0.4))
        : Math.max(3, Math.round((40 - cusVal) * 0.7));

    return {
      ...telemetry,
      cus: cusVal,
      band,
      mins,
    };
  }

  private applyHardwarePatch(patch: Record<string, any>): AlayaTelemetry | null {
    const prev = this.lastLiveTelemetry;

    const toNum = (v: unknown): number | null => {
      if (typeof v === 'number' && !Number.isNaN(v)) return v;
      if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) return Number(v);
      return null;
    };

    const rawGas =
      toNum(patch.gas) ??
      toNum(patch.mq137) ??
      toNum(patch.mq_137) ??
      toNum(patch.mq135) ??
      toNum(patch.nh3) ??
      toNum(patch.ammonia) ??
      toNum(patch.ppm) ??
      toNum(patch.voc) ??
      toNum(patch.analog);

    const rawAir = toNum(patch.air) ?? toNum(patch.aqi) ?? toNum(patch.odor) ?? toNum(patch.odour);

    const wetExplicit = this.parseBinaryFlag(patch.wet ?? patch.floor ?? patch.wetFloor ?? patch.spill);
    const waterSensor = this.parseWaterValue(
      patch.water ?? patch.waterlevel ?? patch.waterLevel ?? patch.moisture ?? patch.rain ?? patch.probe
    );
    const wetFlag = wetExplicit !== null ? wetExplicit : waterSensor;

    const rawCus = toNum(patch.cus);
    const visitsVal = toNum(patch.visits);
    const reportsVal = toNum(patch.reports);
    const supplyVal = toNum(patch.supply);
    const mopFlag = this.parseBinaryFlag(patch.mop);
    const verifiedFlag = this.parseBinaryFlag(patch.verified);
    const checkFlag = this.parseBinaryFlag(patch.check);
    const resultVal = toNum(patch.result);
    const minsVal = toNum(patch.mins);
    const bandVal = toNum(patch.band);

    const hasAnyTelemetry =
      rawCus !== null ||
      rawGas !== null ||
      rawAir !== null ||
      wetFlag !== null ||
      visitsVal !== null ||
      reportsVal !== null ||
      supplyVal !== null ||
      mopFlag !== null;

    if (!hasAnyTelemetry) return null;

    const nextGas = rawGas !== null ? Math.round(rawGas) : prev.gas;
    const nextAir =
      rawAir !== null
        ? Math.min(100, Math.max(0, Math.round(rawAir)))
        : rawGas !== null
        ? this.gasToAirScore(nextGas)
        : prev.air;

    let next: AlayaTelemetry = {
      ...prev,
      gas: nextGas,
      air: nextAir,
      wet: wetFlag !== null ? wetFlag : prev.wet,
      visits: visitsVal !== null ? Math.max(0, Math.round(visitsVal)) : prev.visits,
      reports: reportsVal !== null ? Math.max(0, Math.round(reportsVal)) : prev.reports,
      supply: supplyVal !== null ? Math.min(100, Math.max(0, Math.round(supplyVal))) : prev.supply,
      mop: mopFlag !== null ? mopFlag : prev.mop,
      verified: verifiedFlag !== null ? verifiedFlag : prev.verified,
      check: checkFlag !== null ? checkFlag : prev.check,
      result:
        resultVal !== null && [0, 1, 2, 3, 4].includes(resultVal)
          ? (resultVal as 0 | 1 | 2 | 3 | 4)
          : prev.result,
      timestamp: Date.now(),
    };

    if (rawCus !== null) {
      const cusVal = Number(Math.min(100, Math.max(0, rawCus)).toFixed(1));
      next.cus = cusVal;
      next.band =
        bandVal === 0 || bandVal === 1 || bandVal === 2
          ? bandVal
          : cusVal >= 70
          ? 2
          : cusVal >= 40
          ? 1
          : 0;
      next.mins = minsVal !== null ? minsVal : next.band === 2 ? 0 : next.mins;
    } else {
      next = this.computeCusAndBand(next);
    }

    this.lastLiveTelemetry = next;
    this.onTelemetryCallback?.({ ...next });
    return next;
  }

  private processIncomingLine(line: string) {
    // 1. Standard or partial JSON packet from Arduino/ESP32
    if (line.startsWith('{') && line.endsWith('}')) {
      try {
        const parsed = JSON.parse(line);
        if (parsed && typeof parsed === 'object') {
          const updated = this.applyHardwarePatch(parsed);
          if (updated) return;
        }
      } catch {
        // Fall through to key-value / plain-text parser
      }
    }

    // 2. Key-Value plain-text lines (e.g. "MQ137: 512 | Water: 680", "gas=420, wet=1", "NH3: 45")
    const kvPatch: Record<string, any> = {};
    const kvRegex =
      /\b(cus|band|air|gas|mq137|mq_137|mq135|nh3|ammonia|ppm|voc|wet|floor|water|waterlevel|moisture|rain|spill|probe|visits|reports|supply|mop)\s*[:=]\s*([0-9]+(?:\.[0-9]+)?|wet|dry|true|false|high|low)\b/gi;
    let match: RegExpExecArray | null;
    while ((match = kvRegex.exec(line)) !== null) {
      const key = match[1].toLowerCase();
      const rawVal = match[2];
      const numVal = Number(rawVal);
      kvPatch[key] = Number.isNaN(numVal) ? rawVal : numVal;
    }

    // 3. Also detect wet/dry plain-text serial phrases
    if (kvPatch.wet === undefined && kvPatch.water === undefined) {
      if (/\b(floor[_\s-]*wet|wet[_\s-]*spill|wet[_\s-]*detected|water[_\s-]*detected|floor\s*=\s*wet)\b/i.test(line)) {
        kvPatch.wet = 1;
      } else if (/\b(floor[_\s-]*dry|no[_\s-]*water|floor\s*=\s*dry)\b/i.test(line)) {
        kvPatch.wet = 0;
      }
    }

    // 4. Support simple 2-number CSV: "gasRaw,waterRawOrWet" (e.g. "420,1" or "420,650")
    if (Object.keys(kvPatch).length === 0) {
      const csvMatch = line.match(/^\s*(\d{1,4})\s*,\s*(\d{1,4})\s*$/);
      if (csvMatch) {
        kvPatch.mq137 = Number(csvMatch[1]);
        kvPatch.water = Number(csvMatch[2]);
      }
    }

    if (Object.keys(kvPatch).length > 0) {
      const updated = this.applyHardwarePatch(kvPatch);
      if (updated) {
        this.logEvent(line, 'serial_event');
        return;
      }
    }

    // Handle non-telemetry lines (EVENT, OK, SMS, ALAYA ready, etc.)
    this.logEvent(line, 'serial_event');
  }

  public async sendCommand(cmd: string): Promise<boolean> {
    const cleanCmd = cmd.trim();
    const upper = cleanCmd.toUpperCase();

    if (this.isSimulating) {
      this.handleSimulatorCommand(cleanCmd);
      this.logEvent(`Sent command to simulator: "${cleanCmd}"`, 'command_sent');
      return true;
    }

    if (!this.port || !this.port.writable) {
      throw new Error('ALAYA hardware not connected. Connect via Web Serial or enable Demo Simulator.');
    }

    try {
      const textEncoder = new TextEncoder();
      const writer = this.port.writable.getWriter();
      await writer.write(textEncoder.encode(cleanCmd + '\n'));
      writer.releaseLock();
      this.logEvent(`Sent to Arduino (${this.lastBaudRate} baud): "${cleanCmd}"`, 'command_sent');

      // Mirror basic calibration/report commands locally if user's minimal DIY sketch doesn't reply with full JSON
      if (upper === 'RECAL') {
        this.liveGasBaseline = this.lastLiveTelemetry.gas;
        this.applyHardwarePatch({ gas: this.lastLiveTelemetry.gas });
      } else if (upper === 'REPORT') {
        this.applyHardwarePatch({ reports: this.lastLiveTelemetry.reports + 1 });
      } else if (upper === 'RESETREPORTS') {
        this.applyHardwarePatch({ reports: 0 });
      }

      return true;
    } catch (err: any) {
      this.logEvent(`Failed to send command "${cleanCmd}": ${err.message}`, 'system');
      throw err;
    }
  }

  public async disconnect(): Promise<void> {
    this.stopSimulator();
    this.keepReading = false;

    if (this.reader) {
      try {
        await this.reader.cancel();
      } catch {
        // Ignore
      }
      this.reader = null;
    }

    if (this.readableStreamClosed) {
      try {
        await this.readableStreamClosed;
      } catch {
        // Ignore
      }
      this.readableStreamClosed = null;
    }

    if (this.port) {
      try {
        await this.port.close();
      } catch (err: any) {
        console.error('Error closing port', err);
      }
      this.port = null;
    }

    this.onStatusChangeCallback?.('disconnected');
    this.logEvent('ALAYA box disconnected', 'system');
  }

  public logEvent(rawText: string, type: EventLogEntry['type'] = 'system') {
    const now = new Date();
    const timestamp =
      now.toTimeString().split(' ')[0] + '.' + String(now.getMilliseconds()).padStart(3, '0').slice(0, 2);
    const entry: EventLogEntry = {
      id: Math.random().toString(36).substring(2, 9),
      timestamp,
      rawText,
      type,
    };
    this.onEventCallback?.(entry);
  }

  // --- DEMO SIMULATOR FOR SCIENCE EXHIBITION & NON-SERIAL BROWSERS ---

  public startSimulator() {
    if (this.port) {
      this.disconnect();
    }
    this.isSimulating = true;
    this.onStatusChangeCallback?.('simulated');
    this.logEvent('Demo Simulator activated: Emulating Arduino Uno @ 115200 baud', 'system');
    this.logEvent('ALAYA ready: firmware v2.4 initialized. MQ-135 warmed up.', 'serial_event');

    this.simTimer = setInterval(() => {
      this.tickSimulator();
    }, 1000);
  }

  public stopSimulator() {
    if (this.simTimer) {
      clearInterval(this.simTimer);
      this.simTimer = null;
    }
    this.isSimulating = false;
  }

  private handleSimulatorCommand(cmd: string) {
    const upper = cmd.toUpperCase();
    if (upper === 'REPORT') {
      this.simState.reports += 1;
      this.logEvent('OK: User hygiene report logged (+1 report)', 'serial_event');
      this.logEvent('EVENT: user_report_buzz_alert_sent', 'serial_event');
    } else if (upper === 'RESETREPORTS') {
      this.simState.reports = 0;
      this.logEvent('OK: User reports reset to 0', 'serial_event');
    } else if (upper === 'CLEANED') {
      this.simState.visits = 0;
      this.simState.wet = 0;
      this.simState.verified = 0;
      this.simState.result = 4; // register tick only (rejected)
      this.simState.mop = 0;
      this.simState.check = 0;
      this.logEvent('EVENT: Manual clean logged without chemical spike (Register tick only)', 'serial_event');
      this.logEvent('SMS: Warning sent: Clean logged but no sanitizer VOC detected', 'serial_event');
    } else if (upper === 'RECAL') {
      this.simState.air = 14;
      this.simState.gas = 280;
      this.logEvent('OK: Baseline air recalibrated. New baseline = 14', 'serial_event');
      this.logEvent('LCD address 0x27: Baseline updated', 'serial_event');
    }
    this.recalcSimCus();
    this.onTelemetryCallback?.({ ...this.simState, timestamp: Date.now() });
  }

  public simulateTrigger(action: 'visit' | 'report' | 'wet_toggle' | 'mop_cycle' | 'soap_refill') {
    if (!this.isSimulating) {
      this.startSimulator();
    }

    if (action === 'visit') {
      this.simState.visits += 1;
      this.logEvent('EVENT: PIR trigger - visitor detected at entry', 'serial_event');
    } else if (action === 'report') {
      this.simState.reports += 1;
      this.logEvent('EVENT: Student scanned QR code & filed report', 'serial_event');
    } else if (action === 'wet_toggle') {
      this.simState.wet = this.simState.wet ? 0 : 1;
      this.logEvent(
        `EVENT: Floor conductivity probe = ${this.simState.wet ? 'WET SPILL DETECTED' : 'DRY'}`,
        'serial_event'
      );
    } else if (action === 'soap_refill') {
      this.simState.supply = 100;
      this.logEvent('OK: Soap dispenser refilled to 100%', 'serial_event');
    } else if (action === 'mop_cycle') {
      this.simState.mop = 1;
      this.simState.check = 1;
      this.logEvent('EVENT: Mop vibration sensor active (spinning)', 'serial_event');
      this.logEvent('EVENT: Cleaning check started - monitoring VOC spike...', 'serial_event');

      setTimeout(() => {
        if (this.isSimulating) {
          this.simState.mop = 0;
          this.simState.check = 0;
          this.simState.verified = 1;
          this.simState.result = 1;
          this.simState.reports = 0;
          this.simState.visits = 0;
          this.simState.wet = 0;
          this.simState.air = Math.max(10, this.simState.air - 25);
          this.logEvent(
            'OK: Chemical sanitizer VOC curve verified (Isopropanol/Chlorine signature detected)',
            'serial_event'
          );
          this.logEvent('SMS: Clean verified by ALAYA sensor array', 'serial_event');
          this.recalcSimCus();
          this.onTelemetryCallback?.({ ...this.simState, timestamp: Date.now() });
        }
      }, 3500);
    }

    this.recalcSimCus();
    this.onTelemetryCallback?.({ ...this.simState, timestamp: Date.now() });
  }

  private recalcSimCus() {
    const airTerm = this.simState.air;
    const reportsTerm = Math.min(100, this.simState.reports * 25);
    const floorTerm = this.simState.wet * 100;
    const soapTerm = 100 - this.simState.supply;
    const visitsTerm = Math.min(100, this.simState.visits * 8);
    const timeTerm = Math.min(100, this.simTimeMinutes * 1.6);

    const calculatedCus =
      0.25 * airTerm +
      0.2 * reportsTerm +
      0.15 * timeTerm +
      0.15 * visitsTerm +
      0.15 * floorTerm +
      0.1 * soapTerm;

    const clampedCus = Math.min(100, Math.max(0, calculatedCus));
    this.simState.cus = Number(clampedCus.toFixed(1));

    if (this.simState.cus >= 70) {
      this.simState.band = 2;
      this.simState.mins = 0;
    } else if (this.simState.cus >= 40) {
      this.simState.band = 1;
      const pointsToRed = 70 - this.simState.cus;
      this.simState.mins = Math.max(1, Math.round(pointsToRed * 0.4));
    } else {
      this.simState.band = 0;
      const pointsToAmber = 40 - this.simState.cus;
      this.simState.mins = Math.max(3, Math.round(pointsToAmber * 0.7));
    }
  }

  private tickSimulator() {
    const airNoise = (Math.random() - 0.48) * 1.5;
    this.simState.air = Math.min(95, Math.max(12, Math.round(this.simState.air + airNoise)));
    this.simState.gas = Math.round(280 + this.simState.air * 7.5 + (Math.random() - 0.5) * 10);

    if (Math.random() < 0.05) {
      this.simState.visits += 1;
      this.simState.supply = Math.max(10, this.simState.supply - 1);
    }

    this.recalcSimCus();
    this.simState.timestamp = Date.now();

    this.onTelemetryCallback?.({ ...this.simState });
  }
}

export const serialManager = new SerialManager();
