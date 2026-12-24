/**
 * ThingPark X / IoT Flow driver — MOKO LW006 Smart Badge.
 * LoRa Alliance TS013 codec API (decodeUplink / encodeDownlink / decodeDownlink), ES5.
 *
 * Sources: LW006 Smart Badge Specification V1.3 (§7 uplink payloads),
 *          LW006 Smart Badge Downlink Command V1.3 (ED FLAG CMD LEN DATA, port 10).
 *
 * Uplink ports: 1 device info, 2 shutdown, 3 heartbeat, 4 low power, 5 event,
 *               6 GPS limit, 8 location fixed, 9 location failure.
 * Downlink: one command per message on fPort 10.
 */

var DOWNLINK_PORT = 10;
var HEAD = 0xED;

var WORKING_MODES = ['standby', 'timing', 'periodic', 'motion_stationary',
    'motion_start', 'motion_in_trip', 'motion_end'];
var AUX_OPERATIONS = ['none', 'downlink_position', 'man_down', 'alert_alarm', 'sos_alarm'];
var POSITIONING_TYPES = ['working_mode', 'man_down', 'downlink_position', 'alert_alarm', 'sos_alarm'];
var FIX_TYPES = ['wifi', 'ble', 'gps_cloud', 'gps', 'wifi_cloud', 'gps_cloud_das'];
var SHUTDOWN_REASONS = ['bluetooth_or_app', 'lorawan_command', 'power_button', 'battery_empty'];
var EVENT_TYPES = ['movement_start', 'in_movement', 'movement_end', 'man_down_enter',
    'man_down_exit', 'sos_alarm_start', 'sos_alarm_exit', 'alert_alarm_start',
    'alert_alarm_exit', 'ephemeris_update_start', 'ephemeris_update_end',
    'uplink_triggered_by_downlink'];
// Failure reasons 0x00-0x0F as listed in Specification §7.7.2.
var FAILURE_REASONS = ['wifi_time_not_enough', 'wifi_timeout', 'wifi_blocked_by_ble_broadcast',
    'ble_time_not_enough', 'ble_timeout', 'ble_broadcasting', 'gps_timeout',
    'gps_time_not_enough', 'gps_aiding_timeout', 'gps_ephemeris_too_old', 'gps_pdop_limit',
    'interrupted_motion_start', 'interrupted_motion_end', 'interrupted_man_down',
    'interrupted_downlink_position', 'interrupted_alarm'];

function name(table, i) {
    return i < table.length ? table[i] : 'unknown_' + i;
}

function u16(b, o) { return (b[o] << 8) | b[o + 1]; }
// Bitwise ops yield a signed int32, which is what the position fields are.
function i32(b, o) { return (b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]; }
function u32(b, o) { return i32(b, o) >>> 0; }
function s8(v) { return v > 127 ? v - 256 : v; }
function hex(b, from, to) {
    var s = '';
    for (var i = from; i < to; i++) { s += (b[i] < 16 ? '0' : '') + b[i].toString(16).toUpperCase(); }
    return s;
}
function mac(b, o) {
    var p = [];
    for (var i = 0; i < 6; i++) { p.push((b[o + i] < 16 ? '0' : '') + b[o + i].toString(16).toUpperCase()); }
    return p.join(':');
}
// shortcut: assumes the 4-byte "standard UTC time" is Unix seconds, big-endian; confirm with a real frame.
function isoTime(b, o) { return new Date(u32(b, o) * 1000).toISOString(); }

function battery(d, v) {
    d.batteryPct = v & 0x7F;
    d.charging = (v & 0x80) !== 0;
}

function mode(d, v) { d.workingMode = name(WORKING_MODES, v); }
function aux(d, v) { d.auxOperation = name(AUX_OPERATIONS, v); }

/** Common block of ports 2, 3, 4: battery, temperature, timestamp, tz, mode, aux. */
function timed(d, b) {
    battery(d, b[0]);
    d.temperature = s8(b[1]);
    d.timestamp = isoTime(b, 2);
    d.timezone = s8(b[6]) / 2;
    mode(d, b[7]);
    aux(d, b[8]);
}

function lonLat(d, b, o) {
    d.latitude = i32(b, o) / 1e7;
    d.longitude = i32(b, o + 4) / 1e7;
}

// Location fixed: RSSI(1) + MAC(6). Location failure: MAC(6) + RSSI(1).
function fixedDevices(b, o, len) {
    var out = [];
    for (var i = o; i + 7 <= o + len; i += 7) { out.push({ mac: mac(b, i + 1), rssi: b[i] - 256 }); }
    return out;
}
function failedDevices(b, o, len) {
    var out = [];
    for (var i = o; i + 7 <= o + len; i += 7) { out.push({ mac: mac(b, i), rssi: b[i + 6] - 256 }); }
    return out;
}

var UPLINKS = {
    1: { type: 'device_info', min: 6, fn: function (d, b) {
        battery(d, b[0]);
        d.temperature = s8(b[1]);
        d.firmwareVersion = 'V' + ((b[2] >> 6) & 3) + '.' + ((b[2] >> 4) & 3) + '.' + (b[2] & 15);
        d.hardwareVersion = 'V' + (b[3] >> 4) + '.' + (b[3] & 15);
        mode(d, b[4]);
        aux(d, b[5]);
    } },
    2: { type: 'shutdown', min: 10, fn: function (d, b) {
        timed(d, b);
        d.shutdownReason = name(SHUTDOWN_REASONS, b[9]);
    } },
    3: { type: 'heartbeat', min: 9, fn: timed },
    4: { type: 'low_power', min: 10, fn: function (d, b) {
        timed(d, b);
        d.lowPowerThresholdPct = b[9];
    } },
    5: { type: 'event', min: 7, fn: function (d, b) {
        battery(d, b[0]);
        d.timestamp = isoTime(b, 1);
        d.timezone = s8(b[5]) / 2;
        d.eventType = name(EVENT_TYPES, b[6]);
    } },
    6: { type: 'gps_limit', min: 11, fn: function (d, b) {
        var v = u16(b, 0);
        d.positioningType = name(POSITIONING_TYPES, v >> 12);
        d.ageSeconds = v & 0x0FFF;
        lonLat(d, b, 2);
        d.pdop = b[10] / 10;
    } },
    8: { type: 'location_fixed', min: 6, fn: function (d, b, w) {
        battery(d, b[0]);
        d.ageSeconds = u16(b, 1);
        d.positioningType = name(POSITIONING_TYPES, b[3] >> 4);
        var ft = b[3] & 0x0F;
        d.fixType = name(FIX_TYPES, ft);
        mode(d, b[4] >> 4);
        aux(d, b[4] & 0x0F);
        var len = b[5];
        if (b.length < 6 + len) { w.push('location data truncated'); len = b.length - 6; }
        if (ft === 0) { d.wifi = fixedDevices(b, 6, len); }
        else if (ft === 1) { d.ble = fixedDevices(b, 6, len); }
        else if (ft === 3) {
            if (len >= 9) { lonLat(d, b, 6); d.pdop = b[14] / 10; }
            else { w.push('GPS data shorter than 9 bytes'); }
        } else if (len > 0) { d.rawLocation = hex(b, 6, 6 + len); } // LoRa Cloud streaming format
    } },
    9: { type: 'location_failure', min: 6, fn: function (d, b, w) {
        battery(d, b[0]);
        d.positioningType = name(POSITIONING_TYPES, b[1]);
        mode(d, b[2]);
        aux(d, b[3]);
        d.failureReason = name(FAILURE_REASONS, b[4]);
        var len = b[5];
        if (b.length < 6 + len) { w.push('failure data truncated'); len = b.length - 6; }
        if (b[4] <= 2) { d.wifi = failedDevices(b, 6, len); }
        else if (b[4] <= 5) { d.ble = failedDevices(b, 6, len); }
        else if (b[4] <= 0x0A) { // GPS: optional PDOP byte (traditional GPS) + 4 C/N values
            var o = 6;
            if (len === 5) { d.pdop = b[o] === 0xFF ? null : b[o] / 10; o++; }
            if (len >= 4) { d.gpsCn = [b[o], b[o + 1], b[o + 2], b[o + 3]]; }
        }
    } }
};

/* ---------- Downlink command table: one entry per supported field ---------- */

var MODE_CODES = { standby: 0, timing: 1, periodic: 2, motion: 3 };
var MODE_NAMES = ['standby', 'timing', 'periodic', 'motion'];

var COMMANDS = {
    // Periodic mode report interval, minutes (the LW006 minimum is 1 min).
    reportIntervalMin: { cmd: 0x41, len: 2,
        enc: function (v) {
            if (typeof v !== 'number' || v % 1 !== 0 || v < 1 || v > 14400) { return 'reportIntervalMin must be an integer 1..14400 (minutes)'; }
            return [v >> 8, v & 0xFF];
        },
        dec: function (b) { return u16(b, 0); } },
    workingMode: { cmd: 0x1B, len: 1,
        enc: function (v) {
            if (typeof v === 'string' && MODE_CODES.hasOwnProperty(v)) { return [MODE_CODES[v]]; }
            if (typeof v === 'number' && v >= 0 && v <= 3 && v % 1 === 0) { return [v]; }
            return 'workingMode must be standby|timing|periodic|motion';
        },
        dec: function (b) { return name(MODE_NAMES, b[0]); } },
    uplinkStrategy: { cmd: 0x9B, len: 4,
        enc: function (v) {
            if (!v || typeof v !== 'object') { return 'uplinkStrategy must be {adr, transmissions, drMin, drMax}'; }
            if (v.transmissions !== 1 && v.transmissions !== 2) { return 'uplinkStrategy.transmissions must be 1 or 2'; }
            if (!(v.drMin >= 0 && v.drMax >= v.drMin && v.drMax <= 15)) { return 'uplinkStrategy needs 0 <= drMin <= drMax <= 15'; }
            return [v.adr ? 1 : 0, v.transmissions, v.drMin, v.drMax];
        },
        dec: function (b) { return { adr: b[0] === 1, transmissions: b[1], drMin: b[2], drMax: b[3] }; } },
    alarm: { cmd: 0xF2, len: 1,
        enc: function (v) { return typeof v === 'boolean' ? [v ? 1 : 0] : 'alarm must be true (trigger) or false (exit)'; },
        dec: function (b) { return b[0] === 1; } },
    // Command without data: only valid as `true`.
    positionNow: { cmd: 0xF1, len: 0, flag: true },
    reboot: { cmd: 0x11, len: 0, flag: true }
};

function fieldByCmd(cmd) {
    for (var k in COMMANDS) { if (COMMANDS.hasOwnProperty(k) && COMMANDS[k].cmd === cmd) { return k; } }
    return null;
}

/** Parses ED FLAG CMD LEN DATA (a downlink command or a device response). */
function parseCommand(b, d, errors) {
    var flag = b[1], cmd = b[2], len = b[3];
    if (flag > 1) { errors.push('unsupported flag ' + flag); return; }
    if (b.length !== 4 + len) { errors.push('length mismatch: LEN=' + len + ', payload data=' + (b.length - 4)); return; }
    var field = fieldByCmd(cmd);
    if (field === null) { errors.push('unsupported command 0x' + cmd.toString(16)); return; }
    var spec = COMMANDS[field];
    if (flag === 0) { d.read = field; return; }
    if (spec.flag) { d[field] = true; return; }
    if (len !== spec.len) { errors.push(field + ' expects ' + spec.len + ' data bytes'); return; }
    d[field] = spec.dec(b.slice(4));
}

/* ------------------------------ Public API ------------------------------ */

function bytesOf(input) { return Array.prototype.slice.call(input.bytes); }

function decodeUplink(input) {
    var b = bytesOf(input), w = [], d = {};
    var port = input.fPort;

    // Device command responses start with 0xED (battery byte can never be that high); port is not documented.
    var known = UPLINKS.hasOwnProperty(port);
    if (!known && b.length >= 4 && b[0] === HEAD) {
        var errs = [];
        if (b[1] === 0 || b[1] === 1) {
            if (b.length !== 4 + b[3]) { return { errors: ['length mismatch in command response'], warnings: [] }; }
            var f = fieldByCmd(b[2]);
            d.messageType = 'command_response';
            d.command = '0x' + (b[2] < 16 ? '0' : '') + b[2].toString(16).toUpperCase();
            if (f) { d.field = f; }
            if (b[1] === 1) { d.success = b[3] === 1 && b[4] === 1; }
            else if (f && COMMANDS[f].dec && b[3] === COMMANDS[f].len) { d[f] = COMMANDS[f].dec(b.slice(4)); }
            return { data: d, errors: [], warnings: w };
        }
        errs.push('unknown command response');
        return { errors: errs, warnings: [] };
    }

    if (!known) { return { errors: ['unsupported fPort ' + port], warnings: [] }; }
    var u = UPLINKS[port];
    if (b.length < u.min) {
        return { errors: ['payload too short for port ' + port + ': ' + b.length + ' < ' + u.min + ' bytes'], warnings: [] };
    }
    d.messageType = u.type;
    u.fn(d, b, w);
    return { data: d, errors: [], warnings: w };
}

function encodeDownlink(input) {
    var data = input.data || {}, fields = [];
    for (var k in data) { if (data.hasOwnProperty(k) && data[k] !== undefined) { fields.push(k); } }
    if (fields.length !== 1) {
        return { errors: ['exactly one command per downlink, got: ' + (fields.join(', ') || 'none')], warnings: [] };
    }
    var f = fields[0], spec = COMMANDS[f];
    if (!spec) { return { errors: ['unsupported field: ' + f], warnings: [] }; }
    var payload;
    if (spec.flag) {
        if (data[f] !== true) { return { errors: [f + ' must be true'], warnings: [] }; }
        payload = [];
    } else {
        payload = spec.enc(data[f]);
        if (typeof payload === 'string') { return { errors: [payload], warnings: [] }; }
    }
    return {
        bytes: [HEAD, 0x01, spec.cmd, payload.length].concat(payload),
        fPort: DOWNLINK_PORT,
        errors: [],
        warnings: []
    };
}

function decodeDownlink(input) {
    var b = bytesOf(input), d = {}, errors = [];
    if (b.length < 4 || b[0] !== HEAD) { return { errors: ['not an ED command'], warnings: [] }; }
    parseCommand(b, d, errors);
    if (errors.length) { return { errors: errors, warnings: [] }; }
    return { data: d, errors: [], warnings: [] };
}

exports.decodeUplink = decodeUplink;
exports.encodeDownlink = encodeDownlink;
exports.decodeDownlink = decodeDownlink;
