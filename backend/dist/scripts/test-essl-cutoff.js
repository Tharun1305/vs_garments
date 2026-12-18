import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { commitBatchToState, loadAgentState, resetAgentStateWithCutoff, saveAgentState, selectIncrementalPunches, } from "../services/esslAgentLogic.js";
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vsg-cutoff-test-"));
const stateFile = path.join(tmpDir, "essl-agent-state.json");
const archiveDir = path.join(tmpDir, "archive");
try {
    // 1. Seed old state with historical pendingQueue and users hash
    saveAgentState(stateFile, {
        lastSyncedTimestamp: "2025-03-19 09:07:17",
        cutoffTimestamp: null,
        cutoffIstAt: null,
        recentSyncedKeys: ["1|2025-03-19 09:07:17|1"],
        lastSyncAt: "2026-12-12T13:38:36.302Z",
        lastUsersHash: "bed3f277be71",
        pendingQueue: [
            {
                recordKey: "1|2026-12-14 10:00:00|100",
                userSn: 100,
                deviceUserId: "1",
                workDate: "2026-12-14",
                time: "10:00",
                second: 0,
                punchType: "IN",
                verifyMode: "Fingerprint",
            },
        ],
    });
    // 2. Apply fresh cutoff & verify archival backup + preserved lastUsersHash
    const resetRes = resetAgentStateWithCutoff(stateFile, archiveDir, {
        cutoffTimestamp: "2026-12-14 18:20:00",
        cutoffIstAt: "2026-12-14T18:20:00+05:30",
    });
    assert.equal(resetRes.discardedCount, 1);
    assert.equal(fs.existsSync(resetRes.backupFile), true);
    assert.equal(resetRes.state.pendingQueue.length, 0);
    assert.equal(resetRes.state.lastUsersHash, "bed3f277be71");
    assert.equal(resetRes.state.cutoffTimestamp, "2026-12-14 18:20:00");
    // 3. Simulate agent restart and verify 24h overlap cannot re-import pre-cutoff punches
    const reloaded = loadAgentState(stateFile);
    const selected = selectIncrementalPunches([
        {
            userSn: 101,
            deviceUserId: "1",
            workDate: "2026-12-14",
            time: "09:00",
            second: 0,
            punchType: "IN",
            verifyMode: "Fingerprint",
        },
        {
            userSn: 102,
            deviceUserId: "1",
            workDate: "2026-12-14",
            time: "18:19",
            second: 59,
            punchType: "IN",
            verifyMode: "Fingerprint",
        },
        {
            userSn: 103,
            deviceUserId: "1",
            workDate: "2026-12-14",
            time: "18:20",
            second: 5,
            punchType: "IN",
            verifyMode: "Fingerprint",
        },
    ], reloaded, 1440);
    assert.equal(selected.length, 1);
    assert.equal(selected[0].userSn, 103);
    // 4. Verify commitBatchToState preserves cutoffTimestamp & cutoffIstAt
    const committed = commitBatchToState(reloaded, selected);
    assert.equal(committed.cutoffTimestamp, "2026-12-14 18:20:00");
    assert.equal(committed.cutoffIstAt, "2026-12-14T18:20:00+05:30");
    assert.equal(committed.lastSyncedTimestamp, "2026-12-14 18:20:05");
    console.log("ALL ESSL CUTOFF TESTS PASSED (4/4 assertions)");
}
finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
}
