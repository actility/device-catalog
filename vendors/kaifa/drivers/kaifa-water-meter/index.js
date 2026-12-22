/*
 * KAIFA LoRaWAN water meter codec.
 *
 * Application protocol: OMS / EN13757-3 / EN13757-4 over LoRaWAN.
 * Uplink FPorts:
 *   - 0x10..0x1F / 0x20..0x2F: OMS compact / format / full frames (class A/B uses high nibble 0x1,
 *     class C uses 0x2; the function code is in the low nibble).
 *       low nibble 0x4 = SND_NR push data, 0x8 = RSP_UD response, 0x0 = ACK, 0x6 = SND_IR install.
 *   - 0x70 (112): 24-hour hourly profile (compact time base + base volume + up to 24 net deltas).
 *   - 0x1C (28):  24-hour hourly profile with a 3-hour block index (alternate hourly format).
 *   - 0x14 (20):  OMS format/compact pushes (15-minute profile, alarm, button, upgrade report).
 *
 * Only the Node.js Buffer API and standard builtins are used (no external module).
 */

var FPROT_FUNCODE_MASK = 0x0F;
var FPORT_HOURLY = 0x70;
var FPORT_HOURLY_3H = 0x1C;
var FPORT_OMS_SHORT_HEADER = 0x14;

var CI_SHORT_HEAD_FULL = 0x7A;
var CI_SHORT_HEAD_COMPACT = 0x7B;
var CI_SHORT_HEAD_FORMAT = 0x6A;
var CI_RESPONSE_SHORT_HEADER = 0x7A;
var CI_SETTING_RESPONSE = 0x6E;
var CI_APPLICATION_ERROR = 0x6E;
var CI_DOWNLINK_LONG_HEADER = 0x5B;

var FOS_15MIN_FORWARD = 0x0F89;
var FOS_ALARM_PUSH = 0xE934;
var FOS_BUTTON_PUSH = 0xA523;
var FOS_UPGRADE_REPORT = 0x0087;

var MANUFACTURER_ID = 0x2CCD;

var COMMAND_CLEAR_ALARM = "clearAlarm";
var COMMAND_SET_HOURLY_PUSH = "setHourlyPush";
var COMMAND_SET_15MIN_PROFILE = "set15MinProfile";
var COMMAND_SET_OVER_FLOW_ALARM = "setOverFlowAlarm";
var COMMAND_READ_BATTERY_STATUS = "readBatteryStatus";
var COMMAND_READ_HOURLY_FORWARD = "readHourlyForwardProfile";
var COMMAND_READ_HOURLY_REVERSE = "readHourlyReverseProfile";
var COMMAND_READ_15MIN_FORWARD = "read15MinForwardProfile";
var COMMAND_READ_15MIN_REVERSE = "read15MinReverseProfile";
var COMMAND_SET_MBUS_PUSH = "setMbusPushParameters";
var COMMAND_CONFIGURE_PUSH_FILTER = "configurePushFilter";
var COMMAND_READ_DAILY_PROFILE = "readDailyProfile";

var ALARM_BIT_NAMES = [
    "topCover",
    "moduleCover",
    "batteryCover",
    "magnetic",
    "soaking",
    "disassembly",
    "movement",
    "tilt",
    "bottomCover",
    "moduleRemoved",
    "overflow",
    "flowReversal",
    "leakage",
    "continuousLeak",
    "massiveLeak",
    "pipeBurst",
    "highTemperature",
    "lowTemperature"
];

function readUInt16LE(raw, offset) {
    return raw[offset] + raw[offset + 1] * 256;
}

function readUInt32LE(raw, offset) {
    return raw[offset] + raw[offset + 1] * 256 + raw[offset + 2] * 65536 + raw[offset + 3] * 16777216;
}

function writeUInt16LE(array, value) {
    array.push(value & 0xFF);
    array.push((value >> 8) & 0xFF);
}

function writeUInt32LE(array, value) {
    array.push(value & 0xFF);
    array.push((value >>> 8) & 0xFF);
    array.push((value >>> 16) & 0xFF);
    array.push((value >>> 24) & 0xFF);
}

function toHex(bytes) {
    var hex = "";
    for (var i = 0; i < bytes.length; i++) {
        var part = bytes[i].toString(16);
        hex += part.length === 1 ? "0" + part : part;
    }
    return hex;
}

function readSignedByte(value) {
    return value >= 0x80 ? value - 0x100 : value;
}

/* Decode an OMS Type F / CP32 timestamp. */
function decodeCp32(raw, offset) {
    var b0 = raw[offset];
    var b1 = raw[offset + 1];
    var b2 = raw[offset + 2];
    var b3 = raw[offset + 3];
    var minute = b0 & 0x3F;
    var hour = b1 & 0x1F;
    var day = b2 & 0x1F;
    var month = b3 & 0x0F;
    var year = ((b2 >> 5) & 0x07) | (((b3 >> 4) & 0x0F) << 3);
    var invalidValue = (b0 & 0x80) !== 0;
    var daylightSaving = (b1 & 0x80) !== 0;
    return {
        year: 2000 + year,
        month: month,
        day: day,
        hour: hour,
        minute: minute,
        minuteUnspecified: minute === 63,
        hourUnspecified: hour === 31,
        yearUnspecified: year === 127,
        invalidValue: invalidValue,
        daylightSaving: daylightSaving
    };
}

function cp32ToString(t) {
    if (t.yearUnspecified || t.hourUnspecified || t.minuteUnspecified) {
        return null;
    }
    var year = String(t.year);
    var month = t.month < 10 ? "0" + t.month : String(t.month);
    var day = t.day < 10 ? "0" + t.day : String(t.day);
    var hour = t.hour < 10 ? "0" + t.hour : String(t.hour);
    var minute = t.minute < 10 ? "0" + t.minute : String(t.minute);
    return year + "-" + month + "-" + day + "T" + hour + ":" + minute + ":00";
}

/* Bitmask of active alarms for an OMS alarm register / descriptor. */
function decodeAlarmBits(mask) {
    var bits = {};
    var list = [];
    for (var i = 0; i < ALARM_BIT_NAMES.length; i++) {
        var active = ((mask >>> i) & 1) === 1;
        if (active) {
            bits[ALARM_BIT_NAMES[i]] = true;
            list.push(ALARM_BIT_NAMES[i]);
        }
    }
    return { bits: bits, list: list };
}

/* Decode the 24-hour hourly profile, starting after the CI/ACC/Status/Configuration header. */
function decodeHourlyProfile(content, blockMinutes, result) {
    if (content.length < 5) {
        result.errors.push("Invalid hourly profile: payload shorter than 5 bytes");
        return null;
    }
    var timeBase = content[0] & 0xFF;
    var day = timeBase >> 3;
    var blockIndex = timeBase & 0x07;
    var hour = blockIndex * blockMinutes / 60;
    var baseVolumeLiters = readUInt32LE(content, 1);

    var deltas = [];
    var minutes = [];
    var index = 5;
    while (index < content.length && deltas.length < 24) {
        var value = content[index] & 0xFF;
        var delta;
        if (value === 0xFF) {
            if (index + 3 > content.length) {
                result.errors.push("Invalid hourly profile: truncated high consumption delta");
                break;
            }
            delta = readUInt16LE(content, index + 1);
            index += 3;
        } else if (value === 0xFE) {
            if (index + 2 > content.length) {
                result.errors.push("Invalid hourly profile: truncated reverse flow delta");
                break;
            }
            delta = -(content[index + 1] & 0xFF);
            index += 2;
        } else {
            delta = value;
            index += 1;
        }
        deltas.push(delta);
        minutes.push(delta < 0 ? -delta : delta);
    }

    var data = {
        day: day,
        blockIndex: blockIndex,
        hour: hour,
        baseVolumeLiters: baseVolumeLiters,
        baseVolume: baseVolumeLiters / 1000,
        deltas: deltas,
        hours: deltas.length
    };
    return data;
}

/* OMS compact frame (FOS + FFC followed by compacted record values). */
function decodeCompactRecords(fos, content, result) {
    var index = 0;
    var data = {};
    switch (fos) {
        case FOS_15MIN_FORWARD:
            if (content.length < 8) {
                result.errors.push("Invalid 15-minute forward profile: truncated header");
                return null;
            }
            var ts = decodeCp32(content, 0);
            data.baseTimestamp = cp32ToString(ts);
            data.baseForwardVolume = readUInt32LE(content, 4) / 1000;
            index = 8;
            if (index < content.length) {
                var lvar = content[index];
                index += 1;
                var end = Math.min(index + lvar, content.length);
                if (index + 2 <= end) {
                    data.control = content[index];
                    data.interval = content[index + 1];
                    data.deltas = [];
                    var pos = index + 2;
                    while (pos + 2 <= end) {
                        data.deltas.push(readUInt16LE(content, pos));
                        pos += 2;
                    }
                }
            }
            return data;
        case FOS_ALARM_PUSH:
            if (content.length < 20) {
                result.errors.push("Invalid alarm push: truncated payload");
                return null;
            }
            var alarmTs = decodeCp32(content, 0);
            var forward = readUInt32LE(content, 4);
            var reverse = readUInt32LE(content, 8);
            var descriptor = readUInt32LE(content, 12);
            var register = readUInt32LE(content, 16);
            var active = decodeAlarmBits(register);
            data.timestamp = cp32ToString(alarmTs);
            data.forwardVolume = forward / 1000;
            data.reverseVolume = reverse / 1000;
            data.alarmDescriptor = descriptor;
            data.alarmRegister = register;
            data.alarms = active.bits;
            data.alarmList = active.list;
            return data;
        case FOS_BUTTON_PUSH:
            if (content.length < 22) {
                result.errors.push("Invalid button push: truncated payload");
                return null;
            }
            var btnTs = decodeCp32(content, 0);
            var btnForward = readUInt32LE(content, 4);
            var btnReverse = readUInt32LE(content, 8);
            var btnDescriptor = readUInt32LE(content, 12);
            var btnRegister = readUInt32LE(content, 16);
            var battery = readUInt16LE(content, 20);
            var btnActive = decodeAlarmBits(btnRegister);
            data.timestamp = cp32ToString(btnTs);
            data.forwardVolume = btnForward / 1000;
            data.reverseVolume = btnReverse / 1000;
            data.alarmDescriptor = btnDescriptor;
            data.alarmRegister = btnRegister;
            data.alarms = btnActive.bits;
            data.alarmList = btnActive.list;
            data.batteryVoltage = battery / 1000;
            return data;
        case FOS_UPGRADE_REPORT:
            if (content.length < 9) {
                result.errors.push("Invalid upgrade status report: truncated payload");
                return null;
            }
            var status = content[0];
            var activationTs = decodeCp32(content, 1);
            data.imageTransferStatus = status;
            data.imageActivationTime = cp32ToString(activationTs);
            if (content.length >= 10) {
                var lvarUpgrade = content[9];
                var version = content.slice(10, 10 + lvarUpgrade);
                data.currentVersion = toHex(version);
            }
            return data;
        default:
            result.warnings.push("Unknown OMS format signature 0x" + fos.toString(16));
            return decodeGenericContent(content, result);
    }
}

/* Generic OMS content decoder used when the FOS is not a known KAIFA signature. */
function decodeGenericContent(content, result) {
    var data = {};
    var deltas = [];
    var index = 0;
    while (index < content.length && deltas.length < 24) {
        var value = content[index];
        if (value === 0xFF) {
            if (index + 3 > content.length) {
                break;
            }
            deltas.push(readUInt16LE(content, index + 1));
            index += 3;
        } else if (value === 0xFE) {
            if (index + 2 > content.length) {
                break;
            }
            deltas.push(-content[index + 1]);
            index += 2;
        } else {
            deltas.push(value);
            index += 1;
        }
    }
    if (deltas.length > 0) {
        data.deltas = deltas;
    }
    return data;
}

/* Decode an OMS application frame carried on a low-nibble push FPort. */
function decodeOmsFrame(content, fPort, result) {
    var headerLength = 5;
    if (content.length < 5) {
        result.errors.push("Invalid OMS frame: payload shorter than 5 bytes");
        return null;
    }
    var ci = content[0];
    if (ci === CI_DOWNLINK_LONG_HEADER) {
        headerLength = 13;
    }
    if (content.length < headerLength) {
        result.errors.push("Invalid OMS frame: header truncated");
        return null;
    }
    var acc = content[1];
    var status = content[2];
    var configuration = readUInt16LE(content, 3);
    var body = content.slice(headerLength);
    var data = {
        acc: acc,
        status: status,
        configuration: configuration,
        statusDetails: decodeStatus(status),
        ci: "0x" + ("0" + ci.toString(16)).slice(-2)
    };
    if (body.length >= 4) {
        var fos = readUInt16LE(body, 0);
        var ffc = readUInt16LE(body, 2);
        data.fos = fos;
        data.ffc = ffc;
        var compact = decodeCompactRecords(fos, body.slice(4), result);
        if (compact) {
            for (var key in compact) {
                if (Object.prototype.hasOwnProperty.call(compact, key)) {
                    data[key] = compact[key];
                }
            }
        }
    } else if (body.length > 0) {
        data.content = toHex(body);
    }
    return data;
}

function decodeStatus(status) {
    var appBits = status & 0x03;
    var appStatus;
    if (appBits === 0) {
        appStatus = "noError";
    } else if (appBits === 1) {
        appStatus = "applicationBusy";
    } else if (appBits === 2) {
        appStatus = "applicationError";
    } else {
        appStatus = "abnormalCondition";
    }
    return {
        temporaryError: (status & 0x10) !== 0,
        permanentError: (status & 0x08) !== 0,
        powerLow: (status & 0x04) !== 0,
        applicationStatus: appStatus,
        manufacturerSpecific: status & 0xe0
    };
}

function decodeUplink(input) {
    var result = {
        data: {},
        errors: [],
        warnings: []
    };
    var raw = Buffer.from(input.bytes);
    var fPort = input.fPort;

    if (raw.length === 0) {
        result.errors.push("Invalid uplink payload: empty payload");
        delete result.data;
        return result;
    }


    if (fPort === FPORT_HOURLY) {
        var hourly = decodeHourlyProfile(raw, 240, result);
        if (hourly) {
            result.data = hourly;
            result.data.frameType = "hourlyProfile";
        }
    } else if (fPort === FPORT_HOURLY_3H) {
        var hourly3h = decodeHourlyProfile(raw, 180, result);
        if (hourly3h) {
            result.data = hourly3h;
            result.data.frameType = "hourlyProfile";
        }
    } else if (fPort === FPORT_OMS_SHORT_HEADER) {
        var oms = decodeOmsFrame(raw, fPort, result);
        if (oms) {
            result.data = oms;
            if (raw[0] === CI_SETTING_RESPONSE || raw[0] === CI_APPLICATION_ERROR) {
                result.data.frameType = "meterResponse";
            } else if (raw[0] === CI_RESPONSE_SHORT_HEADER) {
                result.data.frameType = "response";
            } else {
                result.data.frameType = "push";
            }
        }
    } else {
        result.errors.push("Invalid uplink payload: unsupported FPort '" + fPort + "'");
    }

    if (result.errors.length > 0) {
        delete result.data;
    }
    return result;
}

/* Encode a downlink command as OMS CI=0x5B long header. */
function buildLongHeaderFrame(commandId, content) {
    var bytes = [];
    bytes.push(0x5B);
    writeUInt32LE(bytes, commandId);
    writeUInt16LE(bytes, MANUFACTURER_ID);
    bytes.push(0x10);
    bytes.push(0x07);
    bytes.push(0x00);
    bytes.push(0x00);
    writeUInt16LE(bytes, 0x0000);
    for (var i = 0; i < content.length; i++) {
        bytes.push(content[i] & 0xFF);
    }
    return bytes;
}

function buildClearAlarmCommand(data, result) {
    var content = [];
    var descriptor = data.alarmDescriptor;
    var register = data.alarmRegister;
    if (descriptor === undefined && register === undefined) {
        result.errors.push("Invalid downlink: clearAlarm requires alarmDescriptor or alarmRegister");
        return null;
    }
    if (descriptor !== undefined) {
        content.push(0x44, 0xFD, 0x97, 0x06);
        writeUInt32LE(content, descriptor);
    }
    if (register !== undefined) {
        content.push(0x04, 0xFD, 0x97, 0x06);
        writeUInt32LE(content, register);
    }
    return buildLongHeaderFrame(0x00, content);
}

function buildSetHourlyPushCommand(data, result) {
    if (data.pushIntervalMinutes === undefined || data.pushIntervalMinutes < 0 || data.pushIntervalMinutes > 0xFFFF) {
        result.errors.push("Invalid downlink: pushIntervalMinutes must be between 0 and 65535");
        return null;
    }
    if (data.frozenDataCount === undefined || data.frozenDataCount < 0 || data.frozenDataCount > 255) {
        result.errors.push("Invalid downlink: frozenDataCount must be between 0 and 255");
        return null;
    }
    var content = [0x0D, 0xFF, 0x81, 0x6D, 0x03];
    writeUInt16LE(content, data.pushIntervalMinutes);
    content.push(data.frozenDataCount & 0xFF);
    return buildLongHeaderFrame(0x01, content);
}

function buildSet15MinProfileCommand(data, result) {
    if (data.captureStartTime === undefined || data.captureStartTime < 0 || data.captureStartTime > 255) {
        result.errors.push("Invalid downlink: captureStartTime must be between 0 and 255");
        return null;
    }
    if (data.captureDuration === undefined || data.captureDuration < 0 || data.captureDuration > 255) {
        result.errors.push("Invalid downlink: captureDuration must be between 0 and 255");
        return null;
    }
    var content = [0x0D, 0xFF, 0x82, 0x6D, 0x02, data.captureStartTime & 0xFF, data.captureDuration & 0xFF];
    return buildLongHeaderFrame(0x02, content);
}

function buildSetOverFlowAlarmCommand(data, result) {
    if (data.overflowThresholdLiters === undefined || data.overflowThresholdLiters < 0 || data.overflowThresholdLiters > 0xFFFFFFFF) {
        result.errors.push("Invalid downlink: overflowThresholdLiters is out of range");
        return null;
    }
    if (data.overflowStartMinutes === undefined || data.overflowStartMinutes < 0 || data.overflowStartMinutes > 0xFFFF) {
        result.errors.push("Invalid downlink: overflowStartMinutes is out of range");
        return null;
    }
    if (data.overflowRestoreMinutes === undefined || data.overflowRestoreMinutes < 0 || data.overflowRestoreMinutes > 0xFFFF) {
        result.errors.push("Invalid downlink: overflowRestoreMinutes is out of range");
        return null;
    }
    var content = [0x0D, 0xFF, 0x83, 0x6D, 0x08];
    writeUInt32LE(content, data.overflowThresholdLiters);
    writeUInt16LE(content, data.overflowStartMinutes);
    writeUInt16LE(content, data.overflowRestoreMinutes);
    return buildLongHeaderFrame(0x03, content);
}

function buildReadBatteryStatusCommand() {
    return buildLongHeaderFrame(0x04, [0x08, 0xFD, 0xFD, 0x38]);
}

function buildReadHourlyForwardCommand() {
    var content = [0x48, 0xED, 0xBB, 0x22, 0x48, 0x93, 0xBB, 0x22, 0x48, 0x93, 0xBB, 0x13];
    return buildLongHeaderFrame(0x05, content);
}

function buildReadHourlyReverseCommand() {
    var content = [0x88, 0x01, 0xED, 0xBC, 0x22, 0x88, 0x01, 0x93, 0xBC, 0x22, 0x88, 0x01, 0x93, 0xBC, 0x13];
    return buildLongHeaderFrame(0x06, content);
}

function buildRead15MinForwardCommand() {
    var content = [0x48, 0xED, 0x3B, 0x48, 0x93, 0x3B, 0x48, 0x93, 0xBB, 0x13];
    return buildLongHeaderFrame(0x07, content);
}

function buildRead15MinReverseCommand() {
    var content = [0xC8, 0x01, 0xED, 0x3C, 0xC8, 0x01, 0x93, 0x3C, 0xC8, 0x01, 0x93, 0xBC, 0x13];
    return buildLongHeaderFrame(0x08, content);
}

function buildSetMbusPushCommand(data, result) {
    if (data.sendingIntervalSeconds === undefined || data.sendingIntervalSeconds < 0 || data.sendingIntervalSeconds > 0xFFFF) {
        result.errors.push("Invalid downlink: sendingIntervalSeconds is out of range");
        return null;
    }
    if (data.dayEnableMask === undefined || data.dayEnableMask < 0 || data.dayEnableMask > 0xFF) {
        result.errors.push("Invalid downlink: dayEnableMask must be between 0 and 255");
        return null;
    }
    if (data.pushStartHour === undefined || data.pushStartHour < 0 || data.pushStartHour > 23) {
        result.errors.push("Invalid downlink: pushStartHour must be between 0 and 23");
        return null;
    }
    if (data.pushEndHour === undefined || data.pushEndHour < 0 || data.pushEndHour > 23) {
        result.errors.push("Invalid downlink: pushEndHour must be between 0 and 23");
        return null;
    }
    var content = [0x0D, 0xFF, 0x10, 0x05];
    writeUInt16LE(content, data.sendingIntervalSeconds);
    content.push(data.dayEnableMask & 0xFF);
    content.push(data.pushStartHour & 0xFF);
    content.push(data.pushEndHour & 0xFF);
    return buildLongHeaderFrame(0x09, content);
}

function buildConfigurePushFilterCommand(data, result) {
    if (data.pushFilter === undefined || data.pushFilter < 0 || data.pushFilter > 0xFFFFFFFF) {
        result.errors.push("Invalid downlink: pushFilter must be a 32-bit unsigned integer");
        return null;
    }
    var content = [0x04, 0xFD, 0x18];
    writeUInt32LE(content, data.pushFilter);
    return buildLongHeaderFrame(0x0A, content);
}

function encodeCp32(timeString, result) {
    if (typeof timeString !== "string") {
        result.errors.push("Invalid downlink: start and end datetimes must be ISO-8601 strings");
        return null;
    }
    var match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(timeString);
    if (!match) {
        result.errors.push("Invalid downlink: invalid datetime '" + timeString + "'");
        return null;
    }
    var year = parseInt(match[1], 10) - 2000;
    var month = parseInt(match[2], 10);
    var day = parseInt(match[3], 10);
    var hour = parseInt(match[4], 10);
    var minute = parseInt(match[5], 10);
    var b0 = minute & 0x3F;
    var b1 = hour & 0x1F;
    var b2 = (day & 0x1F) | ((year & 0x07) << 5);
    var b3 = (month & 0x0F) | (((year >> 3) & 0x0F) << 4);
    return [b0, b1, b2, b3];
}

function buildReadDailyProfileCommand(data, result) {
    var start = encodeCp32(data.startDatetime, result);
    if (!start) {
        return null;
    }
    var end = encodeCp32(data.endDatetime, result);
    if (!end) {
        return null;
    }
    var content = [0x04, 0xED, 0x40];
    for (var i = 0; i < 4; i++) {
        content.push(start[i]);
    }
    content.push(0x04, 0xED, 0x48);
    for (var j = 0; j < 4; j++) {
        content.push(end[j]);
    }
    content.push(0x00, 0xED, 0x23);
    return buildLongHeaderFrame(0x0B, content);
}

function encodeDownlink(input) {
    var result = {
        errors: [],
        warnings: []
    };
    var data = input.data || {};
    var bytes = null;

    switch (data.command) {
        case COMMAND_CLEAR_ALARM:
            bytes = buildClearAlarmCommand(data, result);
            break;
        case COMMAND_SET_HOURLY_PUSH:
            bytes = buildSetHourlyPushCommand(data, result);
            break;
        case COMMAND_SET_15MIN_PROFILE:
            bytes = buildSet15MinProfileCommand(data, result);
            break;
        case COMMAND_SET_OVER_FLOW_ALARM:
            bytes = buildSetOverFlowAlarmCommand(data, result);
            break;
        case COMMAND_READ_BATTERY_STATUS:
            bytes = buildReadBatteryStatusCommand();
            break;
        case COMMAND_READ_HOURLY_FORWARD:
            bytes = buildReadHourlyForwardCommand();
            break;
        case COMMAND_READ_HOURLY_REVERSE:
            bytes = buildReadHourlyReverseCommand();
            break;
        case COMMAND_READ_15MIN_FORWARD:
            bytes = buildRead15MinForwardCommand();
            break;
        case COMMAND_READ_15MIN_REVERSE:
            bytes = buildRead15MinReverseCommand();
            break;
        case COMMAND_SET_MBUS_PUSH:
            bytes = buildSetMbusPushCommand(data, result);
            break;
        case COMMAND_CONFIGURE_PUSH_FILTER:
            bytes = buildConfigurePushFilterCommand(data, result);
            break;
        case COMMAND_READ_DAILY_PROFILE:
            bytes = buildReadDailyProfileCommand(data, result);
            break;
        default:
            result.errors.push("Invalid downlink: unknown command '" + data.command + "'");
            break;
    }

    if (result.errors.length > 0 || !bytes) {
        return result;
    }
    result.bytes = bytes;
    result.fPort = 0x14;
    return result;
}

function decodeDownlink(input) {
    var result = {
        data: {},
        errors: [],
        warnings: []
    };
    var raw = Buffer.from(input.bytes);
    if (raw.length < 1) {
        result.errors.push("Invalid downlink payload: empty payload");
        delete result.data;
        return result;
    }
    var ci = raw[0];
    var data = {
        ci: "0x" + ("0" + ci.toString(16)).slice(-2)
    };
    if (ci === CI_DOWNLINK_LONG_HEADER) {
        if (raw.length < 12) {
            result.errors.push("Invalid downlink payload: truncated long header");
            delete result.data;
            return result;
        }
        data.commandId = readUInt32LE(raw, 1);
        data.manufacturerId = readUInt16LE(raw, 5);
        data.version = raw[7];
        data.type = raw[8];
        data.acc = raw[9];
        data.status = raw[10];
        data.configuration = readUInt16LE(raw, 11);
        var body = raw.slice(13 < raw.length ? 13 : raw.length);
        var decoded = decodeCommandBody(raw, body, result);
        for (var key in decoded) {
            if (Object.prototype.hasOwnProperty.call(decoded, key)) {
                data[key] = decoded[key];
            }
        }
        result.data = data;
        return result;
    }
    if (ci === CI_SETTING_RESPONSE || ci === CI_APPLICATION_ERROR) {
        data.acc = raw[1];
        data.status = raw[2];
        data.configuration = readUInt16LE(raw, 3);
        result.data = data;
        return result;
    }
    result.errors.push("Invalid downlink payload: unsupported CI '" + ci + "'");
    delete result.data;
    return result;
}

/* Best-effort decode of a downlink OMS body for logging purposes. */
function decodeCommandBody(raw, body, result) {
    var out = {};
    if (body.length === 0) {
        return out;
    }
    if (body[0] === 0x44 && body[1] === 0xFD && body[2] === 0x97 && body[3] === 0x06) {
        out.command = COMMAND_CLEAR_ALARM;
        out.alarmDescriptor = readUInt32LE(body, 4);
    } else if (body[0] === 0x04 && body[1] === 0xFD && body[2] === 0x97 && body[3] === 0x06) {
        out.command = COMMAND_CLEAR_ALARM;
        out.alarmRegister = readUInt32LE(body, 4);
    } else if (body[0] === 0x0D && body[1] === 0xFF && body[2] === 0x81 && body[3] === 0x6D) {
        out.command = COMMAND_SET_HOURLY_PUSH;
        out.pushIntervalMinutes = readUInt16LE(body, 5);
        out.frozenDataCount = body[7];
    } else if (body[0] === 0x0D && body[1] === 0xFF && body[2] === 0x82 && body[3] === 0x6D) {
        out.command = COMMAND_SET_15MIN_PROFILE;
        out.captureStartTime = body[5];
        out.captureDuration = body[6];
    } else if (body[0] === 0x0D && body[1] === 0xFF && body[2] === 0x83 && body[3] === 0x6D) {
        out.command = COMMAND_SET_OVER_FLOW_ALARM;
        out.overflowThresholdLiters = readUInt32LE(body, 5);
        out.overflowStartMinutes = readUInt16LE(body, 9);
        out.overflowRestoreMinutes = readUInt16LE(body, 11);
    } else if (body[0] === 0x08 && body[1] === 0xFD && body[2] === 0xFD && body[3] === 0x38) {
        out.command = COMMAND_READ_BATTERY_STATUS;
    } else if (body[0] === 0x0D && body[1] === 0xFF && body[2] === 0x10) {
        out.command = COMMAND_SET_MBUS_PUSH;
        out.sendingIntervalSeconds = readUInt16LE(body, 4);
        out.dayEnableMask = body[6];
        out.pushStartHour = body[7];
        out.pushEndHour = body[8];
    } else if (body[0] === 0x04 && body[1] === 0xFD && body[2] === 0x18) {
        out.command = COMMAND_CONFIGURE_PUSH_FILTER;
        out.pushFilter = readUInt32LE(body, 3);
    } else if (body[0] === 0x48 && body[1] === 0xED && body[2] === 0xBB) {
        out.command = COMMAND_READ_HOURLY_FORWARD;
    } else if (body[0] === 0x88 && body[1] === 0x01 && body[2] === 0xED && body[3] === 0xBC) {
        out.command = COMMAND_READ_HOURLY_REVERSE;
    } else if (body[0] === 0x48 && body[1] === 0xED && body[2] === 0x3B) {
        out.command = COMMAND_READ_15MIN_FORWARD;
    } else if (body[0] === 0xC8 && body[1] === 0x01 && body[2] === 0xED && body[3] === 0x3C) {
        out.command = COMMAND_READ_15MIN_REVERSE;
    } else if (body[0] === 0x04 && body[1] === 0xED && body[2] === 0x40) {
        out.command = COMMAND_READ_DAILY_PROFILE;
        var startTs = decodeCp32(body, 3);
        var endTs = decodeCp32(body, 10);
        out.startDatetime = cp32ToString(startTs);
        out.endDatetime = cp32ToString(endTs);
    } else {
        out.raw = toHex(body);
    }
    return out;
}

exports.decodeUplink = decodeUplink;
exports.encodeDownlink = encodeDownlink;
exports.decodeDownlink = decodeDownlink;
