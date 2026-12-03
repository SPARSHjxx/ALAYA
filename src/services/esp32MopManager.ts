// Free, zero-subscription controller for DIY ESP32 Mop Robots
// Works on any HTTPS domain (GitHub Pages, Vercel Free, Netlify) via Web Bluetooth (BLE),
// Web Serial (USB), Arduino Serial Relay, or Local Wi-Fi HTTP.

export type Esp32Transport = 'ble' | 'serial' | 'wifi' | 'arduino_relay';

const NUS_SERVICE_UUID = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
const NUS_RX_CHAR_UUID = '6e400002-b5a3-f393-e0a9-e50e24dcca9e';

export const isWebBluetoothSupported = (): boolean =>
  typeof navigator !== 'undefined' && 'bluetooth' in (navigator as any);

export const isWebSerialSupportedEsp32 = (): boolean =>
  typeof navigator !== 'undefined' && 'serial' in (navigator as any);

export const ESP32_SAMPLE_SKETCH = `// ALAYA DIY ESP32 Mop Robot (BLE + USB Serial, Zero Subscription)
// Board: ESP32 Dev Module | Baud: 115200 | BLE Name: ALAYA-MOP-ESP32
#include <BLEDevice.h>
#include <BLEServer.h>
#include <BLEUtils.h>

#define MOP_MOTOR_PIN 26   // Relay / L298N IN1 for mop + pump
#define DIR_BACK_PIN  27   // Optional return/reverse pin

#define SERVICE_UUID "6e400001-b5a3-f393-e0a9-e50e24dcca9e"
#define RX_CHAR_UUID "6e400002-b5a3-f393-e0a9-e50e24dcca9e"

unsigned long stopAtMs = 0;

void handleCmd(String cmd) {
  cmd.trim();
  if (cmd.startsWith("MOP_START")) {
    int sec = 10;
    int idx = cmd.indexOf(':');
    if (idx > 0) sec = cmd.substring(idx + 1).toInt();
    digitalWrite(DIR_BACK_PIN, LOW);
    digitalWrite(MOP_MOTOR_PIN, HIGH);
    stopAtMs = (sec > 0) ? millis() + (unsigned long)sec * 1000UL : 0;
    Serial.println("ESP32: MOPPING STARTED");
  } else if (cmd == "MOP_DOCK" || cmd == "MOP_STOP") {
    digitalWrite(MOP_MOTOR_PIN, LOW);
    digitalWrite(DIR_BACK_PIN, HIGH);
    delay(600);
    digitalWrite(DIR_BACK_PIN, LOW);
    stopAtMs = 0;
    Serial.println("ESP32: STOPPED / DOCKED");
  }
}

class CmdCallbacks : public BLECharacteristicCallbacks {
  void onWrite(BLECharacteristic *pChar) {
    String val = String(pChar->getValue().c_str());
    handleCmd(val);
  }
};

void setup() {
  Serial.begin(115200);
  pinMode(MOP_MOTOR_PIN, OUTPUT);
  pinMode(DIR_BACK_PIN, OUTPUT);
  BLEDevice::init("ALAYA-MOP-ESP32");
  BLEServer *srv = BLEDevice::createServer();
  BLEService *svc = srv->createService(SERVICE_UUID);
  BLECharacteristic *rx = svc->createCharacteristic(
    RX_CHAR_UUID,
    BLECharacteristic::PROPERTY_WRITE | BLECharacteristic::PROPERTY_WRITE_NR
  );
  rx->setCallbacks(new CmdCallbacks());
  svc->start();
  BLEDevice::getAdvertising()->addServiceUUID(SERVICE_UUID);
  BLEDevice::getAdvertising()->start();
}

void loop() {
  if (Serial.available()) handleCmd(Serial.readStringUntil('\\n'));
  if (stopAtMs > 0 && millis() >= stopAtMs) handleCmd("MOP_DOCK");
}`;

class Esp32MopManager {
  private bleDevice: any = null;
  private bleRxChar: any = null;
  private serialPort: any = null;

  public isBleConnected(): boolean {
    return Boolean(this.bleDevice?.gatt?.connected && this.bleRxChar);
  }

  public isSerialConnected(): boolean {
    return Boolean(this.serialPort?.writable);
  }

  public getBleDeviceName(): string | null {
    return this.bleDevice?.name || null;
  }

  public async connectBle(): Promise<string> {
    if (!isWebBluetoothSupported()) {
      throw new Error('Web Bluetooth requires Chrome or Edge (desktop or Android).');
    }
    const navBle = (navigator as any).bluetooth;
    const device = await navBle.requestDevice({
      filters: [{ services: [NUS_SERVICE_UUID] }, { namePrefix: 'ALAYA' }],
      optionalServices: [NUS_SERVICE_UUID],
    });
    const server = await device.gatt.connect();
    const service = await server.getPrimaryService(NUS_SERVICE_UUID);
    const rxChar = await service.getCharacteristic(NUS_RX_CHAR_UUID);
    this.bleDevice = device;
    this.bleRxChar = rxChar;
    return device.name || 'ALAYA-MOP-ESP32';
  }

  public disconnectBle() {
    try {
      this.bleDevice?.gatt?.disconnect();
    } catch {
      // Ignore
    }
    this.bleDevice = null;
    this.bleRxChar = null;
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
      if (typeof this.bleRxChar.writeValueWithoutResponse === 'function') {
        await this.bleRxChar.writeValueWithoutResponse(bytes);
      } else {
        await this.bleRxChar.writeValue(bytes);
      }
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
