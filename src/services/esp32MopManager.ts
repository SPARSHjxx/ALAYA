// Free, zero-subscription controller for DIY ESP32 Roomba Mop Robots
// Works on any HTTPS domain (GitHub Pages, Vercel Free, Netlify) via Web Bluetooth (BLE),
// Web Serial (USB), Arduino Serial Relay, or Local Wi-Fi HTTP.

export type Esp32Transport = 'ble' | 'serial' | 'wifi' | 'arduino_relay';

export interface Esp32TelemetryState {
  distanceCm: number | null;
  mopRelayOn: boolean;
  robotState: string;
  lastLine: string | null;
  updatedAt: number | null;
}

export const INITIAL_ESP32_TELEMETRY: Esp32TelemetryState = {
  distanceCm: null,
  mopRelayOn: false,
  robotState: 'STANDBY',
  lastLine: null,
  updatedAt: null,
};

const NUS_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const NUS_RX_CHAR_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
const NUS_TX_CHAR_UUID = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';

export const isWebBluetoothSupported = (): boolean =>
  typeof navigator !== 'undefined' && 'bluetooth' in (navigator as any);

export const isWebSerialSupportedEsp32 = (): boolean =>
  typeof navigator !== 'undefined' && 'serial' in (navigator as any);

export const ESP32_SAMPLE_SKETCH = `// ==========================================
// ALAYA DIY ROOMBA - ESP32 (Bluetooth BLE + USB Serial)
// Your Exact Pins: IN1=26, IN2=25, IN3=33, IN4=32
// Ultrasonic: TRIG=5, ECHO=18 | Mop Relay (Active-LOW): 27
// BLE Device Name: ALAYA-MOP-ESP32
// ==========================================

#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>

// Motor driver pins
const int IN1 = 26; // Right Backward
const int IN2 = 25; // Left Forward
const int IN3 = 33; // Left Backward
const int IN4 = 32; // Right Forward

// Ultrasonic sensor
const int TRIG_PIN = 5;
const int ECHO_PIN = 18;

// Mop relay (Active-LOW: LOW = ON, HIGH = OFF)
const int MOP_RELAY = 27;

// Distance thresholds (cm)
const int DANGER_DISTANCE = 10;
const int OBSTACLE_DISTANCE = 25;
const int CLEAR_DISTANCE = 35;

// Timings
const int REVERSE_TIME = 700;
const int ESCAPE_REVERSE_TIME = 1000;
const unsigned long ROTATION_TIMEOUT = 5000;

// Nordic UART BLE UUIDs (matches ALAYA Dashboard)
#define SERVICE_UUID "6e400001-b5a3-f393-e0a9-e50e24dcca9e"
#define RX_CHAR_UUID "6e400002-b5a3-f393-e0a9-e50e24dcca9e"
#define TX_CHAR_UUID "6e400003-b5a3-f393-e0a9-e50e24dcca9e"

BLECharacteristic *pTxChar = nullptr;
bool bleConnected = false;

bool autoMode = false;
bool manualMode = false;
bool manualForward = false;
bool mopOn = false;
unsigned long autoStopAtMs = 0;
unsigned long lastTelemetryMs = 0;
int lastValidDistance = 999;

String pendingCmd = "";
volatile bool hasPendingCmd = false;

void handleCmd(String cmd);

void sendStatus(const String &msg) {
  Serial.println(msg);
  if (bleConnected && pTxChar != nullptr) {
    String line = msg + "\\n";
    pTxChar->setValue((uint8_t*)line.c_str(), line.length());
    pTxChar->notify();
  }
}

void setMopRelay(bool on) {
  mopOn = on;
  digitalWrite(MOP_RELAY, on ? LOW : HIGH);
}

// ==========================================
// MOTOR FUNCTIONS
// ==========================================

void stopMotors() {
  digitalWrite(IN1, LOW);
  digitalWrite(IN2, LOW);
  digitalWrite(IN3, LOW);
  digitalWrite(IN4, LOW);
}

void forward() {
  digitalWrite(IN1, LOW);
  digitalWrite(IN4, HIGH);
  digitalWrite(IN3, LOW);
  digitalWrite(IN2, HIGH);
}

void backward() {
  digitalWrite(IN1, HIGH);
  digitalWrite(IN4, LOW);
  digitalWrite(IN3, HIGH);
  digitalWrite(IN2, LOW);
}

// Rotate clockwise
void turnRight() {
  digitalWrite(IN1, HIGH);
  digitalWrite(IN4, LOW);
  digitalWrite(IN3, LOW);
  digitalWrite(IN2, HIGH);
}

// Rotate counterclockwise
void turnLeft() {
  digitalWrite(IN1, LOW);
  digitalWrite(IN4, HIGH);
  digitalWrite(IN3, HIGH);
  digitalWrite(IN2, LOW);
}

void activeBrake() {
  backward();
  delay(60);
  stopMotors();
}

// ==========================================
// ULTRASONIC SENSOR (Standard Clean HC-SR04 Timing)
// ==========================================

int rawPingCm() {
  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(3);

  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  long duration = pulseIn(ECHO_PIN, HIGH, 28000);
  if (duration == 0) {
    return 0;
  }
  return (int)(duration * 0.0343 / 2.0);
}

int getDistance() {
  int d = rawPingCm();

  // If sensor suddenly reads 0 right after seeing a close wall (<= 30cm), confirm once after 45ms
  if (d == 0 && lastValidDistance > 0 && lastValidDistance <= 30) {
    delay(45);
    int d2 = rawPingCm();
    if (d2 == 0) {
      // <2cm blind zone against wall -> report 3cm so robot reverses!
      return 3;
    }
    d = d2;
  }

  if (d > 0 && d < 400) {
    lastValidDistance = d;
  }
  return d;
}

// ==========================================
// INTERRUPTIBLE WAIT (keeps BLE Stop instant)
// ==========================================

bool checkIncomingAndShouldAbort() {
  if (hasPendingCmd) {
    String c = pendingCmd;
    pendingCmd = "";
    hasPendingCmd = false;
    handleCmd(c);
  }
  if (Serial.available()) {
    handleCmd(Serial.readStringUntil('\\n'));
  }
  return !autoMode;
}

bool waitAbortable(unsigned long ms) {
  unsigned long start = millis();
  while (millis() - start < ms) {
    if (checkIncomingAndShouldAbort()) return true;
    delay(20);
  }
  return false;
}

// ==========================================
// REVERSE RECOVERY & PATH FINDING
// ==========================================

void emergencyReverse() {
  activeBrake();
  if (waitAbortable(120)) return;

  backward();
  if (waitAbortable(REVERSE_TIME)) return;

  stopMotors();
  waitAbortable(150);
}

void findClearPath() {
  unsigned long rotationStart = millis();
  turnRight();

  while (autoMode) {
    if (checkIncomingAndShouldAbort()) return;

    int distance = getDistance();
    sendStatus("DIST:" + String(distance) + "|MOP:" + String(mopOn ? 1 : 0) + "|STATE:SEARCHING");

    if (distance > CLEAR_DISTANCE) {
      stopMotors();
      if (waitAbortable(150)) return;
      sendStatus("Clear path found!");
      return;
    }

    if (millis() - rotationStart >= ROTATION_TIMEOUT) {
      sendStatus("Rotation timeout! Escaping...");
      stopMotors();
      if (waitAbortable(200)) return;

      backward();
      if (waitAbortable(ESCAPE_REVERSE_TIME)) return;

      stopMotors();
      if (waitAbortable(200)) return;

      turnLeft();
      rotationStart = millis();
    }

    if (waitAbortable(50)) return;
  }
}

// ==========================================
// COMMAND HANDLER (BLE + USB SERIAL)
// ==========================================

void handleCmd(String cmd) {
  cmd.trim();
  if (cmd.length() == 0) return;

  if (cmd.startsWith("MOP_START")) {
    int sec = 0;
    int idx = cmd.indexOf(':');
    if (idx > 0) sec = cmd.substring(idx + 1).toInt();

    manualMode = false;
    manualForward = false;
    autoMode = true;
    setMopRelay(true);
    autoStopAtMs = (sec > 0) ? millis() + (unsigned long)sec * 1000UL : 0;
    sendStatus("ESP32: MOPPING STARTED");
  }
  else if (cmd == "MOP_DOCK" || cmd == "MOP_STOP" || cmd == "STOP") {
    autoMode = false;
    manualMode = false;
    manualForward = false;
    autoStopAtMs = 0;
    stopMotors();
    setMopRelay(false);
    sendStatus("ESP32: STOPPED / DOCKED");
  }
  else if (cmd == "MOP_ON") {
    setMopRelay(true);
    sendStatus("ESP32: MOP RELAY ON");
  }
  else if (cmd == "MOP_OFF") {
    setMopRelay(false);
    sendStatus("ESP32: MOP RELAY OFF");
  }
  else if (cmd == "FWD") {
    autoMode = false;
    manualMode = true;
    manualForward = true;
    autoStopAtMs = 0;
    forward();
    sendStatus("ESP32: MANUAL FWD");
  }
  else if (cmd == "BACK") {
    autoMode = false;
    manualMode = true;
    manualForward = false;
    autoStopAtMs = 0;
    backward();
    sendStatus("ESP32: MANUAL BACK");
  }
  else if (cmd == "LEFT") {
    autoMode = false;
    manualMode = true;
    manualForward = false;
    autoStopAtMs = 0;
    turnLeft();
    sendStatus("ESP32: MANUAL LEFT");
  }
  else if (cmd == "RIGHT") {
    autoMode = false;
    manualMode = true;
    manualForward = false;
    autoStopAtMs = 0;
    turnRight();
    sendStatus("ESP32: MANUAL RIGHT");
  }
}

class ServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer *pServer) {
    bleConnected = true;
    Serial.println("BLE Client Connected!");
  }
  void onDisconnect(BLEServer *pServer) {
    bleConnected = false;
    Serial.println("BLE Disconnected - Restarting Advertising...");
    delay(100);
    BLEDevice::startAdvertising();
  }
};

class CmdCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *pChar) {
    String val = String(pChar->getValue().c_str());
    val.trim();
    if (val.length() > 0) {
      pendingCmd = val;
      hasPendingCmd = true;
    }
  }
};

// ==========================================
// SETUP
// ==========================================

void setup() {
  Serial.begin(115200);

  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);

  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);

  pinMode(MOP_RELAY, OUTPUT);

  stopMotors();
  setMopRelay(false); // Start in standby; ALAYA website or wet trigger turns MOP_RELAY ON

  BLEDevice::init("ALAYA-MOP-ESP32");
  BLEServer *srv = BLEDevice::createServer();
  srv->setCallbacks(new ServerCallbacks());

  BLEService *svc = srv->createService(SERVICE_UUID);

  BLECharacteristic *rx = svc->createCharacteristic(
    RX_CHAR_UUID,
    BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
  );
  rx->setCallbacks(new CmdCallbacks());

  pTxChar = svc->createCharacteristic(
    TX_CHAR_UUID,
    BLECharacteristic::PROPERTY_NOTIFY
  );
  pTxChar->addDescriptor(new BLE2902());

  svc->start();
  BLEAdvertising *adv = BLEDevice::getAdvertising();
  adv->addServiceUUID(SERVICE_UUID);
  adv->setScanResponse(true);
  BLEDevice::startAdvertising();

  delay(500);
  Serial.println("DIY Roomba BLE Ready! Pair ALAYA-MOP-ESP32 from ALAYA Website.");
}

// ==========================================
// MAIN LOOP
// ==========================================

void loop() {
  checkIncomingAndShouldAbort();

  // Auto-stop timer check
  if (autoMode && autoStopAtMs > 0 && millis() >= autoStopAtMs) {
    handleCmd("MOP_DOCK");
    return;
  }

  int distance = getDistance();

  // Stream live distance + mop status to website every 350ms
  if (millis() - lastTelemetryMs >= 350) {
    lastTelemetryMs = millis();
    String st = autoMode ? "AUTO_MOP" : (manualMode ? "MANUAL" : "STANDBY");
    sendStatus("DIST:" + String(distance) + "|MOP:" + String(mopOn ? 1 : 0) + "|STATE:" + st);
  }

  // Autonomous Obstacle Avoidance runs when ALAYA starts Auto-Mop
  if (autoMode) {
    if (distance > 0 && distance < DANGER_DISTANCE) {
      sendStatus("DANGER! Reversing...");
      emergencyReverse();
      if (autoMode) findClearPath();
    }
    else if (distance > 0 && distance <= OBSTACLE_DISTANCE) {
      sendStatus("Obstacle detected!");
      activeBrake();
      if (!waitAbortable(150) && autoMode) {
        findClearPath();
      }
    }
    else {
      forward();
    }
  }
  // Safety Guard during Manual Forward so remote control never crashes into obstacles!
  else if (manualMode && manualForward) {
    if (distance > 0 && distance <= OBSTACLE_DISTANCE) {
      activeBrake();
      if (distance < DANGER_DISTANCE) {
        backward();
        delay(250);
        stopMotors();
      }
      manualForward = false;
      manualMode = false;
      sendStatus("Obstacle detected! Manual FWD stopped");
    }
  }

  delay(50);
}`;

class Esp32MopManager {
  private bleDevice: any = null;
  private bleRxChar: any = null;
  private bleTxChar: any = null;
  private serialPort: any = null;
  private rxBuffer = '';
  private bleWriteQueue: Promise<void> = Promise.resolve();
  private state: Esp32TelemetryState = { ...INITIAL_ESP32_TELEMETRY };
  private onTelemetryCb: ((state: Esp32TelemetryState, rawLine: string) => void) | null = null;
  private onDisconnectCb: (() => void) | null = null;

  public setCallbacks(
    onTelemetry: (state: Esp32TelemetryState, rawLine: string) => void,
    onDisconnect: () => void
  ) {
    this.onTelemetryCb = onTelemetry;
    this.onDisconnectCb = onDisconnect;
  }

  public isBleConnected(): boolean {
    return Boolean(this.bleDevice?.gatt?.connected && this.bleRxChar);
  }

  public isSerialConnected(): boolean {
    return Boolean(this.serialPort?.writable);
  }

  public getBleDeviceName(): string | null {
    return this.bleDevice?.name || null;
  }

  private handleIncomingChunk = (chunk: string) => {
    this.rxBuffer += chunk;
    const lines = this.rxBuffer.split(/\r?\n/);
    this.rxBuffer = lines.pop() ?? '';
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed) {
        this.parseTelemetryLine(trimmed);
      }
    }
  };

  private parseTelemetryLine(line: string) {
    let nextState: Esp32TelemetryState = {
      ...this.state,
      lastLine: line,
      updatedAt: Date.now(),
    };

    // Format: DIST:42|MOP:1|STATE:AUTO_MOP
    const distMatch = line.match(/DIST\s*:\s*(\d+)/i) || line.match(/Distance\s*:\s*(\d+)/i) || line.match(/Searching\s*:\s*(\d+)/i);
    if (distMatch) {
      nextState.distanceCm = Number(distMatch[1]);
    }

    const mopMatch = line.match(/MOP\s*:\s*([01])/i);
    if (mopMatch) {
      nextState.mopRelayOn = mopMatch[1] === '1';
    } else if (/MOPPING STARTED|MOP RELAY ON/i.test(line)) {
      nextState.mopRelayOn = true;
    } else if (/STOPPED \/ DOCKED|MOP RELAY OFF/i.test(line)) {
      nextState.mopRelayOn = false;
    }

    const stateMatch = line.match(/STATE\s*:\s*([A-Z_]+)/i);
    if (stateMatch) {
      nextState.robotState = stateMatch[1].toUpperCase();
    } else if (/DANGER/i.test(line)) {
      nextState.robotState = 'DANGER_REVERSE';
    } else if (/Obstacle/i.test(line)) {
      nextState.robotState = 'AVOIDING';
    } else if (/Clear path/i.test(line)) {
      nextState.robotState = 'AUTO_MOP';
    } else if (/STOPPED \/ DOCKED/i.test(line)) {
      nextState.robotState = 'STANDBY';
    } else if (/MANUAL\s+(\w+)/i.test(line)) {
      const dir = line.match(/MANUAL\s+(\w+)/i)?.[1] || 'MANUAL';
      nextState.robotState = `MANUAL_${dir.toUpperCase()}`;
    }

    this.state = nextState;
    this.onTelemetryCb?.(nextState, line);
  }

  private onGattDisconnected = () => {
    this.bleRxChar = null;
    this.bleTxChar = null;
    this.bleDevice = null;
    this.state = { ...INITIAL_ESP32_TELEMETRY };
    this.onDisconnectCb?.();
  };

  private onTxValueChanged = (event: any) => {
    const value: DataView | undefined = event?.target?.value;
    if (!value) return;
    const text = new TextDecoder().decode(value);
    this.handleIncomingChunk(text);
  };

  public async connectBle(): Promise<string> {
    if (!isWebBluetoothSupported()) {
      throw new Error('Web Bluetooth requires Chrome or Edge (desktop or Android) on HTTPS/localhost.');
    }
    const navBle = (navigator as any).bluetooth;
    const device = await navBle.requestDevice({
      filters: [{ services: [NUS_SERVICE_UUID] }, { namePrefix: 'ALAYA' }],
      optionalServices: [NUS_SERVICE_UUID],
    });

    device.addEventListener('gattserverdisconnected', this.onGattDisconnected);

    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(NUS_SERVICE_UUID);
    const rxChar = await service.getCharacteristic(NUS_RX_CHAR_UUID);

    this.bleDevice = device;
    this.bleRxChar = rxChar;
    this.rxBuffer = '';

    try {
      const txChar = await service.getCharacteristic(NUS_TX_CHAR_UUID);
      await txChar.startNotifications();
      txChar.addEventListener('characteristicvaluechanged', this.onTxValueChanged);
      this.bleTxChar = txChar;
    } catch {
      // Backwards compatible if user flashed an older RX-only sketch
      this.bleTxChar = null;
    }

    return device.name || 'ALAYA-MOP-ESP32';
  }

  public disconnectBle() {
    try {
      if (this.bleTxChar) {
        this.bleTxChar.removeEventListener('characteristicvaluechanged', this.onTxValueChanged);
      }
      if (this.bleDevice) {
        this.bleDevice.removeEventListener('gattserverdisconnected', this.onGattDisconnected);
        this.bleDevice.gatt?.disconnect();
      }
    } catch {
      // Ignore
    }
    this.bleDevice = null;
    this.bleRxChar = null;
    this.bleTxChar = null;
    this.state = { ...INITIAL_ESP32_TELEMETRY };
  }

  public async connectSerial(): Promise<void> {
    if (!isWebSerialSupportedEsp32()) {
      throw new Error('Web Serial requires Chrome or Edge on desktop.');
    }
    const navSerial = (navigator as any).serial;
    const port = await navSerial.requestPort();
    await port.open({ baudRate: 115200 });
    this.serialPort = port;
  }

  public async disconnectSerial(): Promise<void> {
    if (this.serialPort) {
      try {
        await this.serialPort.close();
      } catch {
        // Ignore
      }
      this.serialPort = null;
    }
  }

  public async sendCommand(
    transport: Esp32Transport,
    command: string,
    wifiBaseUrl: string,
    arduinoSendFn: (cmd: string) => Promise<boolean>
  ): Promise<string> {
    const clean = command.trim();

    if (transport === 'ble') {
      if (!this.isBleConnected()) {
        throw new Error('ESP32 Bluetooth not paired yet. Click "Pair ESP32 BLE" first.');
      }
      const bytes = new TextEncoder().encode(clean + '\n');
      const writeOp = this.bleWriteQueue.then(async () => {
        if (!this.bleRxChar) return;
        if (typeof this.bleRxChar.writeValueWithoutResponse === 'function') {
          await this.bleRxChar.writeValueWithoutResponse(bytes);
        } else {
          await this.bleRxChar.writeValue(bytes);
        }
      });
      this.bleWriteQueue = writeOp.catch(() => {});
      await writeOp;
      return `Sent "${clean}" to ${this.getBleDeviceName() || 'ESP32'} via Bluetooth BLE`;
    }

    if (transport === 'serial') {
      if (!this.isSerialConnected()) {
        throw new Error('ESP32 USB Serial not connected. Click "Connect ESP32 USB" first.');
      }
      const writer = this.serialPort.writable.getWriter();
      try {
        await writer.write(new TextEncoder().encode(clean + '\n'));
      } finally {
        writer.releaseLock();
      }
      return `Sent "${clean}" to ESP32 over USB Serial (115200 baud)`;
    }

    if (transport === 'arduino_relay') {
      await arduinoSendFn(clean);
      return `Relayed "${clean}" through Arduino Serial -> ESP32`;
    }

    // Local Wi-Fi HTTP mode
    const base = wifiBaseUrl.trim().replace(/\/+$/, '');
    if (!base) {
      throw new Error('Enter your ESP32 local URL (e.g. http://192.168.1.50).');
    }
    const isStart = clean.startsWith('MOP_START');
    const secMatch = clean.match(/:(\d+)/);
    const endpoint = isStart
      ? `${base}/mop?sec=${secMatch ? secMatch[1] : '10'}`
      : `${base}/dock`;

    const res = await fetch(endpoint, { method: 'GET', mode: 'cors' });
    if (!res.ok) {
      throw new Error(`ESP32 Wi-Fi HTTP ${res.status}`);
    }
    return `Sent ${isStart ? 'MOP' : 'DOCK'} to ESP32 Wi-Fi (${endpoint})`;
  }
}

export const esp32MopManager = new Esp32MopManager();
