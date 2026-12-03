var driver;
/******/ (function() { // webpackBootstrap
/******/ 	"use strict";
/******/ 	// The require scope
/******/ 	var __webpack_require__ = {};
/******/ 	
/************************************************************************/
/******/ 	/* webpack/runtime/define property getters */
/******/ 	!function() {
/******/ 		// define getter functions for harmony exports
/******/ 		__webpack_require__.d = function(exports, definition) {
/******/ 			for(var key in definition) {
/******/ 				if(__webpack_require__.o(definition, key) && !__webpack_require__.o(exports, key)) {
/******/ 					Object.defineProperty(exports, key, { enumerable: true, get: definition[key] });
/******/ 				}
/******/ 			}
/******/ 		};
/******/ 	}();
/******/ 	
/******/ 	/* webpack/runtime/hasOwnProperty shorthand */
/******/ 	!function() {
/******/ 		__webpack_require__.o = function(obj, prop) { return Object.prototype.hasOwnProperty.call(obj, prop); }
/******/ 	}();
/******/ 	
/******/ 	/* webpack/runtime/make namespace object */
/******/ 	!function() {
/******/ 		// define __esModule on exports
/******/ 		__webpack_require__.r = function(exports) {
/******/ 			if(typeof Symbol !== 'undefined' && Symbol.toStringTag) {
/******/ 				Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
/******/ 			}
/******/ 			Object.defineProperty(exports, '__esModule', { value: true });
/******/ 		};
/******/ 	}();
/******/ 	
/************************************************************************/
var __webpack_exports__ = {};
// ESM COMPAT FLAG
__webpack_require__.r(__webpack_exports__);

// EXPORTS
__webpack_require__.d(__webpack_exports__, {
  "default": function() { return /* binding */ vb_v4; }
});

;// CONCATENATED MODULE: ./src/lib/decoding/ReadCursor.ts
var ReadCursor = /** @class */ (function () {
    /**
     * ReadCursor class constructor
     *
     * @param bytes The byte array to read from.
     */
    function ReadCursor(bytes) {
        this.bytes = bytes;
        // Initial conditions which ensure that a read from an empty bytes array
        // results in an error
        this.byteIndex = -1;
        this.unreadBitsInByte = 0;
    }
    /**
     * Extracts a specified number of bits
     *
     * @param count - The number of bits to extract.
     * @returns The extracted bits as an integer.
     */
    ReadCursor.prototype.readBits = function (count) {
        var result = 0;
        if (this.remainingBits() < count) {
            throw new Error("Payload is too short");
        }
        while (count > 0) {
            if (this.unreadBitsInByte <= 0) {
                this.byteIndex += 1;
                this.unreadBitsInByte = 8;
            }
            var bitsToRead = Math.min(this.unreadBitsInByte, count);
            var bitShift = this.unreadBitsInByte - bitsToRead;
            var bitMask = ((1 << bitsToRead) - 1) << bitShift;
            var bits = (this.bytes[this.byteIndex] & bitMask) >> bitShift;
            // NOTE: Math.pow is used because JS shift operations work only on 32bit integers
            result = result * Math.pow(2, bitsToRead) + bits;
            this.unreadBitsInByte -= bitsToRead;
            count -= bitsToRead;
        }
        return result;
    };
    ReadCursor.prototype.readBytesLittleEndian = function (n) {
        var result = 0;
        for (var i = 0; i < n; i++) {
            result += this.readBits(8) * Math.pow(2, i * 8);
        }
        return result;
    };
    /**
     * Returns number of unread bits
     */
    ReadCursor.prototype.remainingBits = function () {
        return (this.bytes.length * 8 - ((this.byteIndex + 1) * 8 - this.unreadBitsInByte));
    };
    /**
     * Returns true if all bits have been retrieved
     */
    ReadCursor.prototype.isFinished = function () {
        return (this.byteIndex === this.bytes.length - 1 && this.unreadBitsInByte === 0);
    };
    return ReadCursor;
}());


;// CONCATENATED MODULE: ./src/lib/common/TypeCodec.ts
var __spreadArray = (undefined && undefined.__spreadArray) || function (to, from, pack) {
    if (pack || arguments.length === 2) for (var i = 0, l = from.length, ar; i < l; i++) {
        if (ar || !(i in from)) {
            if (!ar) ar = Array.prototype.slice.call(from, 0, i);
            ar[i] = from[i];
        }
    }
    return to.concat(ar || Array.prototype.slice.call(from));
};
function numberToHex(value, minBytes) {
    var targetLength = minBytes * 2;
    var valueHex = value.toString(16);
    if (targetLength > valueHex.length) {
        valueHex =
            new Array(targetLength - valueHex.length + 1).join('0') + valueHex;
    }
    return '0x' + valueHex;
}
/**
 * Converts an unsigned integer value to its signed representation based on the specified bit size.
 *
 * @param unsignedValue - The unsigned integer value.
 * @param bitSize - The number of bits in the integer representation.
 * @returns The signed integer representation.
 */
function unsignedToSigned(unsignedValue, bitSize) {
    // Check if the most significant bit is set
    var msb = Math.floor(unsignedValue / Math.pow(2, bitSize - 1));
    if (msb === 1) {
        // If it's set, compute the two's complement
        return unsignedValue - Math.pow(2, bitSize);
    }
    else {
        // If it's not set, the number is positive
        return unsignedValue;
    }
}
/**
 * Decodes a boolean value
 */
// eslint-disable-next-line no-unused-vars
function decodeBool(context, cursor, recvTime) {
    return cursor.readBits(1) > 0 ? true : false;
}
/**
 * Encodes a boolean value
 * @param value which can take true or false
 * @returns 0 or 1 corresponding to false and true
 */
function encodeBool(cursor, value) {
    if (typeof value !== 'boolean') {
        throw new Error("Invalid bool value: ".concat(value, ", must be a boolean"));
    }
    cursor.writeBits(value ? 1 : 0, 1);
}
/**
 * Decodes a 16-bit floating point number from number
 *
 * @param {Number} encoded a number with the binary representation of a 16-bit floating point number
 */
function float16ToNumber(encoded) {
    var sign = encoded & 0x8000 ? -1 : 1;
    var exp = (encoded & 0x7c00) >> 10;
    var fraction = encoded & 0x03ff;
    if (exp === 0) {
        return sign * 5.960464477539063e-8 * fraction; // 2^-24
    }
    if (exp === 31) {
        return null; // JSON number does not allow NaN or Infinity
    }
    return sign * Math.pow(2, exp - 15) * (1 + fraction * 0.0009765625); // 2^-10
}
/**
 * Reads a 16-bit floating point number from the message
 *
 * @param {ReadCursor} cursor Instance of ReadCursor containing the received message
 * @returns a Number
 */
// eslint-disable-next-line no-unused-vars
function decodeFloat16(context, cursor, recvTime) {
    var encoded = cursor.readBits(16);
    return float16ToNumber(encoded);
}
/**
 * Reads a 15-bit floating point number (without the sign bit) from the message
 * 15 bit float can only represent positive numbers
 *
 * @param {ReadCursor} cursor Instance of ReadCursor containing the received message
 * @returns a Number
 */
// eslint-disable-next-line no-unused-vars
function decodePFloat15(context, cursor, recvTime) {
    var encoded = cursor.readBits(15); // the 16th bit is the sign bit, which is kept zero
    return float16ToNumber(encoded);
}
/**
 * Equivalent of Math.log2()
 */
function log2(x) {
    return Math.log(x) / Math.log(2);
}
/**
 * Converts a float value into a IEEE 754 16 bit number
 *
 * @param value the float to encode
 * @returns the 16 bit representing the IEEE 754 float
 */
function numberToFloat16(value) {
    var encoded = 0;
    if (isNaN(value)) {
        encoded = 0x7e00;
    }
    else if (value === Number.POSITIVE_INFINITY) {
        encoded = 0x7c00;
    }
    else if (value === Number.NEGATIVE_INFINITY) {
        encoded = 0xfc00;
    }
    else if (value === 0 && 1 / value === -Infinity) {
        // Above is equivalent of Object.is(value, -0) which is not supported in ES5
        encoded = 0x8000;
    }
    else if (value === 0) {
        encoded = 0x0000;
    }
    else {
        var sign = value < 0 ? 0x8000 : 0x0000;
        value = Math.abs(value);
        if (value > 65504) {
            encoded = sign | 0x7cff; // Overflow
        }
        else if (value < 5.960464477539063e-8) {
            encoded = sign | 0x0001; // Underflow
        }
        else if (value <= 0.00006097555160522461) {
            // subnormal
            var mantissa = Math.round(value * Math.pow(2, 24));
            encoded = sign | (mantissa & 0x3ff);
        }
        else {
            // normal
            var valueLog = log2(value);
            var exponent = Math.min(Math.floor(valueLog), 15);
            var mantissa = Math.min(Math.round((Math.pow(2, valueLog - exponent) - 1) * 0x400), 0x3ff);
            encoded = sign | ((exponent + 15) << 10) | mantissa;
        }
    }
    return encoded;
}
/**
 * Writes a 16 bit floating point number to the message
 *
 * @param {WriteCursor} cursor Instance of WriteCursor to write the message
 * @param {Number} value The float to write
 */
function encodeFloat16(cursor, value) {
    if (typeof value !== 'number') {
        throw new Error("Invalid float16 value: ".concat(value, ", must be a number"));
    }
    var encoded = numberToFloat16(value);
    cursor.writeBits(encoded, 16);
}
/**
 * Writes a 15 bit floating point number to the message
 *
 * @param {WriteCursor} cursor Instance of WriteCursor to write the message
 * @param {Number} value The float to write (positive only)
 */
function encodePFloat15(cursor, value) {
    if (typeof value !== 'number') {
        throw new Error("Invalid pfloat15 value: ".concat(value, ", must be a number"));
    }
    var encoded = numberToFloat16(value);
    cursor.writeBits(encoded, 15);
}
/**
 * Decodes a 32-bit floating point number from number
 *
 * @param {ReadCursor} cursor Instance of ReadCursor containing the received message
 * @returns a Number
 */
// eslint-disable-next-line no-unused-vars
function decodeFloat32(context, cursor, recvTime) {
    var encoded = cursor.readBits(32);
    var sign = encoded & 0x80000000 ? -1 : 1;
    var exp = (encoded & 0x7f800000) >> 23;
    var fraction = encoded & 0x7fffff;
    if (exp === 0) {
        return sign * 1.401298464324817e-45 * fraction; // 2^-149
    }
    if (exp === 255) {
        return null; // JSON number does not allow NaN or Infinity
    }
    return sign * Math.pow(2, exp - 127) * (1 + fraction * 1.1920928955078125e-7); // 2^-23
}
/**
 * Converts a float value into a IEEE 754 32 bit number
 *
 * @param {WriteCursor} cursor Instance of WriteCursor to write the message
 * @param {Number} value the float to encode
 * @returns the 32 bit representing the IEEE 754 float
 */
function encodeFloat32(cursor, value) {
    if (typeof value !== 'number') {
        throw new Error("Invalid float32 value: ".concat(value, ", must be a number"));
    }
    var encoded = 0;
    if (isNaN(value)) {
        encoded = 0x7fc00000;
    }
    else if (value === Number.POSITIVE_INFINITY) {
        encoded = 0x7f800000;
    }
    else if (value === Number.NEGATIVE_INFINITY) {
        encoded = 0xff800000;
    }
    else if (value === 0 && 1 / value === -Infinity) {
        // Above is equivalent of Object.is(value, -0) which is not supported in ES5
        encoded = 0x80000000;
    }
    else if (value === 0) {
        encoded = 0x00000000;
    }
    else {
        var sign = value < 0 ? 0x80000000 : 0;
        value = Math.abs(value);
        if (value > 3.4028234663852886e38) {
            encoded = sign + 0x7f80000; // Overflow -> Infinity
        }
        else if (value < 1.401298464324817e-45) {
            encoded = sign + 0x00000001; // Underflow -> smallest subnormal
        }
        else if (value <= 1.1754942106924411e-38) {
            // subnormal
            var mantissa = Math.round(value * Math.pow(2, 149));
            encoded = sign + (mantissa & 0x7fffff);
        }
        else {
            // normal
            var valueLog = log2(value);
            var exponent = Math.min(Math.floor(valueLog), 127);
            var mantissa = Math.min(Math.round((Math.pow(2, valueLog - exponent) - 1) * 0x800000), 0x7fffff);
            encoded = sign + ((exponent + 127) << 23) + mantissa;
        }
    }
    cursor.writeBits(encoded, 32);
}
/**
 * Reads a short timestamp from the message and converts it to a full timestamp
 *
 * @param {ReadCursor} readCursor Instance of ReadCursor containing the received message
 * @param {Date} recvTime Date object when the message was received
 * @returns an ISO formatted timestamp
 */
function decodeShortTimestamp(context, cursor, recvTime) {
    var shortTimestamp = cursor.readBits(16);
    var minutesWrap = 0xffff; // 16 bit minus 1, the last value is used to indicate no valid time
    var recvMin = Math.floor(recvTime.getTime() / (1000 * 60));
    if (shortTimestamp === minutesWrap) {
        // no valid time, use the receive time instead
        return recvTime.toISOString();
    }
    var wrapBase = Math.floor(recvMin / minutesWrap) * minutesWrap;
    var wrapOffset = recvMin - wrapBase;
    var gap = wrapOffset - shortTimestamp;
    if (gap < 0) {
        // in the future, go wrap lower
        wrapBase -= minutesWrap;
        gap += minutesWrap;
    }
    if (gap > 30240) {
        // > 21 days in minutes
        throw new Error("Timestamp gap too big: ".concat(gap, " minutes"));
    }
    var msgMinutes = wrapBase + shortTimestamp;
    return new Date(msgMinutes * 60 * 1000).toISOString();
}
function decodeTimestamp(context, cursor, recvTime) {
    var timestamp = cursor.readBits(32);
    var minutesWrap = 0xffffffff; // 32 bit minus 1, the last value is used to indicate no valid time
    if (timestamp === minutesWrap) {
        // no valid time, use the receive time instead
        return recvTime.toISOString();
    }
    else {
        return new Date(timestamp * 1000).toISOString();
    }
}
function encodeTimestamp(cursor, value) {
    if (typeof value !== 'string') {
        throw new Error("Invalid timestamp value: ".concat(value, ", must be a string"));
    }
    var parsed = Date.parse(value);
    if (isNaN(parsed)) {
        throw new Error("Cannot convert to Date: ".concat(value));
    }
    cursor.writeBits(Math.floor(parsed / 1000), 32);
}
function encodeShortTimestamp(cursor, value) {
    if (typeof value !== 'string') {
        throw new Error("Invalid short_timestamp value: ".concat(value, ", must be a string"));
    }
    var parsed = Date.parse(value);
    if (isNaN(parsed)) {
        throw new Error("Cannot convert to Date: ".concat(value));
    }
    var minutes = parsed / (1000 * 60);
    cursor.writeBits(minutes % 0xffff, 16); // 16 bit minus 1, the last value is used to indicate no valid time
}
function parseCronExpression(cron) {
    var isNumber = /^(\d+)$/;
    var isNumberOrStar = /^(\d+|\*)$/;
    var start = '';
    var end = '';
    var step = '';
    var rangestr = '';
    var parts = cron.split('/');
    if (parts.length === 1) {
        rangestr = parts[0];
    }
    else if (parts.length === 2 && isNumber.test(parts[1])) {
        rangestr = parts[0];
        step = parts[1];
    }
    var range_parts = rangestr.split('-');
    if (range_parts.length === 1 && isNumberOrStar.test(range_parts[0])) {
        start = range_parts[0];
    }
    else if (range_parts.length === 2 &&
        isNumber.test(range_parts[0]) &&
        isNumber.test(range_parts[1])) {
        start = range_parts[0];
        end = range_parts[1];
    }
    return { start: start, end: end, step: step };
}
function fillArray(arr, value) {
    for (var i = 0; i < arr.length; i++) {
        arr[i] = value;
    }
}
/**
 * Reads a cron field, where bit x is set when value x is selected
 *
 * The encoder writes the highest value first. The minutes field holds 60 bits, more than a
 * single read can represent, so this reads one bit at a time.
 *
 * @param {ReadCursor} cursor Instance of ReadCursor containing the received message
 * @param {Number} count The number of values the field can select
 * @returns one entry per value, 1 when the value is selected
 */
function readCronBits(cursor, count) {
    var bits = Array(count);
    for (var i = count - 1; i >= 0; i--) {
        bits[i] = cursor.readBits(1);
    }
    return bits;
}
/**
 * Converts a cron field into the shortest cron string that selects the same values
 *
 * @param bits one entry per value, 1 when the value is selected
 * @param fieldName The name of the field, used in the error message
 * @returns `*` when every value is selected, otherwise values and ranges such as `0,15-17`
 */
function cronStringFromBits(bits, fieldName) {
    var parts = [];
    var runStart = -1;
    for (var i = 0; i <= bits.length; i++) {
        var isSelected = i < bits.length && bits[i] === 1;
        if (isSelected && runStart < 0) {
            runStart = i;
        }
        else if (!isSelected && runStart >= 0) {
            parts.push(runStart === i - 1 ? "".concat(runStart) : "".concat(runStart, "-").concat(i - 1));
            runStart = -1;
        }
    }
    if (parts.length === 0) {
        throw new Error("Invalid cron ".concat(fieldName, ": no value is selected"));
    }
    if (parts.length === 1 && parts[0] === "0-".concat(bits.length - 1)) {
        return '*';
    }
    return parts.join(',');
}
/**
 * Converts a cron string value for the week days into a number where bit x corresponds to day x of the week
 *
 * @param {WriteCursor} cursor Instance of WriteCursor to write the message
 * @param {string} value cron string eg `3`, `3-5`, `*`, `1-4/2`
 */
function encodeCronWeekDays(cursor, value) {
    var matches = value.split(/,/);
    var encodedValue = Array(7);
    fillArray(encodedValue, 0);
    for (var _i = 0, matches_1 = matches; _i < matches_1.length; _i++) {
        var match = matches_1[_i];
        var _a = parseCronExpression(match), start = _a.start, end = _a.end, step = _a.step;
        if (!start) {
            throw new Error('Invalid cron week days format: ' + match);
        }
        else if (start === '*') {
            if (step) {
                var stepValue = parseInt(step, 10);
                if (stepValue < 1 || stepValue > 6) {
                    throw new Error('Invalid cron week days format: ' + match);
                }
                for (var i = 0; i < 7; i += stepValue) {
                    encodedValue[i] = 1;
                }
            }
            else {
                fillArray(encodedValue, 1);
            }
        }
        else {
            var startDay = parseInt(start || '0', 10);
            var endDay = end === '*' ? 6 : parseInt(end || start || '0', 10);
            var stepValue = parseInt(step || '1', 10);
            for (var i = startDay; i <= endDay; i += stepValue) {
                if (i >= 0 && i < 7) {
                    encodedValue[i] = 1;
                }
                else {
                    throw new Error('Invalid cron week days format: ' + match);
                }
            }
        }
    }
    // Convert the array of bits to an 7-bit number.
    var encodedNumber = parseInt(encodedValue.reverse().join(''), 2);
    cursor.writeBits(encodedNumber, 7);
}
/**
 * Converts a cron string value for the week days into a number where bit x corresponds to day x of the week
 *
 * @param {WriteCursor} cursor Instance of WriteCursor to write the message
 * @param {string} value cron string eg `3`, `3-5`, `*`, `1-4/2`
 */
function encodeCronHours(cursor, value) {
    var matches = value.split(/,/);
    var encodedValue = Array(24);
    fillArray(encodedValue, 0);
    for (var _i = 0, matches_2 = matches; _i < matches_2.length; _i++) {
        var match = matches_2[_i];
        var _a = parseCronExpression(match), start = _a.start, end = _a.end, step = _a.step;
        if (!start) {
            throw new Error('Invalid cron hours format: ' + match);
        }
        else if (start === '*') {
            if (step) {
                var stepValue = parseInt(step, 10);
                if (stepValue < 1 || stepValue > 23) {
                    throw new Error('Invalid cron hours format: ' + match);
                }
                for (var i = 0; i < 24; i += stepValue) {
                    encodedValue[i] = 1;
                }
            }
            else {
                fillArray(encodedValue, 1);
            }
        }
        else {
            var startHour = parseInt(start || '0', 10);
            var endHour = end === '*' ? 23 : parseInt(end || start || '0', 10);
            var stepValue = parseInt(step || '1', 10);
            for (var i = startHour; i <= endHour; i += stepValue) {
                if (i >= 0 && i < 24) {
                    encodedValue[i] = 1;
                }
                else {
                    throw new Error('Invalid cron hours format: ' + match);
                }
            }
        }
    }
    // Convert the array of bits to a single 24-bit number.
    var encodedNumber = parseInt(encodedValue.reverse().join(''), 2);
    cursor.writeBits(encodedNumber, 24);
}
/**
 * Encodes a cron string representing minutes into an array of numbers where each bit represents one minute
 *
 * @param {WriteCursor} cursor Instance of WriteCursor to write the message
 * @param {string} value cron string such as '3', '4-23', '2-33/3', '*'
 */
function encodeCronMinutes(cursor, value) {
    var matches = value.split(/,/);
    var encodedValue = Array(60);
    for (var _i = 0, matches_3 = matches; _i < matches_3.length; _i++) {
        var match = matches_3[_i];
        var _a = parseCronExpression(match), start = _a.start, end = _a.end, step = _a.step;
        if (!start) {
            throw new Error('Invalid cron minutes format: ' + match);
        }
        else if (start === '*') {
            if (step) {
                var stepValue = parseInt(step, 10);
                if (stepValue < 1 || stepValue > 59) {
                    throw new Error('Invalid cron minutes format: ' + match);
                }
                for (var i = 0; i < 60; i += stepValue) {
                    encodedValue[i] = 1;
                }
            }
            else {
                fillArray(encodedValue, 1);
            }
        }
        else {
            var startMinute = parseInt(start || '0', 10);
            var endMinute = end === '*' ? 59 : parseInt(end || start || '0', 10);
            var stepValue = parseInt(step || '1', 10);
            for (var i = startMinute; i <= endMinute; i += stepValue) {
                if (i >= 0 && i < 60) {
                    encodedValue[i] = 1;
                }
                else {
                    throw new Error('Invalid cron minutes format: ' + match);
                }
            }
        }
    }
    for (var i = 59; i >= 0; i--) {
        cursor.writeBits(encodedValue[i], 1);
    }
}
/**
 * Reads a cron string representing minutes, hours, and week days.
 *
 * This reads every field before it converts the first one. The cursor then advances over the
 * complete cron even when a field selects no value.
 *
 * @param {ReadCursor} cursor Instance of ReadCursor containing the received message
 * @returns a cron string such as: '0 1 * * 2'
 */
function decodeCron(cursor) {
    var minutes = readCronBits(cursor, 60);
    var hours = readCronBits(cursor, 24);
    var weekDays = readCronBits(cursor, 7);
    return (cronStringFromBits(minutes, 'minutes') +
        ' ' +
        cronStringFromBits(hours, 'hours') +
        ' * * ' +
        cronStringFromBits(weekDays, 'week days'));
}
/**
 * Encodes a cron string representing minutes, hours, and week days.
 *
 * @param {string} value a cron string such as: '0 1 * * 2'
 */
function encodeCron(cursor, value) {
    if (typeof value !== 'string') {
        throw new Error("Cron expression must be a string");
    }
    var matches = value.split(/ /);
    if (matches.length !== 5) {
        throw new Error('Cron expression must consist of 5 fields');
    }
    if (matches[2] !== '*') {
        throw new Error('Cron day of the month field must be "*"');
    }
    if (matches[3] !== '*') {
        throw new Error('Cron month field must be "*"');
    }
    encodeCronMinutes(cursor, matches[0]);
    encodeCronHours(cursor, matches[1]);
    encodeCronWeekDays(cursor, matches[4]);
}
var PERIOD_V0_BITS = 15;
var PERIOD_BITS = 20;
var START_MAX = Math.pow(2, 32) - 1;
// A start must be an ISO 8601 date, with an optional time. `Date.parse` on its own accepts far
// less than a date, eg `1` is a valid date to it, which would turn a mistyped timing into a valid
// schedule instead of an error. A time needs an explicit offset, because a time without one is
// read as local time, which encodes the same input to different bytes depending on the machine
// that runs the codec. A date without a time is read as UTC.
var START_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2}))?$/;
/**
 * Tells a start/period string apart from a cron expression
 *
 * A cron always consists of 5 space separated fields, so a string that holds no space is never a
 * cron. A cron field can hold a `/` of its own (a step, eg `*\/5 * * * *`), which is why the space
 * decides and not the `/`.
 *
 * @param {string} value The timing string to classify
 * @returns {boolean} true when the value is a start/period rather than a cron
 */
function isStartAndPeriod(value) {
    return value.indexOf('/') !== -1 && value.indexOf(' ') === -1;
}
/**
 * Tells whether the date of a start names a day that exists
 *
 * `Date.parse` rolls a day that does not exist into the next month, so `2026-02-29` would silently
 * encode as 1 March. The date is therefore built again from its own digits and compared with what
 * was written. Only the date is checked, because a time with a UTC offset moves the day on purpose.
 *
 * @param {string} start The start of a timing value, which passed START_PATTERN
 * @returns {boolean} true when the date names a real day
 */
function isRealCalendarDate(start) {
    var fields = start.slice(0, 10).split('-');
    var year = Number(fields[0]);
    var month = Number(fields[1]);
    var day = Number(fields[2]);
    var rebuilt = new Date(Date.UTC(year, month - 1, day));
    return (rebuilt.getUTCFullYear() === year &&
        rebuilt.getUTCMonth() === month - 1 &&
        rebuilt.getUTCDate() === day);
}
/**
 * Writes the period of a timing value
 *
 * @param {WriteCursor} cursor Instance of WriteCursor to write the message
 * @param {number} value The period in minutes
 * @param {number} bits The width of the period field, which differs between the timing versions
 */
function encodePeriod(cursor, value, bits) {
    if (!isFinite(value) || Math.floor(value) !== value) {
        throw new Error("Invalid period value: ".concat(value, ", must be an integer"));
    }
    if (value < 0 || value > Math.pow(2, bits) - 1) {
        throw new Error("Value ".concat(value, " cannot be represented with ").concat(bits, " bits."));
    }
    cursor.writeBits(value, bits);
}
/**
 * Reads a 92 bit timing v0 value from the message
 *
 * @param {ReadCursor} cursor Instance of ReadCursor containing the received message
 * @returns a cron expression or the period in minutes
 */
function decodeTimingV0(context, cursor, 
// eslint-disable-next-line no-unused-vars
recvTime) {
    var isCron = cursor.readBits(1) === 1;
    if (isCron) {
        return decodeCron(cursor);
    }
    var period = cursor.readBits(PERIOD_V0_BITS);
    // The 76 remaining bits are reserved. Read them in the chunks encodeTimingV0 writes.
    cursor.readBits(32);
    cursor.readBits(32);
    cursor.readBits(12);
    return period;
}
/**
 * Writes a 92 bit timing v0 value to the message
 *
 * Encoded as either:
 * - cron, if the value is a string:
 *   | 1 | 91bits cron |
 * - period, if the value is a number:
 *   | 0 | 15bit period in minutes | 76bits rfu (0) |
 *
 * @param {WriteCursor} cursor Instance of WriteCursor to write the message
 * @param {Number} value The timing to write, either a cron expression or a number
 */
function encodeTimingV0(cursor, value) {
    if (typeof value === 'number' ||
        (typeof value === 'string' && !isNaN(value))) {
        cursor.writeBits(0, 1);
        encodePeriod(cursor, Number(value), PERIOD_V0_BITS);
        cursor.writeBits(0, 32);
        cursor.writeBits(0, 32);
        cursor.writeBits(0, 12);
    }
    else if (typeof value === 'string') {
        cursor.writeBits(1, 1);
        encodeCron(cursor, value);
    }
    else {
        throw new Error("Invalid timing value: ".concat(value, ", must be a string or number"));
    }
}
/**
 * Reads a 92 bit timing v1 value from the message
 *
 * A period that starts at a given moment reads back as a `<start>/<period>` string. The start holds
 * whole seconds, so the milliseconds `toISOString` writes are dropped and the value decodes to the
 * spelling the protocol documents.
 *
 * @param {ReadCursor} cursor Instance of ReadCursor containing the received message
 * @returns a cron expression, the period in minutes, or a start and a period
 */
function decodeTimingV1(context, cursor, 
// eslint-disable-next-line no-unused-vars
recvTime) {
    var isCron = cursor.readBits(1) === 1;
    if (isCron) {
        return decodeCron(cursor);
    }
    var period = cursor.readBits(PERIOD_BITS);
    var startsAtGivenMoment = cursor.readBits(1) === 1;
    if (!startsAtGivenMoment) {
        // The 70 remaining bits are reserved. Read them in the chunks encodeTimingV1 writes.
        cursor.readBits(32);
        cursor.readBits(32);
        cursor.readBits(6);
        return period;
    }
    var start = cursor.readBits(32);
    // The 38 remaining bits are reserved. Read them in the chunks encodeTimingV1 writes.
    cursor.readBits(32);
    cursor.readBits(6);
    var startDate = new Date(start * 1000)
        .toISOString()
        .replace(/\.000Z$/, 'Z');
    return startDate + '/' + period;
}
/**
 * Writes a 92 bit timing v1 value to the message
 *
 * Encoded as one of:
 * - cron, if the value is a cron string:
 *   | 1 | 91bits cron |
 * - period, if the value is a number:
 *   | 0 | 20bit period | 0 | 70bits rfu (0) |
 * - period starting at a given moment, if the value is a `<start>/<period>` string:
 *   | 0 | 20bit period | 1 | 32bit start | 38bits rfu (0) |
 *
 * The first bit specifies whether the encoded value is a cron or a period, the bit after the period
 * whether the period starts at a given moment. A period without a start runs with an offset that
 * each device picks for itself, a period with a start is aligned to that moment on every device.
 *
 * @param {WriteCursor} cursor Instance of WriteCursor to write the message
 * @param {Number} value The timing to write, a cron expression, a period, or a start and a period
 */
function encodeTimingV1(cursor, value) {
    if (typeof value === 'string') {
        // Surrounding space would send a start/period to the cron branch, which then reports the wrong
        // form back to the caller
        value = value.trim();
    }
    if (typeof value === 'number' ||
        (typeof value === 'string' && !isNaN(value))) {
        cursor.writeBits(0, 1);
        encodePeriod(cursor, Number(value), PERIOD_BITS);
        cursor.writeBits(0, 1); // does not start at a given moment
        cursor.writeBits(0, 32);
        cursor.writeBits(0, 32);
        cursor.writeBits(0, 6);
    }
    else if (typeof value === 'string' && isStartAndPeriod(value)) {
        var parts = value.split('/');
        if (parts.length !== 2) {
            throw new Error("Invalid timing value: ".concat(value, ", must be \"<start>/<period>\""));
        }
        // One message covers every start that is not a real date: the wrong shape, a time that does not
        // exist, and a day that does not exist all leave the reader with the same thing to do
        var parsed = Date.parse(parts[0]);
        if (!START_PATTERN.test(parts[0]) || isNaN(parsed)) {
            throw new Error("Invalid start value: ".concat(parts[0], ", must be an ISO 8601 date such as 2026-01-01T00:00:00Z"));
        }
        var start = Math.floor(parsed / 1000);
        if (start < 0 || start > START_MAX) {
            throw new Error("Invalid start value: ".concat(parts[0], ", must be between 1970-01-01T00:00:00Z and 2106-02-07T06:28:15Z"));
        }
        // After the range check, so that a year `Date.UTC` cannot rebuild is reported as out of range
        if (!isRealCalendarDate(parts[0])) {
            throw new Error("Invalid start value: ".concat(parts[0], ", must be an ISO 8601 date such as 2026-01-01T00:00:00Z"));
        }
        if (parts[1] === '' || isNaN(parts[1])) {
            throw new Error("Invalid period value: ".concat(parts[1], ", must be an integer"));
        }
        cursor.writeBits(0, 1);
        encodePeriod(cursor, Number(parts[1]), PERIOD_BITS);
        cursor.writeBits(1, 1); // starts at a given moment
        cursor.writeBits(start, 32);
        cursor.writeBits(0, 32);
        cursor.writeBits(0, 6);
    }
    else if (typeof value === 'string') {
        cursor.writeBits(1, 1);
        encodeCron(cursor, value);
    }
    else {
        throw new Error("Invalid timing value: ".concat(value, ", must be a string or number"));
    }
}
function decodeVbSpectrumFrequenciesV0(context, cursor, // eslint-disable-line no-unused-vars
recvTime // eslint-disable-line no-unused-vars
) {
    var frequencies = [];
    for (var i = 0; i < context.magnitude_values.length; i++) {
        frequencies.push(context.f_min + context.df * i);
    }
    return frequencies;
}
// The spectrum is sampled at 0, step, 2 * step, ... and always at the last
// index, so the final interval can be shorter than the others. A step of 0
// means the payload carries no noise block at all.
function calculateNoiseDownsampleIndices(numberOfSamples, downsampleStep) {
    var indices = [];
    if (numberOfSamples <= 0 || downsampleStep <= 0) {
        return indices;
    }
    for (var index = 0; index < numberOfSamples; index += downsampleStep) {
        indices.push(index);
    }
    if (indices[indices.length - 1] !== numberOfSamples - 1) {
        indices.push(numberOfSamples - 1);
    }
    return indices;
}
// decodeFloat32 returns null when the payload holds NaN or Infinity, and the
// RLE spectrum header casts that straight to number. Every float the noise
// reconstruction multiplies has to pass through here first, otherwise a null
// silently scales the whole noise floor to zero.
function isUsableNoiseFloat(value) {
    return typeof value === 'number' && isFinite(value);
}
// The generated codecs are linted and shipped as ES5, so Array.prototype.fill
// is not available. Build the filled array with a plain loop instead.
function filledNumberArray(length, value) {
    var filled = [];
    for (var i = 0; i < length; i++) {
        filled.push(value);
    }
    return filled;
}
// Linearly interpolates a sparse set of (index, value) pairs into a dense array of length targetLength.
function interpolateSpectrumSeries(indices, values, targetLength) {
    if (targetLength <= 0) {
        return [];
    }
    if (indices.length === 0 || values.length === 0) {
        return filledNumberArray(targetLength, 0);
    }
    if (indices.length === 1 || values.length === 1) {
        return filledNumberArray(targetLength, values[0]);
    }
    var interpolated = new Array(targetLength);
    var segmentIndex = 0;
    for (var i = 0; i < targetLength; i++) {
        // Advance to the segment whose right boundary is >= i
        while (segmentIndex + 1 < indices.length - 1 &&
            i > indices[segmentIndex + 1]) {
            segmentIndex += 1;
        }
        var leftIndex = indices[segmentIndex];
        var rightIndex = indices[Math.min(segmentIndex + 1, indices.length - 1)];
        var leftValue = values[segmentIndex];
        var rightValue = values[Math.min(segmentIndex + 1, values.length - 1)];
        if (rightIndex === leftIndex) {
            interpolated[i] = leftValue;
            continue;
        }
        // alpha is 0 at leftIndex and 1 at rightIndex
        var alpha = (i - leftIndex) / (rightIndex - leftIndex);
        interpolated[i] = leftValue + (rightValue - leftValue) * alpha;
    }
    return interpolated;
}
// Seed used when the receive time carries no usable number. A fixed value keeps
// the decode deterministic instead of seeding the generator with NaN.
var AR_TEXTURE_FALLBACK_SEED = 0;
// The AR texture is seeded from the receive time, in whole seconds since the
// epoch. The texture is a statistical stand-in for the noise the device
// discarded, not a measurement, so the realisation only has to hold still for
// one decode: two receive times a second apart give two realisations instead of
// the same repeated ripple.
//
// A decode of the same bytes at a different receive time therefore returns
// different noise. The bins that carry a measured magnitude do not move, and a
// reconstructed bin never rises above the scaled threshold.
//
// An Invalid Date gives NaN from getTime(), so the fallback seed covers it.
// A receive time before the epoch gives a negative second count, which `>>> 0`
// wraps into the uint32 range. That is still one seed per receive time.
function noiseTextureSeed(recvTime) {
    var milliseconds = recvTime.getTime();
    if (!isFinite(milliseconds)) {
        return AR_TEXTURE_FALLBACK_SEED;
    }
    return Math.floor(milliseconds / 1000) >>> 0;
}
// LCG-based PRNG: same seed always produces the same sequence, so the
// reconstructed noise is reproducible for a given seed.
//
// Every step is exact, so the sequence does not depend on the engine:
// 1664525 * 0xffffffff + 1013904223 stays below 2^53, so the multiply and the add
// lose nothing, `>>> 0` is defined on that exact result, and the divisor is a
// power of two.
//
// Consecutive seeds differ by 1, and a raw LCG turns that into a first output
// differing by only 1664525 / 2^32. Discarding a short prefix lets the
// difference spread across the state. Summing twelve uniforms per sample already
// separates adjacent seeds on its own, so this guards the first output rather
// than being the reason two textures differ.
var LCG_WARMUP_STEPS = 16;
function createSeededRandom(seed) {
    var state = seed >>> 0;
    var next = function () {
        state = (1664525 * state + 1013904223) >>> 0;
        return state / 0x100000000;
    };
    for (var i = 0; i < LCG_WARMUP_STEPS; i++) {
        next();
    }
    return next;
}
// Number of uniforms summed per sample. The sum of n independent uniforms on
// [0, 1) has mean n / 2 and variance n / 12, so twelve of them minus six give
// mean 0 and variance 1. `uniform()` is discrete on a 2^-32 grid rather than
// continuous, which shifts the mean by about -1.4e-9 and the variance by 2^-64.
var GAUSSIAN_UNIFORMS_PER_SAMPLE = 12;
// Generates `length` approximately standard normal samples by summing uniforms
// (the Irwin-Hall construction).
//
// This deliberately avoids the Box-Muller transform. Box-Muller needs Math.log,
// Math.cos and Math.sin, and ECMAScript leaves those implementation-approximated:
// two engines may return results that differ in the last bit. The decoded
// magnitudes are compared against pinned expected values in the protocol
// examples, and the generated codecs run on whichever engine the network server
// provides, so a one-bit difference would be a real failure.
//
// Summing uniforms uses addition and subtraction only, over the exact inputs
// createSeededRandom produces, so this generator adds no engine-dependent
// rounding of its own. That does not make the whole decode engine-independent:
// readBits, float16ToNumber and decodeFloat32 all reach the texture through
// Math.pow(2, n) with an integer n, and ECMAScript leaves Math.pow
// implementation-approximated as well.
//
// The distribution is bounded at +/- 6 and has slightly lighter tails than a
// true normal. The noise floor is a cosmetic stand-in for discarded samples, so
// the shape of the extreme tail does not matter; reproducibility does.
function generateGaussianSequence(length, seed) {
    var uniform = createSeededRandom(seed);
    var samples = [];
    for (var i = 0; i < length; i++) {
        var sum = 0;
        for (var j = 0; j < GAUSSIAN_UNIFORMS_PER_SAMPLE; j++) {
            sum += uniform();
        }
        samples.push(sum - GAUSSIAN_UNIFORMS_PER_SAMPLE / 2);
    }
    return samples;
}
function generateArTexture(length, coeffs, noiseStd, seed) {
    if (length <= 0) {
        return [];
    }
    var order = coeffs.length;
    // AR_residual_std belongs to the texture, not to the spectrum.
    // estimateNoiseArCoefficients fits the AR model on fast / max(envelope, 1e-6)
    // and encodeNoiseFloatArray transmits the square root of that fit's residual
    // variance, so the value is already in texture units and is applied once,
    // here. The envelope multiply in reconstructSpectrumNoise then converts
    // texture units to magnitude units; it is not a second variance scaling.
    //
    // Clamp to a tiny positive value so the AR process never degenerates into a
    // flat zero signal. This also absorbs a negative AR_residual_std: the noise
    // floor is cosmetic, so a bad value here must not fail the whole uplink.
    var std = Math.max(noiseStd, 1e-9);
    var gaussian = generateGaussianSequence(length + order, seed);
    // Oversized by `order` to give the recurrence zero-initialised priming samples.
    var texture = filledNumberArray(length + order, 0);
    for (var i = order; i < texture.length; i++) {
        var prediction = 0;
        for (var j = 0; j < order; j++) {
            // AR recurrence: weighted sum of the previous `order` samples.
            // The sign convention matches the encoder. encodeNoiseFloatArray in
            // app/ValidationUtilsVB.h states it as x[n] = sum_{k=1..p}(a_k * x[n-k])
            // + e[n], and estimateNoiseArCoefficients is a Levinson-Durbin recursion
            // in that convention, so the coefficients are added here, not subtracted.
            prediction += coeffs[j] * texture[i - 1 - j];
        }
        texture[i] = prediction + gaussian[i] * std;
        // The coefficients come straight off the air and are never checked for
        // stability. An unstable filter makes the recurrence diverge, and a
        // diverged sample multiplied by a zero envelope byte gives NaN, which the
        // clamp cannot remove. Fall back to a flat texture instead.
        if (!isFinite(texture[i])) {
            return filledNumberArray(length, 0);
        }
    }
    // Discard the priming prefix, returning only the `length` valid samples.
    return texture.slice(order);
}
function reconstructSpectrumNoise(spectrumInfo, magnitudesScaling, textureSeed) {
    var signalLength = spectrumInfo.number_of_magnitude_values;
    var indices = calculateNoiseDownsampleIndices(signalLength, spectrumInfo.noise_downsample_step);
    var baselineDownsampled = spectrumInfo.baseline_downsampled;
    var envelopeDownsampled = spectrumInfo.envelope_downsampled;
    var noiseFloats = [
        spectrumInfo.AR_residual_std,
        spectrumInfo.AR_coefficient1,
        spectrumInfo.AR_coefficient2,
        spectrumInfo.AR_coefficient3,
        spectrumInfo.AR_coefficient4,
        spectrumInfo.noise_magnitudes_scaling,
        magnitudesScaling
    ];
    if (signalLength <= 0 ||
        baselineDownsampled.length !== indices.length ||
        envelopeDownsampled.length !== indices.length ||
        !noiseFloats.every(isUsableNoiseFloat)) {
        return filledNumberArray(Math.max(signalLength, 0), 0);
    }
    var baselineInterp = interpolateSpectrumSeries(indices, baselineDownsampled, signalLength);
    var envelopeInterp = interpolateSpectrumSeries(indices, envelopeDownsampled, signalLength);
    var generatedTexture = generateArTexture(signalLength, [
        spectrumInfo.AR_coefficient1,
        spectrumInfo.AR_coefficient2,
        spectrumInfo.AR_coefficient3,
        spectrumInfo.AR_coefficient4
    ], spectrumInfo.AR_residual_std, textureSeed);
    var scaledThreshold = spectrumInfo.threshold_value * magnitudesScaling;
    // baseline + envelope * texture is the reconstruction the device encoder
    // specifies. See encodeNoiseFloatArray in app/ValidationUtilsVB.h in the vb
    // firmware repository: "reconstruction uses sparse + baseline + envelope *
    // generated_texture". The encoder does not transmit the texture mean; the
    // baseline already carries the DC component.
    //
    // The threshold is an upper bound on the removed noise, not a detection level
    // the noise may exceed. compressAndWriteFinalSpectrumToLargeUplinkBuffer
    // builds the noise model's input as (value < threshold) ? value : 0, so it
    // passes the whole spectrum with the kept peaks replaced by zero. Every value
    // the baseline and the envelope describe is therefore below the threshold, and
    // clamping here reproduces the encoder's own bound.
    //
    // Two consequences worth knowing when reading a decoded spectrum:
    //  - a magnitude above the scaled threshold is always measured, never
    //    reconstructed. The converse does not hold. The clamp is inclusive, and
    //    the encoder truncates when it quantises the threshold, so a kept peak can
    //    land on the threshold too. A bin exactly at the threshold is ambiguous.
    //  - the zeros that stand in for the kept peaks distort both encoder windows
    //    around a peak, and not in the same direction. The moving average drops,
    //    and because the envelope is the RMS of the deviation from that lowered
    //    average, the envelope rises. So the reconstruction next to a peak swings
    //    wider than the noise floor really did; it is not simply biased low.
    return baselineInterp.map(function (baselineValue, index) {
        var reconstructedNoise = baselineValue + envelopeInterp[index] * generatedTexture[index];
        return Math.min(scaledThreshold, Math.max(0, reconstructedNoise));
    });
}
function decodeVbSpectrumMagnitudeInfoV0(context, cursor, recvTime) {
    var spectrumInfo;
    var decodeRleMagnitudeValues = function (rleSpectrumInfo) {
        var rleMagnitudeCount = rleSpectrumInfo.number_of_magnitude_values;
        while (rleSpectrumInfo.magnitude_values.length < rleMagnitudeCount) {
            var runCount = cursor.readBits(8);
            if (runCount <= 0) {
                throw new Error('Invalid spectrum RLE run count: ' + runCount);
            }
            if (runCount === 1) {
                var singleCount = cursor.readBits(5);
                for (var i = 0; i < singleCount; i++) {
                    if (rleSpectrumInfo.magnitude_values.length >= rleMagnitudeCount) {
                        throw new Error('Spectrum magnitude data is longer than expected');
                    }
                    rleSpectrumInfo.magnitude_values.push(cursor.readBits(10));
                }
                continue;
            }
            var isNonZeroRun = cursor.readBits(1) === 1;
            var value = isNonZeroRun ? cursor.readBits(10) : 0;
            for (var i = 0; i < runCount; i++) {
                if (rleSpectrumInfo.magnitude_values.length >= rleMagnitudeCount) {
                    throw new Error('Spectrum magnitude data is longer than expected');
                }
                rleSpectrumInfo.magnitude_values.push(value);
            }
        }
    };
    if (context.compressed) {
        var thresholdValue = cursor.readBits(10);
        var numberOfMagnitudeValues = cursor.readBits(14);
        var rleSpectrumInfo = {
            threshold_value: thresholdValue,
            number_of_magnitude_values: numberOfMagnitudeValues,
            noise_downsample_step: cursor.readBits(8),
            noise_magnitudes_scaling: decodeFloat32(context, cursor, recvTime),
            AR_residual_std: decodeFloat32(context, cursor, recvTime),
            AR_coefficient1: decodeFloat32(context, cursor, recvTime),
            AR_coefficient2: decodeFloat32(context, cursor, recvTime),
            AR_coefficient3: decodeFloat32(context, cursor, recvTime),
            AR_coefficient4: decodeFloat32(context, cursor, recvTime),
            baseline_downsampled: [],
            envelope_downsampled: [],
            magnitude_values: []
        };
        decodeRleMagnitudeValues(rleSpectrumInfo);
        // Align to the next byte boundary if there are any unread bits in the current byte
        // This is important to ensure that the subsequent reads for baseline and envelope downsampled values are byte-aligned
        // Purpose: All samples of baseline and envelope downsampled values are stored as 8-bit values.
        // Starting from the beginning of the byte will simplify the process.
        if (cursor.unreadBitsInByte > 0) {
            cursor.readBits(cursor.unreadBitsInByte);
        }
        var noisePointCount = calculateNoiseDownsampleIndices(numberOfMagnitudeValues, rleSpectrumInfo.noise_downsample_step).length;
        var noiseMagnitudesScaling = rleSpectrumInfo.noise_magnitudes_scaling;
        // A null scaling factor would turn every sample into 0. Read the bytes
        // regardless -- the cursor must stay aligned -- but leave the arrays empty
        // so the reconstruction falls back to a flat noise floor.
        var scalingIsUsable = isUsableNoiseFloat(noiseMagnitudesScaling);
        var baselineDownsampled = [];
        var envelopeDownsampled = [];
        for (var i = 0; i < noisePointCount; i++) {
            var sample = cursor.readBits(8);
            if (scalingIsUsable) {
                baselineDownsampled.push(sample * noiseMagnitudesScaling);
            }
        }
        for (var i = 0; i < noisePointCount; i++) {
            var sample = cursor.readBits(8);
            if (scalingIsUsable) {
                envelopeDownsampled.push(sample * noiseMagnitudesScaling);
            }
        }
        rleSpectrumInfo.baseline_downsampled = baselineDownsampled;
        rleSpectrumInfo.envelope_downsampled = envelopeDownsampled;
        spectrumInfo = rleSpectrumInfo;
    }
    else {
        var uncompressedSpectrumInfo = {
            magnitude_values: []
        };
        while (cursor.remainingBits() >= 10) {
            uncompressedSpectrumInfo.magnitude_values.push(cursor.readBits(10));
        }
        spectrumInfo = uncompressedSpectrumInfo;
    }
    // At this point, there should be no remaining bits in the cursor except for padding which has to be less than a byte.
    if (cursor.remainingBits() > 7) {
        throw new Error("Unexpected remaining bits in the cursor after decoding spectrum magnitude info: ".concat(cursor.remainingBits()));
    }
    else if (cursor.remainingBits() > 0) {
        cursor.readBits(cursor.remainingBits());
    }
    context.spectrum_info = spectrumInfo;
    context.magnitude_values = spectrumInfo.magnitude_values;
    return spectrumInfo;
}
function decodeVbSpectrumMagnitudesV0(context, cursor, recvTime) {
    var _a, _b;
    var scaling = context.magnitudes_scaling;
    var magnitudeValues = (_a = context.magnitude_values) !== null && _a !== void 0 ? _a : (_b = context.spectrum_info) === null || _b === void 0 ? void 0 : _b.magnitude_values;
    if (!Array.isArray(magnitudeValues)) {
        throw new Error('Missing spectrum magnitude values');
    }
    var scaledMagnitudes = magnitudeValues.map(function (value) {
        return scaling * value;
    });
    if (context.compressed &&
        context.spectrum_info &&
        'threshold_value' in context.spectrum_info) {
        var spectrumInfo = context.spectrum_info;
        var reconstructedNoise_1 = reconstructSpectrumNoise(spectrumInfo, scaling, noiseTextureSeed(recvTime));
        // Add the reconstructed noise to the scaled magnitudes, but only for the zero values
        // This way we do not introduce noise where there was a valid magnitude value
        return scaledMagnitudes.map(function (value, index) {
            return value === 0 ? reconstructedNoise_1[index] : value;
        });
    }
    return scaledMagnitudes;
}
// The message declares ten harmonics, but carries the first harmonic plus one per byte of
// nth_harmonic_amplitudes. Past that count there is no harmonic, so the field has no value.
function decodeVbHarmonicFrequencyV0(context, cursor, // eslint-disable-line no-unused-vars
recvTime // eslint-disable-line no-unused-vars
) {
    if (!('frequency_index' in context)) {
        var frequencies = [];
        for (var i = 1; i < context.nth_harmonic_amplitudes.length + 2; i++) {
            frequencies.push(context.frequency_first_harmonic * i);
        }
        context.frequencies = frequencies; // Store frequencies in context for later use
        context.frequency_index = 0; // Initialize frequency index
    }
    else {
        context.frequency_index++;
    }
    return context.frequencies[context.frequency_index];
}
function decodeVbHarmonicAmplitudeV0(context, cursor, // eslint-disable-line no-unused-vars
recvTime // eslint-disable-line no-unused-vars
) {
    if (!('amplitude_index' in context)) {
        var amp1_1 = context.amplitude_first_harmonic;
        var amplitudes = __spreadArray([
            amp1_1
        ], context.nth_harmonic_amplitudes.map(function (value) { return (2.5 * amp1_1 * value) / 255; }), true);
        context.amplitudes = amplitudes; // Store amplitudes in context for later use
        context.amplitude_index = 0; // Initialize amplitude index
    }
    else {
        context.amplitude_index++;
    }
    return context.amplitudes[context.amplitude_index];
}
// A derived type writes no bits: its value follows from the fields that do. The list is the one
// place that says so, and the encoder map below is built from it, so a name cannot appear in one
// and not the other.
var DERIVED_TYPES = [
    'vb_spectrum_magnitude_info_v0',
    'vb_spectrum_magnitudes_v0',
    'vb_spectrum_frequencies_v0',
    'vb_harmonic_frequency_v0',
    'vb_harmonic_amplitude_v0'
];
// eslint-disable-next-line no-unused-vars, no-empty-function
function encodeStub(cursor, value) { }
var TypeCodec_TypeCodec = /** @class */ (function () {
    function TypeCodec() {
        this._decoders = {
            bool: decodeBool,
            pfloat15: decodePFloat15,
            float16: decodeFloat16,
            float32: decodeFloat32,
            short_timestamp: decodeShortTimestamp,
            timestamp: decodeTimestamp,
            timing_v0: decodeTimingV0,
            timing_v1: decodeTimingV1,
            vb_spectrum_magnitude_info_v0: decodeVbSpectrumMagnitudeInfoV0,
            vb_spectrum_magnitudes_v0: decodeVbSpectrumMagnitudesV0,
            vb_spectrum_frequencies_v0: decodeVbSpectrumFrequenciesV0,
            vb_harmonic_frequency_v0: decodeVbHarmonicFrequencyV0,
            vb_harmonic_amplitude_v0: decodeVbHarmonicAmplitudeV0
        };
        this._encoders = {
            bool: encodeBool,
            pfloat15: encodePFloat15,
            float16: encodeFloat16,
            float32: encodeFloat32,
            timestamp: encodeTimestamp,
            short_timestamp: encodeShortTimestamp,
            cron: encodeCron,
            timing_v0: encodeTimingV0,
            timing_v1: encodeTimingV1
        };
        for (var _i = 0, DERIVED_TYPES_1 = DERIVED_TYPES; _i < DERIVED_TYPES_1.length; _i++) {
            var type = DERIVED_TYPES_1[_i];
            this._encoders[type] = encodeStub;
        }
    }
    TypeCodec.getInstance = function () {
        if (!TypeCodec.instance) {
            TypeCodec.instance = new TypeCodec();
        }
        return TypeCodec.instance;
    };
    /**
     * Whether the type writes no bits. Such a type is derived, so an encode input carries no value
     * for it and the encoder must not ask for one. Reads the element type of an array, the way
     * Encoder.encode() does.
     */
    TypeCodec.prototype.encodesNothing = function (type) {
        var arrayPattern = /^(.+)\[(\d+)?\]$/;
        var arrayMatch = type.match(arrayPattern);
        var elementType = arrayMatch ? arrayMatch[1] : type;
        return DERIVED_TYPES.indexOf(elementType) !== -1;
    };
    TypeCodec.prototype.decodeSingle = function (cursor, recvTime, context, type, decodeAsHex) {
        // Check if it's an integer
        var intPattern = /^(u)?int(\d+)$/;
        var intMatch = type.match(intPattern);
        if (intMatch) {
            var isUnsigned = intMatch[1] === 'u';
            var numberOfBits = parseInt(intMatch[2]);
            var value = cursor.readBits(numberOfBits);
            if (!isUnsigned) {
                value = unsignedToSigned(value, numberOfBits);
            }
            if (decodeAsHex) {
                return numberToHex(value, Math.ceil(numberOfBits / 8));
            }
            else {
                return value;
            }
        }
        else if (this._decoders[type] !== undefined) {
            return this._decoders[type](context, cursor, recvTime);
        }
        else {
            throw new Error("Unknown type: ".concat(type));
        }
    };
    TypeCodec.prototype.decode = function (cursor, recvTime, context, type, decodeAsHex) {
        var arrayPattern = /^(.+)\[(\d+)?\]$/;
        var arrayMatch = type.match(arrayPattern);
        var isArray = !!arrayMatch;
        var value;
        if (isArray) {
            var elements = [];
            value = elements;
            var arrayType = arrayMatch[1];
            var arrayLen = parseInt(arrayMatch[2]);
            if (isNaN(arrayLen)) {
                while (!cursor.isFinished()) {
                    var element = void 0;
                    try {
                        element = this.decodeSingle(cursor, recvTime, context, arrayType, decodeAsHex);
                    }
                    catch (e) {
                        if (e instanceof Error) {
                            break; // Not enough bits to decode more elements
                        }
                        else {
                            throw e;
                        }
                    }
                    if (element === undefined) {
                        break; // The element type says the payload carries no more values
                    }
                    elements.push(element);
                }
                // Prevent "Payload has not been decoded completely" warning
                cursor.readBits(cursor.remainingBits());
            }
            else {
                for (var i = 0; i < arrayLen; i++) {
                    var element = this.decodeSingle(cursor, recvTime, context, arrayType, decodeAsHex);
                    if (element === undefined) {
                        throw new Error("Cannot decode array of \"".concat(arrayType, "\": element ").concat(i, " has no value"));
                    }
                    elements.push(element);
                }
            }
        }
        else {
            value = this.decodeSingle(cursor, recvTime, context, type, decodeAsHex);
        }
        return value;
    };
    TypeCodec.prototype.encode = function (cursor, type, value) {
        // Check if it's an integer
        var intPattern = /^(u)?int(\d+)$/;
        var intMatch = type.match(intPattern);
        if (intMatch) {
            if (typeof value === 'string') {
                value = parseInt(value);
            }
            if (typeof value !== 'number') {
                throw new Error("Integer value must a number");
            }
            var isUnsigned = intMatch[1] === 'u';
            var numberOfBits = parseInt(intMatch[2]);
            // Determine limits
            var valueMin = 0;
            var valueMax = 0;
            if (isUnsigned) {
                valueMin = 0;
                valueMax = Math.pow(2, numberOfBits) - 1;
            }
            else {
                valueMax = Math.pow(2, numberOfBits - 1) - 1;
                valueMin = -Math.pow(2, numberOfBits - 1);
            }
            if (value < valueMin || value > valueMax) {
                throw new Error("".concat(value, " is not within ").concat(valueMin, " and ").concat(valueMax));
            }
            if (!isUnsigned && value < 0) {
                // convert the negative value to its unsiged two's complement representation
                value = Math.pow(2, numberOfBits) - value * -1;
            }
            cursor.writeBits(value, numberOfBits);
        }
        else if (this._encoders[type] !== undefined) {
            this._encoders[type](cursor, value);
        }
        else {
            throw new Error("Unknown type: ".concat(type));
        }
    };
    TypeCodec.instance = null;
    return TypeCodec;
}());


;// CONCATENATED MODULE: ./src/lib/common/units.ts
/**
 * Unit handling that is shared between decode time (the generated codecs, see
 * applyUSConversions in genericDecoder.ts) and generation time (the unit
 * validation in CodecBuilder).
 *
 * Keep this module free of Node.js APIs: it is bundled into the codecs.
 */
/** Unit value of a field whose unit follows from the decoded field name. */
var DYNAMIC_UNIT = 'dynamic';
/**
 * Conversion from the SI unit of a field to its US customary unit, as
 * `value * scale + offset`. A unit that is not in this table fails at decode
 * time, so generation rejects it.
 */
var UNIT_CONVERSIONS = {
    celsius: { scale: 1.8, offset: 32 },
    // A difference between two temperatures, for example a threshold or a delta
    // channel. It scales like a temperature but takes no offset: the offsets of
    // the two temperatures cancel out.
    celsius_difference: { scale: 1.8, offset: 0 },
    dimensionless: { scale: 1, offset: 0 },
    millimeters_per_second: { scale: 0.0393701, offset: 0 } // inches per second
};
/** Conversion of a unit, or undefined when the unit is unknown. */
function unitConversion(unit) {
    if (!Object.prototype.hasOwnProperty.call(UNIT_CONVERSIONS, unit)) {
        return undefined;
    }
    return UNIT_CONVERSIONS[unit];
}
/**
 * A `unit: dynamic` declaration covers several sensor values, because one field
 * carries the value that the selection enum points to. For example the `x`
 * field of triaxial_measurement is a velocity, an acceleration or a ratio,
 * depending on `sensor_value_selection`. The unit therefore comes from the
 * generated field name, which contains the selection.
 *
 * Rules are applied in order and the last match wins. Ratios come last on
 * purpose: the kurtosis of an acceleration is still a ratio.
 *
 * Every rule here resolves an absolute temperature. A field that carries a
 * temperature difference declares celsius_difference in its description, which
 * needs no rule.
 */
var DYNAMIC_UNIT_RULES = [
    { keywords: ['acceleration', 'envelope'], unit: 'dimensionless' },
    { keywords: ['velocity'], unit: 'millimeters_per_second' },
    { keywords: ['temperature'], unit: 'celsius' },
    { keywords: ['crest_factor', 'kurtosis'], unit: 'dimensionless' } // ratios
];
/**
 * Resolves the unit of a `unit: dynamic` field from its decoded field name.
 * Returns undefined when the name carries no known quantity.
 *
 * Generation resolves every value of every selection enum, so an unresolved
 * name in a generated codec can only come from the default of a selection enum
 * (`unknown`): the device sent a selection that this codec does not define.
 * See applyUSConversions for what decoding does with it.
 */
function resolveDynamicUnit(fieldName) {
    var resolved = undefined;
    for (var _i = 0, DYNAMIC_UNIT_RULES_1 = DYNAMIC_UNIT_RULES; _i < DYNAMIC_UNIT_RULES_1.length; _i++) {
        var rule = DYNAMIC_UNIT_RULES_1[_i];
        for (var _a = 0, _b = rule.keywords; _a < _b.length; _a++) {
            var keyword = _b[_a];
            if (fieldName.indexOf(keyword) !== -1) {
                resolved = rule.unit;
            }
        }
    }
    return resolved;
}
/**
 * Every unit that a rule resolves to, so that generation can check that the
 * rules stay in step with UNIT_CONVERSIONS.
 */
function dynamicUnitRuleUnits() {
    return DYNAMIC_UNIT_RULES.map(function (rule) { return rule.unit; });
}

;// CONCATENATED MODULE: ./src/lib/decoding/genericDecoder.ts



function applyUSConversions(
data, units) {
    var _loop_1 = function (key) {
        // Error if field is missing from data
        if (!Object.prototype.hasOwnProperty.call(data, key)) {
            throw new Error("Field '".concat(key, "' has unit but is missing from decoded data"));
        }
        var value = data[key];
        // Skip null values (indicate hardware errors in protocol) - do not apply scaling
        if (value === null)
            return "continue";
        // Check if value is a number or array of numbers
        var isNumber = typeof value === 'number';
        var isNumberArray = Array.isArray(value) && value.every(function (v) { return typeof v === 'number'; });
        // Error if field exists but is not numeric or array of numbers
        if (!isNumber && !isNumberArray) {
            throw new Error("Field '".concat(key, "' has unit but value is not numeric or array of numbers (got ").concat(typeof value, ")"));
        }
        var unit = units[key];
        // A dynamic unit follows from the field name. Generation resolves every
        // value of every selection enum, so a name that does not resolve here can
        // only carry the default of its selection enum: the device sent a
        // selection that this codec does not define. Its quantity is unknown, so
        // the value passes through unconverted rather than gaining a conversion
        // that claims a quantity we do not know. The field name says `unknown`,
        // which tells the consumer that the value cannot be interpreted.
        if (unit === DYNAMIC_UNIT) {
            var resolved = resolveDynamicUnit(key);
            if (resolved === undefined) {
                return "continue";
            }
            unit = resolved;
        }
        // Apply unit conversions
        var conversion = unitConversion(unit);
        if (conversion === undefined) {
            throw new Error("Unsupported unit '".concat(unit, "' for '").concat(key, "'"));
        }
        var scale = conversion.scale;
        var offset = conversion.offset;
        // Units that don't need conversion
        if (scale === 1 && offset === 0) {
            return "continue";
        }
        // Apply conversion to single value or array of values
        if (isNumber) {
            data[key] = value * scale + offset;
        }
        else {
            data[key] = value.map(function (v) { return v * scale + offset; });
        }
    };
    // Apply unit conversions to all numeric fields that have unit metadata
    for (var key in units) {
        _loop_1(key);
    }
}
function trimExcessSlots(data) {
    // Find the number_of_slots value using regex
    var numberOfSlots = 0;
    for (var key in data) {
        var slotsMatch = key.match(/.*_number_of_slots$/);
        if (slotsMatch) {
            numberOfSlots = data[key];
            break;
        }
    }
    // Remove _available keys where slot number > numberOfSlots - 1
    for (var key in data) {
        var slotMatch = key.match(/.*_slot_(\d+)_available$/);
        if (slotMatch) {
            var slotNumber = parseInt(slotMatch[1], 10);
            if (slotNumber > numberOfSlots - 1) {
                delete data[key];
            }
        }
    }
}
function processBistFields(data) {
    var bistFields = Object.keys(data).filter(function (key) {
        return key.indexOf('bist_') === 0;
    });
    data.bist_passed = bistFields.every(function (field) {
        return data[field] === true;
    });
}
function decodeFwManagement(input, result) {
    var cursor = new ReadCursor(input.bytes);
    var cid = cursor.readBits(8);
    switch (cid) {
        case 1: {
            var fwVersion = cursor.readBytesLittleEndian(4);
            var hwVersion = cursor.readBytesLittleEndian(4);
            result.data = {
                message_name: 'dev_version_ans',
                FW_version: numberToHex(fwVersion, 4),
                HW_version: numberToHex(hwVersion, 4)
            };
            break;
        }
        default:
            throw new Error("Cannot decode FW Management CID: ".concat(cid));
    }
}
function genericDecodeUplink(input, decodeApplicationUplink, enableUSConversions, postDecode) {
    var result = {};
    try {
        // Make sure that recvTime is of Date type
        if (typeof input.recvTime === 'string') {
            input.recvTime = new Date(input.recvTime);
        }
        if (input.fPort == 0) {
            // Uplinks on FPort 0 should not be passed to the codec, but they are on ChirpStack v3 and v4.
            // To avoid errors in the Events tab, the input is passed through
            result.data = input;
        }
        else if (input.fPort == 203) {
            decodeFwManagement(input, result);
        }
        else {
            var decoded = decodeApplicationUplink(input);
            result.data = decoded.data;
            // Post process
            if (Object.prototype.hasOwnProperty.call(result.data, 'message_name') &&
                result.data.message_name == 'schedule_update_answer') {
                trimExcessSlots(result.data);
            }
            // Post process BIST fields for transmitter_status messages
            if (Object.prototype.hasOwnProperty.call(result.data, 'message_name') &&
                result.data.message_name === 'transmitter_status') {
                processBistFields(result.data);
            }
            // Apply US unit conversions if enabled and units are available
            if (enableUSConversions && decoded.units) {
                applyUSConversions(result.data, decoded.units);
            }
            // Apply post-decode remapping if provided
            if (postDecode) {
                result.data = postDecode(result.data, decoded.context);
            }
        }
    }
    catch (e) {
        if (e instanceof Error) {
            result.errors = [e.message];
        }
        else {
            throw e;
        }
    }
    return result;
}
function genericDecodeDownlink(input, decodeApplicationDownlink) {
    var result = {};
    try {
        // Make sure that recvTime is of Date type
        if (typeof input.recvTime === 'string') {
            input.recvTime = new Date(input.recvTime);
        }
        result.data = decodeApplicationDownlink(input).data;
    }
    catch (e) {
        if (e instanceof Error) {
            result.errors = [e.message];
        }
        else {
            throw e;
        }
    }
    return result;
}

;// CONCATENATED MODULE: ./src/lib/encoding/genericEncoder.ts

function getObjectPropertyValue(obj, path) {
    var value = undefined;
    for (var _i = 0, _a = path.split('.'); _i < _a.length; _i++) {
        var key = _a[_i];
        value = obj[key];
        if (value === undefined) {
            break;
        }
        obj = value;
    }
    return value;
}
function encodeFields(cursor, fields, data) {
    var typeCodec = TypeCodec_TypeCodec.getInstance();
    for (var _i = 0, fields_1 = fields; _i < fields_1.length; _i++) {
        var field = fields_1[_i];
        var value = getObjectPropertyValue(data, field.id);
        if (value == undefined && field.context) {
            value = 0;
        }
        if (value === undefined) {
            throw new Error("Cannot encode, field is missing: ".concat(field.id));
        }
        // Check if it's an array
        var arrayPattern = /^(.+)\[(\d+)?\]$/;
        var arrayMatch = field.type.match(arrayPattern);
        var isArray = !!arrayMatch;
        if (isArray) {
            var arrayType = arrayMatch[1];
            var arrayLen = parseInt(arrayMatch[2]);
            if (!Array.isArray(value)) {
                throw new Error("Cannot encode field \"".concat(field.id, "\": needs to be an array"));
            }
            if (!isNaN(arrayLen) && value.length != arrayLen) {
                throw new Error("Cannot encode field \"".concat(field.id, "\": Length is not as expected expected: ").concat(arrayLen, " got: ").concat(value.length));
            }
            try {
                for (var _a = 0, value_1 = value; _a < value_1.length; _a++) {
                    var arrayValue = value_1[_a];
                    typeCodec.encode(cursor, arrayType, arrayValue);
                }
            }
            catch (e) {
                if (e instanceof Error) {
                    throw new Error("Cannot encode field \"".concat(field.id, "\": ").concat(e.message));
                }
                else {
                    throw e;
                }
            }
        }
        else {
            try {
                typeCodec.encode(cursor, field.type, value);
            }
            catch (e) {
                if (e instanceof Error) {
                    throw new Error("Cannot encode field \"".concat(field.id, "\": ").concat(e.message));
                }
                else {
                    throw e;
                }
            }
        }
    }
}
function genericEncodeDownlink(input, encodeApplicationDownlink) {
    var result = {};
    try {
        if (Object.prototype.hasOwnProperty.call(input.data, 'message_name') &&
            input.data.message_name === 'dev_version_req') {
            result.fPort = 203;
            result.bytes = [1];
        }
        else {
            result = encodeApplicationDownlink(input);
        }
    }
    catch (e) {
        if (e instanceof Error) {
            result.errors = [e.message];
            return result;
        }
        else {
            throw e;
        }
    }
    return result;
}

;// CONCATENATED MODULE: ./src/lib/decoding/common.ts
/**
 * The device types. Note the index corresponds with their numerical counterpart -1
 */
var DEVICE_TYPE_NAMES = (/* unused pure expression or super */ null && ([
    'ts',
    'vs-qt',
    'vs-mt',
    'tt',
    'ld',
    'vb',
    'cs',
    'rt'
]));
/**
 * The possible error codes for measurements. Note that the index corresponds with their numerical counterpart - 1
 */
var MEASUREMENT_VALUE_ERROR_STRINGS = (/* unused pure expression or super */ null && ([
    'Hardware Error',
    'Upper Bound Error',
    'Lower Bound Error',
    'Factory Calibration Error',
    'Conversion Factor Error'
]));
var MESSAGE_INTERVAL_LOOKUP = (/* unused pure expression or super */ null && ([
    '2 minutes',
    '15 minutes',
    '1 hour',
    '4 hours',
    '12 hours',
    '1 day',
    '2 days',
    '5 days'
]));
/**
 * Get protocol version from the first byte
 *
 * Note that Deserializer will be reset afterwards (as the first byte might contain more data)
 *
 * @param des The Deserializer
 * @returns the protocol version
 */
function peekVersion(des) {
    des.reset();
    var data = des.pullUint8();
    des.reset();
    var protocol_version = data >> 4;
    return protocol_version;
}
/**
 * Converts an RSSI index to the corresponding string
 *
 * TODO: Could this be replace by an enum with lookup?
 *
 * @param rssiEnumID index of the RSSI
 * @returns the string representing the RSSI value range, or 'unknown' if not found
 */
function lookupRssi(rssiEnumID) {
    switch (rssiEnumID) {
        case 0:
            return '0..-79';
        case 1:
            return '-80..-99';
        case 2:
            return '-100..-129';
        case 3:
            return '<-129';
        default:
            return 'unknown';
    }
}
/**
 * Converts a numerical device type to the corresponding string
 *
 * TODO: Could this be replace by an enum with lookup?
 *
 * @param deviceTypeID index of the device type
 * @returns the corresponding string, or 'unknown' if not found
 */
function lookupDeviceType(deviceTypeID) {
    if (deviceTypeID >= 0 && deviceTypeID <= DEVICE_TYPE_NAMES.length) {
        return DEVICE_TYPE_NAMES[deviceTypeID - 1];
    }
    else {
        return 'unknown';
    }
}
/**
 * Converts a numerical major reboot reason ID to the corresponding string
 *
 * TODO: Could it be replace by an enum with lookup?
 *
 * @param rebootReasonID the numeric value of the reboot reason
 * @returns the corresponding string, or 'unknown' if not found
 */
function lookupRebootReasonMajor(rebootReasonID) {
    var majorRebootReason = rebootReasonID & 0x0f;
    switch (majorRebootReason) {
        case 0:
            return 'none';
        case 1:
            return 'config update';
        case 2:
            return 'firmware update';
        case 3:
            return 'button reset';
        case 4:
            return 'power';
        case 5:
            return 'communication failure';
        case 6:
            return 'system failure';
        default:
            return 'unknown';
    }
}
/**
 * Converts a numerical minor reboot reason ID to the corresponding string
 *
 * TODO: Combine it with {@link lookupRebootReasonMajor}
 * TODO: Could it be replace by an enum with lookup?
 *
 * @param rebootReasonID the numeric value of the reboot reason
 * @returns the corresponding string, or '' if not found
 */
function lookupRebootReasonMinor(rebootReason) {
    var majorRebootReason = rebootReason & 0x0f;
    var minorRebootReason = (rebootReason >> 4) & 0x0f;
    switch (majorRebootReason) {
        case 0:
            return ''; // No minor reboot reason
        case 1:
            return ''; // No minor reboot reason
        case 2:
            switch (minorRebootReason) {
                case 0:
                    return 'success';
                case 1:
                    return 'rejected';
                case 2:
                    return 'error';
                case 3:
                    return 'in progress';
                default:
                    return 'unknown';
            }
        case 3:
            return ''; // No minor reboot reason
        case 4:
            switch (minorRebootReason) {
                case 0:
                    return 'black out';
                case 1:
                    return 'brown out';
                case 2:
                    return 'power safe state';
                default:
                    return 'unknown';
            }
        case 5:
            return ''; // No minor reboot reason
        case 6:
            return ''; // No minor reboot reason
        default:
            return 'unknown';
    }
}
/**
 * Converts the error index to the corresponding string
 * @param errorIndex the binary error
 * @returns the corresponding string
 */
function lookupMeasurementValueError(errorIndex) {
    if (errorIndex > 0 && errorIndex <= MEASUREMENT_VALUE_ERROR_STRINGS.length) {
        return MEASUREMENT_VALUE_ERROR_STRINGS[errorIndex - 1];
    }
    else {
        return 'Unknown';
    }
}
/**
 * Converts the selection index to the corresponding string
 * @param selection the binary selection
 * @returns the corresponding string
 */
function lookupSensorEventSelection(selection) {
    switch (selection) {
        case 0:
            return 'extended';
        case 1:
            return 'min_only';
        case 2:
            return 'max_only';
        case 3:
            return 'avg_only';
        default:
            return 'unknown';
    }
}
/**
 * Converts the event trigger index to the corresponding string
 * @param trigger The binary event trigger
 * @returns the corresponding string
 */
function lookupSensorEventTrigger(trigger) {
    switch (trigger) {
        case 0:
            return 'condition change';
        case 1:
            return 'periodic';
        case 2:
            return 'button press';
        case 3:
            return 'frequent';
        default:
            return 'unknown';
    }
}
/**
 * Convert raw voltage level to Volts
 *
 * @param raw Raw value is between 0 - 255. 0 represent 2 V, while 255 represent 4 V
 * @returns The represented voltage level in Volts
 */
function convertBatteryVoltage(raw) {
    var OFFSET = 2; // Lowest voltage is 2 V
    var SCALE = 2 / 255;
    var voltage = raw * SCALE + OFFSET;
    return voltage;
}
/**
 * Reads the single measurement value and interprets depending on the selection
 * @param des The Deserializer
 * @param selection The selection, which is one of {@link lookupSensorEventSelection}
 * @returns An object with 'status' and if it is 'ok', one of the 'min', 'max' or 'avg' fields.
 */
function decodeSensorSingleValue(des, selection
) {
    // TODO: use an interface for the return
    var status = 'OK';
    var _a = des.pullFloat32(), value = _a[0], error = _a[1];
    if (typeof error == 'number') {
        status = lookupMeasurementValueError(error);
    }
    // For reference this code does not work for `js2py`: TypeError: 'undefined' is not a function (tried calling property 'assign' of 'Function')
    // `Object.assign(measurementValue, { min: value });`
    // It is not clear what is the cause of it, but the workaround is not to use `Object.assign` in this function.
    if (selection == 'min_only') {
        return { status: status, min: value };
    }
    else if (selection == 'max_only') {
        return { status: status, max: value };
    }
    else if (selection == 'avg_only') {
        return { status: status, avg: value };
    }
    else {
        throw new Error('Only min_only, max_only, or, avg_only is accepted!');
    }
}
/**
 * Reads the triple measurement value (min/max/avg), this is only valid when {@link lookupSensorSelection} is 'extended'
 * @param des The Deserializer
 * @returns An object with 'status' and if it is 'ok', the 'min', 'max' and 'avg' fields.
 */
function decodeSensorValue(des) {
    var _a = des.pullFloat32(), value0 = _a[0], error0 = _a[1];
    var _b = des.pullFloat32(), value1 = _b[0], error1 = _b[1];
    var _c = des.pullFloat32(), value2 = _c[0], error2 = _c[1];
    var status = 'OK';
    if (typeof error0 === 'number') {
        if (error0 != error1 || error0 != error2) {
            throw new Error('Inconsistent error code!');
        }
        status = lookupMeasurementValueError(error0);
    }
    return { status: status, min: value0, max: value1, avg: value2 };
}
/**
 * Convert number to 2 digit HEX string, prefixed with zeros if needed
 * @param d The 8 bit number to be converted to HEX
 * @returns HEX string (without 0x prefix)
 */
function hexFromUint8(d) {
    return ('0' + Number(d).toString(16).toUpperCase()).slice(-2);
}
/**
 * Convert number to 4 digit HEX string, prefixed with zeros if needed
 * @param d The 16 bit number to be converted to HEX
 * @returns HEX string (without 0x prefix)
 */
function hexFromUint16(d) {
    return ('000' + Number(d).toString(16).toUpperCase()).slice(-4);
}
/**
 * Convert number to 8 digit HEX string, prefixed with zeros if needed
 * @param d The 32 bit number to be converted to HEX
 * @returns HEX string (without 0x prefix)
 */
function hexFromUint32(d) {
    return ('0000000' + Number(d).toString(16).toUpperCase()).slice(-8);
}
/**
 * Decode a hex string into a byte array
 *
 * This is a copy from old code as is. TODO: Use typescript to do the conversion
 * @param hexString The hex string to decode
 * @returns byte array
 */
function byteArrayFromHexString(hexString) {
    if (typeof hexString != 'string')
        throw new Error('hex_string must be a string');
    if (!hexString.match(/^[0-9A-F]*$/gi))
        throw new Error('hex_string contain only 0-9, A-F characters');
    if ((hexString.length & 0x01) > 0)
        throw new Error('hex_string length must be a multiple of two');
    var byteString = [];
    for (var i = 0; i < hexString.length; i += 2) {
        var hex = hexString.slice(i, i + 2);
        byteString.push(parseInt(hex, 16));
    }
    return byteString;
}
/**
 * Converts a message interval index to the corresponding string
 * @param intervalIdx message interval index
 * @returns the corresponding string
 */
function lookupMessageInterval(intervalIdx) {
    if (intervalIdx >= 0 && intervalIdx < MESSAGE_INTERVAL_LOOKUP.length) {
        return MESSAGE_INTERVAL_LOOKUP[intervalIdx];
    }
    else {
        return 'Unknown';
    }
}

;// CONCATENATED MODULE: ./src/lib/decoding/Decoder.ts

function unflattenObject(flatObject) {
    var result = {};
    // NOTE: don't use `Object.entries()` as it is not supported by `js2py`
    for (var key in flatObject) {
        var value = flatObject[key];
        var keys = key.split('.');
        var currentLevel = result;
        for (var i = 0; i < keys.length; i++) {
            var currentKey = keys[i];
            if (i === keys.length - 1) {
                currentLevel[currentKey] = value;
            }
            else {
                currentLevel[currentKey] = currentLevel[currentKey] || {};
                currentLevel = currentLevel[currentKey];
            }
        }
    }
    return result;
}
var Decoder = /** @class */ (function () {
    function Decoder(typeCodec, input) {
        this._typeCodec = typeCodec;
        this._cursor = new ReadCursor(input.bytes);
        this._input = input;
        this._context = {};
        this._data = {};
        this._units = {};
    }
    Decoder.prototype.setNameAndVersion = function (name, version) {
        this._data["message_name"] = name;
        this._data["message_version"] = version;
        this._context["name"] = name;
    };
    Decoder.prototype.setField = function (fieldId, value, path, unit) {
        if (path === void 0) { path = ''; }
        var finalFieldName;
        if (path === '') {
            finalFieldName = fieldId;
            this._data[fieldId] = value;
        }
        else {
            var resolvedTokens = [];
            var pathTokens = path.split('.');
            if (pathTokens.indexOf('field_id') === -1) {
                // If field id is not mentioned, it implies that it is at end
                pathTokens.push('field_id');
            }
            for (var _i = 0, pathTokens_1 = pathTokens; _i < pathTokens_1.length; _i++) {
                var token = pathTokens_1[_i];
                if (token === 'field_id') {
                    resolvedTokens.push(fieldId);
                }
                else {
                    resolvedTokens.push(this._context[token]);
                }
            }
            finalFieldName = resolvedTokens.join('_');
            this._data[finalFieldName] = value;
        }
        // Track unit for this field if provided
        if (unit) {
            this._units[finalFieldName] = unit;
        }
    };
    Decoder.prototype.readBits = function (count) {
        return this._cursor.readBits(count);
    };
    Decoder.prototype.isFinished = function () {
        return this._cursor.isFinished();
    };
    Decoder.prototype.remainingBits = function () {
        return this._cursor.remainingBits();
    };
    Decoder.prototype.decode = function (fieldId, type, decodeAsHex, decodeToContext, path, unit) {
        if (path === void 0) { path = ''; }
        var value = this._typeCodec.decode(this._cursor, this._input.recvTime, this._context, type, decodeAsHex);
        // The payload carries no such value, so the field stays out of the result and out of the
        // units, which is what tells a consumer that the field is absent rather than zero.
        if (value === undefined) {
            return undefined;
        }
        if (decodeToContext) {
            this._context[fieldId] = value;
        }
        else {
            this.setField(fieldId, value, path, unit);
        }
        return value;
    };
    Decoder.prototype.pull = function (fieldId, type, path, unit) {
        if (path === void 0) { path = ''; }
        return this.decode(fieldId, type, false, false, path, unit);
    };
    Decoder.prototype.pullHex = function (fieldId, type, path, unit) {
        if (path === void 0) { path = ''; }
        return this.decode(fieldId, type, true, false, path, unit);
    };
    Decoder.prototype.pullContext = function (fieldId, type) {
        return this.decode(fieldId, type, false, true);
    };
    Decoder.prototype.readEnum = function (enumeration) {
        var _a;
        var id = this.readBits(enumeration.size);
        return { name: (_a = enumeration.values[id]) !== null && _a !== void 0 ? _a : enumeration.default, id: id };
    };
    /**
     * Reads an enum and returns the name together with the value from the message. A value the
     * codec does not define returns the default name, `unknown`.
     */
    Decoder.prototype.pullEnumWithId = function (fieldId, enumeration, path, unit) {
        if (path === void 0) { path = ''; }
        var value = this.readEnum(enumeration);
        this.setField(fieldId, value.name, path, unit);
        return value;
    };
    Decoder.prototype.pullEnum = function (fieldId, enumeration, path, unit) {
        if (path === void 0) { path = ''; }
        return this.pullEnumWithId(fieldId, enumeration, path, unit).name;
    };
    Decoder.prototype.pullContextEnum = function (fieldId, enumeration) {
        this._context[fieldId] = this.readEnum(enumeration).name;
    };
    Decoder.prototype.pullDownlinks = function (fieldId, enums, decodeDownlink) {
        var downlinks = [];
        while (!this.isFinished()) {
            var result = {};
            var fPort = this.readBits(8);
            var msgLen = this.readBits(8);
            var msgBytes = [];
            for (var i = 0; i < msgLen; i++) {
                msgBytes.push(this.readBits(8));
            }
            var msgInput = {
                bytes: msgBytes,
                fPort: fPort,
                recvTime: new Date()
            };
            try {
                var decoded = decodeDownlink(msgInput);
                result.data = decoded.data;
            }
            catch (e) {
                if (e instanceof Error) {
                    result.errors = [e.message];
                }
                else {
                    throw e;
                }
            }
            downlinks.push(result);
        }
        this.setField(fieldId, downlinks);
    };
    Decoder.prototype.getResult = function (unflatten) {
        if (unflatten === void 0) { unflatten = false; }
        var data = unflatten ? unflattenObject(this._data) : this._data;
        return {
            data: data,
            units: this._units
        };
    };
    Decoder.prototype.getContext = function () {
        return this._context;
    };
    return Decoder;
}());


;// CONCATENATED MODULE: ./src/lib/encoding/WriteCursor.ts
var WriteCursor = /** @class */ (function () {
    /**
     * WriteCursor constructor, starts with an empty byte array.
     */
    function WriteCursor() {
        this.bytes = [];
        this.writtenBitsInByte = 8;
    }
    /**
     * Writes value within the specified number of bits
     */
    WriteCursor.prototype.writeBits = function (value, count) {
        // NOTE: Math.pow is used because JS shift operations work only on 32bit integers
        if (value < 0 || value >= Math.pow(2, count)) {
            throw new Error("Value ".concat(value, " cannot be represented with ").concat(count, " bits."));
        }
        while (count > 0) {
            if (this.writtenBitsInByte === 8) {
                // Start a new byte if the current one is full
                this.bytes.push(0);
                this.writtenBitsInByte = 0;
            }
            var bitsToWrite = Math.min(8 - this.writtenBitsInByte, count);
            var bitMask = (1 << bitsToWrite) - 1;
            var bits = (value >> (count - bitsToWrite)) & bitMask;
            this.bytes[this.bytes.length - 1] |=
                bits << (8 - (this.writtenBitsInByte + bitsToWrite));
            this.writtenBitsInByte += bitsToWrite;
            count -= bitsToWrite;
        }
    };
    /**
     * Writes an array of bytes to the cursor.
     */
    WriteCursor.prototype.writeBytes = function (byteArray) {
        if (!Array.isArray(byteArray) || byteArray.length === 0) {
            throw new Error('Invalid input for writing bytes: byteArray');
        }
        for (var _i = 0, byteArray_1 = byteArray; _i < byteArray_1.length; _i++) {
            var byte = byteArray_1[_i];
            this.writeBits(byte, 8);
        }
    };
    return WriteCursor;
}());


;// CONCATENATED MODULE: ./src/lib/encoding/Encoder.ts


var Encoder = /** @class */ (function () {
    function Encoder(input) {
        this._typeCodec = TypeCodec_TypeCodec.getInstance();
        this._cursor = new WriteCursor();
        this._input = input;
        this._context = {};
        this._data = input.data;
    }
    Encoder.prototype.getName = function () {
        var name = this._data['message_name'];
        if (name === undefined) {
            throw new Error("Cannot encode, \"message_name\" is missing");
        }
        return name;
    };
    Encoder.prototype.getVersion = function () {
        var version = this._data['message_version'];
        if (version === undefined) {
            throw new Error("Cannot encode, \"message_version\" is missing");
        }
        return version;
    };
    Encoder.prototype.getValue = function (path) {
        var value = undefined;
        var obj = this._data;
        for (var _i = 0, _a = path.split('.'); _i < _a.length; _i++) {
            var key = _a[_i];
            value = obj[key];
            if (value === undefined) {
                break;
            }
            obj = value;
        }
        if (value === undefined) {
            throw new Error("Cannot encode, field is missing: ".concat(path));
        }
        return value;
    };
    Encoder.prototype.writeBits = function (value, count) {
        this._cursor.writeBits(value, count);
    };
    Encoder.prototype.encode = function (fieldId, value, type) {
        // Check if it's an array
        var arrayPattern = /^(.+)\[(\d+)?\]$/;
        var arrayMatch = type.match(arrayPattern);
        var isArray = !!arrayMatch;
        if (isArray) {
            var arrayType = arrayMatch[1];
            var arrayLen = parseInt(arrayMatch[2]);
            if (!Array.isArray(value)) {
                throw new Error("Cannot encode field \"".concat(fieldId, "\": needs to be an array"));
            }
            if (!isNaN(arrayLen) && value.length != arrayLen) {
                throw new Error("Cannot encode field \"".concat(fieldId, "\": Length is not as expected expected: ").concat(arrayLen, " got: ").concat(value.length));
            }
            try {
                for (var _i = 0, value_1 = value; _i < value_1.length; _i++) {
                    var arrayValue = value_1[_i];
                    this._typeCodec.encode(this._cursor, arrayType, arrayValue);
                }
            }
            catch (e) {
                if (e instanceof Error) {
                    throw new Error("Cannot encode field \"".concat(fieldId, "\": ").concat(e.message));
                }
                else {
                    throw e;
                }
            }
        }
        else {
            try {
                this._typeCodec.encode(this._cursor, type, value);
            }
            catch (e) {
                if (e instanceof Error) {
                    throw new Error("Cannot encode field \"".concat(fieldId, "\": ").concat(e.message));
                }
                else {
                    throw e;
                }
            }
        }
    };
    Encoder.prototype.pushType = function (fieldId, type) {
        // Note: this method cannot be named "push" to enable mangling
        if (this._typeCodec.encodesNothing(type)) {
            // A derived field follows from the fields that do write bits, so the input needs no value
            // for it. A machine fault uplink leaves out the harmonics it does not carry.
            return;
        }
        this.encode(fieldId, this.getValue(fieldId), type);
    };
    Encoder.prototype.pushEnum = function (fieldId, enumeration) {
        var key = this.getValue(fieldId);
        if (typeof key !== 'string') {
            throw new Error("Cannot encode field \"".concat(fieldId, "\": Enumeration key must be a string"));
        }
        for (var value in enumeration.values) {
            if (enumeration.values[value] === key) {
                this.writeBits(parseInt(value), enumeration.size);
                return;
            }
        }
        throw new Error("Cannot encode field: \"".concat(fieldId, "\": Unknown enumeration key: ").concat(key));
    };
    Encoder.prototype.pushContext = function (fieldId, type) {
        try {
            this.encode(fieldId, this.getValue(fieldId), type);
        }
        catch (e) {
            this.encode(fieldId, 0, type);
        }
    };
    Encoder.prototype.result = function () {
        return this._cursor.bytes;
    };
    return Encoder;
}());


;// CONCATENATED MODULE: ./src/generated/vb_v4.ts



var enums = {
    device_configuration_type_v0: {
        id: 'device_configuration_type_v0',
        size: 12,
        default: 'unknown',
        values: {
            '1': 'transmitter',
            '2': 'schedule',
            '3': 'vb_alert',
            '4': 'vb_spectrum_alert',
            '5': 'vb_asset',
            '15': 'sts_calibration'
        }
    },
    configuration_update_status_v0: {
        id: 'configuration_update_status_v0',
        size: 4,
        default: 'unknown',
        values: {
            '0': 'success',
            '1': 'rejected_unsupported_configuration_type',
            '2': 'rejected_unsupported_configuration_version',
            '3': 'rejected_invalid_configuration_values',
            '4': 'rejected_decoding_failed',
            '5': 'rejected_schedule_type_limit',
            '6': 'sensor_communication_failure'
        }
    },
    schedule_type_v0: {
        id: 'schedule_type_v0',
        size: 12,
        default: 'unknown',
        values: {
            '0': 'transmitter_status',
            '1': 'vb_measurement',
            '2': 'vb_machine_fault_indicator',
            '3': 'vb_spectrum',
            '5': 'vb_statistics_x_rms_velocity',
            '6': 'vb_statistics_x_rms_acceleration',
            '7': 'vb_statistics_x_peak_acceleration',
            '8': 'vb_statistics_y_rms_velocity',
            '9': 'vb_statistics_y_rms_acceleration',
            '10': 'vb_statistics_y_peak_acceleration',
            '11': 'vb_statistics_z_rms_velocity',
            '12': 'vb_statistics_z_rms_acceleration',
            '13': 'vb_statistics_z_peak_acceleration',
            '14': 'vb_statistics_temperature',
            '15': 'transmitter_battery',
            '22': 'vb_measurement_envelope',
            '23': 'vb_triaxial_measurement',
            '24': 'vb_statistics',
            '25': 'sts_measurement',
            '26': 'vb_time_waveform'
        }
    },
    reboot_reason_v0: {
        id: 'reboot_reason_v0',
        size: 16,
        default: 'unknown',
        values: {
            '0': 'none',
            '1': 'configuration_update',
            '2': 'firmware_update_success',
            '3': 'firmware_update_rejected',
            '4': 'firmware_update_error',
            '5': 'firmware_update_in_progress',
            '6': 'button_reset',
            '7': 'power_black_out',
            '8': 'power_brown_out',
            '9': 'power_safe_state',
            '10': 'system_failure',
            '11': 'factory_reset',
            '12': 'reboot_request'
        }
    },
    deactivation_reason_v0: {
        id: 'deactivation_reason_v0',
        size: 8,
        default: 'unknown',
        values: {
            '0': 'user_triggered',
            '1': 'activation_sensor_comm_fail',
            '2': 'activation_sensor_protocol_mismatch'
        }
    },
    use_case_v0: {
        id: 'use_case_v0',
        size: 8,
        default: 'unknown',
        values: {
            '0': 'TT',
            '1': 'VB',
            '2': 'SONIC',
            '3': 'STS'
        }
    },
    vb_axis_v0: {
        id: 'vb_axis_v0',
        size: 2,
        default: 'unknown',
        values: {
            '0': 'x',
            '1': 'y',
            '2': 'z'
        }
    },
    vb_sensor_value_selection_v0: {
        id: 'vb_sensor_value_selection_v0',
        size: 4,
        default: 'unknown',
        values: {
            '0': 'rms_velocity',
            '1': 'rms_acceleration',
            '2': 'peak_acceleration',
            '3': 'rms_envelope',
            '4': 'peak_envelope'
        }
    },
    vb_sensor_value_selection_v1: {
        id: 'vb_sensor_value_selection_v1',
        size: 4,
        default: 'unknown',
        values: {
            '0': 'rms_velocity',
            '1': 'rms_acceleration',
            '2': 'peak_acceleration',
            '3': 'rms_envelope',
            '4': 'peak_envelope',
            '5': 'crest_factor',
            '6': 'kurtosis'
        }
    },
    vb_fault_type_v0: {
        id: 'vb_fault_type_v0',
        size: 2,
        default: 'unknown',
        values: {
            '0': 'common_fault',
            '1': 'bearing_fault'
        }
    },
    vb_fault_category_v0: {
        id: 'vb_fault_category_v0',
        size: 6,
        default: 'unknown',
        values: {
            '0': 'none',
            '1': 'one_x',
            '2': 'two_x',
            '3': 'n_x',
            '4': 'bearing'
        }
    },
    vb_statistics_selection_v0: {
        id: 'vb_statistics_selection_v0',
        size: 4,
        default: 'unknown',
        values: {
            '0': 'x_rms_velocity',
            '1': 'x_rms_acceleration',
            '2': 'x_peak_acceleration',
            '3': 'y_rms_velocity',
            '4': 'y_rms_acceleration',
            '5': 'y_peak_acceleration',
            '6': 'z_rms_velocity',
            '7': 'z_rms_acceleration',
            '8': 'z_peak_acceleration',
            '9': 'temperature',
            '10': 'x_rms_envelope',
            '11': 'x_peak_envelope',
            '12': 'y_rms_envelope',
            '13': 'y_peak_envelope',
            '14': 'z_rms_envelope',
            '15': 'z_peak_envelope'
        }
    },
    vb_statistics_selection_v1: {
        id: 'vb_statistics_selection_v1',
        size: 5,
        default: 'unknown',
        values: {
            '0': 'x_rms_velocity',
            '1': 'x_rms_acceleration',
            '2': 'x_peak_acceleration',
            '3': 'y_rms_velocity',
            '4': 'y_rms_acceleration',
            '5': 'y_peak_acceleration',
            '6': 'z_rms_velocity',
            '7': 'z_rms_acceleration',
            '8': 'z_peak_acceleration',
            '9': 'temperature',
            '10': 'x_rms_envelope',
            '11': 'x_peak_envelope',
            '12': 'y_rms_envelope',
            '13': 'y_peak_envelope',
            '14': 'z_rms_envelope',
            '15': 'z_peak_envelope',
            '16': 'x_crest_factor',
            '17': 'y_crest_factor',
            '18': 'z_crest_factor',
            '19': 'x_kurtosis',
            '20': 'y_kurtosis',
            '21': 'z_kurtosis'
        }
    },
    vb_spectrum_type_v0: {
        id: 'vb_spectrum_type_v0',
        size: 2,
        default: 'unknown',
        values: {
            '0': 'acceleration',
            '1': 'velocity',
            '2': 'envelope'
        }
    },
    vb_trigger_reason_v0: {
        id: 'vb_trigger_reason_v0',
        size: 3,
        default: 'unknown',
        values: {
            '0': 'periodic',
            '1': 'spectrum_alert',
            '2': 'machine_fault',
            '3': 'sensor_alert'
        }
    },
    sts_status_v0: {
        id: 'sts_status_v0',
        size: 3,
        default: 'unknown',
        values: {
            '0': 'ok',
            '1': 'leaking',
            '2': 'blocked',
            '3': 'calibration_failed',
            '4': 'calibrating'
        }
    },
    schedule_set_command_v0: {
        id: 'schedule_set_command_v0',
        size: 4,
        default: 'unknown',
        values: {
            '0': 'set',
            '1': 'replace',
            '2': 'execute',
            '3': 'reset',
            '4': 'remove'
        }
    },
    vb_config_axis_v0: {
        id: 'vb_config_axis_v0',
        size: 2,
        default: 'unknown',
        values: {
            '0': 'x',
            '1': 'y',
            '2': 'z',
            '3': 'all'
        }
    },
    vb_range_v0: {
        id: 'vb_range_v0',
        size: 2,
        default: 'unknown',
        values: {
            '0': 'gscale_2',
            '1': 'gscale_4',
            '2': 'gscale_8',
            '3': 'gscale_16'
        }
    },
    vb_send_condition_v0: {
        id: 'vb_send_condition_v0',
        size: 4,
        default: 'unknown',
        values: {
            '0': 'always',
            '1': 'peak_acceleration_above',
            '2': 'rms_acceleration_above',
            '3': 'rms_velocity_above',
            '4': 'temperature_above',
            '5': 'temperature_below'
        }
    },
    vb_alert_selection_v0: {
        id: 'vb_alert_selection_v0',
        size: 4,
        default: 'unknown',
        values: {
            '0': 'off',
            '1': 'x_rms_velocity_above',
            '2': 'x_rms_acceleration_above',
            '3': 'x_peak_acceleration_above',
            '4': 'y_rms_velocity_above',
            '5': 'y_rms_acceleration_above',
            '6': 'y_peak_acceleration_above',
            '7': 'z_rms_velocity_above',
            '8': 'z_rms_acceleration_above',
            '9': 'z_peak_acceleration_above',
            '10': 'temperature_above',
            '11': 'temperature_below'
        }
    },
    vb_alert_selection_v1: {
        id: 'vb_alert_selection_v1',
        size: 5,
        default: 'unknown',
        values: {
            '0': 'off',
            '1': 'x_rms_velocity_above',
            '2': 'x_rms_acceleration_above',
            '3': 'x_peak_acceleration_above',
            '4': 'y_rms_velocity_above',
            '5': 'y_rms_acceleration_above',
            '6': 'y_peak_acceleration_above',
            '7': 'z_rms_velocity_above',
            '8': 'z_rms_acceleration_above',
            '9': 'z_peak_acceleration_above',
            '10': 'temperature_above',
            '11': 'temperature_below',
            '12': 'x_rms_envelope_above',
            '13': 'x_peak_envelope_above',
            '14': 'y_rms_envelope_above',
            '15': 'y_peak_envelope_above',
            '16': 'z_rms_envelope_above',
            '17': 'z_peak_envelope_above'
        }
    },
    vb_alert_selection_v2: {
        id: 'vb_alert_selection_v2',
        size: 5,
        default: 'unknown',
        values: {
            '0': 'off',
            '1': 'x_rms_velocity_above',
            '2': 'x_rms_acceleration_above',
            '3': 'x_peak_acceleration_above',
            '4': 'y_rms_velocity_above',
            '5': 'y_rms_acceleration_above',
            '6': 'y_peak_acceleration_above',
            '7': 'z_rms_velocity_above',
            '8': 'z_rms_acceleration_above',
            '9': 'z_peak_acceleration_above',
            '10': 'temperature_above',
            '11': 'temperature_below',
            '12': 'x_rms_envelope_above',
            '13': 'x_peak_envelope_above',
            '14': 'y_rms_envelope_above',
            '15': 'y_peak_envelope_above',
            '16': 'z_rms_envelope_above',
            '17': 'z_peak_envelope_above',
            '18': 'x_crest_factor_above',
            '19': 'y_crest_factor_above',
            '20': 'z_crest_factor_above',
            '21': 'x_kurtosis_above',
            '22': 'y_kurtosis_above',
            '23': 'z_kurtosis_above'
        }
    },
    vb_spectrum_alert_selection_v0: {
        id: 'vb_spectrum_alert_selection_v0',
        size: 5,
        default: 'unknown',
        values: {
            '0': 'off',
            '1': 'peak_velocity_x',
            '2': 'peak_velocity_y',
            '3': 'peak_velocity_z',
            '4': 'peak_acceleration_x',
            '5': 'peak_acceleration_y',
            '6': 'peak_acceleration_z',
            '7': 'peak_envelope_x',
            '8': 'peak_envelope_y',
            '9': 'peak_envelope_z',
            '10': 'rms_velocity_x',
            '11': 'rms_velocity_y',
            '12': 'rms_velocity_z',
            '13': 'rms_acceleration_x',
            '14': 'rms_acceleration_y',
            '15': 'rms_acceleration_z',
            '16': 'rms_envelope_x',
            '17': 'rms_envelope_y',
            '18': 'rms_envelope_z',
            '19': 'machine_fault_1x',
            '20': 'machine_fault_2x',
            '21': 'machine_fault_nx',
            '22': 'machine_fault_bearing',
            '23': 'machine_fault_any'
        }
    },
    sts_calibration_command_v0: {
        id: 'sts_calibration_command_v0',
        size: 8,
        default: 'unknown',
        values: {
            '0': 'calibrate',
            '1': 'write_values'
        }
    }
};
var enumByName = enums;
var s0 = 'axis';
var s1 = 'vb_config_axis_v0';
var s2 = 'range';
var s3 = 'vb_range_v0';
var s4 = 'sample_speed_divider';
var s5 = 'uint8';
var s6 = 'f_min';
var s7 = 'pfloat15';
var s8 = 'f_max';
var s9 = 'enable_confirmed_message';
var s10 = 'bool';
var s11 = 'send_condition.value_type';
var s12 = 'vb_send_condition_v0';
var s13 = 'send_condition.threshold';
var s14 = 'float16';
var s15 = 'f_min_envelope_filter';
var s16 = 'f_max_envelope_filter';
var s17 = 'vb_axis_v0';
var s18 = 'spectrum_type';
var s19 = 'vb_spectrum_type_v0';
var s20 = 'averaging';
var s21 = 'uint3';
var s22 = 'time_to_transmit_min';
var s23 = 'rfu';
var s24 = 'uint4';
var s25 = 'num_spectral_lines';
var s26 = 'uint14';
var s27 = 'send_condition.hold_off_hours';
var s28 = 'uint10';
var s29 = 'uint16';
var s30 = 'uint6';
var s31 = 'enable_confirmed_alert';
var s32 = 'enable_spectrum_on_alert';
var s33 = 'hold_off_hours';
var s34 = 'alert_0.selection';
var s35 = 'vb_alert_selection_v0';
var s36 = 'alert_0.threshold';
var s37 = 'alert_0.hysteresis';
var s38 = 'alert_1.selection';
var s39 = 'alert_1.threshold';
var s40 = 'alert_1.hysteresis';
var s41 = 'alert_2.selection';
var s42 = 'alert_2.threshold';
var s43 = 'alert_2.hysteresis';
var s44 = 'alert_3.selection';
var s45 = 'alert_3.threshold';
var s46 = 'alert_3.hysteresis';
var s47 = 'alert_4.selection';
var s48 = 'alert_4.threshold';
var s49 = 'alert_4.hysteresis';
var s50 = 'alert_5.selection';
var s51 = 'alert_5.threshold';
var s52 = 'alert_5.hysteresis';
var s53 = 'alert_6.selection';
var s54 = 'alert_6.threshold';
var s55 = 'alert_6.hysteresis';
var s56 = 'alert_7.selection';
var s57 = 'alert_7.threshold';
var s58 = 'alert_7.hysteresis';
var s59 = 'vb_alert_selection_v1';
var s60 = 'vb_alert_selection_v2';
var s61 = 'vb_spectrum_alert_selection_v0';
var configFields0 = [];
var configFields1 = [
    [s0, s1, 1],
    [s2, s3, 1],
    [s4, s5, 0],
    [s6, s7, 0],
    [s8, s7, 0],
    [s9, s10, 0],
    [s11, s12, 1],
    [s13, s14, 0]
];
var configFields2 = [
    [s0, s1, 1],
    [s2, s3, 1],
    [s6, s7, 0],
    [s8, s7, 0],
    [s9, s10, 0],
    [s11, s12, 1],
    [s13, s14, 0]
];
var configFields3 = [
    [s0, s1, 1],
    [s2, s3, 1],
    [s6, s7, 0],
    [s8, s7, 0],
    [s15, s7, 0],
    [s16, s7, 0],
    [s9, s10, 0],
    [s11, s12, 1],
    [s13, s14, 0]
];
var configFields4 = [
    [s2, s3, 1],
    ['sensor_value_selection.rms_velocity', s10, 0],
    ['sensor_value_selection.rms_acceleration', s10, 0],
    ['sensor_value_selection.peak_acceleration', s10, 0],
    ['sensor_value_selection.rms_envelope', s10, 0],
    ['sensor_value_selection.peak_envelope', s10, 0],
    [s6, s7, 0],
    [s8, s7, 0],
    [s15, s7, 0],
    [s16, s7, 0],
    [s9, s10, 0],
    [s11, s12, 1],
    [s13, s14, 0]
];
var configFields5 = [
    [s2, s3, 1],
    ['sensor_value_selection.rms_velocity', s10, 0],
    ['sensor_value_selection.rms_acceleration', s10, 0],
    ['sensor_value_selection.peak_acceleration', s10, 0],
    ['sensor_value_selection.rms_envelope', s10, 0],
    ['sensor_value_selection.peak_envelope', s10, 0],
    ['sensor_value_selection.crest_factor', s10, 0],
    ['sensor_value_selection.kurtosis', s10, 0],
    [s6, s7, 0],
    [s8, s7, 0],
    [s15, s7, 0],
    [s16, s7, 0],
    [s9, s10, 0],
    [s11, s12, 1],
    [s13, s14, 0]
];
var configFields6 = [
    [s2, s3, 1],
    [s4, s5, 0],
    [s6, s7, 0],
    [s8, s7, 0]
];
var configFields7 = [
    [s2, s3, 1],
    [s6, s7, 0],
    [s8, s7, 0],
    [s15, s7, 0],
    [s16, s7, 0],
    ['number_of_measurements', s5, 0],
    ['statistics_selection.x_rms_velocity', s10, 0],
    ['statistics_selection.x_rms_acceleration', s10, 0],
    ['statistics_selection.x_peak_acceleration', s10, 0],
    ['statistics_selection.x_rms_envelope', s10, 0],
    ['statistics_selection.x_peak_envelope', s10, 0],
    ['statistics_selection.y_rms_velocity', s10, 0],
    ['statistics_selection.y_rms_acceleration', s10, 0],
    ['statistics_selection.y_peak_acceleration', s10, 0],
    ['statistics_selection.y_rms_envelope', s10, 0],
    ['statistics_selection.y_peak_envelope', s10, 0],
    ['statistics_selection.z_rms_velocity', s10, 0],
    ['statistics_selection.z_rms_acceleration', s10, 0],
    ['statistics_selection.z_peak_acceleration', s10, 0],
    ['statistics_selection.z_rms_envelope', s10, 0],
    ['statistics_selection.z_peak_envelope', s10, 0],
    ['statistics_selection.temperature', s10, 0],
    ['statistics_update_condition.value_type', s12, 1],
    ['statistics_update_condition.threshold', s14, 0]
];
var configFields8 = [
    [s2, s3, 1],
    [s6, s7, 0],
    [s8, s7, 0],
    [s15, s7, 0],
    [s16, s7, 0],
    ['number_of_measurements', s5, 0],
    ['statistics_selection.x_rms_velocity', s10, 0],
    ['statistics_selection.x_rms_acceleration', s10, 0],
    ['statistics_selection.x_peak_acceleration', s10, 0],
    ['statistics_selection.x_rms_envelope', s10, 0],
    ['statistics_selection.x_peak_envelope', s10, 0],
    ['statistics_selection.y_rms_velocity', s10, 0],
    ['statistics_selection.y_rms_acceleration', s10, 0],
    ['statistics_selection.y_peak_acceleration', s10, 0],
    ['statistics_selection.y_rms_envelope', s10, 0],
    ['statistics_selection.y_peak_envelope', s10, 0],
    ['statistics_selection.z_rms_velocity', s10, 0],
    ['statistics_selection.z_rms_acceleration', s10, 0],
    ['statistics_selection.z_peak_acceleration', s10, 0],
    ['statistics_selection.z_rms_envelope', s10, 0],
    ['statistics_selection.z_peak_envelope', s10, 0],
    ['statistics_selection.temperature', s10, 0],
    ['statistics_selection.x_crest_factor', s10, 0],
    ['statistics_selection.y_crest_factor', s10, 0],
    ['statistics_selection.z_crest_factor', s10, 0],
    ['statistics_selection.x_kurtosis', s10, 0],
    ['statistics_selection.y_kurtosis', s10, 0],
    ['statistics_selection.z_kurtosis', s10, 0],
    ['statistics_update_condition.value_type', s12, 1],
    ['statistics_update_condition.threshold', s14, 0]
];
var configFields9 = [
    [s0, s17, 1],
    [s2, s3, 1],
    [s4, s5, 0],
    [s6, s7, 0],
    [s8, s7, 0],
    [s18, s19, 1],
    [s20, s21, 0],
    [s22, s7, 0],
    [s11, s12, 1],
    [s13, s14, 0],
    [s23, s24, 8]
];
var configFields10 = [
    [s0, s17, 1],
    [s2, s3, 1],
    [s25, s26, 0],
    [s6, s7, 0],
    [s8, s7, 0],
    [s15, s7, 0],
    [s16, s7, 0],
    [s18, s19, 1],
    [s20, s21, 0],
    [s22, s7, 0],
    [s11, s12, 1],
    [s13, s14, 0],
    [s27, s28, 0]
];
var configFields11 = [
    [s0, s17, 1],
    [s2, s3, 1],
    [s25, s26, 0],
    [s6, s7, 0],
    [s8, s7, 0],
    [s15, s7, 0],
    [s16, s7, 0],
    [s18, s19, 1],
    [s20, s21, 0],
    [s22, s7, 0],
    [s11, s12, 1],
    [s13, s14, 0],
    [s27, s28, 0],
    ['compressed', s10, 0]
];
var configFields12 = [
    [s0, s1, 1],
    [s2, s3, 1],
    [s4, s5, 0],
    [s6, s7, 0],
    [s8, s7, 0],
    ['fault_type', 'vb_fault_type_v0', 1],
    [s11, s12, 1],
    [s13, s14, 0]
];
var configFields13 = [
    ['enable_spectrum_on_fault', s10, 0],
    ['spectrum_hold_off_hours', s28, 0],
    ['spectrum_time_to_transmit_min', s7, 0],
    [s0, s1, 1],
    [s2, s3, 1],
    [s6, s7, 0],
    [s8, s7, 0],
    [s15, s7, 0],
    [s16, s7, 0],
    ['machine_fault_selection.common_faults', s10, 0],
    ['machine_fault_selection.bearing_faults', s10, 0],
    [s11, s12, 1],
    [s13, s14, 0]
];
var configFields14 = [
    ['enable_spectrum_on_fault', s10, 0],
    ['compress_spectrum', s10, 0],
    ['spectrum_hold_off_hours', s28, 0],
    ['spectrum_time_to_transmit_min', s7, 0],
    [s0, s1, 1],
    [s2, s3, 1],
    [s6, s7, 0],
    [s8, s7, 0],
    [s15, s7, 0],
    [s16, s7, 0],
    ['machine_fault_selection.common_faults', s10, 0],
    ['machine_fault_selection.bearing_faults', s10, 0],
    [s11, s12, 1],
    [s13, s14, 0]
];
var configFields15 = [
    [s0, s17, 1],
    [s2, s3, 1],
    [s6, s7, 0],
    [s8, s7, 0],
    ['number_of_samples', s26, 0],
    [s22, s7, 0],
    [s11, s12, 1],
    [s13, s14, 0],
    [s27, s28, 0]
];
var configFields16 = [
    [s0, s17, 1],
    [s2, s3, 1],
    [s6, s7, 0],
    [s8, s7, 0],
    ['number_of_samples', s29, 0],
    [s22, s7, 0],
    [s11, s12, 1],
    [s13, s14, 0],
    [s27, s28, 0]
];
var configFields17 = [
    [s6, 'float32', 0],
    [s8, 'float32', 0],
    ['blocked_state_holdoff_hours', s28, 0],
    [s9, s10, 0]
];
var configFields18 = [
    ['command', 'schedule_set_command_v0', 1],
    ['timing', 'timing_v0', 0],
    ['triggered_on_button_press', s10, 0],
    ['send', s10, 0],
    [s23, s30, 8],
    ['settings', 'schedule_settings', 2]
];
var configFields19 = [
    ['allow_deactivation', s10, 0],
    ['require_sensor_pairing', s10, 0],
    ['enable_class_b', s10, 0],
    ['time_synchronization_interval_days', s21, 0],
    ['fragmented_uplink_redundancy_percent', s5, 0],
    [s23, 'uint2', 8]
];
var configFields20 = [
    [s31, s10, 0],
    [s32, s10, 0],
    [s18, s19, 1],
    [s22, s7, 0],
    [s33, s28, 0],
    [s34, s35, 1],
    [s36, s14, 0],
    [s37, s7, 0],
    [s38, s35, 1],
    [s39, s14, 0],
    [s40, s7, 0],
    [s41, s35, 1],
    [s42, s14, 0],
    [s43, s7, 0],
    [s44, s35, 1],
    [s45, s14, 0],
    [s46, s7, 0],
    [s47, s35, 1],
    [s48, s14, 0],
    [s49, s7, 0],
    [s50, s35, 1],
    [s51, s14, 0],
    [s52, s7, 0],
    [s53, s35, 1],
    [s54, s14, 0],
    [s55, s7, 0],
    [s56, s35, 1],
    [s57, s14, 0],
    [s58, s7, 0],
    [s23, s30, 8]
];
var configFields21 = [
    [s31, s10, 0],
    [s32, s10, 0],
    [s18, s19, 1],
    [s22, s7, 0],
    [s33, s28, 0],
    [s25, s26, 0],
    [s34, s59, 1],
    [s36, s14, 0],
    [s37, s7, 0],
    [s38, s59, 1],
    [s39, s14, 0],
    [s40, s7, 0],
    [s41, s59, 1],
    [s42, s14, 0],
    [s43, s7, 0],
    [s44, s59, 1],
    [s45, s14, 0],
    [s46, s7, 0],
    [s47, s59, 1],
    [s48, s14, 0],
    [s49, s7, 0],
    [s50, s59, 1],
    [s51, s14, 0],
    [s52, s7, 0],
    [s53, s59, 1],
    [s54, s14, 0],
    [s55, s7, 0],
    [s56, s59, 1],
    [s57, s14, 0],
    [s58, s7, 0],
    [s23, s30, 8]
];
var configFields22 = [
    [s31, s10, 0],
    [s32, s10, 0],
    [s18, s19, 1],
    [s22, s7, 0],
    [s33, s28, 0],
    [s25, s26, 0],
    ['compress_spectrum', s10, 0],
    [s34, s60, 1],
    [s36, s14, 0],
    [s37, s7, 0],
    [s38, s60, 1],
    [s39, s14, 0],
    [s40, s7, 0],
    [s41, s60, 1],
    [s42, s14, 0],
    [s43, s7, 0],
    [s44, s60, 1],
    [s45, s14, 0],
    [s46, s7, 0],
    [s47, s60, 1],
    [s48, s14, 0],
    [s49, s7, 0],
    [s50, s60, 1],
    [s51, s14, 0],
    [s52, s7, 0],
    [s53, s60, 1],
    [s54, s14, 0],
    [s55, s7, 0],
    [s56, s60, 1],
    [s57, s14, 0],
    [s58, s7, 0],
    [s23, 'uint5', 8]
];
var configFields23 = [
    [s31, s10, 0],
    [s32, s10, 0],
    [s22, s7, 0],
    [s33, s28, 0],
    [s34, s61, 1],
    [s36, s7, 0],
    [s37, s7, 0],
    ['alert_0.f_min', s7, 0],
    ['alert_0.f_max', s7, 0],
    [s38, s61, 1],
    [s39, s7, 0],
    [s40, s7, 0],
    ['alert_1.f_min', s7, 0],
    ['alert_1.f_max', s7, 0],
    [s41, s61, 1],
    [s42, s7, 0],
    [s43, s7, 0],
    ['alert_2.f_min', s7, 0],
    ['alert_2.f_max', s7, 0],
    [s44, s61, 1],
    [s45, s7, 0],
    [s46, s7, 0],
    ['alert_3.f_min', s7, 0],
    ['alert_3.f_max', s7, 0],
    [s47, s61, 1],
    [s48, s7, 0],
    [s49, s7, 0],
    ['alert_4.f_min', s7, 0],
    ['alert_4.f_max', s7, 0]
];
var configFields24 = [
    ['rpm_min', s29, 0],
    ['rpm_max', s29, 0]
];
var configFields25 = [
    ['command', 'sts_calibration_command_v0', 1],
    ['spl_db_leaking_threshold', s14, 0],
    ['temperature_difference_threshold_blocked', s5, 0],
    [s6, 'uint7', 0],
    [s8, 'uint7', 0]
];
var configFields = {
    'transmitter_status-0': configFields0,
    'transmitter_status-1': configFields0,
    'transmitter_battery-0': configFields0,
    'transmitter_battery-1': configFields0,
    'vb_measurement-0': configFields1,
    'vb_measurement-1': configFields2,
    'vb_measurement-2': configFields2,
    'vb_measurement_envelope-0': configFields3,
    'vb_measurement_envelope-1': configFields3,
    'vb_triaxial_measurement-0': configFields4,
    'vb_triaxial_measurement-1': configFields5,
    'vb_statistics_x_rms_velocity-0': configFields6,
    'vb_statistics_x_rms_acceleration-0': configFields6,
    'vb_statistics_x_peak_acceleration-0': configFields6,
    'vb_statistics_y_rms_velocity-0': configFields6,
    'vb_statistics_y_rms_acceleration-0': configFields6,
    'vb_statistics_y_peak_acceleration-0': configFields6,
    'vb_statistics_z_rms_velocity-0': configFields6,
    'vb_statistics_z_rms_acceleration-0': configFields6,
    'vb_statistics_z_peak_acceleration-0': configFields6,
    'vb_statistics_temperature-0': configFields6,
    'vb_statistics-0': configFields7,
    'vb_statistics-1': configFields8,
    'vb_spectrum-0': configFields9,
    'vb_spectrum-1': configFields10,
    'vb_spectrum-2': configFields11,
    'vb_machine_fault_indicator-0': configFields12,
    'vb_machine_fault_indicator-1': configFields13,
    'vb_machine_fault_indicator-2': configFields14,
    'vb_time_waveform-0': configFields15,
    'vb_time_waveform-1': configFields16,
    'sts_measurement-0': configFields17,
    'schedule-0': configFields18,
    'transmitter-0': configFields19,
    'vb_alert-0': configFields20,
    'vb_alert-1': configFields21,
    'vb_alert-2': configFields22,
    'vb_spectrum_alert-0': configFields23,
    'vb_asset-0': configFields24,
    'sts_calibration-0': configFields25
};
var configGroups = {
    schedule_settings: [
        'schedule_type_v0',
        s24,
        4,
        [
            'transmitter_status-0',
            'transmitter_status-1',
            'transmitter_battery-0',
            'transmitter_battery-1',
            'vb_measurement-0',
            'vb_measurement-1',
            'vb_measurement-2',
            'vb_measurement_envelope-0',
            'vb_measurement_envelope-1',
            'vb_triaxial_measurement-0',
            'vb_triaxial_measurement-1',
            'vb_statistics_x_rms_velocity-0',
            'vb_statistics_x_rms_acceleration-0',
            'vb_statistics_x_peak_acceleration-0',
            'vb_statistics_y_rms_velocity-0',
            'vb_statistics_y_rms_acceleration-0',
            'vb_statistics_y_peak_acceleration-0',
            'vb_statistics_z_rms_velocity-0',
            'vb_statistics_z_rms_acceleration-0',
            'vb_statistics_z_peak_acceleration-0',
            'vb_statistics_temperature-0',
            'vb_statistics-0',
            'vb_statistics-1',
            'vb_spectrum-0',
            'vb_spectrum-1',
            'vb_spectrum-2',
            'vb_machine_fault_indicator-0',
            'vb_machine_fault_indicator-1',
            'vb_machine_fault_indicator-2',
            'vb_time_waveform-0',
            'vb_time_waveform-1',
            'sts_measurement-0'
        ]
    ],
    device_configuration: [
        'device_configuration_type_v0',
        s24,
        4,
        [
            'schedule-0',
            'transmitter-0',
            'vb_alert-0',
            'vb_alert-1',
            'vb_alert-2',
            'vb_spectrum_alert-0',
            'vb_asset-0',
            'sts_calibration-0'
        ]
    ]
};
function decodeUplink(input) {
    var decoder = new Decoder(TypeCodec_TypeCodec.getInstance(), input);
    var message_id = decoder.readBits(4);
    var message_version = decoder.readBits(4);
    switch ((input.fPort << 8) | (message_id << 4) | message_version) {
        case 0xe10: // transmitter_battery
            decoder.setNameAndVersion('transmitter_battery', 0);
            decoder.pull('transmitter_charge_used', 'pfloat15');
            decoder.pull('sensor_charge_used', 'pfloat15');
            decoder.pull('transmitter_average_temperature', 'float16', '', 'celsius');
            decoder.pull('battery_level', 'uint8');
            decoder.pullContext('rfu', 'uint2');
            break;
        case 0xe11: // transmitter_battery
            decoder.setNameAndVersion('transmitter_battery', 1);
            decoder.pull('transmitter_charge_used', 'pfloat15');
            decoder.pull('sensor_charge_used', 'pfloat15');
            decoder.pull('transmitter_average_temperature', 'float16', '', 'celsius');
            decoder.pull('battery_level', 'uint8');
            decoder.pull('battery_voltage', 'pfloat15');
            decoder.pullContext('rfu', 'uint3');
            break;
        case 0xe30: // transmitter_battery_reset_answer
            decoder.setNameAndVersion('transmitter_battery_reset_answer', 0);
            break;
        case 0xb00: // configuration_update_answer
            decoder.setNameAndVersion('configuration_update_answer', 0);
            decoder.pullHex('tag', 'uint32');
            decoder.pullEnum('type', enums.device_configuration_type_v0);
            decoder.pullEnum('status', enums.configuration_update_status_v0);
            break;
        case 0xb10: // configuration_read_answer
            decoder.setNameAndVersion('configuration_read_answer', 0);
            decoder.pull('transmitter', 'bool');
            decoder.pull('sensor', 'bool');
            decoder.pull('schedule', 'bool');
            decoder.pullContext('rfu', 'uint5');
            decoder.pullDownlinks('configurations', enums, decodeDownlink);
            break;
        case 0xb20: // schedule_update_answer
            decoder.setNameAndVersion('schedule_update_answer', 0);
            decoder.pullContext('slot', 'uint4');
            decoder.pullContextEnum('task_type', enums.schedule_type_v0);
            decoder.pullEnum('status', enums.configuration_update_status_v0, 'task_type.slot');
            decoder.pull('number_of_slots', 'uint4', 'task_type');
            decoder.pull('slot_0_available', 'bool', 'task_type');
            decoder.pull('slot_1_available', 'bool', 'task_type');
            decoder.pull('slot_2_available', 'bool', 'task_type');
            decoder.pull('slot_3_available', 'bool', 'task_type');
            decoder.pull('slot_4_available', 'bool', 'task_type');
            decoder.pull('slot_5_available', 'bool', 'task_type');
            decoder.pull('slot_6_available', 'bool', 'task_type');
            decoder.pull('slot_7_available', 'bool', 'task_type');
            decoder.pull('slot_8_available', 'bool', 'task_type');
            decoder.pull('slot_9_available', 'bool', 'task_type');
            decoder.pullContext('rfu', 'uint6');
            break;
        case 0xc00: // fragmented_uplink_start
            decoder.setNameAndVersion('fragmented_uplink_start', 0);
            decoder.pull('fragmented_uplink_fport', 'uint8');
            decoder.pull('fragmented_uplink_size', 'uint16');
            decoder.pull('fragmented_uplink_fragment_size', 'uint8');
            decoder.pull('fragmented_uplink_crc', 'uint32');
            break;
        case 0xc10: // fragmented_uplink_data
            decoder.setNameAndVersion('fragmented_uplink_data', 0);
            decoder.pull('fragmented_uplink_index', 'uint16');
            decoder.pull('fragmented_uplink_data', 'uint8[]');
            break;
        case 0xe20: // factory_reset_answer
            decoder.setNameAndVersion('factory_reset_answer', 0);
            break;
        case 0x1000: // transmitter_boot
            decoder.setNameAndVersion('transmitter_boot', 0);
            decoder.pullEnum('transmitter_reboot_reason', enums.reboot_reason_v0);
            break;
        case 0x1030: // transmitter_deactivated
            decoder.setNameAndVersion('transmitter_deactivated', 0);
            decoder.pullEnum('deactivation_reason', enums.deactivation_reason_v0);
            break;
        case 0x1010: // transmitter_status
            decoder.setNameAndVersion('transmitter_status', 0);
            decoder.pull('transmitter_temperature', 'int8', '', 'celsius');
            decoder.pull('rssi', 'int8');
            decoder.pull('lora_tx_counter', 'uint16');
            decoder.pull('bist_power_supply', 'bool');
            decoder.pull('bist_configuration', 'bool');
            decoder.pull('bist_sensor_connection', 'bool');
            decoder.pull('bist_sensor_paired', 'bool');
            decoder.pull('bist_flash_memory', 'bool');
            decoder.pull('bist_internal_temperature_sensor', 'bool');
            decoder.pull('bist_time_synchronized', 'bool');
            decoder.pullContext('rfu', 'uint1');
            break;
        case 0x1011: // transmitter_status
            decoder.setNameAndVersion('transmitter_status', 1);
            decoder.pull('transmitter_temperature', 'int8', '', 'celsius');
            decoder.pull('rssi', 'int8');
            decoder.pull('bist_power_supply', 'bool');
            decoder.pull('bist_configuration', 'bool');
            decoder.pull('bist_sensor_connection', 'bool');
            decoder.pull('bist_sensor_paired', 'bool');
            decoder.pull('bist_flash_memory', 'bool');
            decoder.pull('bist_internal_temperature_sensor', 'bool');
            decoder.pull('bist_time_synchronized', 'bool');
            decoder.pullContext('rfu', 'uint1');
            decoder.pullEnum('use_case', enums.use_case_v0);
            decoder.pull('protocol_major', 'uint4');
            decoder.pull('protocol_minor', 'uint4');
            break;
        case 0x1100: // sensor_boot
            decoder.setNameAndVersion('sensor_boot', 0);
            decoder.pullEnum('sensor_reboot_reason', enums.reboot_reason_v0);
            break;
        case 0x1110: // measurement
            decoder.setNameAndVersion('measurement', 0);
            decoder.pull('timestamp', 'short_timestamp');
            decoder.pullContextEnum('axis', enums.vb_axis_v0);
            decoder.pull('sensor_temperature', 'int8', '', 'celsius');
            decoder.pull('peak_acceleration', 'float16', 'axis', 'dimensionless');
            decoder.pull('rms_acceleration', 'float16', 'axis', 'dimensionless');
            decoder.pull('rms_velocity', 'float16', 'axis', 'millimeters_per_second');
            decoder.pullContext('rfu', 'uint6');
            break;
        case 0x1111: // measurement
            decoder.setNameAndVersion('measurement', 1);
            decoder.pullContext('slot', 'uint4');
            decoder.pull('timestamp', 'short_timestamp');
            decoder.pullContextEnum('axis', enums.vb_axis_v0);
            decoder.pull('sensor_temperature', 'int8', '', 'celsius');
            decoder.pull('peak_acceleration', 'float16', 'slot.axis', 'dimensionless');
            decoder.pull('rms_acceleration', 'float16', 'slot.axis', 'dimensionless');
            decoder.pull('rms_velocity', 'float16', 'slot.axis', 'millimeters_per_second');
            decoder.pullContext('rfu', 'uint2');
            break;
        case 0x1170: // measurement_envelope
            decoder.setNameAndVersion('measurement_envelope', 0);
            decoder.pullContext('slot', 'uint4');
            decoder.pull('timestamp', 'short_timestamp');
            decoder.pullContextEnum('axis', enums.vb_axis_v0);
            decoder.pull('sensor_temperature', 'int8', '', 'celsius');
            decoder.pull('peak_envelope', 'float16', 'slot.axis', 'dimensionless');
            decoder.pull('rms_envelope', 'float16', 'slot.axis', 'dimensionless');
            decoder.pull('rms_velocity', 'float16', 'slot.axis', 'millimeters_per_second');
            decoder.pullContext('rfu', 'uint2');
            break;
        case 0x1180: // triaxial_measurement
            decoder.setNameAndVersion('triaxial_measurement', 0);
            decoder.pullContext('slot', 'uint4');
            decoder.pull('timestamp', 'short_timestamp');
            decoder.pullContextEnum('sensor_value_selection', enums.vb_sensor_value_selection_v0);
            decoder.pull('sensor_temperature', 'int8', '', 'celsius');
            decoder.pull('x', 'float16', 'slot.field_id.sensor_value_selection', 'dynamic');
            decoder.pull('y', 'float16', 'slot.field_id.sensor_value_selection', 'dynamic');
            decoder.pull('z', 'float16', 'slot.field_id.sensor_value_selection', 'dynamic');
            break;
        case 0x1181: // triaxial_measurement
            decoder.setNameAndVersion('triaxial_measurement', 1);
            decoder.pullContext('slot', 'uint4');
            decoder.pull('timestamp', 'short_timestamp');
            decoder.pullContextEnum('sensor_value_selection', enums.vb_sensor_value_selection_v1);
            decoder.pull('sensor_temperature', 'int8', '', 'celsius');
            decoder.pull('x', 'float16', 'slot.field_id.sensor_value_selection', 'dynamic');
            decoder.pull('y', 'float16', 'slot.field_id.sensor_value_selection', 'dynamic');
            decoder.pull('z', 'float16', 'slot.field_id.sensor_value_selection', 'dynamic');
            break;
        case 0x1120: // alert
            decoder.setNameAndVersion('alert', 0);
            decoder.pull('timestamp', 'short_timestamp');
            decoder.pull('sensor_alert_0', 'bool');
            decoder.pull('sensor_alert_1', 'bool');
            decoder.pull('sensor_alert_2', 'bool');
            decoder.pull('sensor_alert_3', 'bool');
            decoder.pull('sensor_alert_4', 'bool');
            decoder.pull('sensor_alert_5', 'bool');
            decoder.pull('sensor_alert_6', 'bool');
            decoder.pull('sensor_alert_7', 'bool');
            decoder.pull('spectrum_alert_0', 'bool');
            decoder.pull('spectrum_alert_1', 'bool');
            decoder.pull('spectrum_alert_2', 'bool');
            decoder.pull('spectrum_alert_3', 'bool');
            decoder.pull('spectrum_alert_4', 'bool');
            decoder.pullContext('rfu', 'uint3');
            break;
        case 0x1130: // machine_fault_indicator
            decoder.setNameAndVersion('machine_fault_indicator', 0);
            decoder.pull('timestamp', 'short_timestamp');
            decoder.pullContextEnum('axis', enums.vb_axis_v0);
            decoder.pullContextEnum('fault_type', enums.vb_fault_type_v0);
            decoder.pullEnum('category', enums.vb_fault_category_v0, 'axis.fault_type');
            decoder.pullContext('frequency_first_harmonic', 'pfloat15');
            decoder.pullContext('amplitude_first_harmonic', 'pfloat15');
            decoder.pullContext('nth_harmonic_amplitudes', 'uint8[]');
            decoder.pull('harmonic_frequency_0', 'vb_harmonic_frequency_v0', 'axis.fault_type');
            decoder.pull('harmonic_frequency_1', 'vb_harmonic_frequency_v0', 'axis.fault_type');
            decoder.pull('harmonic_frequency_2', 'vb_harmonic_frequency_v0', 'axis.fault_type');
            decoder.pull('harmonic_frequency_3', 'vb_harmonic_frequency_v0', 'axis.fault_type');
            decoder.pull('harmonic_frequency_4', 'vb_harmonic_frequency_v0', 'axis.fault_type');
            decoder.pull('harmonic_frequency_5', 'vb_harmonic_frequency_v0', 'axis.fault_type');
            decoder.pull('harmonic_frequency_6', 'vb_harmonic_frequency_v0', 'axis.fault_type');
            decoder.pull('harmonic_frequency_7', 'vb_harmonic_frequency_v0', 'axis.fault_type');
            decoder.pull('harmonic_frequency_8', 'vb_harmonic_frequency_v0', 'axis.fault_type');
            decoder.pull('harmonic_frequency_9', 'vb_harmonic_frequency_v0', 'axis.fault_type');
            decoder.pull('harmonic_amplitude_0', 'vb_harmonic_amplitude_v0', 'axis.fault_type');
            decoder.pull('harmonic_amplitude_1', 'vb_harmonic_amplitude_v0', 'axis.fault_type');
            decoder.pull('harmonic_amplitude_2', 'vb_harmonic_amplitude_v0', 'axis.fault_type');
            decoder.pull('harmonic_amplitude_3', 'vb_harmonic_amplitude_v0', 'axis.fault_type');
            decoder.pull('harmonic_amplitude_4', 'vb_harmonic_amplitude_v0', 'axis.fault_type');
            decoder.pull('harmonic_amplitude_5', 'vb_harmonic_amplitude_v0', 'axis.fault_type');
            decoder.pull('harmonic_amplitude_6', 'vb_harmonic_amplitude_v0', 'axis.fault_type');
            decoder.pull('harmonic_amplitude_7', 'vb_harmonic_amplitude_v0', 'axis.fault_type');
            decoder.pull('harmonic_amplitude_8', 'vb_harmonic_amplitude_v0', 'axis.fault_type');
            decoder.pull('harmonic_amplitude_9', 'vb_harmonic_amplitude_v0', 'axis.fault_type');
            break;
        case 0x1140: // statistics
            decoder.setNameAndVersion('statistics', 0);
            decoder.pullContextEnum('selection', enums.vb_statistics_selection_v0);
            decoder.pull('min', 'float16', 'selection', 'dynamic');
            decoder.pull('max', 'float16', 'selection', 'dynamic');
            decoder.pull('avg', 'float16', 'selection', 'dynamic');
            decoder.pull('max_timestamp', 'short_timestamp', 'selection');
            decoder.pullContext('rfu', 'uint4');
            break;
        case 0x1141: // statistics
            decoder.setNameAndVersion('statistics', 1);
            decoder.pullContextEnum('selection', enums.vb_statistics_selection_v1);
            decoder.pull('min', 'float16', 'selection', 'dynamic');
            decoder.pull('max', 'float16', 'selection', 'dynamic');
            decoder.pull('avg', 'float16', 'selection', 'dynamic');
            decoder.pull('max_timestamp', 'short_timestamp', 'selection');
            decoder.pullContext('rfu', 'uint3');
            break;
        case 0x1150: // spectrum
            decoder.setNameAndVersion('spectrum', 0);
            decoder.pull('timestamp', 'timestamp');
            decoder.pullContextEnum('axis', enums.vb_axis_v0);
            decoder.pullContextEnum('spectrum_type', enums.vb_spectrum_type_v0);
            decoder.pull('sensor_temperature', 'int8', '', 'celsius');
            decoder.pullContext('df', 'float16');
            decoder.pullContext('f_min', 'float16');
            decoder.pull('peak_acceleration', 'float16', 'axis', 'dimensionless');
            decoder.pull('rms_acceleration', 'float16', 'axis', 'dimensionless');
            decoder.pull('rms_velocity', 'float16', 'axis', 'millimeters_per_second');
            decoder.pull('rpm', 'float32', 'axis');
            decoder.pullContext('magnitudes_scaling', 'pfloat15');
            decoder.pullContext('rfu', 'uint5');
            decoder.pullContext('magnitude_values', 'uint10[]');
            decoder.pull('frequencies', 'vb_spectrum_frequencies_v0', 'axis.spectrum_type');
            decoder.pull('magnitudes', 'vb_spectrum_magnitudes_v0', 'axis.spectrum_type', 'dynamic');
            break;
        case 0x1151: // spectrum
            decoder.setNameAndVersion('spectrum', 1);
            decoder.pull('timestamp', 'timestamp');
            decoder.pullEnum('trigger_reason', enums.vb_trigger_reason_v0);
            decoder.pull('slot', 'uint4');
            decoder.pullContextEnum('axis', enums.vb_axis_v0);
            decoder.pullContextEnum('spectrum_type', enums.vb_spectrum_type_v0);
            decoder.pull('sensor_temperature', 'int8', '', 'celsius');
            decoder.pullContext('df', 'float16');
            decoder.pullContext('f_min', 'float16');
            decoder.pull('peak_acceleration', 'float16', 'axis', 'dimensionless');
            decoder.pull('rms_acceleration', 'float16', 'axis', 'dimensionless');
            decoder.pull('rms_velocity', 'float16', 'axis', 'millimeters_per_second');
            decoder.pull('rpm', 'float32', 'axis');
            decoder.pullContext('magnitudes_scaling', 'pfloat15');
            decoder.pullContext('rfu', 'uint6');
            decoder.pullContext('magnitude_values', 'uint10[]');
            decoder.pull('frequencies', 'vb_spectrum_frequencies_v0', 'axis.spectrum_type');
            decoder.pull('magnitudes', 'vb_spectrum_magnitudes_v0', 'axis.spectrum_type', 'dynamic');
            break;
        case 0x1152: // spectrum
            decoder.setNameAndVersion('spectrum', 2);
            decoder.pull('timestamp', 'timestamp');
            decoder.pullEnum('trigger_reason', enums.vb_trigger_reason_v0);
            decoder.pull('slot', 'uint4');
            decoder.pullContextEnum('axis', enums.vb_axis_v0);
            decoder.pullContextEnum('spectrum_type', enums.vb_spectrum_type_v0);
            decoder.pull('sensor_temperature', 'int8', '', 'celsius');
            decoder.pullContext('df', 'float16');
            decoder.pullContext('f_min', 'float16');
            decoder.pull('peak_acceleration', 'float16', 'axis', 'dimensionless');
            decoder.pull('rms_acceleration', 'float16', 'axis', 'dimensionless');
            decoder.pull('rms_velocity', 'float16', 'axis', 'millimeters_per_second');
            decoder.pull('rpm', 'float32', 'axis');
            decoder.pullContext('magnitudes_scaling', 'pfloat15');
            decoder.pullContext('compressed', 'bool');
            decoder.pullContext('rfu', 'uint5');
            decoder.pullContext('spectrum_info', 'vb_spectrum_magnitude_info_v0');
            decoder.pull('frequencies', 'vb_spectrum_frequencies_v0', 'axis.spectrum_type');
            decoder.pull('magnitudes', 'vb_spectrum_magnitudes_v0', 'axis.spectrum_type', 'dynamic');
            break;
        case 0x11a0: // time_waveform
            decoder.setNameAndVersion('time_waveform', 0);
            decoder.pullContext('slot', 'uint4');
            decoder.pull('timestamp', 'timestamp');
            decoder.pullContextEnum('axis', enums.vb_axis_v0);
            decoder.pull('sample_speed', 'float32', 'slot.axis', 'dimensionless');
            decoder.pullContext('rfu', 'uint2');
            decoder.pull('time_waveform_values', 'float16[]', 'slot.axis', 'dimensionless');
            break;
        case 0x1190: // sts_measurement
            decoder.setNameAndVersion('sts_measurement', 0);
            decoder.pull('timestamp', 'short_timestamp');
            decoder.pullEnum('sts_status', enums.sts_status_v0);
            decoder.pull('sts_spl_db', 'float16');
            decoder.pull('sts_condensate_temperature', 'float16', '', 'celsius');
            decoder.pull('sts_ambient_temperature', 'float16', '', 'celsius');
            decoder.pullContext('rfu', 'uint5');
            break;
        case 0x11b0: // sts_calibration_values
            decoder.setNameAndVersion('sts_calibration_values', 0);
            decoder.pull('sts_calibration_spl_db_leaking_threshold', 'float16');
            decoder.pull('sts_calibration_temperature_difference_threshold_blocked', 'uint8', '', 'celsius_difference');
            decoder.pull('sts_calibration_f_min', 'uint7');
            decoder.pull('sts_calibration_f_max', 'uint7');
            decoder.pullContext('rfu', 'uint2');
            break;
        default:
            throw new Error("Unknown message fPort: ".concat(input.fPort, ", id: ").concat(message_id, ", version: ").concat(message_version));
    }
    if (!decoder.isFinished()) {
        throw new Error('Payload has not been decoded completely');
    }
    var _result = decoder.getResult();
    return {
        data: _result.data,
        units: _result.units,
        context: decoder.getContext()
    };
}
function decodeConfig(fieldId, groupName, decoder) {
    var group = configGroups[groupName];
    if (group !== undefined) {
        var configType = decoder.pullEnumWithId(fieldId + '.type', enumByName[group[0]]);
        var configVersion = decoder.pull(fieldId + '.version', group[1]);
        var configKey = configType.name + '-' + configVersion;
        if (group[3].indexOf(configKey) < 0) {
            throw new Error("Unknown ".concat(groupName, " type: ").concat(configType.name, " (").concat(configType.id, "), version: ").concat(configVersion));
        }
        var fields = configFields[configKey];
        for (var i = 0; i < fields.length; i++) {
            var path = fieldId + '.' + fields[i][0];
            var type = fields[i][1];
            var flags = fields[i][2];
            if (flags & 1) {
                decoder.pullEnum(path, enumByName[type]);
            }
            else if (flags & 2) {
                decodeConfig(path, type, decoder);
            }
            else if (flags & 4) {
                decoder.pullHex(path, type);
            }
            else if (flags & 8) {
                decoder.pullContext(path, type);
            }
            else {
                decoder.pull(path, type);
            }
        }
    }
    return decoder.getResult();
}
function encodeConfig(encoder, fieldId, configGroup) {
    var configVersion = encoder.getValue(fieldId + '.version');
    var configType = encoder.getValue(fieldId + '.type');
    var group = configGroups[configGroup];
    if (group === undefined) {
        throw new Error("Unknown configuration group: ".concat(configGroup));
    }
    encoder.pushEnum(fieldId + '.type', enumByName[group[0]]);
    encoder.writeBits(configVersion, group[2]);
    var fields = configFields[configType + '-' + configVersion];
    if (fields === undefined) {
        throw new Error("Unknown configuration: ".concat(configType, " version: ").concat(configVersion));
    }
    for (var i = 0; i < fields.length; i++) {
        var id = fields[i][0];
        var type = fields[i][1];
        var flags = fields[i][2];
        if (flags & 8 && flags & 1) {
            encoder.pushEnum(fieldId + id, enumByName[type]);
        }
        else if (flags & 8) {
            encoder.pushContext(fieldId + id, type);
        }
        else if (flags & 16) {
            throw new Error('Encoding of downlink[] is not supported');
        }
        else if (flags & 1) {
            encoder.pushEnum(fieldId + '.' + id, enumByName[type]);
        }
        else if (flags & 2) {
            encodeConfig(encoder, fieldId + '.' + id, type);
        }
        else {
            encoder.pushType(fieldId + '.' + id, type);
        }
    }
}
function decodeDownlink(input) {
    var decoder = new Decoder(TypeCodec_TypeCodec.getInstance(), input);
    var message_id = decoder.readBits(4);
    var message_version = decoder.readBits(4);
    switch ((input.fPort << 8) | (message_id << 4) | message_version) {
        // configuration_update_request FPort: 11 ID: 0 v0
        case 0xb00:
            decoder.setNameAndVersion('configuration_update_request', 0);
            decoder.pullHex('tag', 'uint32');
            decodeConfig('payload', 'device_configuration', decoder);
            break;
        // schedule_update_request FPort: 11 ID: 2 v0
        case 0xb20:
            decoder.setNameAndVersion('schedule_update_request', 0);
            decoder.pull('slot', 'uint4');
            decoder.pullEnum('command', enums.schedule_set_command_v0);
            decoder.pull('timing', 'timing_v0');
            decoder.pull('triggered_on_button_press', 'bool');
            decoder.pull('send', 'bool');
            decoder.pullContext('rfu', 'uint2');
            decodeConfig('task', 'schedule_settings', decoder);
            break;
        // schedule_update_request FPort: 11 ID: 2 v1
        case 0xb21:
            decoder.setNameAndVersion('schedule_update_request', 1);
            decoder.pull('slot', 'uint4');
            decoder.pullEnum('command', enums.schedule_set_command_v0);
            decoder.pull('timing', 'timing_v1');
            decoder.pull('triggered_on_button_press', 'bool');
            decoder.pull('send', 'bool');
            decoder.pullContext('rfu', 'uint2');
            decodeConfig('task', 'schedule_settings', decoder);
            break;
        default:
            throw new Error("Unknown message fPort: ".concat(input.fPort, ", id: ").concat(message_id, ", version: ").concat(message_version));
    }
    if (decoder.remainingBits() >= 8) {
        throw new Error('Payload has not been decoded completely');
    }
    return decoder.getResult(true);
}
function encodeDownlink(input) {
    var result = {};
    var encoder = new Encoder(input);
    var msgName = encoder.getName();
    var msgVersion = encoder.getVersion();
    switch (msgName + '-' + msgVersion) {
        case 'transmitter_battery_reset_request-0':
            result.fPort = 14;
            encoder.writeBits(3, 4);
            encoder.writeBits(0, 4);
            encoder.pushType('magic_value', 'uint16');
            break;
        case 'transmitter_battery_reset_request-1':
            result.fPort = 14;
            encoder.writeBits(3, 4);
            encoder.writeBits(1, 4);
            encoder.pushType('magic_value', 'uint16');
            encoder.pushType('clear_retained_data', 'bool');
            encoder.pushContext('rfu', 'uint7');
            break;
        case 'configuration_update_request-0':
            result.fPort = 11;
            encoder.writeBits(0, 4);
            encoder.writeBits(0, 4);
            encoder.pushType('tag', 'uint32');
            encodeConfig(encoder, 'payload', 'device_configuration');
            break;
        case 'configuration_read_request-0':
            result.fPort = 11;
            encoder.writeBits(1, 4);
            encoder.writeBits(0, 4);
            encoder.pushType('time_to_transmit_min', 'pfloat15');
            encoder.pushType('transmitter', 'bool');
            encoder.pushType('sensor', 'bool');
            encoder.pushType('schedule', 'bool');
            break;
        case 'schedule_update_request-0':
            result.fPort = 11;
            encoder.writeBits(2, 4);
            encoder.writeBits(0, 4);
            encoder.pushType('slot', 'uint4');
            encoder.pushEnum('command', enums['schedule_set_command_v0']);
            encoder.pushType('timing', 'timing_v0');
            encoder.pushType('triggered_on_button_press', 'bool');
            encoder.pushType('send', 'bool');
            encoder.pushContext('rfu', 'uint2');
            encodeConfig(encoder, 'task', 'schedule_settings');
            break;
        case 'schedule_update_request-1':
            result.fPort = 11;
            encoder.writeBits(2, 4);
            encoder.writeBits(1, 4);
            encoder.pushType('slot', 'uint4');
            encoder.pushEnum('command', enums['schedule_set_command_v0']);
            encoder.pushType('timing', 'timing_v1');
            encoder.pushType('triggered_on_button_press', 'bool');
            encoder.pushType('send', 'bool');
            encoder.pushContext('rfu', 'uint2');
            encodeConfig(encoder, 'task', 'schedule_settings');
            break;
        case 'fragmented_uplink_stop-0':
            result.fPort = 12;
            encoder.writeBits(2, 4);
            encoder.writeBits(0, 4);
            break;
        case 'past_measurement_request-0':
            result.fPort = 14;
            encoder.writeBits(0, 4);
            encoder.writeBits(0, 4);
            encoder.pushType('timestamp', 'timestamp');
            break;
        case 'factory_reset_request-0':
            result.fPort = 14;
            encoder.writeBits(2, 4);
            encoder.writeBits(0, 4);
            encoder.pushType('magic_value', 'uint16');
            break;
        default:
            throw new Error("Unknown message: ".concat(msgName, ", version: ").concat(msgVersion));
    }
    result.bytes = encoder.result();
    return result;
}

;// CONCATENATED MODULE: ./src/devices/vb_v4.ts




var vb_v4_decodeUplink = function (input) {
    return genericDecodeUplink(input, decodeUplink);
};
var vb_v4_encodeDownlink = function (input) {
    return genericEncodeDownlink(input, encodeDownlink);
};
var vb_v4_decodeDownlink = function (input) {
    return genericDecodeDownlink(input, decodeDownlink);
};
// ChirpStack v3 interface
function Decode(fPort, bytes) {
    var input = {
        bytes: bytes,
        fPort: fPort,
        recvTime: new Date()
    };
    var result = vb_v4_decodeUplink(input);
    if (result.errors !== undefined && result.errors.length > 0) {
        throw new Error(result.errors.join(', '));
    }
    return result.data;
}
// The Things Network v2 interface
var vb_v4_Decoder = function (bytes, fPort) {
    return Decode(fPort, bytes);
};
/**
 * Decoder for plain HEX string
 */
function DecodeHexString(fPort, hex_string) {
    return Decode(fPort, byteArrayFromHexString(hex_string));
}
/**
 * Entry point for ChirpStack v3 interface
 */
function Encode(fPort, obj) {
    var input = {
        data: obj
    };
    var result = vb_v4_encodeDownlink(input);
    if (result.errors !== undefined && result.errors.length > 0) {
        throw new Error(result.errors.join(', '));
    }
    if (result.fPort !== fPort) {
        throw new Error('Input fPort does not match the encoded message');
    }
    return result.bytes;
}
/* harmony default export */ var vb_v4 = ({
    decodeUplink: vb_v4_decodeUplink,
    encodeDownlink: vb_v4_encodeDownlink,
    decodeDownlink: vb_v4_decodeDownlink,
    Decode: Decode,
    Decoder: vb_v4_Decoder,
    DecodeHexString: DecodeHexString,
    Encode: Encode
});

driver = __webpack_exports__;
/******/ })()
;// Export it for NodeJS if available
if (typeof exports != 'undefined') {
  for (var name in driver.default) {
    exports[name] = driver.default[name];
  }
}

/*
 * LoRaWan Payload Codec interface
 *
 * @reference ts013-1-0-0-payload-codec-api.pdf
 */
function decodeUplink(input) {
  return driver.default.decodeUplink(input);
}

function encodeDownlink(input) {
  return driver.default.encodeDownlink(input);
}

function decodeDownlink(input) {
  return driver.default.decodeDownlink(input);
}

/**
 * Entry point for ChirpStack v3 interface
 */
function Encode(fPort, obj) {
  return driver.default.Encode(fPort, obj);
}
function Decode(fPort, bytes) {
  return driver.default.Decode(fPort, bytes);
}

/**
 * Entry point for ThingsNetwork v2 interface
 */
function Encoder(obj, fPort) {
  return Encode(fPort, obj);
}
function Decoder(bytes, fPort) {
  return Decode(fPort, bytes);
}

/**
 * Decoder for plain HEX string
 */
function DecodeHexString(fPort, hex_string) {
  return driver.default.DecodeHexString(fPort, hex_string);
}

//# sourceMappingURL=vb_v4-plain-9937c2f.js.map