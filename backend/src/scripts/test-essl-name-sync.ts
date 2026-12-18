import assert from "node:assert/strict";
import {
  patchUserRecord72Name,
  sanitizeDeviceAsciiName,
} from "../services/esslTcpClient.js";

// Build a realistic 72-byte eSSL X2008 user record matching hardware capture
const raw = Buffer.alloc(72, 0);
raw.writeUInt16LE(1, 0); // uid = 1
raw.writeUInt8(14, 2); // role = 14 (Super Admin)
raw.write("1234", 3, 8, "ascii"); // password bytes 3..10
raw.write("Old Name", 11, 24, "ascii"); // name bytes 11..34
raw.writeUInt32LE(98765432, 35); // cardNumber bytes 35..38
Buffer.from("010000010000000000", "hex").copy(raw, 39); // group/tz bytes 39..47
raw.write("1", 48, 9, "ascii"); // userId (PIN) bytes 48..56

// 1. Verify sanitizeDeviceAsciiName truncates safely to 23 ASCII chars
assert.equal(sanitizeDeviceAsciiName("  Sarash   Akka  "), "Sarash Akka");
assert.equal(
  sanitizeDeviceAsciiName("Very Long Employee Name Exceeding Limit").length,
  23
);

// 2. Verify patchUserRecord72Name updates ONLY bytes 11..34 and preserves everything else byte-for-byte
const patched = patchUserRecord72Name(raw, "Sarash Akka");
assert.equal(patched.length, 72);
assert.equal(patched.readUInt16LE(0), 1); // uid preserved
assert.equal(patched.readUInt8(2), 14); // role preserved
assert.equal(patched.subarray(3, 11).equals(raw.subarray(3, 11)), true); // password preserved
assert.equal(patched.subarray(11, 35).toString("ascii").split("\0")[0], "Sarash Akka");
assert.equal(patched.readUInt32LE(35), 98765432); // cardNumber preserved
assert.equal(patched.subarray(39, 48).equals(raw.subarray(39, 48)), true); // group/tz preserved
assert.equal(patched.subarray(48, 57).equals(raw.subarray(48, 57)), true); // PIN preserved
assert.equal(patched.subarray(57, 72).equals(raw.subarray(57, 72)), true); // tail preserved

// 3. Verify original buffer is never mutated
assert.equal(raw.subarray(11, 35).toString("ascii").split("\0")[0], "Old Name");

console.log("ALL ESSL NAME SYNC TESTS PASSED (11/11 assertions)");
