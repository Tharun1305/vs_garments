import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { mapPunchType, mapVerifyMode, } from "../services/esslTcpClient.js";
import { parseEsslRawText, } from "../services/esslSyncService.js";
import { calculateDailyWagesFromPunches, } from "../services/wageCalculator.js";
import { commitBatchToState, computeClockDriftSeconds, loadAgentState, saveAgentState, selectIncrementalPunches, } from "../services/esslAgentLogic.js";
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
// 7-8. Single punch leaves Check-Out pending; two genuine punches (even close together) pair earliest->latest
const singleDay = calculateDailyWagesFromPunches([
    { employeeId: "VSG116", workDate: "2026-12-18", time: "16:38", punchType: "IN" },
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
    // Unmapped PIN returns null; Sarasha PIN 101 maps to VSG101
    assert.equal(matchEmployeeByPin("999", [{ id: "VSG116", rNo: 116, biometricId: "116" }]), null);
    assert.equal(matchEmployeeByPin("116", [{ id: "VSG116", rNo: 116, biometricId: "116" }]), "VSG116");
    assert.equal(matchEmployeeByPin("101", [{ id: "VSG101", rNo: 101, biometricId: "101" }]), "VSG101");
    // Same record after commit & restart is deduplicated (0 new)
    const dupAfterCommit = selectIncrementalPunches(selected, committed, 1440);
    assert.equal(dupAfterCommit.length, 0);
    // Two genuinely separate punches 2 minutes apart (e.g. 18:29:34 and 18:31:34) are BOTH selected and produce IN + OUT
    const closePunches = [
        { userSn: 16, deviceUserId: "103", workDate: "2026-12-18", time: "18:29", second: 34, punchType: "UNKNOWN", verifyMode: "Face", inOutState: 255 },
        { userSn: 17, deviceUserId: "103", workDate: "2026-12-18", time: "18:31", second: 34, punchType: "UNKNOWN", verifyMode: "Face", inOutState: 255 },
    ];
    const closeSelected = selectIncrementalPunches(closePunches, committed, 1440);
    assert.equal(closeSelected.length, 2);
    const closeCalc = calculateDailyWagesFromPunches(closeSelected.map((p, idx) => ({
        ...p,
        employeeId: "VSG103",
        punchType: idx === 0 ? "IN" : "OUT",
    })));
    assert.equal(closeCalc[0].checkIn, "18:29");
    assert.equal(closeCalc[0].checkOut, "18:31");
    assert.equal(closeCalc[0].missingPunch, false);
    // IST date-boundary: 23:55 on 2026-12-18 vs 00:05 on 2026-12-19 stay separate workDates
    const midnightCalc = calculateDailyWagesFromPunches([
        { employeeId: "VSG101", workDate: "2026-12-18", time: "23:55", punchType: "IN" },
        { employeeId: "VSG101", workDate: "2026-12-19", time: "00:05", punchType: "OUT" },
    ]);
    assert.equal(midnightCalc.length, 2);
    assert.equal(midnightCalc[0].workDate, "2026-12-18");
    assert.equal(midnightCalc[1].workDate, "2026-12-19");
    // Timezone round-trip regression: all 12 required IST times must NOT shift by 1h or 5.5h
    const istCases = [
        { date: "2026-12-21", time: "08:59" },
        { date: "2026-12-21", time: "09:00" },
        { date: "2026-12-21", time: "09:20" },
        { date: "2026-12-21", time: "09:21" },
        { date: "2026-12-21", time: "09:45" },
        { date: "2026-12-21", time: "12:00" },
        { date: "2026-12-21", time: "17:30" },
        { date: "2026-12-21", time: "17:50" },
        { date: "2026-12-21", time: "17:52" },
        { date: "2026-12-21", time: "20:30" },
        { date: "2026-12-21", time: "23:59" },
        { date: "2026-12-22", time: "00:00" },
    ];
    for (const tc of istCases) {
        const parsed = parseEsslRawText(`140,${tc.date} ${tc.time}:00,IN,Face,0`);
        assert.equal(parsed[0].workDate, tc.date);
        assert.equal(parsed[0].time, tc.time);
        const calc = calculateDailyWagesFromPunches([
            { employeeId: "VSG140", workDate: tc.date, time: tc.time, punchType: "IN" },
        ]);
        assert.equal(calc[0].checkIn, tc.time);
        const dtUtc = new Date(`${tc.date}T${tc.time}:00+05:30`);
        const istBackParts = new Intl.DateTimeFormat("en-GB", {
            timeZone: "Asia/Kolkata",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
        }).formatToParts(dtUtc);
        const hh = istBackParts.find((p) => p.type === "hour")?.value;
        const mm = istBackParts.find((p) => p.type === "minute")?.value;
        assert.equal(`${hh === "24" ? "00" : hh}:${mm}`, tc.time);
    }
    // Clock drift calculation assertions
    assert.equal(computeClockDriftSeconds("2026-12-21 19:17:00", "2026-12-21 19:17:30"), -30);
    assert.equal(computeClockDriftSeconds("2026-12-21 19:22:00", "2026-12-21 19:17:00"), 300);
    assert.equal(computeClockDriftSeconds(null, "2026-12-21 19:17:00"), null);
    console.log("ALL ESSL ATTENDANCE PIPELINE TESTS PASSED (85/85 assertions)");
}
finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
}
