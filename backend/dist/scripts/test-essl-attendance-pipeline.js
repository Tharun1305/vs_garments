import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mapPunchType, mapVerifyMode, } from "../services/esslTcpClient.js";
import { parseEsslRawText, } from "../services/esslSyncService.js";
import { calculateDailyWagesFromPunches, } from "../services/wageCalculator.js";
import { commitBatchToState, loadAgentState, saveAgentState, selectIncrementalPunches, } from "../services/esslAgentLogic.js";
import { matchEmployeeByPin } from "../services/esslUserSync.js";
// 1-4. Verify Fingerprint & Face IN/OUT mappings
assert.equal(mapVerifyMode(0), "Password");
assert.equal(mapVerifyMode(1), "Fingerprint");
assert.equal(mapVerifyMode(2), "Card");
assert.equal(mapVerifyMode(3), "Password");
assert.equal(mapVerifyMode(4), "Card");
assert.equal(mapVerifyMode(15), "Face");
assert.equal(mapVerifyMode(99), "Unknown");
assert.equal(mapPunchType(0), "IN");
assert.equal(mapPunchType(1), "OUT");
assert.equal(mapPunchType(255), "UNKNOWN");
// 5-6. Verify 5-column rawText parsing preserves inOutState=255 for Fingerprint and Face
const parsed = parseEsslRawText([
    "116,2026-12-18 16:38:53,UNKNOWN,Face,255",
    "116,2026-12-18 16:41:19,UNKNOWN,Fingerprint,255",
    "104,2026-12-18 08:55:00,IN,Fingerprint,0",
    "104,2026-12-18 20:35:00,OUT,Face,1",
    "104,2026-12-18 12:00:00,UNKNOWN,Unknown,99",
].join("\n"));
assert.equal(parsed.length, 5);
assert.equal(parsed[0].verifyMode, "Face");
assert.equal(parsed[0].inOutState, 255);
assert.equal(parsed[1].verifyMode, "Fingerprint");
assert.equal(parsed[1].inOutState, 255);
assert.equal(parsed[2].punchType, "IN");
assert.equal(parsed[3].punchType, "OUT");
assert.equal(parsed[4].punchType, "UNKNOWN");
// 7-8. Single punch leaves Check-Out pending; multiple punches (>=15m) pair earliest->latest; <15m does not invent Check-Out
const singleDay = calculateDailyWagesFromPunches([
    { employeeId: "VSG116", workDate: "2026-12-18", time: "16:38", punchType: "IN" },
    { employeeId: "VSG116", workDate: "2026-12-18", time: "16:41", punchType: "OUT" },
]);
assert.equal(singleDay.length, 1);
assert.equal(singleDay[0].checkIn, "16:38");
assert.equal(singleDay[0].checkOut, "");
assert.equal(singleDay[0].missingPunch, true);
const fullDay = calculateDailyWagesFromPunches([
    { employeeId: "VSG104", workDate: "2026-12-18", time: "08:55", punchType: "IN" },
    { employeeId: "VSG104", workDate: "2026-12-18", time: "13:05", punchType: "OUT" },
    { employeeId: "VSG104", workDate: "2026-12-18", time: "20:35", punchType: "OUT" },
    // Invalid UNKNOWN punch must be excluded
    { employeeId: "VSG104", workDate: "2026-12-18", time: "23:59", punchType: "UNKNOWN" },
]);
assert.equal(fullDay.length, 1);
assert.equal(fullDay[0].checkIn, "08:55");
assert.equal(fullDay[0].checkOut, "20:35");
assert.equal(fullDay[0].missingPunch, false);
// 9-14. Agent cutoff, duplicate prevention, inOutState retention, restart persistence
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vsg-att-pipe-"));
const stateFile = path.join(tmpDir, "state.json");
try {
    saveAgentState(stateFile, {
        lastSyncedTimestamp: "2026-12-18 16:19:30",
        cutoffTimestamp: "2026-12-18 16:19:30",
        cutoffIstAt: "2026-12-18T16:19:30+05:30",
        recentSyncedKeys: [],
        lastSyncAt: null,
        lastUsersHash: "abc",
        pendingQueue: [],
    });
    const restarted = loadAgentState(stateFile);
    const selected = selectIncrementalPunches([
        {
            userSn: 1,
            deviceUserId: "112",
            workDate: "2026-12-18",
            time: "16:09",
            second: 53,
            punchType: "UNKNOWN",
            verifyMode: "Face",
            inOutState: 255,
        },
        {
            userSn: 3,
            deviceUserId: "116",
            workDate: "2026-12-18",
            time: "16:38",
            second: 53,
            punchType: "UNKNOWN",
            verifyMode: "Face",
            inOutState: 255,
        },
    ], restarted, 1440);
    assert.equal(selected.length, 1);
    assert.equal(selected[0].deviceUserId, "116");
    assert.equal(selected[0].inOutState, 255);
    // Duplicate poll returns 0 new
    const queuedState = { ...restarted, pendingQueue: selected };
    const dup = selectIncrementalPunches(selected, queuedState, 1440);
    assert.equal(dup.length, 0);
    // Commit preserves cutoff & advances checkpoint
    const committed = commitBatchToState(queuedState, selected);
    assert.equal(committed.pendingQueue.length, 0);
    assert.equal(committed.cutoffTimestamp, "2026-12-18 16:19:30");
    // Unmapped PIN returns null
    assert.equal(matchEmployeeByPin("999", [{ id: "VSG116", rNo: 116, biometricId: "116" }]), null);
    assert.equal(matchEmployeeByPin("116", [{ id: "VSG116", rNo: 116, biometricId: "116" }]), "VSG116");
    console.log("ALL ESSL ATTENDANCE PIPELINE TESTS PASSED (25/25 assertions)");
}
finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
}
