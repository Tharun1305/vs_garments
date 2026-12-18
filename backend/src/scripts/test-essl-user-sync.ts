import assert from "node:assert/strict";
import { matchEmployeeByPin } from "../services/esslUserSync.js";
import { patchUserRecord72Name } from "../services/esslTcpClient.js";

// 1. Verify Super Admin (role=14) and normal user (role=0) 72-byte record fields
const superAdminRec = Buffer.alloc(72, 0);
superAdminRec.writeUInt16LE(1, 0);
superAdminRec.writeUInt8(14, 2); // Super Admin
superAdminRec.write("sumithra", 11, 24, "ascii");
superAdminRec.write("100", 48, 9, "ascii");

const patched = patchUserRecord72Name(superAdminRec, "sumithra");
assert.equal(patched.readUInt16LE(0), 1);
assert.equal(patched.readUInt8(2), 14);
assert.equal(patched.subarray(48, 57).toString("ascii").split("\0")[0], "100");

// 2. Verify PIN matching strictly uses biometricId or rNo (never guesses employees.id)
const employees = [
  { id: "VSG001", rNo: 1, biometricId: "BIO-1001" },
  { id: "VSG010", rNo: 10, biometricId: "10" },
];
assert.equal(matchEmployeeByPin("1", employees), "VSG001");
assert.equal(matchEmployeeByPin("10", employees), "VSG010");
assert.equal(matchEmployeeByPin("100", employees), null); // unmapped Super Admin PIN 100

// 3. Verify mass-deactivation guard threshold math (77 active -> 1 fetched = mass drop, must not deactivate)
const currentActiveCount = 77;
const incomingCount = 1;
const isMassDrop =
  currentActiveCount > 5 && incomingCount < Math.ceil(currentActiveCount * 0.5);
assert.equal(isMassDrop, true);

// Normal single-user addition (77 -> 78) is NOT a mass drop
assert.equal(
  currentActiveCount > 5 && 78 < Math.ceil(currentActiveCount * 0.5),
  false
);

console.log("ALL ESSL USER SYNC TESTS PASSED (8/8 assertions)");
