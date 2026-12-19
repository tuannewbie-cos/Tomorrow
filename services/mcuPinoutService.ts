// services/mcuPinoutService.ts — Tomorrow v4.35 (Day 39 — Phase 3 STEM Lab)
// 100% Local (< 2ms, 0-token, 0-eval, 0 external deps) Microcontroller Pinout Atlas,
// 8-Peripheral Auto-Wiring Engine with 3.3V/5V Safety Guard, and Clean SVG/Mermaid Flowchart Generator.

export type McuBoardId =
  | 'arduino_uno'
  | 'esp32_devkit'
  | 'stm32_bluepill'
  | 'esp8266_nodemcu'
  | 'arduino_nano';

export type PeripheralId =
  | 'dht11_dht22'
  | 'hc_sr04'
  | 'oled_ssd1306'
  | 'mpu6050'
  | 'l298n'
  | 'servo_sg90'
  | 'rfid_rc522'
  | 'ds18b20';

export type PinProtocolTag =
  | 'POWER'
  | 'GND'
  | 'I2C'
  | 'SPI'
  | 'UART'
  | 'PWM'
  | 'ADC'
  | 'DIGITAL'
  | 'CAUTION';

export type PinProtocolFilter = 'ALL' | 'I2C' | 'SPI' | 'UART' | 'PWM' | 'ADC' | 'CAUTION';

export type McuCardMode = 'PINOUT' | 'WIRING' | 'BLOCK';

export type PeripheralProtocol =
  | 'I2C'
  | 'SPI'
  | 'PWM'
  | 'ONE_WIRE'
  | 'GPIO_HBRIDGE'
  | 'ULTRASONIC';

export interface McuPinSpec {
  id: string;
  label: string;
  gpio?: string;
  side: 'left' | 'right';
  order: number;
  tags: PinProtocolTag[];
  functions: string[];
  fiveVoltTolerant?: boolean;
  caution?: string;
}

export interface McuBoardSpec {
  id: McuBoardId;
  name: string;
  shortName: string;
  mcuChip: string;
  architecture: string;
  clockSpeed: string;
  logicVoltage: 3.3 | 5;
  vinRange: string;
  maxCurrentPerPinMa: string;
  flashRam: string;
  busSummary: {
    i2c: string;
    spi: string;
    uart: string;
    pwm: string;
    adc: string;
  };
  defaultPins: {
    vcc3v3: string;
    vcc5v: string;
    gnd: string;
    sda: string;
    scl: string;
    mosi: string;
    miso: string;
    sck: string;
    cs: string;
    rst: string;
    pwm1: string;
    gpio1: string;
    gpio2: string;
    gpio3: string;
    oneWire: string;
    trig: string;
    echo: string;
    echoFiveVoltTolerant: boolean;
    intPin: string;
    codeNames: {
      sda: string;
      scl: string;
      cs: string;
      rst: string;
      pwm1: string;
      gpio1: string;
      gpio2: string;
      oneWire: string;
      trig: string;
      echo: string;
    };
  };
  hardwareWarnings: string[];
  pins: McuPinSpec[];
  aliases: string[];
}

export interface PeripheralSpec {
  id: PeripheralId;
  name: string;
  shortName: string;
  protocol: PeripheralProtocol;
  vccSpec: string;
  requires3v3Only?: boolean;
  requires5vPower?: boolean;
  outputLogicVoltage: 3.3 | 5;
  i2cAddress?: string;
  pins: string[];
  notes: string[];
  aliases: string[];
}

export interface WiringConnectionItem {
  mcuPin: string;
  peripheralPin: string;
  signalType: 'POWER' | 'GND' | 'BUS' | 'DATA' | 'PWM';
  note?: string;
}

export interface BlockStageItem {
  id: string;
  label: string;
  detail?: string;
}

export interface BlockDiagramPreset {
  id: 'iot_weather' | 'obstacle_robot' | 'rfid_door_lock' | 'pid_balancer';
  title: string;
  subtitle: string;
  stages: BlockStageItem[];
  keywords: string[];
}

export interface McuSchematicResult {
  ok: boolean;
  mode: McuCardMode;
  title: string;
  subtitle?: string;
  boardId?: McuBoardId;
  peripheralId?: PeripheralId;
  filterProtocol?: PinProtocolFilter;
  summaryText: string;
  quickSpecs?: Array<{ label: string; value: string }>;
  connections?: WiringConnectionItem[];
  blockStages?: BlockStageItem[];
  warnings?: string[];
  mermaidCode?: string;
  starterCode?: string;
  error?: string;
}

// ============================================================================
// 1. HELPERS
// ============================================================================

function foldVi(text: string): string {
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

function utf8ByteLength(str: string): number {
  let bytes = 0;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c < 0x80) bytes += 1;
    else if (c < 0x800) bytes += 2;
    else if (c >= 0xd800 && c <= 0xdbff) {
      bytes += 4;
      i++;
    } else bytes += 3;
  }
  return bytes;
}

function escapeMermaidLabel(raw: string): string {
  return (raw || '')
    .replace(/"/g, "'")
    .replace(/[\r\n]+/g, ' ')
    .replace(/[<>{}|`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function makeAsciiNodeId(raw: string, fallback: string): string {
  const cleaned = foldVi(raw)
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .toUpperCase();
  if (!cleaned) return fallback;
  return /^[0-9]/.test(cleaned) ? `N_${cleaned.slice(0, 14)}` : cleaned.slice(0, 16);
}

// ============================================================================
// 2. CATALOG: 5 MICROCONTROLLER BOARDS (DATASHEET-ACCURATE)
// ============================================================================

export const MCU_BOARD_CATALOG: Record<McuBoardId, McuBoardSpec> = {
  arduino_uno: {
    id: 'arduino_uno',
    name: 'Arduino Uno R3 (ATmega328P)',
    shortName: 'Arduino Uno R3',
    mcuChip: 'ATmega328P',
    architecture: '8-bit AVR',
    clockSpeed: '16 MHz',
    logicVoltage: 5,
    vinRange: '7–12V DC',
    maxCurrentPerPinMa: '20 mA khuyến nghị (max 40 mA)',
    flashRam: '32 KB Flash • 2 KB SRAM',
    busSummary: {
      i2c: 'A4 (SDA), A5 (SCL)',
      spi: 'D10 (SS), D11 (MOSI), D12 (MISO), D13 (SCK)',
      uart: 'D0 (RX), D1 (TX)',
      pwm: 'D3, D5, D6, D9, D10, D11 (~)',
      adc: 'A0–A5 (10-bit, 0–5V)',
    },
    defaultPins: {
      vcc3v3: '3.3V',
      vcc5v: '5V',
      gnd: 'GND',
      sda: 'A4 (SDA)',
      scl: 'A5 (SCL)',
      mosi: 'D11 (MOSI)',
      miso: 'D12 (MISO)',
      sck: 'D13 (SCK)',
      cs: 'D10 (SS)',
      rst: 'D9',
      pwm1: 'D9 (PWM)',
      gpio1: 'D7',
      gpio2: 'D8',
      gpio3: 'D4',
      oneWire: 'D2',
      trig: 'D9',
      echo: 'D10',
      echoFiveVoltTolerant: true,
      intPin: 'D2 (INT0)',
      codeNames: {
        sda: 'A4',
        scl: 'A5',
        cs: '10',
        rst: '9',
        pwm1: '9',
        gpio1: '7',
        gpio2: '8',
        oneWire: '2',
        trig: '9',
        echo: '10',
      },
    },
    hardwareWarnings: [
      'Logic 5V; tránh gắn ngoại vi vào D0 (RX) / D1 (TX) khi đang nạp code hoặc dùng Serial Monitor.',
      'Dòng khuyến nghị <= 20 mA/chân (tối đa tuyệt đối 40 mA, tổng I/O <= 200 mA); không cấp tải lớn từ chân 5V USB.',
      'Ngoại vi 3.3V (như RC522, ESP-01) tuyệt đối cấp từ chân 3.3V (tối đa ~50 mA) và cân nhắc phân áp logic 5V → 3.3V.',
    ],
    pins: [
      // Left side (Power + Analog)
      { id: 'uno_ioref', label: 'IOREF', side: 'left', order: 1, tags: ['POWER'], functions: ['5V Ref'], fiveVoltTolerant: true },
      { id: 'uno_rst', label: 'RESET', side: 'left', order: 2, tags: ['CAUTION'], functions: ['Reset Active-Low'], caution: 'Kéo xuống GND sẽ reset chip' },
      { id: 'uno_3v3', label: '3.3V', side: 'left', order: 3, tags: ['POWER'], functions: ['3.3V Out (~50mA)'] },
      { id: 'uno_5v', label: '5V', side: 'left', order: 4, tags: ['POWER'], functions: ['5V Regulated'] },
      { id: 'uno_gnd1', label: 'GND', side: 'left', order: 5, tags: ['GND'], functions: ['Ground'] },
      { id: 'uno_gnd2', label: 'GND', side: 'left', order: 6, tags: ['GND'], functions: ['Ground'] },
      { id: 'uno_vin', label: 'VIN', side: 'left', order: 7, tags: ['POWER'], functions: ['7–12V DC Input'] },
      { id: 'uno_a0', label: 'A0', gpio: 'PC0', side: 'left', order: 8, tags: ['ADC', 'DIGITAL'], functions: ['ADC0', 'D14'], fiveVoltTolerant: true },
      { id: 'uno_a1', label: 'A1', gpio: 'PC1', side: 'left', order: 9, tags: ['ADC', 'DIGITAL'], functions: ['ADC1', 'D15'], fiveVoltTolerant: true },
      { id: 'uno_a2', label: 'A2', gpio: 'PC2', side: 'left', order: 10, tags: ['ADC', 'DIGITAL'], functions: ['ADC2', 'D16'], fiveVoltTolerant: true },
      { id: 'uno_a3', label: 'A3', gpio: 'PC3', side: 'left', order: 11, tags: ['ADC', 'DIGITAL'], functions: ['ADC3', 'D17'], fiveVoltTolerant: true },
      { id: 'uno_a4', label: 'A4', gpio: 'PC4', side: 'left', order: 12, tags: ['I2C', 'ADC', 'DIGITAL'], functions: ['SDA', 'ADC4'], fiveVoltTolerant: true },
      { id: 'uno_a5', label: 'A5', gpio: 'PC5', side: 'left', order: 13, tags: ['I2C', 'ADC', 'DIGITAL'], functions: ['SCL', 'ADC5'], fiveVoltTolerant: true },
      // Right side (Digital D13 -> D0)
      { id: 'uno_d13', label: 'D13', gpio: 'PB5', side: 'right', order: 1, tags: ['SPI', 'DIGITAL'], functions: ['SCK', 'LED_BUILTIN'], fiveVoltTolerant: true },
      { id: 'uno_d12', label: 'D12', gpio: 'PB4', side: 'right', order: 2, tags: ['SPI', 'DIGITAL'], functions: ['MISO'], fiveVoltTolerant: true },
      { id: 'uno_d11', label: 'D11~', gpio: 'PB3', side: 'right', order: 3, tags: ['SPI', 'PWM', 'DIGITAL'], functions: ['MOSI', 'PWM'], fiveVoltTolerant: true },
      { id: 'uno_d10', label: 'D10~', gpio: 'PB2', side: 'right', order: 4, tags: ['SPI', 'PWM', 'DIGITAL'], functions: ['SS', 'PWM'], fiveVoltTolerant: true },
      { id: 'uno_d9', label: 'D9~', gpio: 'PB1', side: 'right', order: 5, tags: ['PWM', 'DIGITAL'], functions: ['PWM'], fiveVoltTolerant: true },
      { id: 'uno_d8', label: 'D8', gpio: 'PB0', side: 'right', order: 6, tags: ['DIGITAL'], functions: ['Digital I/O'], fiveVoltTolerant: true },
      { id: 'uno_d7', label: 'D7', gpio: 'PD7', side: 'right', order: 7, tags: ['DIGITAL'], functions: ['Digital I/O'], fiveVoltTolerant: true },
      { id: 'uno_d6', label: 'D6~', gpio: 'PD6', side: 'right', order: 8, tags: ['PWM', 'DIGITAL'], functions: ['PWM'], fiveVoltTolerant: true },
      { id: 'uno_d5', label: 'D5~', gpio: 'PD5', side: 'right', order: 9, tags: ['PWM', 'DIGITAL'], functions: ['PWM'], fiveVoltTolerant: true },
      { id: 'uno_d4', label: 'D4', gpio: 'PD4', side: 'right', order: 10, tags: ['DIGITAL'], functions: ['Digital I/O'], fiveVoltTolerant: true },
      { id: 'uno_d3', label: 'D3~', gpio: 'PD3', side: 'right', order: 11, tags: ['PWM', 'DIGITAL'], functions: ['PWM', 'INT1'], fiveVoltTolerant: true },
      { id: 'uno_d2', label: 'D2', gpio: 'PD2', side: 'right', order: 12, tags: ['DIGITAL'], functions: ['INT0'], fiveVoltTolerant: true },
      { id: 'uno_d1', label: 'D1', gpio: 'PD1', side: 'right', order: 13, tags: ['UART', 'CAUTION'], functions: ['TX0'], fiveVoltTolerant: true, caution: 'Dùng cho nạp code & USB Serial' },
      { id: 'uno_d0', label: 'D0', gpio: 'PD0', side: 'right', order: 14, tags: ['UART', 'CAUTION'], functions: ['RX0'], fiveVoltTolerant: true, caution: 'Dùng cho nạp code & USB Serial' },
    ],
    aliases: ['arduino uno', 'uno r3', 'uno', 'atmega328p uno', 'arduino'],
  },

  esp32_devkit: {
    id: 'esp32_devkit',
    name: 'ESP32 DevKit V1 (30-pin WROOM-32)',
    shortName: 'ESP32 DevKit V1',
    mcuChip: 'ESP32-WROOM-32',
    architecture: 'Dual-Core Xtensa LX6 32-bit',
    clockSpeed: '240 MHz (Wi-Fi + BLE)',
    logicVoltage: 3.3,
    vinRange: '5V USB / VIN 5–9V',
    maxCurrentPerPinMa: '12 mA khuyến nghị (max 40 mA)',
    flashRam: '4 MB Flash • 520 KB SRAM',
    busSummary: {
      i2c: 'GPIO21 (SDA), GPIO22 (SCL)',
      spi: 'VSPI: GPIO23 (MOSI), GPIO19 (MISO), GPIO18 (SCK), GPIO5 (CS)',
      uart: 'UART2: GPIO16 (RX2), GPIO17 (TX2) | UART0: GPIO3/1',
      pwm: 'Hầu hết GPIO xuất (trừ 34–39), 16 kênh LEDC',
      adc: 'ADC1 (an toàn Wi-Fi): GPIO32–36, 39 (12-bit)',
    },
    defaultPins: {
      vcc3v3: '3V3',
      vcc5v: 'VIN (5V)',
      gnd: 'GND',
      sda: 'GPIO21 (SDA)',
      scl: 'GPIO22 (SCL)',
      mosi: 'GPIO23 (VSPI MOSI)',
      miso: 'GPIO19 (VSPI MISO)',
      sck: 'GPIO18 (VSPI SCK)',
      cs: 'GPIO5 (VSPI CS)',
      rst: 'GPIO27',
      pwm1: 'GPIO13 (PWM)',
      gpio1: 'GPIO26',
      gpio2: 'GPIO27',
      gpio3: 'GPIO14',
      oneWire: 'GPIO4',
      trig: 'GPIO5',
      echo: 'GPIO18',
      echoFiveVoltTolerant: false,
      intPin: 'GPIO4',
      codeNames: {
        sda: '21',
        scl: '22',
        cs: '5',
        rst: '27',
        pwm1: '13',
        gpio1: '26',
        gpio2: '27',
        oneWire: '4',
        trig: '5',
        echo: '18',
      },
    },
    hardwareWarnings: [
      'Logic 3.3V (KHÔNG chịu 5V trên bất kỳ chân GPIO nào — cảm biến xuất 5V như HC-SR04 ECHO bắt buộc qua cầu phân áp 1kΩ + 2kΩ).',
      'GPIO34, GPIO35, GPIO36 (VP), GPIO39 (VN) CHỈ đọc Input và KHÔNG có điện trở pull-up / pull-down nội.',
      'ADC2 (GPIO0, 2, 4, 12–15, 25–27) xung đột không đọc được khi bật Wi-Fi — luôn ưu tiên ADC1 (GPIO32–36, 39).',
      'Strapping pins (GPIO0, GPIO2, GPIO12, GPIO15) quyết định chế độ boot/điện áp flash; tránh kéo sai mức lúc khởi động (GPIO2 gắn LED onboard).',
    ],
    pins: [
      // Left 15 pins (30-pin DevKit V1)
      { id: 'esp32_en', label: 'EN', side: 'left', order: 1, tags: ['CAUTION'], functions: ['Reset / Enable'], caution: 'Kéo xuống GND để reset chip' },
      { id: 'esp32_vp', label: 'VP', gpio: 'GPIO36', side: 'left', order: 2, tags: ['ADC', 'CAUTION'], functions: ['ADC1_CH0', 'Input-Only'], caution: 'Chỉ Input, không có pull-up nội' },
      { id: 'esp32_vn', label: 'VN', gpio: 'GPIO39', side: 'left', order: 3, tags: ['ADC', 'CAUTION'], functions: ['ADC1_CH3', 'Input-Only'], caution: 'Chỉ Input, không có pull-up nội' },
      { id: 'esp32_g34', label: 'D34', gpio: 'GPIO34', side: 'left', order: 4, tags: ['ADC', 'CAUTION'], functions: ['ADC1_CH6', 'Input-Only'], caution: 'Chỉ Input, không có pull-up nội' },
      { id: 'esp32_g35', label: 'D35', gpio: 'GPIO35', side: 'left', order: 5, tags: ['ADC', 'CAUTION'], functions: ['ADC1_CH7', 'Input-Only'], caution: 'Chỉ Input, không có pull-up nội' },
      { id: 'esp32_g32', label: 'D32', gpio: 'GPIO32', side: 'left', order: 6, tags: ['ADC', 'PWM', 'DIGITAL'], functions: ['ADC1_CH4', 'Touch9', 'PWM'] },
      { id: 'esp32_g33', label: 'D33', gpio: 'GPIO33', side: 'left', order: 7, tags: ['ADC', 'PWM', 'DIGITAL'], functions: ['ADC1_CH5', 'Touch8', 'PWM'] },
      { id: 'esp32_g25', label: 'D25', gpio: 'GPIO25', side: 'left', order: 8, tags: ['ADC', 'PWM', 'DIGITAL', 'CAUTION'], functions: ['DAC1', 'ADC2_CH8', 'PWM'], caution: 'ADC2 không dùng được khi bật Wi-Fi' },
      { id: 'esp32_g26', label: 'D26', gpio: 'GPIO26', side: 'left', order: 9, tags: ['ADC', 'PWM', 'DIGITAL', 'CAUTION'], functions: ['DAC2', 'ADC2_CH9', 'PWM'], caution: 'ADC2 không dùng được khi bật Wi-Fi' },
      { id: 'esp32_g27', label: 'D27', gpio: 'GPIO27', side: 'left', order: 10, tags: ['ADC', 'PWM', 'DIGITAL', 'CAUTION'], functions: ['ADC2_CH7', 'PWM'], caution: 'ADC2 không dùng được khi bật Wi-Fi' },
      { id: 'esp32_g14', label: 'D14', gpio: 'GPIO14', side: 'left', order: 11, tags: ['SPI', 'PWM', 'DIGITAL'], functions: ['HSPI_SCK', 'PWM'] },
      { id: 'esp32_g12', label: 'D12', gpio: 'GPIO12', side: 'left', order: 12, tags: ['SPI', 'PWM', 'CAUTION'], functions: ['HSPI_MISO', 'Strapping'], caution: 'Strapping pin: kéo HIGH khi boot gây lỗi flash' },
      { id: 'esp32_g13', label: 'D13', gpio: 'GPIO13', side: 'left', order: 13, tags: ['SPI', 'PWM', 'DIGITAL'], functions: ['HSPI_MOSI', 'PWM'] },
      { id: 'esp32_gnd1', label: 'GND', side: 'left', order: 14, tags: ['GND'], functions: ['Ground'] },
      { id: 'esp32_vin', label: 'VIN', side: 'left', order: 15, tags: ['POWER'], functions: ['5V Power In/Out (USB)'] },
      // Right 15 pins (30-pin DevKit V1)
      { id: 'esp32_g23', label: 'D23', gpio: 'GPIO23', side: 'right', order: 1, tags: ['SPI', 'PWM', 'DIGITAL'], functions: ['VSPI_MOSI', 'PWM'] },
      { id: 'esp32_g22', label: 'D22', gpio: 'GPIO22', side: 'right', order: 2, tags: ['I2C', 'PWM', 'DIGITAL'], functions: ['I2C_SCL', 'PWM'] },
      { id: 'esp32_tx0', label: 'TX0', gpio: 'GPIO1', side: 'right', order: 3, tags: ['UART', 'CAUTION'], functions: ['UART0_TX', 'USB Serial'], caution: 'Dùng cho nạp code & Serial log' },
      { id: 'esp32_rx0', label: 'RX0', gpio: 'GPIO3', side: 'right', order: 4, tags: ['UART', 'CAUTION'], functions: ['UART0_RX', 'USB Serial'], caution: 'Dùng cho nạp code & Serial log' },
      { id: 'esp32_g21', label: 'D21', gpio: 'GPIO21', side: 'right', order: 5, tags: ['I2C', 'PWM', 'DIGITAL'], functions: ['I2C_SDA', 'PWM'] },
      { id: 'esp32_g19', label: 'D19', gpio: 'GPIO19', side: 'right', order: 6, tags: ['SPI', 'PWM', 'DIGITAL'], functions: ['VSPI_MISO', 'PWM'] },
      { id: 'esp32_g18', label: 'D18', gpio: 'GPIO18', side: 'right', order: 7, tags: ['SPI', 'PWM', 'DIGITAL'], functions: ['VSPI_SCK', 'PWM'] },
      { id: 'esp32_g5', label: 'D5', gpio: 'GPIO5', side: 'right', order: 8, tags: ['SPI', 'PWM', 'DIGITAL'], functions: ['VSPI_CS', 'PWM'] },
      { id: 'esp32_tx2', label: 'TX2', gpio: 'GPIO17', side: 'right', order: 9, tags: ['UART', 'PWM', 'DIGITAL'], functions: ['UART2_TX', 'PWM'] },
      { id: 'esp32_rx2', label: 'RX2', gpio: 'GPIO16', side: 'right', order: 10, tags: ['UART', 'PWM', 'DIGITAL'], functions: ['UART2_RX', 'PWM'] },
      { id: 'esp32_g4', label: 'D4', gpio: 'GPIO4', side: 'right', order: 11, tags: ['ADC', 'PWM', 'DIGITAL', 'CAUTION'], functions: ['ADC2_CH0', 'PWM'], caution: 'ADC2 xung đột Wi-Fi; dùng tốt cho Digital/PWM' },
      { id: 'esp32_g2', label: 'D2', gpio: 'GPIO2', side: 'right', order: 12, tags: ['PWM', 'DIGITAL', 'CAUTION'], functions: ['LED_BUILTIN', 'Strapping'], caution: 'Strapping pin + LED onboard; tránh kéo HIGH lúc nạp' },
      { id: 'esp32_g15', label: 'D15', gpio: 'GPIO15', side: 'right', order: 13, tags: ['SPI', 'PWM', 'CAUTION'], functions: ['HSPI_CS', 'Strapping'], caution: 'Strapping pin (xuất PWM ngắn lúc boot)' },
      { id: 'esp32_gnd2', label: 'GND', side: 'right', order: 14, tags: ['GND'], functions: ['Ground'] },
      { id: 'esp32_3v3', label: '3V3', side: 'right', order: 15, tags: ['POWER'], functions: ['3.3V Regulated Out'] },
    ],
    aliases: ['esp32', 'esp 32', 'esp32 devkit', 'esp32 wroom', 'wroom32', 'devkit v1'],
  },

  stm32_bluepill: {
    id: 'stm32_bluepill',
    name: 'STM32F103C8T6 Blue Pill (ARM Cortex-M3)',
    shortName: 'STM32 Blue Pill',
    mcuChip: 'STM32F103C8T6',
    architecture: '32-bit ARM Cortex-M3',
    clockSpeed: '72 MHz',
    logicVoltage: 3.3,
    vinRange: '5V (USB / chân 5V) hoặc 3.3V',
    maxCurrentPerPinMa: '8 mA chuẩn (max 25 mA/chân)',
    flashRam: '64 KB Flash • 20 KB SRAM',
    busSummary: {
      i2c: 'I2C1: PB6 (SCL), PB7 (SDA) | I2C2: PB10/PB11',
      spi: 'SPI1: PA4 (NSS), PA5 (SCK), PA6 (MISO), PA7 (MOSI)',
      uart: 'USART1: PA9 (TX), PA10 (RX) | USART2: PA2/PA3',
      pwm: 'PA0–PA3 (TIM2), PA6–PA7 (TIM3), PA8–PA10 (TIM1), PB6–PB9 (TIM4)',
      adc: 'PA0–PA7, PB0–PB1 (12-bit, 0–3.3V, KHÔNG chịu 5V)',
    },
    defaultPins: {
      vcc3v3: '3.3V',
      vcc5v: '5V',
      gnd: 'GND',
      sda: 'PB7 (I2C1_SDA, FT)',
      scl: 'PB6 (I2C1_SCL, FT)',
      mosi: 'PA7 (SPI1_MOSI)',
      miso: 'PA6 (SPI1_MISO)',
      sck: 'PA5 (SPI1_SCK)',
      cs: 'PA4 (SPI1_NSS)',
      rst: 'PB0',
      pwm1: 'PA8 (TIM1_CH1, PWM)',
      gpio1: 'PB12 (FT)',
      gpio2: 'PB13 (FT)',
      gpio3: 'PB14 (FT)',
      oneWire: 'PA1',
      trig: 'PB12',
      echo: 'PB13',
      echoFiveVoltTolerant: true,
      intPin: 'PB5',
      codeNames: {
        sda: 'PB7',
        scl: 'PB6',
        cs: 'PA4',
        rst: 'PB0',
        pwm1: 'PA8',
        gpio1: 'PB12',
        gpio2: 'PB13',
        oneWire: 'PA1',
        trig: 'PB12',
        echo: 'PB13',
      },
    },
    hardwareWarnings: [
      'Logic 3.3V; chỉ nhóm chân đánh dấu FT (5V-Tolerant: PA8–PA15, PB6–PB15) mới chịu được mức áp 5V ở chế độ Input số.',
      'Toàn bộ chân ADC (PA0–PA7, PB0–PB1) TUYỆT ĐỐI KHÔNG chịu 5V — cấp quá 3.6V sẽ hỏng kênh ADC/MCU.',
      'LED onboard PC13 hoạt động mức thấp (Active-Low: kéo LOW để sáng) và dòng tối đa chỉ ~3 mA.',
      'Nạp & debug chuẩn qua cổng SWD (SWDIO, SWCLK, GND, 3.3V) bằng ST-Link V2.',
    ],
    pins: [
      // Left 16 representative header pins
      { id: 'stm_vbat', label: 'VBAT', side: 'left', order: 1, tags: ['POWER'], functions: ['RTC Backup'] },
      { id: 'stm_pc13', label: 'PC13', gpio: 'PC13', side: 'left', order: 2, tags: ['DIGITAL', 'CAUTION'], functions: ['LED_BUILTIN (Active-Low)'], caution: 'Active-Low, dòng giới hạn ~3mA' },
      { id: 'stm_pa0', label: 'PA0', gpio: 'PA0', side: 'left', order: 3, tags: ['ADC', 'PWM', 'DIGITAL'], functions: ['ADC0', 'TIM2_CH1', 'WKUP'] },
      { id: 'stm_pa1', label: 'PA1', gpio: 'PA1', side: 'left', order: 4, tags: ['ADC', 'PWM', 'DIGITAL'], functions: ['ADC1', 'TIM2_CH2'] },
      { id: 'stm_pa2', label: 'PA2', gpio: 'PA2', side: 'left', order: 5, tags: ['UART', 'ADC', 'PWM'], functions: ['USART2_TX', 'ADC2'] },
      { id: 'stm_pa3', label: 'PA3', gpio: 'PA3', side: 'left', order: 6, tags: ['UART', 'ADC', 'PWM'], functions: ['USART2_RX', 'ADC3'] },
      { id: 'stm_pa4', label: 'PA4', gpio: 'PA4', side: 'left', order: 7, tags: ['SPI', 'ADC', 'DIGITAL'], functions: ['SPI1_NSS', 'ADC4'] },
      { id: 'stm_pa5', label: 'PA5', gpio: 'PA5', side: 'left', order: 8, tags: ['SPI', 'ADC', 'DIGITAL'], functions: ['SPI1_SCK', 'ADC5'] },
      { id: 'stm_pa6', label: 'PA6', gpio: 'PA6', side: 'left', order: 9, tags: ['SPI', 'ADC', 'PWM'], functions: ['SPI1_MISO', 'ADC6', 'TIM3_CH1'] },
      { id: 'stm_pa7', label: 'PA7', gpio: 'PA7', side: 'left', order: 10, tags: ['SPI', 'ADC', 'PWM'], functions: ['SPI1_MOSI', 'ADC7', 'TIM3_CH2'] },
      { id: 'stm_pb0', label: 'PB0', gpio: 'PB0', side: 'left', order: 11, tags: ['ADC', 'PWM', 'DIGITAL'], functions: ['ADC8', 'TIM3_CH3'] },
      { id: 'stm_pb1', label: 'PB1', gpio: 'PB1', side: 'left', order: 12, tags: ['ADC', 'PWM', 'DIGITAL'], functions: ['ADC9', 'TIM3_CH4'] },
      { id: 'stm_pb10', label: 'PB10', gpio: 'PB10', side: 'left', order: 13, tags: ['I2C', 'UART', 'DIGITAL'], functions: ['I2C2_SCL', 'USART3_TX', '5V-FT'], fiveVoltTolerant: true },
      { id: 'stm_pb11', label: 'PB11', gpio: 'PB11', side: 'left', order: 14, tags: ['I2C', 'UART', 'DIGITAL'], functions: ['I2C2_SDA', 'USART3_RX', '5V-FT'], fiveVoltTolerant: true },
      { id: 'stm_3v3', label: '3.3V', side: 'left', order: 15, tags: ['POWER'], functions: ['3.3V Regulated'] },
      { id: 'stm_gnd1', label: 'GND', side: 'left', order: 16, tags: ['GND'], functions: ['Ground'] },
      // Right 16 pins
      { id: 'stm_pb12', label: 'PB12', gpio: 'PB12', side: 'right', order: 1, tags: ['SPI', 'DIGITAL'], functions: ['SPI2_NSS', '5V-FT'], fiveVoltTolerant: true },
      { id: 'stm_pb13', label: 'PB13', gpio: 'PB13', side: 'right', order: 2, tags: ['SPI', 'DIGITAL'], functions: ['SPI2_SCK', '5V-FT'], fiveVoltTolerant: true },
      { id: 'stm_pb14', label: 'PB14', gpio: 'PB14', side: 'right', order: 3, tags: ['SPI', 'DIGITAL'], functions: ['SPI2_MISO', '5V-FT'], fiveVoltTolerant: true },
      { id: 'stm_pb15', label: 'PB15', gpio: 'PB15', side: 'right', order: 4, tags: ['SPI', 'DIGITAL'], functions: ['SPI2_MOSI', '5V-FT'], fiveVoltTolerant: true },
      { id: 'stm_pa8', label: 'PA8', gpio: 'PA8', side: 'right', order: 5, tags: ['PWM', 'DIGITAL'], functions: ['TIM1_CH1', '5V-FT'], fiveVoltTolerant: true },
      { id: 'stm_pa9', label: 'PA9', gpio: 'PA9', side: 'right', order: 6, tags: ['UART', 'PWM'], functions: ['USART1_TX', 'TIM1_CH2', '5V-FT'], fiveVoltTolerant: true },
      { id: 'stm_pa10', label: 'PA10', gpio: 'PA10', side: 'right', order: 7, tags: ['UART', 'PWM'], functions: ['USART1_RX', 'TIM1_CH3', '5V-FT'], fiveVoltTolerant: true },
      { id: 'stm_pa11', label: 'PA11', gpio: 'PA11', side: 'right', order: 8, tags: ['PWM', 'DIGITAL', 'CAUTION'], functions: ['USB_DM', 'CAN_RX', '5V-FT'], fiveVoltTolerant: true, caution: 'Dùng cho USB D-' },
      { id: 'stm_pa12', label: 'PA12', gpio: 'PA12', side: 'right', order: 9, tags: ['DIGITAL', 'CAUTION'], functions: ['USB_DP', 'CAN_TX', '5V-FT'], fiveVoltTolerant: true, caution: 'Dùng cho USB D+' },
      { id: 'stm_pa15', label: 'PA15', gpio: 'PA15', side: 'right', order: 10, tags: ['DIGITAL'], functions: ['JTDI', '5V-FT'], fiveVoltTolerant: true },
      { id: 'stm_pb6', label: 'PB6', gpio: 'PB6', side: 'right', order: 11, tags: ['I2C', 'PWM', 'DIGITAL'], functions: ['I2C1_SCL', 'TIM4_CH1', '5V-FT'], fiveVoltTolerant: true },
      { id: 'stm_pb7', label: 'PB7', gpio: 'PB7', side: 'right', order: 12, tags: ['I2C', 'PWM', 'DIGITAL'], functions: ['I2C1_SDA', 'TIM4_CH2', '5V-FT'], fiveVoltTolerant: true },
      { id: 'stm_pb8', label: 'PB8', gpio: 'PB8', side: 'right', order: 13, tags: ['PWM', 'DIGITAL'], functions: ['TIM4_CH3', '5V-FT'], fiveVoltTolerant: true },
      { id: 'stm_pb9', label: 'PB9', gpio: 'PB9', side: 'right', order: 14, tags: ['PWM', 'DIGITAL'], functions: ['TIM4_CH4', '5V-FT'], fiveVoltTolerant: true },
      { id: 'stm_swd', label: 'SWD', gpio: 'PA13/14', side: 'right', order: 15, tags: ['CAUTION'], functions: ['SWDIO', 'SWCLK (ST-Link)'], fiveVoltTolerant: true, caution: 'Cổng nạp debug SWD (PA13/PA14)' },
      { id: 'stm_5v', label: '5V', side: 'right', order: 16, tags: ['POWER'], functions: ['5V USB / Vin'] },
    ],
    aliases: ['stm32', 'blue pill', 'bluepill', 'stm32f103', 'stm32f103c8t6', 'stm 32'],
  },

  esp8266_nodemcu: {
    id: 'esp8266_nodemcu',
    name: 'NodeMCU ESP8266 (ESP-12E)',
    shortName: 'NodeMCU ESP8266',
    mcuChip: 'ESP8266EX (ESP-12E)',
    architecture: '32-bit Xtensa L106',
    clockSpeed: '80 / 160 MHz (Wi-Fi)',
    logicVoltage: 3.3,
    vinRange: '5V USB / VIN 5–9V',
    maxCurrentPerPinMa: '12 mA/chân',
    flashRam: '4 MB Flash • ~80 KB User RAM',
    busSummary: {
      i2c: 'D2 (GPIO4 = SDA), D1 (GPIO5 = SCL)',
      spi: 'D5 (GPIO14 = SCK), D6 (GPIO12 = MISO), D7 (GPIO13 = MOSI), D8 (GPIO15 = CS)',
      uart: 'TX (GPIO1), RX (GPIO3)',
      pwm: 'Software PWM trên D1, D2, D5, D6, D7, D8',
      adc: 'A0 (1 kênh ADC 10-bit, dải tối đa 3.3V qua cầu phân áp board)',
    },
    defaultPins: {
      vcc3v3: '3V3',
      vcc5v: 'VU / VIN (5V)',
      gnd: 'GND',
      sda: 'D2 (GPIO4 / SDA)',
      scl: 'D1 (GPIO5 / SCL)',
      mosi: 'D7 (GPIO13 / MOSI)',
      miso: 'D6 (GPIO12 / MISO)',
      sck: 'D5 (GPIO14 / SCK)',
      cs: 'D8 (GPIO15 / CS)',
      rst: 'D3 (GPIO0)',
      pwm1: 'D5 (GPIO14 / PWM)',
      gpio1: 'D1 (GPIO5)',
      gpio2: 'D2 (GPIO4)',
      gpio3: 'D6 (GPIO12)',
      oneWire: 'D2 (GPIO4)',
      trig: 'D5 (GPIO14)',
      echo: 'D6 (GPIO12)',
      echoFiveVoltTolerant: false,
      intPin: 'D5 (GPIO14)',
      codeNames: {
        sda: 'D2',
        scl: 'D1',
        cs: 'D8',
        rst: 'D3',
        pwm1: 'D5',
        gpio1: 'D1',
        gpio2: 'D2',
        oneWire: 'D2',
        trig: 'D5',
        echo: 'D6',
      },
    },
    hardwareWarnings: [
      'Logic 3.3V (KHÔNG chịu 5V trên các chân GPIO hay A0; cảm biến xuất 5V như HC-SR04 ECHO bắt buộc qua phân áp 1kΩ + 2kΩ).',
      'Chân boot nhạy cảm: D3 (GPIO0) & D4 (GPIO2) không được kéo LOW lúc boot; D8 (GPIO15) không được kéo HIGH lúc boot.',
      'D0 (GPIO16) dùng đánh thức Deep Sleep, không hỗ trợ ngắt ngoài (Interrupt) và I2C/PWM chuẩn.',
      'Duy nhất 1 kênh Analog A0 (10-bit, 0–3.3V trên NodeMCU; trên module ESP-12E trần chỉ chịu 0–1.0V).',
    ],
    pins: [
      // Left side
      { id: 'n8266_a0', label: 'A0', gpio: 'ADC0', side: 'left', order: 1, tags: ['ADC'], functions: ['ADC 10-bit (0–3.3V)'] },
      { id: 'n8266_gnd1', label: 'GND', side: 'left', order: 2, tags: ['GND'], functions: ['Ground'] },
      { id: 'n8266_vu', label: 'VU', side: 'left', order: 3, tags: ['POWER'], functions: ['5V USB Out'] },
      { id: 'n8266_3v3_1', label: '3V3', side: 'left', order: 4, tags: ['POWER'], functions: ['3.3V Out'] },
      { id: 'n8266_en', label: 'EN', side: 'left', order: 5, tags: ['CAUTION'], functions: ['Chip Enable'], caution: 'Kéo LOW sẽ tắt chip' },
      { id: 'n8266_rst', label: 'RST', side: 'left', order: 6, tags: ['CAUTION'], functions: ['Reset'], caution: 'Kéo LOW để reset' },
      { id: 'n8266_gnd2', label: 'GND', side: 'left', order: 7, tags: ['GND'], functions: ['Ground'] },
      { id: 'n8266_vin', label: 'VIN', side: 'left', order: 8, tags: ['POWER'], functions: ['5V Input'] },
      // Right side (D0..D8 + RX/TX)
      { id: 'n8266_d0', label: 'D0', gpio: 'GPIO16', side: 'right', order: 1, tags: ['DIGITAL', 'CAUTION'], functions: ['WAKE / DeepSleep'], caution: 'Không hỗ trợ Interrupt/I2C' },
      { id: 'n8266_d1', label: 'D1', gpio: 'GPIO5', side: 'right', order: 2, tags: ['I2C', 'PWM', 'DIGITAL'], functions: ['SCL', 'PWM (An toàn)'] },
      { id: 'n8266_d2', label: 'D2', gpio: 'GPIO4', side: 'right', order: 3, tags: ['I2C', 'PWM', 'DIGITAL'], functions: ['SDA', 'PWM (An toàn)'] },
      { id: 'n8266_d3', label: 'D3', gpio: 'GPIO0', side: 'right', order: 4, tags: ['DIGITAL', 'CAUTION'], functions: ['FLASH / Boot'], caution: 'Kéo LOW khi khởi động sẽ vào chế độ nạp' },
      { id: 'n8266_d4', label: 'D4', gpio: 'GPIO2', side: 'right', order: 5, tags: ['DIGITAL', 'CAUTION'], functions: ['LED_BUILTIN', 'TX1'], caution: 'Boot fail nếu kéo LOW; LED active-low' },
      { id: 'n8266_d5', label: 'D5', gpio: 'GPIO14', side: 'right', order: 6, tags: ['SPI', 'PWM', 'DIGITAL'], functions: ['SCK', 'PWM (An toàn)'] },
      { id: 'n8266_d6', label: 'D6', gpio: 'GPIO12', side: 'right', order: 7, tags: ['SPI', 'PWM', 'DIGITAL'], functions: ['MISO', 'PWM (An toàn)'] },
      { id: 'n8266_d7', label: 'D7', gpio: 'GPIO13', side: 'right', order: 8, tags: ['SPI', 'PWM', 'DIGITAL'], functions: ['MOSI', 'PWM (An toàn)'] },
      { id: 'n8266_d8', label: 'D8', gpio: 'GPIO15', side: 'right', order: 9, tags: ['SPI', 'PWM', 'CAUTION'], functions: ['CS', 'Pull-down nội'], caution: 'Boot fail nếu bị kéo HIGH lúc bật nguồn' },
      { id: 'n8266_rx', label: 'RX', gpio: 'GPIO3', side: 'right', order: 10, tags: ['UART', 'CAUTION'], functions: ['UART0_RX'], caution: 'Dùng cho nạp code & Serial' },
      { id: 'n8266_tx', label: 'TX', gpio: 'GPIO1', side: 'right', order: 11, tags: ['UART', 'CAUTION'], functions: ['UART0_TX'], caution: 'Dùng cho nạp code & Serial' },
    ],
    aliases: ['esp8266', 'esp 8266', 'nodemcu', 'node mcu', 'esp-12e', 'esp12e', 'wemos'],
  },

  arduino_nano: {
    id: 'arduino_nano',
    name: 'Arduino Nano (ATmega328P)',
    shortName: 'Arduino Nano',
    mcuChip: 'ATmega328P',
    architecture: '8-bit AVR',
    clockSpeed: '16 MHz',
    logicVoltage: 5,
    vinRange: '7–12V DC (chân VIN)',
    maxCurrentPerPinMa: '20 mA khuyến nghị (max 40 mA)',
    flashRam: '32 KB Flash • 2 KB SRAM',
    busSummary: {
      i2c: 'A4 (SDA), A5 (SCL)',
      spi: 'D10 (SS), D11 (MOSI), D12 (MISO), D13 (SCK)',
      uart: 'D0 (RX), D1 (TX)',
      pwm: 'D3, D5, D6, D9, D10, D11 (~)',
      adc: 'A0–A7 (10-bit; A6, A7 CHỈ đọc Analog)',
    },
    defaultPins: {
      vcc3v3: '3V3',
      vcc5v: '5V',
      gnd: 'GND',
      sda: 'A4 (SDA)',
      scl: 'A5 (SCL)',
      mosi: 'D11 (MOSI)',
      miso: 'D12 (MISO)',
      sck: 'D13 (SCK)',
      cs: 'D10 (SS)',
      rst: 'D9',
      pwm1: 'D9 (PWM)',
      gpio1: 'D7',
      gpio2: 'D8',
      gpio3: 'D4',
      oneWire: 'D2',
      trig: 'D9',
      echo: 'D10',
      echoFiveVoltTolerant: true,
      intPin: 'D2 (INT0)',
      codeNames: {
        sda: 'A4',
        scl: 'A5',
        cs: '10',
        rst: '9',
        pwm1: '9',
        gpio1: '7',
        gpio2: '8',
        oneWire: '2',
        trig: '9',
        echo: '10',
      },
    },
    hardwareWarnings: [
      'Logic 5V; chân A6 và A7 CHỈ đọc Analog Input (không thể dùng digitalRead/digitalWrite hay xuất PWM).',
      'Tránh nối cảm biến vào D0 (RX) / D1 (TX) khi đang nạp code qua USB.',
      'Nguồn 3V3 lấy từ chip USB-UART (CH340/FT232) dòng rất nhỏ (~30–50 mA), không đủ kéo Wi-Fi hay tải nặng.',
    ],
    pins: [
      // Left 15 pins
      { id: 'nano_d13', label: 'D13', gpio: 'PB5', side: 'left', order: 1, tags: ['SPI', 'DIGITAL'], functions: ['SCK', 'LED_BUILTIN'], fiveVoltTolerant: true },
      { id: 'nano_3v3', label: '3V3', side: 'left', order: 2, tags: ['POWER'], functions: ['3.3V Out (~30–50mA)'] },
      { id: 'nano_ref', label: 'AREF', side: 'left', order: 3, tags: ['ADC'], functions: ['Analog Reference'] },
      { id: 'nano_a0', label: 'A0', gpio: 'PC0', side: 'left', order: 4, tags: ['ADC', 'DIGITAL'], functions: ['ADC0'], fiveVoltTolerant: true },
      { id: 'nano_a1', label: 'A1', gpio: 'PC1', side: 'left', order: 5, tags: ['ADC', 'DIGITAL'], functions: ['ADC1'], fiveVoltTolerant: true },
      { id: 'nano_a2', label: 'A2', gpio: 'PC2', side: 'left', order: 6, tags: ['ADC', 'DIGITAL'], functions: ['ADC2'], fiveVoltTolerant: true },
      { id: 'nano_a3', label: 'A3', gpio: 'PC3', side: 'left', order: 7, tags: ['ADC', 'DIGITAL'], functions: ['ADC3'], fiveVoltTolerant: true },
      { id: 'nano_a4', label: 'A4', gpio: 'PC4', side: 'left', order: 8, tags: ['I2C', 'ADC', 'DIGITAL'], functions: ['SDA', 'ADC4'], fiveVoltTolerant: true },
      { id: 'nano_a5', label: 'A5', gpio: 'PC5', side: 'left', order: 9, tags: ['I2C', 'ADC', 'DIGITAL'], functions: ['SCL', 'ADC5'], fiveVoltTolerant: true },
      { id: 'nano_a6', label: 'A6', gpio: 'ADC6', side: 'left', order: 10, tags: ['ADC', 'CAUTION'], functions: ['Analog Input Only'], caution: 'Chỉ đọc Analog, không xuất Digital' },
      { id: 'nano_a7', label: 'A7', gpio: 'ADC7', side: 'left', order: 11, tags: ['ADC', 'CAUTION'], functions: ['Analog Input Only'], caution: 'Chỉ đọc Analog, không xuất Digital' },
      { id: 'nano_5v', label: '5V', side: 'left', order: 12, tags: ['POWER'], functions: ['5V Regulated'] },
      { id: 'nano_rst1', label: 'RST', side: 'left', order: 13, tags: ['CAUTION'], functions: ['Reset'] },
      { id: 'nano_gnd1', label: 'GND', side: 'left', order: 14, tags: ['GND'], functions: ['Ground'] },
      { id: 'nano_vin', label: 'VIN', side: 'left', order: 15, tags: ['POWER'], functions: ['7–12V Input'] },
      // Right 15 pins
      { id: 'nano_d12', label: 'D12', gpio: 'PB4', side: 'right', order: 1, tags: ['SPI', 'DIGITAL'], functions: ['MISO'], fiveVoltTolerant: true },
      { id: 'nano_d11', label: 'D11~', gpio: 'PB3', side: 'right', order: 2, tags: ['SPI', 'PWM', 'DIGITAL'], functions: ['MOSI', 'PWM'], fiveVoltTolerant: true },
      { id: 'nano_d10', label: 'D10~', gpio: 'PB2', side: 'right', order: 3, tags: ['SPI', 'PWM', 'DIGITAL'], functions: ['SS', 'PWM'], fiveVoltTolerant: true },
      { id: 'nano_d9', label: 'D9~', gpio: 'PB1', side: 'right', order: 4, tags: ['PWM', 'DIGITAL'], functions: ['PWM'], fiveVoltTolerant: true },
      { id: 'nano_d8', label: 'D8', gpio: 'PB0', side: 'right', order: 5, tags: ['DIGITAL'], functions: ['Digital I/O'], fiveVoltTolerant: true },
      { id: 'nano_d7', label: 'D7', gpio: 'PD7', side: 'right', order: 6, tags: ['DIGITAL'], functions: ['Digital I/O'], fiveVoltTolerant: true },
      { id: 'nano_d6', label: 'D6~', gpio: 'PD6', side: 'right', order: 7, tags: ['PWM', 'DIGITAL'], functions: ['PWM'], fiveVoltTolerant: true },
      { id: 'nano_d5', label: 'D5~', gpio: 'PD5', side: 'right', order: 8, tags: ['PWM', 'DIGITAL'], functions: ['PWM'], fiveVoltTolerant: true },
      { id: 'nano_d4', label: 'D4', gpio: 'PD4', side: 'right', order: 9, tags: ['DIGITAL'], functions: ['Digital I/O'], fiveVoltTolerant: true },
      { id: 'nano_d3', label: 'D3~', gpio: 'PD3', side: 'right', order: 10, tags: ['PWM', 'DIGITAL'], functions: ['PWM', 'INT1'], fiveVoltTolerant: true },
      { id: 'nano_d2', label: 'D2', gpio: 'PD2', side: 'right', order: 11, tags: ['DIGITAL'], functions: ['INT0'], fiveVoltTolerant: true },
      { id: 'nano_gnd2', label: 'GND', side: 'right', order: 12, tags: ['GND'], functions: ['Ground'] },
      { id: 'nano_rst2', label: 'RST', side: 'right', order: 13, tags: ['CAUTION'], functions: ['Reset'] },
      { id: 'nano_rx0', label: 'RX0', gpio: 'D0', side: 'right', order: 14, tags: ['UART', 'CAUTION'], functions: ['UART_RX'], fiveVoltTolerant: true, caution: 'Dùng cho nạp code & Serial' },
      { id: 'nano_tx1', label: 'TX1', gpio: 'D1', side: 'right', order: 15, tags: ['UART', 'CAUTION'], functions: ['UART_TX'], fiveVoltTolerant: true, caution: 'Dùng cho nạp code & Serial' },
    ],
    aliases: ['arduino nano', 'nano', 'nano v3', 'atmega328p nano'],
  },
};

export const MCU_BOARD_LIST: McuBoardSpec[] = [
  MCU_BOARD_CATALOG.esp32_devkit,
  MCU_BOARD_CATALOG.arduino_uno,
  MCU_BOARD_CATALOG.stm32_bluepill,
  MCU_BOARD_CATALOG.esp8266_nodemcu,
  MCU_BOARD_CATALOG.arduino_nano,
];

// ============================================================================
// 3. CATALOG: 8 PROJECT PERIPHERALS & SENSORS
// ============================================================================

export const PERIPHERAL_CATALOG: Record<PeripheralId, PeripheralSpec> = {
  oled_ssd1306: {
    id: 'oled_ssd1306',
    name: 'Màn hình OLED 0.96" SSD1306 (I2C)',
    shortName: 'OLED SSD1306 (0x3C)',
    protocol: 'I2C',
    vccSpec: '3.3–5V DC',
    outputLogicVoltage: 3.3,
    i2cAddress: '0x3C',
    pins: ['VCC', 'GND', 'SCL', 'SDA'],
    notes: [
      'Địa chỉ I2C mặc định 0x3C (một số module hàn jumper sang 0x3D).',
      'Hỗ trợ VCC 3.3–5V nhờ IC ổn áp nội trên module; luôn kiểm tra thứ tự chân VCC/GND in trên PCB.',
    ],
    aliases: ['oled', 'ssd1306', 'man hinh oled', 'oled 0.96', 'oled i2c', 'sh1106'],
  },

  hc_sr04: {
    id: 'hc_sr04',
    name: 'Cảm biến siêu âm HC-SR04 (Đo khoảng cách)',
    shortName: 'HC-SR04 Ultrasonic',
    protocol: 'ULTRASONIC',
    vccSpec: '5V DC (bản tiêu chuẩn)',
    requires5vPower: true,
    outputLogicVoltage: 5,
    pins: ['VCC (5V)', 'TRIG', 'ECHO (5V Out)', 'GND'],
    notes: [
      'Bản HC-SR04 chuẩn cần nguồn 5V ổn định; khoảng đo 2–400 cm.',
      'Chân ECHO xuất xung mức 5V → khi nối với MCU 3.3V không chịu 5V bắt buộc dùng cầu phân áp 1kΩ + 2kΩ để hạ 5V → 3.33V.',
    ],
    aliases: ['hc-sr04', 'hcsr04', 'hc sr04', 'sieu am', 'cam bien sieu am', 'ultrasonic', 'do khoang cach'],
  },

  dht11_dht22: {
    id: 'dht11_dht22',
    name: 'Cảm biến nhiệt độ & độ ẩm DHT11 / DHT22',
    shortName: 'DHT11 / DHT22',
    protocol: 'ONE_WIRE',
    vccSpec: '3.3–5V DC',
    outputLogicVoltage: 3.3,
    pins: ['VCC', 'DATA', 'GND'],
    notes: [
      'Nếu dùng cảm biến rời (4 chân chưa có mạch module), cần điện trở kéo lên (pull-up) 4.7kΩ–10kΩ giữa DATA và VCC.',
      'Tốc độ lấy mẫu tối đa: 1s/lần (DHT11) hoặc 2s/lần (DHT22).',
    ],
    aliases: ['dht11', 'dht22', 'dht', 'nhiet do do am', 'nhiet am', 'am2302'],
  },

  mpu6050: {
    id: 'mpu6050',
    name: 'Cảm biến IMU 6 trục MPU6050 (Gia tốc & Con quay)',
    shortName: 'MPU6050 IMU (0x68)',
    protocol: 'I2C',
    vccSpec: '3.3–5V (module GY-521 có LDO 3.3V)',
    outputLogicVoltage: 3.3,
    i2cAddress: '0x68',
    pins: ['VCC', 'GND', 'SCL', 'SDA', 'INT'],
    notes: [
      'Địa chỉ I2C 0x68 khi AD0 nối GND (hoặc 0x69 khi AD0 kéo lên 3.3V).',
      'Chip MPU6050 gốc chạy 3.3V; board GY-521 tích hợp ổn áp 3.3V và pull-up I2C sẵn.',
    ],
    aliases: ['mpu6050', 'mpu 6050', 'gy-521', 'gy521', 'imu', 'gia toc', 'con quay', 'gyro'],
  },

  l298n: {
    id: 'l298n',
    name: 'Mạch cầu H L298N (Điều khiển động cơ DC)',
    shortName: 'L298N H-Bridge',
    protocol: 'GPIO_HBRIDGE',
    vccSpec: '7–12V (cổng +12V cho động cơ)',
    outputLogicVoltage: 5,
    pins: ['+12V (Motor)', 'GND (Chung)', 'ENA (PWM)', 'IN1', 'IN2'],
    notes: [
      'KHÔNG lấy nguồn động cơ trực tiếp từ chân 5V USB của MCU (dễ sụt áp reset hoặc cháy cổng USB).',
      'Bắt buộc nối chung dây GND giữa nguồn động cơ (pin/adapter), L298N và MCU để có chung mức tham chiếu logic.',
    ],
    aliases: ['l298n', 'l298', 'cau h', 'driver dong co', 'dong co dc', 'motor driver', 'h-bridge'],
  },

  servo_sg90: {
    id: 'servo_sg90',
    name: 'Động cơ Servo SG90 (PWM 50Hz)',
    shortName: 'Servo SG90',
    protocol: 'PWM',
    vccSpec: '4.8–6V DC (chuẩn 5V)',
    requires5vPower: true,
    outputLogicVoltage: 3.3,
    pins: ['SIG (Cam/Vàng)', 'VCC 5V (Đỏ)', 'GND (Nâu)'],
    notes: [
      'Điều khiển bằng xung PWM chu kỳ 20ms (50Hz), độ rộng xung 0.5–2.5ms tương ứng 0°–180°.',
      'Nếu dùng tải nặng hoặc >= 2 servo, bắt buộc cấp nguồn 5V rời (>= 2A) và nối chung GND với MCU.',
    ],
    aliases: ['sg90', 'mg996r', 'servo', 'dong co servo'],
  },

  rfid_rc522: {
    id: 'rfid_rc522',
    name: 'Module RFID MFRC522 (SPI 13.56 MHz)',
    shortName: 'RFID MFRC522 (3.3V)',
    protocol: 'SPI',
    vccSpec: '3.3V DC (TUYỆT ĐỐI KHÔNG CẤP 5V)',
    requires3v3Only: true,
    outputLogicVoltage: 3.3,
    pins: ['3.3V', 'RST', 'GND', 'MISO', 'MOSI', 'SCK', 'SDA (SS/CS)'],
    notes: [
      'MFRC522 CHỈ chạy 3.3V — cấp 5V vào chân VCC sẽ làm cháy chip tức thì.',
      'Chân ghi "SDA" trên board RC522 là chân chọn chip SPI (SS/CS), không phải I2C.',
    ],
    aliases: ['rc522', 'mfrc522', 'rfid', 'the tu', 'doc the rfid'],
  },

  ds18b20: {
    id: 'ds18b20',
    name: 'Cảm biến nhiệt độ chống nước DS18B20 (1-Wire)',
    shortName: 'DS18B20 (1-Wire)',
    protocol: 'ONE_WIRE',
    vccSpec: '3.3–5V DC',
    outputLogicVoltage: 3.3,
    pins: ['VCC (Đỏ)', 'DQ (Vàng)', 'GND (Đen)'],
    notes: [
      'BẮT BUỘC gắn điện trở kéo lên (pull-up) 4.7kΩ giữa chân tín hiệu DQ và VCC.',
      'Cho phép mắc song song nhiều cảm biến DS18B20 trên cùng 1 chân DQ nhờ địa chỉ 64-bit duy nhất.',
    ],
    aliases: ['ds18b20', 'ds18', '1-wire', 'nhiet do chong nuoc', 'cam bien nhiet do'],
  },
};

export const PERIPHERAL_LIST: PeripheralSpec[] = [
  PERIPHERAL_CATALOG.oled_ssd1306,
  PERIPHERAL_CATALOG.hc_sr04,
  PERIPHERAL_CATALOG.dht11_dht22,
  PERIPHERAL_CATALOG.mpu6050,
  PERIPHERAL_CATALOG.rfid_rc522,
  PERIPHERAL_CATALOG.l298n,
  PERIPHERAL_CATALOG.servo_sg90,
  PERIPHERAL_CATALOG.ds18b20,
];

// ============================================================================
// 4. BLOCK DIAGRAM PRESETS (4 REAL-WORLD EMBEDDED PROJECTS)
// ============================================================================

export const BLOCK_DIAGRAM_PRESETS: BlockDiagramPreset[] = [
  {
    id: 'iot_weather',
    title: 'Trạm thời tiết IoT ESP32',
    subtitle: 'Đọc DHT22 + hiển thị OLED + đẩy telemetry MQTT/Wi-Fi',
    stages: [
      { id: 'S1', label: 'DHT22 + Cảm biến', detail: '1-Wire GPIO4' },
      { id: 'S2', label: 'ESP32 DevKit V1', detail: 'Đọc & lọc mẫu' },
      { id: 'S3', label: 'OLED SSD1306', detail: 'I2C 0x3C cục bộ' },
      { id: 'S4', label: 'MQTT / Wi-Fi Cloud', detail: 'Dashboard Web/App' },
    ],
    keywords: ['thoi tiet', 'weather', 'iot', 'tram', 'mqtt', 'dht'],
  },
  {
    id: 'obstacle_robot',
    title: 'Robot tránh vật cản Uno + HC-SR04 + L298N',
    subtitle: 'Đo khoảng cách siêu âm → quyết định rẽ → điều khiển cầu H',
    stages: [
      { id: 'R1', label: 'HC-SR04 + Servo', detail: 'Quét khoảng cách' },
      { id: 'R2', label: 'Arduino Uno R3', detail: 'Thuật toán tránh vật' },
      { id: 'R3', label: 'Driver L298N', detail: 'PWM ENA/ENB + IN1..4' },
      { id: 'R4', label: '2 Động cơ DC', detail: 'Pin rời 7.4V–12V' },
    ],
    keywords: ['robot', 'tranh vat can', 'xe tu hanh', 'sieu am', 'l298n'],
  },
  {
    id: 'rfid_door_lock',
    title: 'Khóa cửa thông minh RFID RC522',
    subtitle: 'Quét thẻ 13.56MHz → xác thực UID → kích Relay chốt điện',
    stages: [
      { id: 'D1', label: 'RFID RC522', detail: 'SPI 3.3V đọc UID' },
      { id: 'D2', label: 'ESP32 / Uno', detail: 'So khớp danh sách thẻ' },
      { id: 'D3', label: 'Relay + Solenoid', detail: 'Cách ly opto, nguồn 12V' },
      { id: 'D4', label: 'OLED + Còi Buzzer', detail: 'Phản hồi trạng thái' },
    ],
    keywords: ['khoa cua', 'rfid', 'rc522', 'the tu', 'door lock'],
  },
  {
    id: 'pid_balancer',
    title: 'Hệ cân bằng PID STM32 + MPU6050',
    subtitle: 'Lọc góc nghiêng Kalman/Complementary → vòng lặp PID 200Hz',
    stages: [
      { id: 'P1', label: 'MPU6050 IMU', detail: 'I2C1 PB6/PB7' },
      { id: 'P2', label: 'STM32 Blue Pill', detail: 'Complementary + PID' },
      { id: 'P3', label: 'Cầu H / Stepper', detail: 'PWM Timer 72MHz' },
      { id: 'P4', label: 'Encoder phản hồi', detail: 'Vòng kín tốc độ' },
    ],
    keywords: ['pid', 'can bang', 'stm32', 'mpu6050', 'balancer'],
  },
];

// ============================================================================
// 5. FUZZY RESOLVERS (VIETNAMESE + ENGLISH, DIACRITIC-INSENSITIVE)
// ============================================================================

export function resolveBoardId(query: string): McuBoardId | null {
  const f = foldVi(query);
  if (!f) return null;

  // Order matters: check specific boards before generic "arduino"
  if (/\b(?:esp[\s-]?32|wroom[\s-]?32|devkit[\s-]?v1)\b/.test(f)) return 'esp32_devkit';
  if (/\b(?:esp[\s-]?8266|node[\s-]?mcu|esp[\s-]?12e|wemos)\b/.test(f)) return 'esp8266_nodemcu';
  if (/\b(?:stm[\s-]?32|blue[\s-]?pill|stm32f103|f103c8t6)\b/.test(f)) return 'stm32_bluepill';
  if (/\b(?:arduino[\s-]?nano|nano[\s-]?v3|\bnano\b)\b/.test(f)) return 'arduino_nano';
  if (/\b(?:arduino[\s-]?uno|uno[\s-]?r3|\buno\b|atmega328p|\barduino\b)\b/.test(f)) return 'arduino_uno';

  return null;
}

export function resolvePeripheralId(query: string): PeripheralId | null {
  const f = foldVi(query);
  if (!f) return null;

  if (/\b(?:hc[\s-]?sr04|hcsr04|ultrasonic)\b|sieu am|do khoang cach/.test(f)) return 'hc_sr04';
  if (/\b(?:oled|ssd1306|sh1106)\b/.test(f)) return 'oled_ssd1306';
  if (/\b(?:dht11|dht22|dht|am2302)\b|nhiet do.*do am|nhiet am/.test(f)) return 'dht11_dht22';
  if (/\b(?:mpu[\s-]?6050|gy[\s-]?521|imu|gyro)\b|gia toc|con quay/.test(f)) return 'mpu6050';
  if (/\b(?:l298n|l298|h[\s-]?bridge)\b|cau h|driver dong co|dieu khien dong co/.test(f)) return 'l298n';
  if (/\b(?:sg90|mg996r|servo)\b/.test(f)) return 'servo_sg90';
  if (/\b(?:mfrc522|rc522|rfid)\b|the tu/.test(f)) return 'rfid_rc522';
  if (/\b(?:ds18b20|ds18)\b|nhiet do chong nuoc/.test(f)) return 'ds18b20';

  return null;
}

export function resolveProtocolFilter(query: string): PinProtocolFilter {
  const f = foldVi(query);
  if (/\b(?:i2c|iic|sda|scl)\b/.test(f)) return 'I2C';
  if (/\b(?:spi|vspi|hspi|mosi|miso|sck)\b/.test(f)) return 'SPI';
  if (/\b(?:uart|usart|serial|tx|rx)\b/.test(f)) return 'UART';
  if (/\b(?:pwm|ledc|xung)\b/.test(f)) return 'PWM';
  if (/\b(?:adc|analog|tuong tu)\b/.test(f)) return 'ADC';
  if (/(?:canh bao|caution|tranh|khong nen dung|strapping|input[\s-]*only|loi boot|boot|5v|chiu duoc 5v)/.test(f)) {
    return 'CAUTION';
  }
  return 'ALL';
}

export function resolveBlockPreset(query: string): BlockDiagramPreset | null {
  const f = foldVi(query);
  if (!f) return null;
  for (const preset of BLOCK_DIAGRAM_PRESETS) {
    if (preset.keywords.some((kw) => f.includes(kw))) {
      return preset;
    }
  }
  return null;
}

// ============================================================================
// 6. PINOUT LOOKUP ENGINE
// ============================================================================

export function getFilteredBoardPins(
  boardId: McuBoardId,
  filterProtocol: PinProtocolFilter = 'ALL'
): McuPinSpec[] {
  const board = MCU_BOARD_CATALOG[boardId];
  if (!board) return [];
  if (filterProtocol === 'ALL') return board.pins;
  return board.pins.filter((p) => p.tags.includes(filterProtocol));
}

export function lookupBoardPinout(
  boardId: McuBoardId,
  filterProtocol: PinProtocolFilter = 'ALL'
): McuSchematicResult {
  const board = MCU_BOARD_CATALOG[boardId];
  if (!board) {
    return {
      ok: false,
      mode: 'PINOUT',
      title: 'Không tìm thấy bo mạch MCU',
      summaryText: 'Hỗ trợ 5 bo mạch chuẩn: Arduino Uno, ESP32 DevKit V1, STM32 Blue Pill, NodeMCU ESP8266, Arduino Nano.',
      error: `Không hỗ trợ mã bo mạch: ${boardId}`,
    };
  }

  const matchedPins = getFilteredBoardPins(boardId, filterProtocol);
  const filterLabel = filterProtocol === 'ALL' ? 'Toàn bộ chân' : `Lọc ${filterProtocol}`;
  const pinSummaryList = matchedPins
    .slice(0, 8)
    .map((p) => (p.gpio && p.gpio !== p.label ? `${p.label}(${p.gpio})` : p.label))
    .join(', ');

  const summaryByFilter =
    filterProtocol === 'I2C'
      ? `Bus I2C mặc định: ${board.busSummary.i2c}.`
      : filterProtocol === 'SPI'
        ? `Bus SPI mặc định: ${board.busSummary.spi}.`
        : filterProtocol === 'UART'
          ? `Bus UART: ${board.busSummary.uart}.`
          : filterProtocol === 'PWM'
            ? `Các chân PWM: ${board.busSummary.pwm}.`
            : filterProtocol === 'ADC'
              ? `Kênh ADC: ${board.busSummary.adc}.`
              : filterProtocol === 'CAUTION'
                ? `Các chân cần lưu ý đặc biệt (${matchedPins.length} chân): ${pinSummaryList}.`
                : `Logic ${board.logicVoltage}V • I2C: ${board.busSummary.i2c} • SPI: ${board.busSummary.spi}.`;

  const mcuNode = makeAsciiNodeId(board.shortName, 'MCU');
  const mermaidLines = [
    'flowchart LR',
    `  ${mcuNode}["${escapeMermaidLabel(`${board.shortName} (${board.logicVoltage}V)`)}"]`,
    `  I2C_BUS["I2C: ${escapeMermaidLabel(board.busSummary.i2c)}"]`,
    `  SPI_BUS["SPI: ${escapeMermaidLabel(board.busSummary.spi)}"]`,
    `  UART_BUS["UART: ${escapeMermaidLabel(board.busSummary.uart)}"]`,
    `  ${mcuNode} --> I2C_BUS`,
    `  ${mcuNode} --> SPI_BUS`,
    `  ${mcuNode} --> UART_BUS`,
  ];

  return {
    ok: true,
    mode: 'PINOUT',
    title: `Pinout ${board.shortName}`,
    subtitle: `${board.mcuChip} • ${board.clockSpeed} • Logic ${board.logicVoltage}V (${filterLabel})`,
    boardId,
    filterProtocol,
    summaryText: `${board.name} (${board.flashRam}, cấp nguồn ${board.vinRange}). ${summaryByFilter}`,
    quickSpecs: [
      { label: 'Mức logic', value: `${board.logicVoltage}V (${board.logicVoltage === 3.3 ? 'Chú ý 5V' : 'Chuẩn 5V'})` },
      { label: 'I2C', value: board.busSummary.i2c },
      { label: 'SPI', value: board.busSummary.spi.replace(/^VSPI:\s*|^SPI1:\s*/i, '') },
      { label: 'UART', value: board.busSummary.uart.split('|')[0].trim() },
    ],
    warnings: [...board.hardwareWarnings],
    mermaidCode: mermaidLines.join('\n'),
  };
}

// ============================================================================
// 7. AUTO-WIRING + 3.3V/5V SAFETY GUARD + MERMAID + STARTER CODE
// ============================================================================

export function buildWiringSchematic(
  boardId: McuBoardId,
  peripheralId: PeripheralId
): McuSchematicResult {
  const board = MCU_BOARD_CATALOG[boardId];
  const per = PERIPHERAL_CATALOG[peripheralId];

  if (!board || !per) {
    return {
      ok: false,
      mode: 'WIRING',
      title: 'Không thể dựng sơ đồ nối dây',
      summaryText: 'Vui lòng chọn bo mạch và cảm biến hợp lệ trong danh mục.',
      error: `Thiếu dữ liệu cho board=${boardId}, peripheral=${peripheralId}`,
    };
  }

  const dp = board.defaultPins;
  const connections: WiringConnectionItem[] = [];
  const warnings: string[] = [];
  let starterCode = '';

  switch (peripheralId) {
    case 'oled_ssd1306': {
      const vccPin = board.logicVoltage === 3.3 ? dp.vcc3v3 : dp.vcc5v;
      connections.push(
        { mcuPin: vccPin, peripheralPin: 'VCC', signalType: 'POWER', note: '3.3–5V' },
        { mcuPin: dp.gnd, peripheralPin: 'GND', signalType: 'GND' },
        { mcuPin: dp.sda, peripheralPin: 'SDA', signalType: 'BUS', note: 'I2C Data' },
        { mcuPin: dp.scl, peripheralPin: 'SCL', signalType: 'BUS', note: 'I2C Clock' }
      );
      warnings.push(
        'Địa chỉ I2C mặc định là 0x3C (nếu không sáng, chạy I2C Scanner kiểm tra địa chỉ 0x3D và thứ tự chân VCC/GND trên PCB).'
      );
      starterCode = [
        '#include <Wire.h>',
        '#include <Adafruit_SSD1306.h>',
        'Adafruit_SSD1306 oled(128, 64, &Wire, -1);',
        'void setup() {',
        board.id === 'esp32_devkit'
          ? `  Wire.begin(${dp.codeNames.sda}, ${dp.codeNames.scl});`
          : board.id === 'esp8266_nodemcu'
            ? `  Wire.begin(${dp.codeNames.sda}, ${dp.codeNames.scl});`
            : '  Wire.begin();',
        '  oled.begin(SSD1306_SWITCHCAPVCC, 0x3C);',
        '  oled.clearDisplay(); oled.setTextColor(WHITE);',
        '  oled.println("Tomorrow Lab OK"); oled.display();',
        '}',
      ].join('\n');
      break;
    }

    case 'mpu6050': {
      const vccPin = board.logicVoltage === 3.3 ? dp.vcc3v3 : dp.vcc5v;
      connections.push(
        { mcuPin: vccPin, peripheralPin: 'VCC', signalType: 'POWER', note: 'GY-521 LDO' },
        { mcuPin: dp.gnd, peripheralPin: 'GND', signalType: 'GND' },
        { mcuPin: dp.sda, peripheralPin: 'SDA', signalType: 'BUS', note: 'I2C 0x68' },
        { mcuPin: dp.scl, peripheralPin: 'SCL', signalType: 'BUS', note: 'I2C Clock' },
        { mcuPin: dp.intPin, peripheralPin: 'INT', signalType: 'DATA', note: 'Ngắt tùy chọn' }
      );
      warnings.push(
        'Địa chỉ I2C 0x68 (AD0 nối GND). Tránh rung mạnh trong 1 giây đầu để hiệu chuẩn offset gyro.'
      );
      starterCode = [
        '#include <Wire.h>',
        'const uint8_t MPU_ADDR = 0x68;',
        'void setup() {',
        '  Serial.begin(115200);',
        board.id === 'esp32_devkit' || board.id === 'esp8266_nodemcu'
          ? `  Wire.begin(${dp.codeNames.sda}, ${dp.codeNames.scl});`
          : '  Wire.begin();',
        '  Wire.beginTransmission(MPU_ADDR);',
        '  Wire.write(0x6B); Wire.write(0); // Wake MPU6050',
        '  Wire.endTransmission(true);',
        '}',
      ].join('\n');
      break;
    }

    case 'hc_sr04': {
      const needsEchoDivider = board.logicVoltage === 3.3 && !dp.echoFiveVoltTolerant;
      connections.push(
        { mcuPin: dp.vcc5v, peripheralPin: 'VCC', signalType: 'POWER', note: 'Bắt buộc 5V' },
        { mcuPin: dp.gnd, peripheralPin: 'GND', signalType: 'GND' },
        { mcuPin: dp.trig, peripheralPin: 'TRIG', signalType: 'DATA', note: 'Xung kích 10µs' },
        {
          mcuPin: dp.echo,
          peripheralPin: 'ECHO',
          signalType: 'DATA',
          note: needsEchoDivider
            ? 'Qua cầu phân áp 1kΩ + 2kΩ (5V → 3.33V)'
            : board.id === 'stm32_bluepill'
              ? 'Chân PB13 chịu 5V (FT); vẫn khuyến nghị phân áp'
              : 'Xung hồi tiếp 5V',
        }
      );
      if (board.logicVoltage === 3.3) {
        if (!dp.echoFiveVoltTolerant) {
          warnings.push(
            `CẢNH BÁO 5V → 3.3V: Chân ECHO của HC-SR04 xuất mức 5V còn ${board.shortName} chỉ chịu 3.3V! BẮT BUỘC lắp cầu phân áp 1kΩ (nối tiếp ECHO) + 2kΩ (kéo xuống GND) để hạ 5V → 3.33V trước khi đưa vào ${dp.echo}.`
          );
        } else {
          warnings.push(
            `Lưu ý mức 5V: HC-SR04 ECHO xuất 5V. PB13 của STM32 là chân 5V-tolerant (FT), nhưng nếu đổi sang chân ADC (PA0–PA7) bắt buộc lắp cầu phân áp 1kΩ + 2kΩ hạ 5V → 3.33V.`
          );
        }
      }
      warnings.push('Chờ tối thiểu 60ms giữa các lần đo để tránh nhiễu dội âm.');
      starterCode = [
        `const int TRIG_PIN = ${dp.codeNames.trig};`,
        `const int ECHO_PIN = ${dp.codeNames.echo};`,
        'void setup() {',
        '  Serial.begin(115200);',
        '  pinMode(TRIG_PIN, OUTPUT); pinMode(ECHO_PIN, INPUT);',
        '}',
        'float readDistanceCm() {',
        '  digitalWrite(TRIG_PIN, LOW); delayMicroseconds(2);',
        '  digitalWrite(TRIG_PIN, HIGH); delayMicroseconds(10); digitalWrite(TRIG_PIN, LOW);',
        '  long us = pulseIn(ECHO_PIN, HIGH, 30000);',
        '  return us * 0.0343f / 2.0f;',
        '}',
      ].join('\n');
      break;
    }

    case 'dht11_dht22': {
      const vccPin = board.logicVoltage === 3.3 ? dp.vcc3v3 : dp.vcc5v;
      connections.push(
        { mcuPin: vccPin, peripheralPin: 'VCC', signalType: 'POWER', note: `${board.logicVoltage}V` },
        { mcuPin: dp.oneWire, peripheralPin: 'DATA', signalType: 'DATA', note: 'Pull-up 4.7k–10kΩ' },
        { mcuPin: dp.gnd, peripheralPin: 'GND', signalType: 'GND' }
      );
      warnings.push(
        'Nếu dùng cảm biến DHT rời (4 chân chưa gắn mạch), bắt buộc nối điện trở kéo lên 4.7kΩ–10kΩ giữa DATA và VCC.'
      );
      if (board.id === 'esp32_devkit') {
        warnings.push('Không nối chân DATA vào GPIO34–39 (vì là chân input-only, không thể phát tín hiệu khởi động 1-Wire).');
      }
      starterCode = [
        '#include <DHT.h>',
        `#define DHTPIN ${dp.codeNames.oneWire}`,
        '#define DHTTYPE DHT22',
        'DHT dht(DHTPIN, DHTTYPE);',
        'void setup() { Serial.begin(115200); dht.begin(); }',
        'void loop() {',
        '  float h = dht.readHumidity(), t = dht.readTemperature();',
        '  Serial.printf("T=%.1fC H=%.1f%%\\n", t, h); delay(2000);',
        '}',
      ].join('\n');
      break;
    }

    case 'ds18b20': {
      const vccPin = board.logicVoltage === 3.3 ? dp.vcc3v3 : dp.vcc5v;
      connections.push(
        { mcuPin: vccPin, peripheralPin: 'VCC (Đỏ)', signalType: 'POWER', note: `${board.logicVoltage}V` },
        { mcuPin: dp.oneWire, peripheralPin: 'DQ (Vàng)', signalType: 'DATA', note: 'Bắt buộc pull-up 4.7kΩ' },
        { mcuPin: dp.gnd, peripheralPin: 'GND (Đen)', signalType: 'GND' }
      );
      warnings.push(
        'BẮT BUỘC gắn điện trở kéo lên (pull-up) 4.7kΩ nối giữa chân DQ và VCC (thiếu điện trở này bus 1-Wire sẽ đọc -127°C).'
      );
      starterCode = [
        '#include <OneWire.h>',
        '#include <DallasTemperature.h>',
        `OneWire oneWire(${dp.codeNames.oneWire});`,
        'DallasTemperature sensors(&oneWire);',
        'void setup() { Serial.begin(115200); sensors.begin(); }',
        'void loop() {',
        '  sensors.requestTemperatures();',
        '  Serial.println(sensors.getTempCByIndex(0)); delay(1000);',
        '}',
      ].join('\n');
      break;
    }

    case 'rfid_rc522': {
      connections.push(
        { mcuPin: dp.vcc3v3, peripheralPin: '3.3V', signalType: 'POWER', note: 'CHỈ 3.3V (Cấm 5V)' },
        { mcuPin: dp.gnd, peripheralPin: 'GND', signalType: 'GND' },
        { mcuPin: dp.cs, peripheralPin: 'SDA (SS)', signalType: 'BUS', note: 'SPI Chip Select' },
        { mcuPin: dp.sck, peripheralPin: 'SCK', signalType: 'BUS', note: 'SPI Clock' },
        { mcuPin: dp.mosi, peripheralPin: 'MOSI', signalType: 'BUS', note: 'SPI Master Out' },
        { mcuPin: dp.miso, peripheralPin: 'MISO', signalType: 'BUS', note: 'SPI Master In' },
        { mcuPin: dp.rst, peripheralPin: 'RST', signalType: 'DATA', note: 'Reset' }
      );
      warnings.push(
        'TUYỆT ĐỐI KHÔNG CẤP 5V vào chân VCC của RC522 — bắt buộc cấp đúng nguồn 3.3V để tránh cháy chip MFRC522.'
      );
      if (board.logicVoltage === 5) {
        warnings.push(
          `Lưu ý mức logic SPI 5V → 3.3V: ${board.shortName} xuất logic 5V trên MOSI/SCK/SS/RST, khuyến nghị qua bộ chuyển mức (level shifter) hoặc trở phân áp để bảo vệ chip RC522 lâu dài.`
        );
      }
      starterCode = [
        '#include <SPI.h>',
        '#include <MFRC522.h>',
        `MFRC522 rfid(${dp.codeNames.cs}, ${dp.codeNames.rst});`,
        'void setup() {',
        '  Serial.begin(115200); SPI.begin(); rfid.PCD_Init();',
        '}',
        'void loop() {',
        '  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) return;',
        '  Serial.print("UID byte0: "); Serial.println(rfid.uid.uidByte[0], HEX);',
        '}',
      ].join('\n');
      break;
    }

    case 'l298n': {
      connections.push(
        { mcuPin: 'Pin/Adapter 7–12V (+)', peripheralPin: '+12V', signalType: 'POWER', note: 'Nguồn động cơ rời' },
        { mcuPin: `${dp.gnd} + GND Nguồn`, peripheralPin: 'GND', signalType: 'GND', note: 'Bắt buộc nối chung GND' },
        { mcuPin: dp.pwm1, peripheralPin: 'ENA', signalType: 'PWM', note: 'Tháo jumper ENA để chỉnh tốc độ' },
        { mcuPin: dp.gpio1, peripheralPin: 'IN1', signalType: 'DATA', note: 'Chiều quay A' },
        { mcuPin: dp.gpio2, peripheralPin: 'IN2', signalType: 'DATA', note: 'Chiều quay B' }
      );
      warnings.push(
        'KHÔNG cấp nguồn động cơ lấy trực tiếp từ chân 5V USB của MCU; dùng pin/adapter rời 7–12V cho cổng +12V L298N.'
      );
      warnings.push(
        'Bắt buộc nối chung dây GND giữa nguồn động cơ, mạch L298N và MCU nếu không động cơ sẽ không chạy hoặc chạy loạn.'
      );
      starterCode = [
        `const int ENA = ${dp.codeNames.pwm1}, IN1 = ${dp.codeNames.gpio1}, IN2 = ${dp.codeNames.gpio2};`,
        'void setup() {',
        '  pinMode(ENA, OUTPUT); pinMode(IN1, OUTPUT); pinMode(IN2, OUTPUT);',
        '}',
        'void motorForward(uint8_t speedPwm) {',
        '  digitalWrite(IN1, HIGH); digitalWrite(IN2, LOW);',
        '  analogWrite(ENA, speedPwm);',
        '}',
      ].join('\n');
      break;
    }

    case 'servo_sg90': {
      connections.push(
        { mcuPin: `${dp.vcc5v} (hoặc 5V rời)`, peripheralPin: 'VCC (Đỏ)', signalType: 'POWER', note: '5V >= 1A' },
        { mcuPin: dp.gnd, peripheralPin: 'GND (Nâu)', signalType: 'GND', note: 'Chung GND nếu dùng nguồn rời' },
        { mcuPin: dp.pwm1, peripheralPin: 'SIG (Cam)', signalType: 'PWM', note: 'PWM 50Hz' }
      );
      warnings.push(
        'Nếu dùng >= 2 servo SG90 hoặc tải nặng, bắt buộc cấp nguồn 5V rời (adapter/buck 5V–2A) và nối chung GND với MCU để tránh sụt áp reset.'
      );
      starterCode = [
        board.id === 'esp32_devkit' ? '#include <ESP32Servo.h>' : '#include <Servo.h>',
        'Servo sg90;',
        'void setup() {',
        `  sg90.attach(${dp.codeNames.pwm1});`,
        '  sg90.write(90); // Góc giữa 90 độ',
        '}',
      ].join('\n');
      break;
    }
  }

  // Generate clean Mermaid flowchart LR
  const mcuNode = makeAsciiNodeId(board.shortName, 'MCU');
  const perNode = makeAsciiNodeId(per.shortName, 'PER');
  const mermaidLines = [
    'flowchart LR',
    `  ${mcuNode}["${escapeMermaidLabel(`${board.shortName} (${board.logicVoltage}V)`)}"]`,
    `  ${perNode}["${escapeMermaidLabel(per.shortName)}"]`,
  ];
  for (const conn of connections) {
    const edgeLabel = escapeMermaidLabel(`${conn.mcuPin} --> ${conn.peripheralPin}`);
    mermaidLines.push(`  ${mcuNode} -- "${edgeLabel}" --> ${perNode}`);
  }

  const keyConnSummary = connections
    .slice(0, 4)
    .map((c) => `${c.mcuPin}→${c.peripheralPin}`)
    .join(', ');

  return {
    ok: true,
    mode: 'WIRING',
    title: `Nối dây ${board.shortName} + ${per.shortName}`,
    subtitle: `Giao thức ${per.protocol} • Logic MCU ${board.logicVoltage}V • Nguồn ngoại vi ${per.vccSpec}`,
    boardId,
    peripheralId,
    summaryText: `Sơ đồ ghép nối ${board.shortName} với ${per.name}: ${keyConnSummary}.`,
    quickSpecs: [
      { label: 'Bo mạch', value: `${board.shortName} (${board.logicVoltage}V)` },
      { label: 'Ngoại vi', value: per.shortName },
      { label: 'Giao thức', value: per.i2cAddress ? `${per.protocol} (${per.i2cAddress})` : per.protocol },
      { label: 'Số dây nối', value: `${connections.length} đường tín hiệu` },
    ],
    connections,
    warnings,
    mermaidCode: mermaidLines.join('\n'),
    starterCode,
  };
}

// ============================================================================
// 8. BLOCK DIAGRAM GENERATOR (SVG + MERMAID FLOWCHART LR)
// ============================================================================

export function buildBlockDiagramSchematic(
  title: string,
  stages: BlockStageItem[]
): McuSchematicResult {
  const cleanTitle = (title || 'Sơ đồ khối Hệ thống Nhúng').trim().slice(0, 72);
  const cleanStages: BlockStageItem[] = (stages || [])
    .map((s, idx) => ({
      id: makeAsciiNodeId(s.id || `B${idx + 1}`, `B${idx + 1}`),
      label: (s.label || '').trim().slice(0, 38),
      ...(s.detail ? { detail: s.detail.trim().slice(0, 44) } : {}),
    }))
    .filter((s) => s.label.length > 0)
    .slice(0, 6);

  if (cleanStages.length < 2) {
    return {
      ok: false,
      mode: 'BLOCK',
      title: cleanTitle,
      summaryText: 'Cần tối thiểu 2 khối (VD: Cảm biến DHT22 -> ESP32 -> MQTT -> App) để dựng sơ đồ khối.',
      error: 'Cần tối thiểu 2 khối để tạo sơ đồ khối.',
    };
  }

  // Deduplicate node IDs cleanly
  const usedIds = new Set<string>();
  const uniqueStages = cleanStages.map((s, idx) => {
    let nid = s.id;
    if (usedIds.has(nid)) nid = `B${idx + 1}_${nid.slice(0, 8)}`;
    usedIds.add(nid);
    return { ...s, id: nid };
  });

  const mermaidLines = ['flowchart LR'];
  for (const st of uniqueStages) {
    const labelText = st.detail ? `${st.label} (${st.detail})` : st.label;
    mermaidLines.push(`  ${st.id}["${escapeMermaidLabel(labelText)}"]`);
  }
  for (let i = 0; i < uniqueStages.length - 1; i++) {
    mermaidLines.push(`  ${uniqueStages[i].id} --> ${uniqueStages[i + 1].id}`);
  }

  return {
    ok: true,
    mode: 'BLOCK',
    title: cleanTitle,
    subtitle: `Sơ đồ khối kiến trúc (${uniqueStages.length} tầng) • Xuất SVG & Mermaid`,
    blockStages: uniqueStages,
    summaryText: `Luồng xử lý hệ thống: ${uniqueStages.map((s) => s.label).join(' → ')}.`,
    quickSpecs: [
      { label: 'Chế độ', value: 'Sơ đồ khối (Block)' },
      { label: 'Số tầng', value: `${uniqueStages.length} khối nối tiếp` },
    ],
    mermaidCode: mermaidLines.join('\n'),
  };
}

// ============================================================================
// 9. STORAGE COMPACTOR (<= 1200 BYTES) & INSTANT HYDRATOR (< 1ms)
// ============================================================================

/**
 * Compacts McuSchematicResult strictly to <= 1200 UTF-8 bytes for CHAT_SESSIONS_V2.
 * Strips heavy mermaidCode & starterCode (rebuilt locally in <1ms by hydrateMcuSchematicResult).
 */
export function sanitizeMcuMetadataForStorage(
  result: McuSchematicResult
): McuSchematicResult {
  const compact: McuSchematicResult = {
    ok: result.ok,
    mode: result.mode,
    title: (result.title || '').slice(0, 64),
    ...(result.subtitle ? { subtitle: result.subtitle.slice(0, 72) } : {}),
    ...(result.boardId ? { boardId: result.boardId } : {}),
    ...(result.peripheralId ? { peripheralId: result.peripheralId } : {}),
    ...(result.filterProtocol ? { filterProtocol: result.filterProtocol } : {}),
    summaryText: (result.summaryText || '').slice(0, 160),
    ...(result.quickSpecs && result.quickSpecs.length > 0
      ? {
          quickSpecs: result.quickSpecs.slice(0, 4).map((q) => ({
            label: q.label.slice(0, 18),
            value: q.value.slice(0, 34),
          })),
        }
      : {}),
    ...(result.connections && result.connections.length > 0
      ? {
          connections: result.connections.slice(0, 7).map((c) => ({
            mcuPin: c.mcuPin.slice(0, 22),
            peripheralPin: c.peripheralPin.slice(0, 18),
            signalType: c.signalType,
            ...(c.note ? { note: c.note.slice(0, 28) } : {}),
          })),
        }
      : {}),
    ...(result.blockStages && result.blockStages.length > 0
      ? {
          blockStages: result.blockStages.slice(0, 6).map((s) => ({
            id: s.id.slice(0, 12),
            label: s.label.slice(0, 30),
            ...(s.detail ? { detail: s.detail.slice(0, 28) } : {}),
          })),
        }
      : {}),
    ...(result.warnings && result.warnings.length > 0
      ? { warnings: result.warnings.slice(0, 2).map((w) => w.slice(0, 110)) }
      : {}),
    ...(result.error ? { error: result.error.slice(0, 100) } : {}),
  };

  // Strict UTF-8 byte budget enforcement (<= 1200 bytes)
  if (utf8ByteLength(JSON.stringify(compact)) > 1200) {
    if (compact.connections) {
      compact.connections = compact.connections.map((c) => ({
        mcuPin: c.mcuPin.slice(0, 16),
        peripheralPin: c.peripheralPin.slice(0, 14),
        signalType: c.signalType,
      }));
    }
    if (compact.quickSpecs) {
      compact.quickSpecs = compact.quickSpecs.slice(0, 2).map((q) => ({
        label: q.label.slice(0, 14),
        value: q.value.slice(0, 24),
      }));
    }
    if (compact.warnings) {
      compact.warnings = compact.warnings.slice(0, 1).map((w) => w.slice(0, 90));
    }
    compact.summaryText = compact.summaryText.slice(0, 100);
  }

  if (utf8ByteLength(JSON.stringify(compact)) > 1200) {
    delete compact.subtitle;
    delete compact.quickSpecs;
    if (compact.blockStages) {
      compact.blockStages = compact.blockStages.map((s) => ({
        id: s.id.slice(0, 8),
        label: s.label.slice(0, 22),
      }));
    }
    if (compact.warnings) {
      compact.warnings = compact.warnings.slice(0, 1).map((w) => w.slice(0, 64));
    }
  }

  if (utf8ByteLength(JSON.stringify(compact)) > 1200) {
    delete compact.warnings;
    delete compact.connections;
    compact.summaryText = compact.summaryText.slice(0, 72);
  }

  return compact;
}

/**
 * Reconstructs full mermaidCode, starterCode, connections, warnings from local catalogs (< 1ms)
 * when rendering a persisted compact metadata object from CHAT_SESSIONS_V2.
 */
export function hydrateMcuSchematicResult(
  meta: McuSchematicResult
): McuSchematicResult {
  if (!meta) {
    return {
      ok: false,
      mode: 'PINOUT',
      title: 'Sơ đồ MCU',
      summaryText: 'Không có dữ liệu sơ đồ.',
    };
  }

  if (meta.mode === 'WIRING' && meta.boardId && meta.peripheralId) {
    const full = buildWiringSchematic(meta.boardId, meta.peripheralId);
    return {
      ...full,
      ...meta,
      connections: full.connections || meta.connections,
      warnings: full.warnings || meta.warnings,
      quickSpecs: full.quickSpecs || meta.quickSpecs,
      mermaidCode: meta.mermaidCode || full.mermaidCode,
      starterCode: meta.starterCode || full.starterCode,
    };
  }

  if (meta.mode === 'PINOUT' && meta.boardId) {
    const full = lookupBoardPinout(meta.boardId, meta.filterProtocol || 'ALL');
    return {
      ...full,
      ...meta,
      warnings: full.warnings || meta.warnings,
      quickSpecs: full.quickSpecs || meta.quickSpecs,
      mermaidCode: meta.mermaidCode || full.mermaidCode,
    };
  }

  if (meta.mode === 'BLOCK' && meta.blockStages && meta.blockStages.length >= 2) {
    const full = buildBlockDiagramSchematic(meta.title, meta.blockStages);
    return {
      ...full,
      ...meta,
      blockStages: full.blockStages || meta.blockStages,
      mermaidCode: meta.mermaidCode || full.mermaidCode,
    };
  }

  return meta;
}
