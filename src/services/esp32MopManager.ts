// Real Web Bluetooth (BLE) & Serial controller for ALAYA ESP32 Smart Cleaning Robot
// Nordic UART Service (NUS) | Device Name: ALAYA-MOP-ESP32
// Requires HTTPS or localhost in Chromium-based browsers (Chrome / Edge / Android Chrome)

export type Esp32Transport = 'ble' | 'serial' | 'wifi' | 'arduino_relay';

export type Esp32RobotState =
  | 'STANDBY'
  | 'AUTO_MOP'
  | 'SCANNING'
  | 'REVERSING'
  | 'STOPPED'
  | 'ERROR'
  | 'COMPLETED';

export interface Esp32TelemetryState {
  distanceCm: number | null;
  mopRelayOn: boolean;
  robotState: Esp32RobotState | string;
  remainingTimeSec: number | null;
  lastLine: string | null;
  updatedAt: number | null;
}

export const INITIAL_ESP32_TELEMETRY: Esp32TelemetryState = {
  distanceCm: null,
  mopRelayOn: false,
  robotState: 'STANDBY',
  remainingTimeSec: 0,
  lastLine: null,
  updatedAt: null,
};

export const ESP32_DEVICE_NAME = 'ALAYA-MOP-ESP32';
export const NUS_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
export const NUS_RX_CHAR_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';
export const NUS_TX_CHAR_UUID = '6e400003-b5a3-f393-e0a9-e50e24dcca9e';

export const isWebBluetoothSupported = (): boolean =>
  typeof navigator !== 'undefined' && 'bluetooth' in (navigator as unknown as Record<string, unknown>);

export const isSecureBleContext = (): boolean =>
  typeof window !== 'undefined' && Boolean(window.isSecureContext);

export const isWebSerialSupportedEsp32 = (): boolean =>
  typeof navigator !== 'undefined' && 'serial' in (navigator as unknown as Record<string, unknown>);

export const ESP32_SAMPLE_SKETCH = `// ============================================================================
// ALAYA - ESP32 Smart Cleaning Robot (Autonomous Non-Blocking Firmware)
// Board: ESP32 Dev Module | BLE Device Name: ALAYA-MOP-ESP32
// Pins:
//   Motors (L298N): IN1=26 (R-Back), IN2=25 (L-Fwd), IN3=33 (L-Back), IN4=32 (R-Fwd)
//   Ultrasonic (HC-SR04): TRIG=5, ECHO=18 (fixed forward-facing, no servo)
//   Mop Relay (Active-LOW): GPIO 27 (HIGH = OFF, LOW = ON)
// Protocol:
//   Commands: MOP_START:120 | MOP_STOP | MOP_STATUS
//   Telemetry: DIST:<cm>|MOP:<0/1>|STATE:<STATE>|TIME:<sec>
// ============================================================================

#include <Arduino.h>
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>
#include <BLE2902.h>

// -------------------- HARDWARE PIN DEFINITIONS --------------------
const int IN1 = 26; // Right motor backward
const int IN2 = 25; // Left motor forward
const int IN3 = 33; // Left motor backward
const int IN4 = 32; // Right motor forward

const int TRIG_PIN = 5;
const int ECHO_PIN = 18;

// Active-LOW Relay: HIGH = OFF (safe idle), LOW = ON (mop pump/motor active)
const int MOP_RELAY = 27;

// -------------------- BLE NORDIC UART UUIDs -----------------------
#define DEVICE_NAME   "ALAYA-MOP-ESP32"
#define SERVICE_UUID  "6e400001-b5a3-f393-e0a9-e50e24dcca9e"
#define RX_CHAR_UUID  "6e400002-b5a3-f393-e0a9-e50e24dcca9e"
#define TX_CHAR_UUID  "6e400003-b5a3-f393-e0a9-e50e24dcca9e"

// -------------------- TUNING & THRESHOLDS -------------------------
const int DIST_DANGER_CM    = 10;   // < 10 cm: Danger zone -> reverse immediately
const int DIST_OBSTACLE_CM  = 25;   // 10..25 cm: Obstacle detected -> stop & scan
const int DIST_CAUTION_CM   = 35;   // 25..35 cm: Caution zone; > 35 cm = Clear path
const int DIST_MIN_VALID_CM = 2;
const int DIST_MAX_VALID_CM = 350;

const unsigned long PING_INTERVAL_MS     = 60;    // Prevents HC-SR04 acoustic ringing
const unsigned long PULSE_TIMEOUT_US     = 25000; // ~4.2m max echo wait
const unsigned long TELEMETRY_INTERVAL_MS = 250;

const unsigned long REVERSE_TIME_MS      = 650;
const unsigned long SETTLE_TIME_MS       = 180;
const unsigned long SCAN_ROTATE_STEP_MS  = 260;   // ~45 deg open-loop chassis turn step
const int SCAN_SECTORS                   = 8;
const int MAX_ESCAPE_RETRIES             = 3;
const int MAX_SENSOR_FAILURES            = 10;
const unsigned long DEFAULT_DURATION_SEC = 120;

// -------------------- STATE MACHINE DEFINITIONS -------------------
enum RobotState {
  STATE_STANDBY = 0,
  STATE_AUTO_MOP,
  STATE_REVERSING,
  STATE_SCANNING,
  STATE_STOPPED,
  STATE_ERROR,
  STATE_COMPLETED
};

enum ReverseReason {
  REV_AFTER_DANGER = 0,
  REV_ESCAPE_TRAP
};

enum ScanPhase {
  SCAN_ROTATE = 0,
  SCAN_SETTLE,
  SCAN_SAMPLE,
  SCAN_ALIGN_ROTATE,
  SCAN_ALIGN_SETTLE,
  SCAN_VERIFY_FWD
};

// -------------------- THREAD-SAFE BLE QUEUE -----------------------
portMUX_TYPE cmdMux = portMUX_INITIALIZER_UNLOCKED;
volatile bool stopRequested = false;
volatile bool statusRequested = false;
volatile bool startRequested = false;
volatile unsigned long requestedDurationSec = DEFAULT_DURATION_SEC;
volatile bool bleDisconnectSafetyStop = false;
volatile bool bleAdvertisingNeedsRestart = false;

BLECharacteristic *pTxChar = nullptr;
bool bleConnected = false;

// -------------------- RUNTIME STATE VARIABLES ---------------------
RobotState currentState = STATE_STANDBY;
ReverseReason reverseReason = REV_AFTER_DANGER;
ScanPhase scanPhase = SCAN_ROTATE;

bool mopRelayActive = false;
unsigned long cleanEndMs = 0;
unsigned long remainingSec = 0;

unsigned long stateStartedMs = 0;
unsigned long scanPhaseStartedMs = 0;
unsigned long lastPingMs = 0;
unsigned long lastTelemetryMs = 0;

int lastDistanceCm = -1;
int lastValidDistanceCm = -1;
int consecutiveInvalidPings = 0;
int closeCautionCount = 0;

int scanStepIndex = 0;
int scanSamples[3] = {-1, -1, -1};
int scanSampleCount = 0;
int sectorClearance[SCAN_SECTORS];
int bestSectorIndex = 0;
int alignStepsRemaining = 0;
bool scanTurnLeft = false;
int escapeRetryCount = 0;

String usbLineBuffer = "";

// -------------------- SAFE HARDWARE DRIVERS -----------------------
void stopMotors() {
  digitalWrite(IN1, LOW);
  digitalWrite(IN2, LOW);
  digitalWrite(IN3, LOW);
  digitalWrite(IN4, LOW);
}

void moveForward() {
  digitalWrite(IN1, LOW);
  digitalWrite(IN3, LOW);
  digitalWrite(IN2, HIGH);
  digitalWrite(IN4, HIGH);
}

void moveBackward() {
  digitalWrite(IN2, LOW);
  digitalWrite(IN4, LOW);
  digitalWrite(IN1, HIGH);
  digitalWrite(IN3, HIGH);
}

void rotateRight() {
  digitalWrite(IN3, LOW);
  digitalWrite(IN4, LOW);
  digitalWrite(IN1, HIGH);
  digitalWrite(IN2, HIGH);
}

void rotateLeft() {
  digitalWrite(IN1, LOW);
  digitalWrite(IN2, LOW);
  digitalWrite(IN3, HIGH);
  digitalWrite(IN4, HIGH);
}

void setMopRelay(bool on) {
  mopRelayActive = on;
  digitalWrite(MOP_RELAY, on ? LOW : HIGH); // Active-LOW: HIGH=OFF, LOW=ON
}

const char* stateToString(RobotState st) {
  switch (st) {
    case STATE_STANDBY:   return "STANDBY";
    case STATE_AUTO_MOP:  return "AUTO_MOP";
    case STATE_REVERSING: return "REVERSING";
    case STATE_SCANNING:  return "SCANNING";
    case STATE_STOPPED:   return "STOPPED";
    case STATE_ERROR:     return "ERROR";
    case STATE_COMPLETED: return "COMPLETED";
    default:              return "ERROR";
  }
}

void emitTelemetryNow() {
  unsigned long secLeft = 0;
  if (currentState == STATE_AUTO_MOP || currentState == STATE_REVERSING || currentState == STATE_SCANNING) {
    long diff = (long)(cleanEndMs - millis());
    secLeft = (diff > 0) ? (unsigned long)((diff + 999L) / 1000L) : 0;
  }
  remainingSec = secLeft;

  String frame = "DIST:" + String(lastDistanceCm) +
                 "|MOP:" + String(mopRelayActive ? 1 : 0) +
                 "|STATE:" + String(stateToString(currentState)) +
                 "|TIME:" + String(secLeft);

  Serial.println(frame);
  if (bleConnected && pTxChar != nullptr) {
    String line = frame + "\\n";
    pTxChar->setValue((uint8_t*)line.c_str(), line.length());
    pTxChar->notify();
  }
}

// -------------------- PRIORITY STOP / HALT ------------------------
void executeEmergencyStop(RobotState targetState) {
  stopMotors();
  setMopRelay(false);
  cleanEndMs = 0;
  remainingSec = 0;
  escapeRetryCount = 0;
  closeCautionCount = 0;
  currentState = targetState;
  emitTelemetryNow();
}

// -------------------- ULTRASONIC MEASUREMENT ----------------------
// Returns:
//   2..350 : measured distance in cm (timeouts after rising edge = 350 cm open clear space)
//   -1     : <2 cm blind zone / acoustic spike
//   -2     : ECHO failed to rise or stuck HIGH (disconnected / faulty sensor)
int readRawUltrasonicCm() {
  if (digitalRead(ECHO_PIN) == HIGH) {
    delayMicroseconds(500);
    if (digitalRead(ECHO_PIN) == HIGH) {
      return -2;
    }
  }

  digitalWrite(TRIG_PIN, LOW);
  delayMicroseconds(2);
  digitalWrite(TRIG_PIN, HIGH);
  delayMicroseconds(10);
  digitalWrite(TRIG_PIN, LOW);

  unsigned long waitRiseStart = micros();
  while (digitalRead(ECHO_PIN) == LOW) {
    if (micros() - waitRiseStart > 3500UL) {
      return -2; // No ECHO pulse started -> disconnected or dead sensor
    }
  }

  unsigned long echoStart = micros();
  while (digitalRead(ECHO_PIN) == HIGH) {
    if (micros() - echoStart >= PULSE_TIMEOUT_US) {
      return DIST_MAX_VALID_CM; // Sensor fired cleanly; no obstacle within 350 cm
    }
  }

  unsigned long duration = micros() - echoStart;
  int cm = (int)((duration * 0.0343f) / 2.0f);
  if (cm < DIST_MIN_VALID_CM) {
    return -1;
  }
  if (cm > DIST_MAX_VALID_CM) {
    return DIST_MAX_VALID_CM;
  }
  return cm;
}

bool pollUltrasonicIfDue() {
  unsigned long now = millis();
  if (now - lastPingMs < PING_INTERVAL_MS) {
    return false;
  }
  lastPingMs = now;

  int reading = readRawUltrasonicCm();
  if (reading >= DIST_MIN_VALID_CM) {
    lastDistanceCm = reading;
    lastValidDistanceCm = reading;
    consecutiveInvalidPings = 0;
  } else if (reading == -1) {
    // Sub-2cm blind zone or spike while near a close wall
    if (lastValidDistanceCm > 0 && lastValidDistanceCm <= 15) {
      lastDistanceCm = 3; // Safe blind-zone danger clamp -> immediate reverse
    }
    consecutiveInvalidPings = 0;
  } else {
    // -2: ECHO missing or stuck HIGH
    consecutiveInvalidPings++;
    lastDistanceCm = -1;
  }
  return true;
}

int median3(int a, int b, int c) {
  if (a > b) { int t = a; a = b; b = t; }
  if (b > c) { int t = b; b = c; c = t; }
  if (a > b) { int t = a; a = b; b = t; }
  return b;
}

// -------------------- SCANNING HELPER -----------------------------
void startScanCycle(bool invertDirection) {
  stopMotors();
  currentState = STATE_SCANNING;
  scanPhase = SCAN_SETTLE;
  scanStepIndex = 0;
  scanSampleCount = 0;
  closeCautionCount = 0;
  scanTurnLeft = invertDirection ? !scanTurnLeft : false;
  for (int i = 0; i < SCAN_SECTORS; i++) {
    sectorClearance[i] = -1;
  }
  scanPhaseStartedMs = millis();
  emitTelemetryNow();
}

void startReverseCycle(ReverseReason reason) {
  stopMotors();
  reverseReason = reason;
  currentState = STATE_REVERSING;
  stateStartedMs = millis();
  moveBackward();
  emitTelemetryNow();
}

bool selectBestCorridor() {
  int bestIdx = -1;
  int bestScore = -1;

  for (int i = 0; i < SCAN_SECTORS; i++) {
    int center = sectorClearance[i];
    if (center <= DIST_OBSTACLE_CM) {
      continue; // Center direction too tight to commit
    }
    int leftN = sectorClearance[(i + SCAN_SECTORS - 1) % SCAN_SECTORS];
    int rightN = sectorClearance[(i + 1) % SCAN_SECTORS];

    // Weight center clearance + narrower neighbor clearances for chassis turning width
    int leftSafe = (leftN > 0) ? min(leftN, 120) : 0;
    int rightSafe = (rightN > 0) ? min(rightN, 120) : 0;
    int centerSafe = min(center, 150);

    int score = (centerSafe * 2) + min(leftSafe, rightSafe);
    if (center > DIST_CAUTION_CM && leftN > DIST_OBSTACLE_CM && rightN > DIST_OBSTACLE_CM) {
      score += 120; // Bonus for wide >35cm clear corridor with safe margins
    }

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  if (bestIdx < 0) {
    return false;
  }

  bestSectorIndex = bestIdx;
  // Number of 45-deg steps needed from current heading (after finishing full 8-step sweep)
  int cwSteps = (bestIdx + 1) % SCAN_SECTORS;
  if (cwSteps <= (SCAN_SECTORS / 2)) {
    alignStepsRemaining = cwSteps;
  } else {
    scanTurnLeft = !scanTurnLeft;
    alignStepsRemaining = SCAN_SECTORS - cwSteps;
  }
  return true;
}

// -------------------- COMMAND QUEUE PARSER ------------------------
void enqueueCommandString(String raw) {
  raw.trim();
  raw.toUpperCase();
  if (raw.length() == 0) return;

  portENTER_CRITICAL(&cmdMux);
  if (raw == "MOP_STOP" || raw == "STOP") {
    stopRequested = true;
    startRequested = false;
  } else if (raw == "MOP_STATUS") {
    statusRequested = true;
  } else if (raw.startsWith("MOP_START")) {
    unsigned long sec = DEFAULT_DURATION_SEC;
    int colon = raw.indexOf(':');
    if (colon >= 0) {
      long parsed = raw.substring(colon + 1).toInt();
      if (parsed > 0 && parsed <= 1800) {
        sec = (unsigned long)parsed;
      }
    }
    requestedDurationSec = sec;
    startRequested = true;
  }
  portEXIT_CRITICAL(&cmdMux);
}

void processPendingCommands() {
  bool doStop = false;
  bool doDisconnectStop = false;
  bool doStatus = false;
  bool doStart = false;
  unsigned long durSec = DEFAULT_DURATION_SEC;

  portENTER_CRITICAL(&cmdMux);
  if (stopRequested) {
    doStop = true;
    stopRequested = false;
    startRequested = false;
  }
  if (bleDisconnectSafetyStop) {
    doDisconnectStop = true;
    bleDisconnectSafetyStop = false;
  }
  if (statusRequested) {
    doStatus = true;
    statusRequested = false;
  }
  if (startRequested) {
    doStart = true;
    durSec = requestedDurationSec;
    startRequested = false;
  }
  portEXIT_CRITICAL(&cmdMux);

  if (doStop || doDisconnectStop) {
    executeEmergencyStop(STATE_STOPPED);
    return;
  }

  if (doStart) {
    stopMotors();
    consecutiveInvalidPings = 0;
    escapeRetryCount = 0;
    closeCautionCount = 0;
    lastValidDistanceCm = -1;
    cleanEndMs = millis() + (durSec * 1000UL);
    remainingSec = durSec;
    setMopRelay(true);

    // Take an initial distance check before rolling forward
    int d0 = readRawUltrasonicCm();
    delay(PING_INTERVAL_MS);
    int d1 = readRawUltrasonicCm();
    lastPingMs = millis();

    if (d0 > 0 && d1 > 0) {
      lastDistanceCm = min(d0, d1);
      lastValidDistanceCm = lastDistanceCm;
    } else if (d0 > 0 || d1 > 0) {
      lastDistanceCm = (d0 > 0) ? d0 : d1;
      lastValidDistanceCm = lastDistanceCm;
    } else {
      lastDistanceCm = -1;
    }

    if (lastDistanceCm > 0 && lastDistanceCm < DIST_DANGER_CM) {
      startReverseCycle(REV_AFTER_DANGER);
    } else if (lastDistanceCm > 0 && lastDistanceCm <= DIST_OBSTACLE_CM) {
      startScanCycle(false);
    } else {
      currentState = STATE_AUTO_MOP;
      if (lastDistanceCm > DIST_OBSTACLE_CM) {
        moveForward();
      } else {
        stopMotors();
      }
      emitTelemetryNow();
    }
    return;
  }

  if (doStatus) {
    emitTelemetryNow();
  }
}

void pollUsbSerialCommands() {
  while (Serial.available() > 0) {
    char ch = (char)Serial.read();
    if (ch == '\\n' || ch == '\\r') {
      if (usbLineBuffer.length() > 0) {
        enqueueCommandString(usbLineBuffer);
        usbLineBuffer = "";
      }
    } else if (usbLineBuffer.length() < 64) {
      usbLineBuffer += ch;
    }
  }
}

// -------------------- BLE SERVER CALLBACKS ------------------------
class ServerCallbacks : public BLEServerCallbacks {
  void onConnect(BLEServer *pServer) override {
    bleConnected = true;
    Serial.println("BLE: Client connected");
  }

  void onDisconnect(BLEServer *pServer) override {
    bleConnected = false;
    portENTER_CRITICAL(&cmdMux);
    bleDisconnectSafetyStop = true;
    bleAdvertisingNeedsRestart = true;
    portEXIT_CRITICAL(&cmdMux);
    Serial.println("BLE: Client disconnected -> triggering safe stop");
  }
};

class CmdCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *pChar) override {
    String val = String(pChar->getValue().c_str());
    enqueueCommandString(val);
  }
};

// -------------------- SETUP (SAFE BOOT FIRST) ---------------------
void setup() {
  // 1. Force all outputs to SAFE IDLE state BEFORE configuring OUTPUT mode
  digitalWrite(IN1, LOW);
  digitalWrite(IN2, LOW);
  digitalWrite(IN3, LOW);
  digitalWrite(IN4, LOW);
  digitalWrite(MOP_RELAY, HIGH); // Active-LOW relay OFF by default
  digitalWrite(TRIG_PIN, LOW);

  pinMode(IN1, OUTPUT);
  pinMode(IN2, OUTPUT);
  pinMode(IN3, OUTPUT);
  pinMode(IN4, OUTPUT);
  pinMode(MOP_RELAY, OUTPUT);
  pinMode(TRIG_PIN, OUTPUT);
  pinMode(ECHO_PIN, INPUT);

  stopMotors();
  setMopRelay(false);

  Serial.begin(115200);
  delay(200);

  // 2. Initialize Nordic UART BLE Server
  BLEDevice::init(DEVICE_NAME);
  BLEServer *pServer = BLEDevice::createServer();
  pServer->setCallbacks(new ServerCallbacks());

  BLEService *pService = pServer->createService(SERVICE_UUID);

  BLECharacteristic *pRxChar = pService->createCharacteristic(
    RX_CHAR_UUID,
    BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
  );
  pRxChar->setCallbacks(new CmdCallbacks());

  pTxChar = pService->createCharacteristic(
    TX_CHAR_UUID,
    BLECharacteristic::PROPERTY_NOTIFY
  );
  pTxChar->addDescriptor(new BLE2902());

  pService->start();

  BLEAdvertising *pAdvertising = BLEDevice::getAdvertising();
  pAdvertising->addServiceUUID(SERVICE_UUID);
  pAdvertising->setScanResponse(true);
  pAdvertising->setMinPreferred(0x06);
  BLEDevice::startAdvertising();

  Serial.println("ALAYA-MOP-ESP32 Ready (Safe Standby)");
}

// -------------------- NON-BLOCKING MAIN LOOP ----------------------
void loop() {
  // Restart BLE advertising cleanly outside callback context
  bool restartAdv = false;
  portENTER_CRITICAL(&cmdMux);
  if (bleAdvertisingNeedsRestart) {
    restartAdv = true;
    bleAdvertisingNeedsRestart = false;
  }
  portEXIT_CRITICAL(&cmdMux);
  if (restartAdv) {
    delay(40);
    BLEDevice::startAdvertising();
  }

  pollUsbSerialCommands();
  processPendingCommands();

  unsigned long now = millis();

  // Check active 120s cleaning timer
  if (currentState == STATE_AUTO_MOP || currentState == STATE_REVERSING || currentState == STATE_SCANNING) {
    if ((long)(now - cleanEndMs) >= 0) {
      executeEmergencyStop(STATE_COMPLETED);
      return;
    }
  }

  bool gotNewPing = pollUltrasonicIfDue();

  // Fail-safe: repeated sensor fault while active stops robot safely
  if ((currentState == STATE_AUTO_MOP || currentState == STATE_SCANNING) &&
      consecutiveInvalidPings >= MAX_SENSOR_FAILURES) {
    executeEmergencyStop(STATE_ERROR);
    return;
  }

  switch (currentState) {
    case STATE_AUTO_MOP: {
      if (gotNewPing) {
        if (lastDistanceCm > 0 && lastDistanceCm < DIST_DANGER_CM) {
          startReverseCycle(REV_AFTER_DANGER);
          return;
        }
        if (lastDistanceCm > 0 && lastDistanceCm <= DIST_OBSTACLE_CM) {
          stopMotors();
          startScanCycle(false);
          return;
        }
        if (lastDistanceCm > 0 && lastDistanceCm <= DIST_CAUTION_CM) {
          closeCautionCount++;
          if (closeCautionCount >= 3) {
            // Persistent caution object directly ahead -> stop & verify / scan
            stopMotors();
            startScanCycle(false);
            return;
          }
        } else {
          closeCautionCount = 0;
        }
      }
      if (lastDistanceCm > DIST_OBSTACLE_CM) {
        moveForward();
      } else {
        stopMotors();
      }
      break;
    }

    case STATE_REVERSING: {
      if (now - stateStartedMs >= REVERSE_TIME_MS) {
        stopMotors();
        if (now - stateStartedMs >= REVERSE_TIME_MS + SETTLE_TIME_MS) {
          startScanCycle(reverseReason == REV_ESCAPE_TRAP);
        }
      }
      break;
    }

    case STATE_SCANNING: {
      switch (scanPhase) {
        case SCAN_SETTLE: {
          stopMotors();
          if (now - scanPhaseStartedMs >= SETTLE_TIME_MS) {
            scanPhase = SCAN_SAMPLE;
            scanSampleCount = 0;
            scanPhaseStartedMs = now;
          }
          break;
        }

        case SCAN_SAMPLE: {
          if (gotNewPing && scanSampleCount < 3) {
            scanSamples[scanSampleCount++] = lastDistanceCm;
            if (scanSampleCount >= 3) {
              // Require >= 2 valid pings per direction for reliability
              int valid[3];
              int vCount = 0;
              for (int k = 0; k < 3; k++) {
                if (scanSamples[k] > 0) valid[vCount++] = scanSamples[k];
              }
              int measured = -1;
              if (vCount == 3) {
                measured = median3(valid[0], valid[1], valid[2]);
              } else if (vCount == 2) {
                measured = min(valid[0], valid[1]);
              }
              sectorClearance[scanStepIndex] = measured;
              scanStepIndex++;

              if (scanStepIndex >= SCAN_SECTORS) {
                if (selectBestCorridor()) {
                  if (alignStepsRemaining == 0) {
                    scanPhase = SCAN_VERIFY_FWD;
                    scanPhaseStartedMs = now;
                  } else {
                    scanPhase = SCAN_ALIGN_ROTATE;
                    scanPhaseStartedMs = now;
                    if (scanTurnLeft) rotateLeft(); else rotateRight();
                  }
                } else {
                  escapeRetryCount++;
                  if (escapeRetryCount >= MAX_ESCAPE_RETRIES) {
                    executeEmergencyStop(STATE_ERROR);
                  } else {
                    startReverseCycle(REV_ESCAPE_TRAP);
                  }
                }
              } else {
                scanPhase = SCAN_ROTATE;
                scanPhaseStartedMs = now;
                if (scanTurnLeft) rotateLeft(); else rotateRight();
              }
            }
          }
          break;
        }

        case SCAN_ROTATE: {
          if (now - scanPhaseStartedMs >= SCAN_ROTATE_STEP_MS) {
            stopMotors();
            scanPhase = SCAN_SETTLE;
            scanPhaseStartedMs = now;
          }
          break;
        }

        case SCAN_ALIGN_ROTATE: {
          unsigned long alignDuration = (unsigned long)alignStepsRemaining * SCAN_ROTATE_STEP_MS;
          if (now - scanPhaseStartedMs >= alignDuration) {
            stopMotors();
            scanPhase = SCAN_ALIGN_SETTLE;
            scanPhaseStartedMs = now;
          }
          break;
        }

        case SCAN_ALIGN_SETTLE: {
          stopMotors();
          if (now - scanPhaseStartedMs >= SETTLE_TIME_MS) {
            scanPhase = SCAN_VERIFY_FWD;
            scanSampleCount = 0;
            scanPhaseStartedMs = now;
          }
          break;
        }

        case SCAN_VERIFY_FWD: {
          if (gotNewPing) {
            if (lastDistanceCm > DIST_OBSTACLE_CM) {
              escapeRetryCount = 0;
              closeCautionCount = 0;
              currentState = STATE_AUTO_MOP;
              moveForward();
              emitTelemetryNow();
            } else {
              escapeRetryCount++;
              if (escapeRetryCount >= MAX_ESCAPE_RETRIES) {
                executeEmergencyStop(STATE_ERROR);
              } else {
                startReverseCycle(REV_ESCAPE_TRAP);
              }
            }
          }
          break;
        }
      }
      break;
    }

    case STATE_STANDBY:
    case STATE_STOPPED:
    case STATE_ERROR:
    case STATE_COMPLETED:
    default: {
      stopMotors();
      if (mopRelayActive) {
        setMopRelay(false);
      }
      break;
    }
  }

  // Periodic structured telemetry broadcast
  if (now - lastTelemetryMs >= TELEMETRY_INTERVAL_MS) {
    lastTelemetryMs = now;
    emitTelemetryNow();
  }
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
    return this.isBleConnected() ? this.bleDevice?.name || ESP32_DEVICE_NAME : null;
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
    const nextState: Esp32TelemetryState = {
      ...this.state,
      lastLine: line,
      updatedAt: Date.now(),
    };

    // Structured protocol: DIST:45|MOP:1|STATE:AUTO_MOP|TIME:90
    const distMatch = line.match(/DIST\s*:\s*(-?\d+)/i);
    if (distMatch) {
      const val = Number(distMatch[1]);
      nextState.distanceCm = val >= 0 ? val : null;
    }

    const mopMatch = line.match(/MOP\s*:\s*([01])/i);
    if (mopMatch) {
      nextState.mopRelayOn = mopMatch[1] === '1';
    }

    const stateMatch = line.match(/STATE\s*:\s*([A-Z_]+)/i);
    if (stateMatch) {
      nextState.robotState = stateMatch[1].toUpperCase();
    }

    const timeMatch = line.match(/TIME\s*:\s*(\d+)/i);
    if (timeMatch) {
      nextState.remainingTimeSec = Number(timeMatch[1]);
    }

    this.state = nextState;
    this.onTelemetryCb?.(nextState, line);
  }

  private onGattDisconnected = () => {
    this.bleRxChar = null;
    this.bleTxChar = null;
    this.bleDevice = null;
    this.state = {
      ...INITIAL_ESP32_TELEMETRY,
      robotState: 'STOPPED',
    };
    this.onDisconnectCb?.();
  };

  private onTxValueChanged = (event: any) => {
    const value: DataView | undefined = event?.target?.value;
    if (!value) return;
    const text = new TextDecoder().decode(value);
    this.handleIncomingChunk(text);
  };

  private async writeBleCommand(command: string): Promise<void> {
    if (!this.isBleConnected() || !this.bleRxChar) {
      throw new Error('ESP32 is not connected over Bluetooth.');
    }
    const bytes = new TextEncoder().encode(command.trim() + '\n');
    const writeOp = this.bleWriteQueue.then(async () => {
      if (!this.isBleConnected() || !this.bleRxChar) {
        throw new Error('ESP32 Bluetooth disconnected before write.');
      }
      const props = this.bleRxChar.properties;
      if (props?.write && typeof this.bleRxChar.writeValueWithResponse === 'function') {
        await this.bleRxChar.writeValueWithResponse(bytes);
      } else if (
        props?.writeWithoutResponse &&
        typeof this.bleRxChar.writeValueWithoutResponse === 'function'
      ) {
        await this.bleRxChar.writeValueWithoutResponse(bytes);
      } else {
        await this.bleRxChar.writeValue(bytes);
      }
    });
    this.bleWriteQueue = writeOp.catch(() => {});
    await writeOp;
  }

  public async connectBle(): Promise<string> {
    if (!isSecureBleContext()) {
      throw new Error('Web Bluetooth requires a secure HTTPS or localhost origin.');
    }
    if (!isWebBluetoothSupported()) {
      throw new Error('Web Bluetooth requires Google Chrome or Microsoft Edge.');
    }

    const navBle = (navigator as unknown as { bluetooth: any }).bluetooth;
    const device = await navBle.requestDevice({
      filters: [{ name: ESP32_DEVICE_NAME, services: [NUS_SERVICE_UUID] }],
      optionalServices: [NUS_SERVICE_UUID],
    });

    device.addEventListener('gattserverdisconnected', this.onGattDisconnected);

    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(NUS_SERVICE_UUID);
    const rxChar = await service.getCharacteristic(NUS_RX_CHAR_UUID);
    const txChar = await service.getCharacteristic(NUS_TX_CHAR_UUID);

    await txChar.startNotifications();
    txChar.addEventListener('characteristicvaluechanged', this.onTxValueChanged);

    this.bleDevice = device;
    this.bleRxChar = rxChar;
    this.bleTxChar = txChar;
    this.rxBuffer = '';

    await this.writeBleCommand('MOP_STATUS');
    return device.name || ESP32_DEVICE_NAME;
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
      // Ignore cleanup errors
    }
    this.bleDevice = null;
    this.bleRxChar = null;
    this.bleTxChar = null;
    this.state = { ...INITIAL_ESP32_TELEMETRY };
  }

  public async startCleaning(durationSec = 120): Promise<string> {
    if (!this.isBleConnected()) {
      await this.connectBle();
    }
    const cleanSec = Math.max(1, Math.round(durationSec));
    const cmd = `MOP_START:${cleanSec}`;
    await this.writeBleCommand(cmd);
    return `Sent "${cmd}" to ${this.getBleDeviceName() || ESP32_DEVICE_NAME}`;
  }

  public async emergencyStop(): Promise<string> {
    if (!this.isBleConnected()) {
      throw new Error('Cannot send STOP: ESP32 Bluetooth is not connected.');
    }
    await this.writeBleCommand('MOP_STOP');
    return `Sent "MOP_STOP" to ${this.getBleDeviceName() || ESP32_DEVICE_NAME}`;
  }

  public async requestStatus(): Promise<void> {
    if (!this.isBleConnected()) {
      throw new Error('ESP32 Bluetooth is not connected.');
    }
    await this.writeBleCommand('MOP_STATUS');
  }

  public async connectSerial(): Promise<void> {
    if (!isWebSerialSupportedEsp32()) {
      throw new Error('Web Serial requires Chrome or Edge on desktop.');
    }
    const navSerial = (navigator as unknown as { serial: any }).serial;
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
      await this.writeBleCommand(clean);
      return `Sent "${clean}" to ${this.getBleDeviceName() || ESP32_DEVICE_NAME} via Bluetooth BLE`;
    }

    if (transport === 'serial') {
      if (!this.isSerialConnected()) {
        throw new Error('ESP32 USB Serial not connected.');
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

    const base = wifiBaseUrl.trim().replace(/\/+$/, '');
    if (!base) {
      throw new Error('Enter your ESP32 local URL (e.g. http://192.168.1.50).');
    }
    const isStart = clean.startsWith('MOP_START');
    const secMatch = clean.match(/:(\d+)/);
    const endpoint = isStart
      ? `${base}/mop?sec=${secMatch ? secMatch[1] : '120'}`
      : `${base}/dock`;

    const res = await fetch(endpoint, { method: 'GET', mode: 'cors' });
    if (!res.ok) {
      throw new Error(`ESP32 Wi-Fi HTTP ${res.status}`);
    }
    return `Sent ${isStart ? 'MOP' : 'STOP'} to ESP32 Wi-Fi (${endpoint})`;
  }
}

export const esp32MopManager = new Esp32MopManager();
