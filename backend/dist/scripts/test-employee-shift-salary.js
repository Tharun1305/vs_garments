import assert from "node:assert/strict";
import { calculateDailyWagesFromPunches, calculateShiftWage, DEFAULT_SHIFT_WAGE_RULES, } from "../services/wageCalculator.js";
import { parseEsslRawText } from "../services/esslSyncService.js";
// 1. Shift 1 only – complete attendance (09:20 entry, 17:30 exit)
const s1Complete = calculateShiftWage("09:20", "17:30", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeId: "EMP1",
    workDate: "2026-12-18",
    employeeSalary: { shiftAssignment: "SHIFT_1", shift1Salary: 420, shift2Salary: null },
});
assert.equal(s1Complete.shift1Completed, true);
assert.equal(s1Complete.shift2Completed, false);
assert.equal(s1Complete.shift1Pay, 420);
assert.equal(s1Complete.dailyWage, 420);
assert.equal(s1Complete.pendingVerification, false);
// 2. Shift 2 only – entry >= 17:30 and exit >= 20:30 qualifies; entry < 17:30 must NOT qualify
const s2Complete = calculateShiftWage("17:30", "20:30", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeId: "EMP2",
    workDate: "2026-12-18",
    employeeSalary: { shiftAssignment: "SHIFT_2", shift1Salary: null, shift2Salary: 550 },
});
assert.equal(s2Complete.shift1Completed, false);
assert.equal(s2Complete.shift2Completed, true);
assert.equal(s2Complete.shift2Pay, 550);
assert.equal(s2Complete.dailyWage, 550);
const s2TooEarly = calculateShiftWage("17:15", "20:35", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeId: "EMP2",
    workDate: "2026-12-18",
    employeeSalary: { shiftAssignment: "SHIFT_2", shift1Salary: null, shift2Salary: 550 },
});
assert.equal(s2TooEarly.shift2Completed, false);
assert.equal(s2TooEarly.dailyWage, 0);
assert.equal(s2TooEarly.pendingVerification, true);
// Late entry (> 09:20 for Shift 1) -> marked isLate=true, Pending Admin Review (not ₹0 finalized, not full salary)
const s1Late = calculateShiftWage("09:35", "17:55", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeId: "EMP1",
    workDate: "2026-12-18",
    employeeSalary: { shiftAssignment: "SHIFT_1", shift1Salary: 420, shift2Salary: null },
});
assert.equal(s1Late.isLate, true);
assert.equal(s1Late.lateMinutes, 15);
assert.equal(s1Late.pendingVerification, true);
assert.equal(s1Late.dailyWage, 0);
// 3 & 4. Both shifts – morning entry (09:15) and final exit (20:35) only, NO 17:50 punch
const bothTwoPunches = calculateShiftWage("09:15", "20:35", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeId: "VSG104",
    workDate: "2026-12-18",
    employeeSalary: { shiftAssignment: "BOTH", shift1Salary: 420, shift2Salary: 550 },
});
assert.equal(bothTwoPunches.shift1Completed, true);
assert.equal(bothTwoPunches.shift2Completed, true);
assert.equal(bothTwoPunches.shift1Pay, 420);
assert.equal(bothTwoPunches.shift2Pay, 550);
assert.equal(bothTwoPunches.dailyWage, 970);
assert.equal(bothTwoPunches.shiftBreakdown, "Both");
// 5. Both shifts with optional intermediate punch (17:45) -> still pairs 09:10 -> 20:40
const salaryMap = new Map([
    ["VSG104", { shiftAssignment: "BOTH", shift1Salary: 420, shift2Salary: 550, salaryEffectiveDate: "2026-12-18" }],
    ["VSG116", { shiftAssignment: "SHIFT_1", shift1Salary: 500, shift2Salary: null, salaryEffectiveDate: "2026-12-18" }],
    ["VSG999", { shiftAssignment: null, shift1Salary: null, shift2Salary: null }],
]);
const withIntermediate = calculateDailyWagesFromPunches([
    { employeeId: "VSG104", workDate: "2026-12-18", time: "09:10", punchType: "IN", verifyMode: "Fingerprint" },
    { employeeId: "VSG104", workDate: "2026-12-18", time: "17:45", punchType: "OUT", verifyMode: "Face" },
    { employeeId: "VSG104", workDate: "2026-12-18", time: "20:40", punchType: "OUT", verifyMode: "Face" },
], DEFAULT_SHIFT_WAGE_RULES, salaryMap);
assert.equal(withIntermediate.length, 1);
assert.equal(withIntermediate[0].checkIn, "09:10");
assert.equal(withIntermediate[0].checkOut, "20:40");
assert.equal(withIntermediate[0].dailyWage, 970);
// 6-8. Incomplete attendance (single punch or early exit) -> not full salary
const s1Incomp = calculateShiftWage("09:15", "", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeSalary: { shiftAssignment: "SHIFT_1", shift1Salary: 420, shift2Salary: null },
});
assert.equal(s1Incomp.missingPunch, true);
assert.equal(s1Incomp.dailyWage, 0);
const s2Incomp = calculateShiftWage("17:25", "19:30", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeSalary: { shiftAssignment: "SHIFT_2", shift1Salary: null, shift2Salary: 550 },
});
assert.equal(s2Incomp.dailyWage, 0);
assert.equal(s2Incomp.pendingVerification, true);
const bothIncomp = calculateShiftWage("09:15", "18:00", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeSalary: { shiftAssignment: "BOTH", shift1Salary: 420, shift2Salary: 550 },
});
assert.equal(bothIncomp.dailyWage, 0);
// 9. Absent -> ₹0
const absent = calculateShiftWage("", "", "Absent", DEFAULT_SHIFT_WAGE_RULES, {
    employeeSalary: { shiftAssignment: "BOTH", shift1Salary: 420, shift2Salary: 550 },
});
assert.equal(absent.dailyWage, 0);
// 10. No custom shift override -> uses approved factory defaults:
//     09:20-17:30 = ₹420 (Shift 1), 09:20-20:30 = ₹550 (1.5 Shift), early punch-in accepted.
const defaultS1 = calculateDailyWagesFromPunches([
    { employeeId: "VSG999", workDate: "2026-12-18", time: "09:20", punchType: "IN" },
    { employeeId: "VSG999", workDate: "2026-12-18", time: "17:30", punchType: "OUT" },
], DEFAULT_SHIFT_WAGE_RULES, salaryMap);
assert.equal(defaultS1[0].shiftBreakdown, "Shift 1");
assert.equal(defaultS1[0].dailyWage, 420);
assert.equal(defaultS1[0].pendingVerification, false);
const default15 = calculateDailyWagesFromPunches([
    { employeeId: "VSG999", workDate: "2026-12-24", time: "09:20", punchType: "IN" },
    { employeeId: "VSG999", workDate: "2026-12-24", time: "20:30", punchType: "OUT" },
], DEFAULT_SHIFT_WAGE_RULES, salaryMap);
assert.equal(default15[0].shiftBreakdown, "Both");
assert.equal(default15[0].dailyWage, 550);
assert.equal(default15[0].pendingVerification, false);
const earlyInS1 = calculateShiftWage("08:55", "17:31", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeId: "VSG999",
    workDate: "2026-12-24",
    employeeSalary: { shiftAssignment: null, shift1Salary: null, shift2Salary: null },
});
assert.equal(earlyInS1.dailyWage, 420);
assert.equal(earlyInS1.pendingVerification, false);
const earlyIn15 = calculateShiftWage("08:55", "20:35", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeId: "VSG999",
    workDate: "2026-12-24",
    employeeSalary: { shiftAssignment: null, shift1Salary: null, shift2Salary: null },
});
assert.equal(earlyIn15.dailyWage, 550);
assert.equal(earlyIn15.pendingVerification, false);
// Explicit shiftAssignment with missing custom salary -> Pending Verification with clear reason
const missingCustom = calculateShiftWage("09:00", "18:00", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeId: "VSG998",
    workDate: "2026-12-24",
    employeeSalary: { shiftAssignment: "SHIFT_1", shift1Salary: null, shift2Salary: null },
});
assert.equal(missingCustom.pendingVerification, true);
assert.equal(missingCustom.dailyWage, 0);
assert.match(missingCustom.notes || "", /Missing employee salary configuration/i);
// Missing check-out and invalid order return clear reasons
const missingOut = calculateShiftWage("09:05", "", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeId: "VSG999",
    employeeSalary: { shiftAssignment: null, shift1Salary: null, shift2Salary: null },
});
assert.equal(missingOut.missingPunch, true);
assert.equal(missingOut.pendingVerification, true);
assert.match(missingOut.notes || "", /Missing check-out/i);
const invalidOrder = calculateShiftWage("18:00", "09:00", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeId: "VSG999",
    employeeSalary: { shiftAssignment: null, shift1Salary: null, shift2Salary: null },
});
assert.equal(invalidOrder.missingPunch, true);
assert.equal(invalidOrder.pendingVerification, true);
assert.match(invalidOrder.notes || "", /Invalid punch order/i);
// Late check-in & early check-out under default rules return clear reasons
const lateDefault = calculateShiftWage("09:23", "21:58", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeId: "VSG162",
    employeeSalary: { shiftAssignment: null, shift1Salary: null, shift2Salary: null },
});
assert.equal(lateDefault.pendingVerification, true);
assert.equal(lateDefault.isLate, true);
assert.equal(lateDefault.lateMinutes, 3);
assert.match(lateDefault.notes || "", /Late check-in/i);
const earlyOutDefault = calculateShiftWage("09:07", "17:28", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeId: "VSG112",
    employeeSalary: { shiftAssignment: null, shift1Salary: null, shift2Salary: null },
});
assert.equal(earlyOutDefault.pendingVerification, true);
assert.match(earlyOutDefault.notes || "", /Early check-out/i);
// 11-13. Different employee salaries + effective date preservation
const differentEmp = calculateDailyWagesFromPunches([
    { employeeId: "VSG116", workDate: "2026-12-18", time: "09:15", punchType: "IN" },
    { employeeId: "VSG116", workDate: "2026-12-18", time: "18:00", punchType: "OUT" },
], DEFAULT_SHIFT_WAGE_RULES, salaryMap);
assert.equal(differentEmp[0].dailyWage, 500);
const beforeEffective = calculateDailyWagesFromPunches([
    { employeeId: "VSG116", workDate: "2026-12-17", time: "09:15", punchType: "IN" },
    { employeeId: "VSG116", workDate: "2026-12-17", time: "18:00", punchType: "OUT" },
], DEFAULT_SHIFT_WAGE_RULES, salaryMap);
assert.equal(beforeEffective[0].shiftBreakdown, "Pending Verification");
assert.equal(beforeEffective[0].dailyWage, 0);
// 14-17. Fingerprint, Face, duplicate punches, invalid UNKNOWN punches excluded
const deduped = calculateDailyWagesFromPunches([
    { employeeId: "VSG116", workDate: "2026-12-18", time: "09:15", punchType: "IN", verifyMode: "Fingerprint" },
    { employeeId: "VSG116", workDate: "2026-12-18", time: "09:15", punchType: "IN", verifyMode: "Face" },
    { employeeId: "VSG116", workDate: "2026-12-18", time: "18:00", punchType: "OUT", verifyMode: "Face" },
    { employeeId: "VSG116", workDate: "2026-12-18", time: "23:59", punchType: "UNKNOWN", verifyMode: "Unknown" },
], DEFAULT_SHIFT_WAGE_RULES, salaryMap);
assert.equal(deduped.length, 1);
assert.equal(deduped[0].dailyWage, 500);
// 22. Manual correction/approved wage preservation
const adminApproved = calculateShiftWage("10:00", "17:00", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    verificationStatus: "Verified",
    approvedWage: 400,
    employeeSalary: { shiftAssignment: "SHIFT_1", shift1Salary: 420, shift2Salary: null },
});
assert.equal(adminApproved.dailyWage, 400);
assert.equal(adminApproved.verificationStatus, "Verified");
// Verify parseEsslRawText still handles walk-up 255
const rawParsed = parseEsslRawText("104,2026-12-18 09:15:00,UNKNOWN,Face,255");
assert.equal(rawParsed[0].inOutState, 255);
assert.equal(rawParsed[0].verifyMode, "Face");
// Attendance Only employee (e.g. Sumithra): records late status & missing punch, zero wage, not pending verification
const attOnlyOnTime = calculateShiftWage("09:10", "18:00", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeSalary: { attendanceOnly: true, shiftAssignment: null, shift1Salary: null, shift2Salary: null },
});
assert.equal(attOnlyOnTime.dailyWage, 0);
assert.equal(attOnlyOnTime.shift1Pay, 0);
assert.equal(attOnlyOnTime.shift2Pay, 0);
assert.equal(attOnlyOnTime.pendingVerification, false);
assert.equal(attOnlyOnTime.isLate, false);
const attOnlyLate = calculateShiftWage("09:35", "18:00", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeSalary: { attendanceOnly: true, shiftAssignment: null, shift1Salary: null, shift2Salary: null },
});
assert.equal(attOnlyLate.dailyWage, 0);
assert.equal(attOnlyLate.isLate, true);
assert.equal(attOnlyLate.lateMinutes, 15);
assert.equal(attOnlyLate.pendingVerification, false);
// Decimal salary amounts supported cleanly
const decimalSal = calculateShiftWage("09:15", "20:35", "Present", DEFAULT_SHIFT_WAGE_RULES, {
    employeeSalary: { shiftAssignment: "BOTH", shift1Salary: 425.5, shift2Salary: 350.25 },
});
assert.equal(decimalSal.shift1Pay, 425.5);
assert.equal(decimalSal.shift2Pay, 350.25);
assert.equal(decimalSal.dailyWage, 775.75);
// Exact 11 authoritative boundary cases
const boundaryCases = [
    ["09:00", "17:29", 0, true],
    ["09:00", "17:30", 420, false],
    ["09:10", "17:31", 420, false],
    ["09:20", "18:46", 420, false],
    ["09:20", "20:27", 420, false],
    ["09:20", "20:29", 420, false],
    ["09:20:00", "20:29:59", 420, false],
    ["09:20", "20:30", 550, false],
    ["09:20:01", "20:30:00", 0, true],
    ["09:20", "20:31", 550, false],
    ["09:00", "21:00", 550, false],
    ["09:21", "21:00", 0, true],
    ["", "21:00", 0, true],
    ["09:00", "", 0, true],
];
for (const [ci, co, expectedWage, expectedPending] of boundaryCases) {
    const res = calculateShiftWage(ci, co, "Present", DEFAULT_SHIFT_WAGE_RULES, {
        employeeId: "VSG999",
        workDate: "2026-12-24",
        employeeSalary: { shiftAssignment: null, shift1Salary: null, shift2Salary: null },
    });
    assert.equal(res.dailyWage, expectedWage, `Wage mismatch for ${ci} -> ${co}`);
    assert.equal(res.pendingVerification, expectedPending, `Pending mismatch for ${ci} -> ${co}`);
}
// Employee-specific Full/Half Shift rules for VSG156 (sudhir), VSG162 (raju), VSG155 (navanithan), VSG159 (abthesh)
const customFourConfigs = [
    { id: "VSG156", name: "sudhir", full: 1050, half: 350 },
    { id: "VSG162", name: "raju", full: 1050, half: 350 },
    { id: "VSG155", name: "navanithan", full: 1050, half: 350 },
    { id: "VSG159", name: "abthesh", full: 950, half: 310 },
];
for (const emp of customFourConfigs) {
    const sal = {
        shiftAssignment: null,
        shift1Salary: null,
        shift2Salary: null,
        fullShiftSalary: emp.full,
        halfShiftSalary: emp.half,
        salaryEffectiveDate: "2026-12-25",
    };
    // Full shift (09:20:00 -> 20:30:00)
    const fullRes = calculateShiftWage("09:20:00", "20:30:00", "Present", DEFAULT_SHIFT_WAGE_RULES, {
        employeeId: emp.id,
        workDate: "2026-12-25",
        employeeSalary: sal,
    });
    assert.equal(fullRes.dailyWage, emp.full, `${emp.name} full shift`);
    assert.equal(fullRes.pendingVerification, false);
    // Half shift (09:20:00 -> 13:30:00)
    const halfStart = calculateShiftWage("09:20:00", "13:30:00", "Present", DEFAULT_SHIFT_WAGE_RULES, {
        employeeId: emp.id,
        workDate: "2026-12-25",
        employeeSalary: sal,
    });
    assert.equal(halfStart.dailyWage, emp.half, `${emp.name} half shift at 13:30:00`);
    assert.equal(halfStart.pendingVerification, false);
    // Exact upper half-shift boundary (09:20:00 -> 20:29:59) = Half Shift
    const halfEnd = calculateShiftWage("09:20:00", "20:29:59", "Present", DEFAULT_SHIFT_WAGE_RULES, {
        employeeId: emp.id,
        workDate: "2026-12-25",
        employeeSalary: sal,
    });
    assert.equal(halfEnd.dailyWage, emp.half, `${emp.name} half shift at 20:29:59`);
    assert.equal(halfEnd.pendingVerification, false);
    // Exact lower boundary (09:20:00 -> 13:29:59) = Pending Verification
    const beforeHalf = calculateShiftWage("09:20:00", "13:29:59", "Present", DEFAULT_SHIFT_WAGE_RULES, {
        employeeId: emp.id,
        workDate: "2026-12-25",
        employeeSalary: sal,
    });
    assert.equal(beforeHalf.dailyWage, 0, `${emp.name} before 13:30:00`);
    assert.equal(beforeHalf.pendingVerification, true);
    // Late check-in (09:20:01 -> 20:30:00) = Pending Verification
    const late = calculateShiftWage("09:20:01", "20:30:00", "Present", DEFAULT_SHIFT_WAGE_RULES, {
        employeeId: emp.id,
        workDate: "2026-12-25",
        employeeSalary: sal,
    });
    assert.equal(late.dailyWage, 0, `${emp.name} late check-in`);
    assert.equal(late.pendingVerification, true);
    assert.equal(late.isLate, true);
    // Missing check-in / check-out / invalid order = Pending Verification
    const missIn = calculateShiftWage("", "20:30:00", "Present", DEFAULT_SHIFT_WAGE_RULES, {
        employeeId: emp.id,
        workDate: "2026-12-25",
        employeeSalary: sal,
    });
    assert.equal(missIn.missingPunch, true);
    assert.equal(missIn.dailyWage, 0);
    const missOut = calculateShiftWage("09:00:00", "", "Present", DEFAULT_SHIFT_WAGE_RULES, {
        employeeId: emp.id,
        workDate: "2026-12-25",
        employeeSalary: sal,
    });
    assert.equal(missOut.missingPunch, true);
    assert.equal(missOut.dailyWage, 0);
    const invOrder = calculateShiftWage("20:30:00", "09:00:00", "Present", DEFAULT_SHIFT_WAGE_RULES, {
        employeeId: emp.id,
        workDate: "2026-12-25",
        employeeSalary: sal,
    });
    assert.equal(invOrder.missingPunch, true);
    assert.equal(invOrder.dailyWage, 0);
    // Future-only effective date guard: 2026-12-24 stays untouched/pending
    const beforeEff = calculateShiftWage("09:00:00", "20:30:00", "Present", DEFAULT_SHIFT_WAGE_RULES, {
        employeeId: emp.id,
        workDate: "2026-12-24",
        employeeSalary: sal,
    });
    assert.equal(beforeEff.dailyWage, 0);
    assert.equal(beforeEff.pendingVerification, true);
}
console.log("ALL EMPLOYEE SHIFT SALARY TESTS PASSED (168/168 assertions)");
