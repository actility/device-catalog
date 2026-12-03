/**
 * Sensocon DataSling Series WS / WM wireless sensors - uplink driver (SD-0178 payload format).
 * LoRa Alliance TS013 Payload Codec API, ES5, uplink only (the sensors are configured locally).
 *
 * Payload: 1 header byte (0xAA), then up to 10 blocks of 5 bytes:
 *   1 type byte + 1 IEEE 754 float32 value, little-endian.
 * Every uplink carries the full data set of the model.
 *
 * Output fields (all numbers, rounded to 2 decimals):
 *   pressure           differential pressure, inches of water column (in. WC)     type 0x00
 *   temperature        room / RH-sensor temperature, degrees Celsius              type 0x01
 *   temperatureF       same value as sent by the sensor, degrees Fahrenheit       type 0x01
 *   humidity           relative humidity, %RH                                     type 0x02
 *   batteryVoltage     battery voltage, V                                         type 0x03
 *   contactClosed      dry contact: true = closed, false = open                   type 0x04
 *   voltage            0-10 VDC analog input, V                                   type 0x06
 *   current            4-20 mA analog input, mA                                   type 0x07
 *   probeTemperature   thermistor probe temperature, degrees Celsius              type 0x08
 *   probeTemperatureF  same value as sent by the sensor, degrees Fahrenheit       type 0x08
 *   gaugeDiffPressure  gauge or wet/wet differential pressure, PSI                type 0x13
 *   payloadVersion     the header byte (170 = 0xAA)
 * The sensor sends temperatures in degrees Fahrenheit; the driver adds degrees Celsius.
 * Other type bytes (5, 9 to 18, above 19) are not used by any current WS/WM model and are reported as warnings.
 */

var HEADER = 0xaa;
var BLOCK_SIZE = 5;
var MAX_BLOCKS = 10;

// SD-0178 type byte -> kind of value
var TYPES = {
    0: 'pressure',
    1: 'roomTemperature',
    2: 'humidity',
    3: 'batteryVoltage',
    4: 'contact',
    6: 'voltage',
    7: 'current',
    8: 'probeTemperature',
    19: 'gaugeDiffPressure'
};

// Stable output order
var OUTPUT_KEYS = [
    'pressure',
    'gaugeDiffPressure',
    'humidity',
    'temperature',
    'temperatureF',
    'probeTemperature',
    'probeTemperatureF',
    'voltage',
    'current',
    'contactClosed',
    'batteryVoltage',
    'payloadVersion'
];

function round(value) {
    return Math.round(value * 100) / 100;
}

function toCelsius(fahrenheit) {
    return round(((fahrenheit - 32) * 5) / 9);
}

/** IEEE 754 binary32, little-endian, decoded without DataView so it runs in any sandbox. */
function float32LE(bytes, offset) {
    var bits = (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
    var sign = bits >>> 31 === 1 ? -1 : 1;
    var exponent = (bits >>> 23) & 0xff;
    var mantissa = bits & 0x7fffff;
    if (exponent === 0xff) {
        return mantissa === 0 ? sign * Infinity : NaN;
    }
    if (exponent === 0) {
        return sign * mantissa * Math.pow(2, -149);
    }
    return sign * (1 + mantissa / 8388608) * Math.pow(2, exponent - 127);
}

function hex(byte) {
    return (byte < 16 ? '0' : '') + byte.toString(16);
}

function decodeUplink(input) {
    var bytes = input.bytes || [];
    var result = { data: {}, errors: [], warnings: [] };

    if (bytes.length < 1 + BLOCK_SIZE) {
        result.errors.push('Invalid uplink payload: expected a header byte and at least one 5-byte block');
        delete result.data;
        return result;
    }
    if (bytes[0] !== HEADER) {
        result.warnings.push('unexpected header byte 0x' + hex(bytes[0]) + ' (expected 0xaa)');
    }
    if ((bytes.length - 1) % BLOCK_SIZE !== 0) {
        result.warnings.push('payload length is not header + n x 5 bytes; trailing bytes ignored');
    }
    if ((bytes.length - 1) / BLOCK_SIZE > MAX_BLOCKS) {
        result.warnings.push('more than 10 blocks; blocks after the 10th ignored');
    }

    var values = {};
    var end = Math.min(bytes.length, 1 + MAX_BLOCKS * BLOCK_SIZE);
    for (var index = 1; index + BLOCK_SIZE <= end; index += BLOCK_SIZE) {
        var typeByte = bytes[index];
        var type = TYPES[typeByte];
        if (type === undefined) {
            result.warnings.push('unknown sensor type ' + typeByte + ' ignored');
            continue;
        }
        var value = float32LE(bytes, index + 1);
        if (!isFinite(value)) {
            result.warnings.push('invalid value for ' + type + ' ignored');
            continue;
        }

        if (type === 'contact') {
            // 0 = open, anything else (the sensor sends 1.0) = closed
            values.contactClosed = round(value) !== 0;
        } else if (type === 'roomTemperature') {
            values.temperatureF = round(value);
            values.temperature = toCelsius(values.temperatureF);
        } else if (type === 'probeTemperature') {
            values.probeTemperatureF = round(value);
            values.probeTemperature = toCelsius(values.probeTemperatureF);
        } else {
            values[type] = round(value);
        }
    }
    values.payloadVersion = bytes[0];

    for (var k = 0; k < OUTPUT_KEYS.length; k++) {
        if (values[OUTPUT_KEYS[k]] !== undefined) {
            result.data[OUTPUT_KEYS[k]] = values[OUTPUT_KEYS[k]];
        }
    }
    return result;
}

exports.decodeUplink = decodeUplink;
