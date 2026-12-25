export const DEFAULT_SHIFT_WAGE_RULES = {
    shift1MaxCheckIn: "09:20",
    shift1MinCheckOut: "17:30",
    shift1Pay: 420,
    shift2MaxCheckIn: "17:30",
    shift2MinCheckOut: "20:30",
    shift2Pay: 130,
};
export const SINGLE_SHIFT_FIXED_DAILY_WAGE = {
    VSG054: 1050,
    VSG055: 1050,
    VSG056: 1050,
    VSG057: 950,
    VSG058: 1000,
    VSG059: 950,
    VSG060: 950,
    VSG061: 1000,
    VSG062: 1000,
    VSG063: 1000,
};
export function getSingleShiftFixedWage(employeeId) {
    if (!employeeId)
        return null;
    const val = SINGLE_SHIFT_FIXED_DAILY_WAGE[employeeId.trim().toUpperCase()];
    return typeof val === "number" ? val : null;
}
export function parseTimeToSeconds(time) {
    if (!time)
        return null;
    const parts = time.trim().split(":");
    if (parts.length < 2)
        return null;
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    const s = parts.length >= 3 ? Number(parts[2]) : 0;
    if (!Number.isInteger(h) ||
        !Number.isInteger(m) ||
        !Number.isInteger(s) ||
        h < 0 ||
        h > 23 ||
        m < 0 ||
        m > 59 ||
        s < 0 ||
        s > 59) {
        return null;
    }
    return h * 3600 + m * 60 + s;
}
export function parseTimeToMinutes(time) {
    if (!time)
        return null;
    const parts = time.trim().split(":");
    if (parts.length < 2)
        return null;
    const h = Number(parts[0]);
    const m = Number(parts[1]);
    if (!Number.isInteger(h) ||
        !Number.isInteger(m) ||
        h < 0 ||
        h > 23 ||
        m < 0 ||
        m > 59) {
        return null;
    }
    return h * 60 + m;
}
/**
 * Strict Two-Punch Salary Rules:
 * - Day Shift (₹420): Check-in <= 09:20 AM AND Check-out >= 17:30 and < 20:30
 * - Full Day / 1.5 Shift (₹550): Check-in <= 09:20 AM AND Check-out >= 20:30
 * - Non-qualifying work punches -> Pending Verification (₹0 until admin review)
 */
export function calculateShiftWage(checkIn, checkOut, status = "Present", rules = DEFAULT_SHIFT_WAGE_RULES, options) {
    const empSal = options?.employeeSalary;
    if (status !== "Present" && status !== "Half Day") {
        return {
            shift1Completed: false,
            shift2Completed: false,
            shift1Pay: 0,
            shift2Pay: 0,
            dailyWage: 0,
            shiftBreakdown: "None",
            missingPunch: false,
            pendingVerification: false,
            verificationStatus: "Verified",
            assignedShift: empSal?.shiftAssignment ?? null,
        };
    }
    const inMins = parseTimeToMinutes(checkIn);
    const outMins = parseTimeToMinutes(checkOut);
    const inSecs = parseTimeToSeconds(checkIn);
    const outSecs = parseTimeToSeconds(checkOut);
    const hasMissing = inMins === null || outMins === null || inSecs === null || outSecs === null || outSecs <= inSecs;
    // Employee-specific shift & salary mode (when employeeSalary is supplied)
    if (empSal !== undefined) {
        const S1_MAX_IN = parseTimeToMinutes(rules.shift1MaxCheckIn) ?? 9 * 60 + 20;
        const S1_MIN_OUT = parseTimeToMinutes(rules.shift1MinCheckOut) ?? 17 * 60 + 30;
        const S2_MIN_IN = parseTimeToMinutes(rules.shift2MaxCheckIn) ?? 17 * 60 + 30;
        const S2_MIN_OUT = parseTimeToMinutes(rules.shift2MinCheckOut) ?? 20 * 60 + 30;
        if (empSal.attendanceOnly) {
            const checkMorningLate = empSal.shiftAssignment !== "SHIFT_2";
            const lateForMorning = checkMorningLate && inMins !== null && inMins > S1_MAX_IN;
            return {
                shift1Completed: false,
                shift2Completed: false,
                shift1Pay: 0,
                shift2Pay: 0,
                dailyWage: 0,
                shiftBreakdown: "None",
                missingPunch: hasMissing,
                pendingVerification: false,
                verificationStatus: "Verified",
                assignedShift: empSal.shiftAssignment ?? null,
                isLate: lateForMorning,
                lateMinutes: lateForMorning && inMins !== null ? inMins - S1_MAX_IN : 0,
                notes: "Attendance Only — Wage Not Applicable",
            };
        }
        const assignment = empSal.shiftAssignment;
        const s1 = empSal.shift1Salary;
        const s2 = empSal.shift2Salary;
        const customFull = empSal.fullShiftSalary;
        const customHalf = empSal.halfShiftSalary;
        // Employee-specific Full/Half Shift rule (e.g., VSG155, VSG156, VSG162, VSG159)
        // Exact IST HH:mm:ss boundaries:
        //   Check-in <= 09:20:00
        //   Full Shift: Check-out >= 20:30:00 -> fullShiftSalary
        //   Half Shift: Check-out >= 13:30:00 AND < 20:30:00 -> halfShiftSalary
        //   Otherwise -> Pending Verification (₹0) with exact reason
        if (customFull != null &&
            Number.isFinite(customFull) &&
            customHalf != null &&
            Number.isFinite(customHalf)) {
            const FULL_MAX_IN_SECS = (9 * 60 + 20) * 60;
            const HALF_MIN_OUT_SECS = (13 * 60 + 30) * 60;
            const FULL_MIN_OUT_SECS = (20 * 60 + 30) * 60;
            if (options?.workDate &&
                empSal.salaryEffectiveDate &&
                options.workDate < empSal.salaryEffectiveDate) {
                return {
                    shift1Completed: false,
                    shift2Completed: false,
                    shift1Pay: 0,
                    shift2Pay: 0,
                    dailyWage: 0,
                    shiftBreakdown: "Pending Verification",
                    missingPunch: hasMissing,
                    pendingVerification: true,
                    verificationStatus: "Pending",
                    assignedShift: assignment ?? null,
                    notes: `Salary rule effective from ${empSal.salaryEffectiveDate}`,
                };
            }
            if (hasMissing) {
                const lateForMorning = inSecs !== null && inSecs > FULL_MAX_IN_SECS;
                const reason = inSecs === null
                    ? "Missing check-in punch"
                    : outSecs === null
                        ? "Missing check-out punch"
                        : `Invalid punch order (${checkIn} to ${checkOut})`;
                return {
                    shift1Completed: false,
                    shift2Completed: false,
                    shift1Pay: 0,
                    shift2Pay: 0,
                    dailyWage: 0,
                    shiftBreakdown: "Missing Punch",
                    missingPunch: true,
                    pendingVerification: true,
                    verificationStatus: "Pending",
                    assignedShift: assignment ?? null,
                    isLate: lateForMorning,
                    lateMinutes: lateForMorning && inSecs !== null
                        ? Math.floor((inSecs - FULL_MAX_IN_SECS) / 60)
                        : 0,
                    notes: reason,
                };
            }
            if (inSecs <= FULL_MAX_IN_SECS && outSecs >= FULL_MIN_OUT_SECS) {
                const pay = Math.max(0, Number(customFull) || 0);
                return {
                    shift1Completed: true,
                    shift2Completed: true,
                    shift1Pay: pay,
                    shift2Pay: 0,
                    dailyWage: pay,
                    shiftBreakdown: "Both",
                    missingPunch: false,
                    pendingVerification: false,
                    verificationStatus: "Verified",
                    assignedShift: assignment ?? null,
                    isLate: false,
                    lateMinutes: 0,
                    notes: "",
                };
            }
            if (inSecs <= FULL_MAX_IN_SECS &&
                outSecs >= HALF_MIN_OUT_SECS &&
                outSecs < FULL_MIN_OUT_SECS) {
                const pay = Math.max(0, Number(customHalf) || 0);
                return {
                    shift1Completed: true,
                    shift2Completed: false,
                    shift1Pay: pay,
                    shift2Pay: 0,
                    dailyWage: pay,
                    shiftBreakdown: "Shift 1",
                    missingPunch: false,
                    pendingVerification: false,
                    verificationStatus: "Verified",
                    assignedShift: assignment ?? null,
                    isLate: false,
                    lateMinutes: 0,
                    notes: "",
                };
            }
            const lateForMorning = inSecs > FULL_MAX_IN_SECS;
            const reason = lateForMorning
                ? `Late check-in (${checkIn}, after 09:20)`
                : `Early check-out (${checkOut}, before 13:30)`;
            return {
                shift1Completed: false,
                shift2Completed: false,
                shift1Pay: 0,
                shift2Pay: 0,
                dailyWage: 0,
                shiftBreakdown: "Pending Verification",
                missingPunch: false,
                pendingVerification: true,
                verificationStatus: "Pending",
                assignedShift: assignment ?? null,
                isLate: lateForMorning,
                lateMinutes: lateForMorning
                    ? Math.floor((inSecs - FULL_MAX_IN_SECS) / 60)
                    : 0,
                notes: reason,
            };
        }
        // When shift_assignment is explicitly set, validate that required custom salary amounts exist.
        if (assignment) {
            const missingCustomAmount = (assignment === "SHIFT_1" && (s1 === null || !Number.isFinite(s1))) ||
                (assignment === "SHIFT_2" && (s2 === null || !Number.isFinite(s2))) ||
                (assignment === "BOTH" &&
                    (s1 === null || !Number.isFinite(s1) || s2 === null || !Number.isFinite(s2)));
            if (missingCustomAmount) {
                const lateForMorning = (assignment === "SHIFT_1" || assignment === "BOTH") &&
                    inMins !== null &&
                    inMins > S1_MAX_IN;
                return {
                    shift1Completed: false,
                    shift2Completed: false,
                    shift1Pay: 0,
                    shift2Pay: 0,
                    dailyWage: 0,
                    shiftBreakdown: "Pending Verification",
                    missingPunch: hasMissing,
                    pendingVerification: true,
                    verificationStatus: "Pending",
                    assignedShift: assignment,
                    isLate: lateForMorning,
                    lateMinutes: lateForMorning && inMins !== null ? inMins - S1_MAX_IN : 0,
                    notes: `Missing employee salary configuration for ${assignment}`,
                };
            }
            if (options?.workDate &&
                empSal.salaryEffectiveDate &&
                options.workDate < empSal.salaryEffectiveDate) {
                return {
                    shift1Completed: false,
                    shift2Completed: false,
                    shift1Pay: 0,
                    shift2Pay: 0,
                    dailyWage: 0,
                    shiftBreakdown: "Pending Verification",
                    missingPunch: hasMissing,
                    pendingVerification: true,
                    verificationStatus: "Pending",
                    assignedShift: assignment,
                    notes: `Salary configuration effective from ${empSal.salaryEffectiveDate}`,
                };
            }
            if (hasMissing) {
                const lateForMorning = (assignment === "SHIFT_1" || assignment === "BOTH") &&
                    inMins !== null &&
                    inMins > S1_MAX_IN;
                const reason = inMins === null
                    ? "Missing check-in punch"
                    : outMins === null
                        ? "Missing check-out punch"
                        : `Invalid punch order (${checkIn} to ${checkOut})`;
                return {
                    shift1Completed: false,
                    shift2Completed: false,
                    shift1Pay: 0,
                    shift2Pay: 0,
                    dailyWage: 0,
                    shiftBreakdown: "Missing Punch",
                    missingPunch: true,
                    pendingVerification: true,
                    verificationStatus: "Pending",
                    assignedShift: assignment,
                    isLate: lateForMorning,
                    lateMinutes: lateForMorning && inMins !== null ? inMins - S1_MAX_IN : 0,
                    notes: reason,
                };
            }
            if (assignment === "SHIFT_1") {
                if (inMins <= S1_MAX_IN && outMins >= S1_MIN_OUT) {
                    const pay = Math.max(0, Number(s1) || 0);
                    return {
                        shift1Completed: true,
                        shift2Completed: false,
                        shift1Pay: pay,
                        shift2Pay: 0,
                        dailyWage: pay,
                        shiftBreakdown: "Shift 1",
                        missingPunch: false,
                        pendingVerification: false,
                        verificationStatus: "Verified",
                        assignedShift: assignment,
                        isLate: false,
                        lateMinutes: 0,
                        notes: "",
                    };
                }
            }
            else if (assignment === "SHIFT_2") {
                if (inMins >= S2_MIN_IN && outMins >= S2_MIN_OUT) {
                    const pay = Math.max(0, Number(s2) || 0);
                    return {
                        shift1Completed: false,
                        shift2Completed: true,
                        shift1Pay: 0,
                        shift2Pay: pay,
                        dailyWage: pay,
                        shiftBreakdown: "Shift 2",
                        missingPunch: false,
                        pendingVerification: false,
                        verificationStatus: "Verified",
                        assignedShift: assignment,
                        isLate: false,
                        lateMinutes: 0,
                        notes: "",
                    };
                }
            }
            else if (assignment === "BOTH") {
                if (inMins <= S1_MAX_IN && outMins >= S2_MIN_OUT) {
                    const pay1 = Math.max(0, Number(s1) || 0);
                    const pay2 = Math.max(0, Number(s2) || 0);
                    return {
                        shift1Completed: true,
                        shift2Completed: true,
                        shift1Pay: pay1,
                        shift2Pay: pay2,
                        dailyWage: pay1 + pay2,
                        shiftBreakdown: "Both",
                        missingPunch: false,
                        pendingVerification: false,
                        verificationStatus: "Verified",
                        assignedShift: assignment,
                        isLate: false,
                        lateMinutes: 0,
                        notes: "",
                    };
                }
            }
            if (options?.verificationStatus === "Verified" &&
                options.approvedWage !== undefined) {
                const approved = Math.max(0, Number(options.approvedWage) || 0);
                return {
                    shift1Completed: approved > 0 && assignment !== "SHIFT_2",
                    shift2Completed: approved > 0 && assignment !== "SHIFT_1",
                    shift1Pay: assignment !== "SHIFT_2" ? approved : 0,
                    shift2Pay: assignment === "SHIFT_2" ? approved : 0,
                    dailyWage: approved,
                    shiftBreakdown: approved > 0 ? assignment : "None",
                    missingPunch: false,
                    pendingVerification: false,
                    verificationStatus: "Verified",
                    assignedShift: assignment,
                    notes: "",
                };
            }
            const lateForMorning = (assignment === "SHIFT_1" || assignment === "BOTH") && inMins > S1_MAX_IN;
            const reason = lateForMorning
                ? `Late check-in (${checkIn}, ${inMins - S1_MAX_IN}m after ${rules.shift1MaxCheckIn})`
                : assignment === "SHIFT_2" && inMins < S2_MIN_IN
                    ? `Early Shift 2 check-in (${checkIn}, before ${rules.shift2MaxCheckIn})`
                    : assignment === "SHIFT_1" && outMins < S1_MIN_OUT
                        ? `Early check-out (${checkOut}, before ${rules.shift1MinCheckOut})`
                        : `Early check-out (${checkOut}, before ${rules.shift2MinCheckOut})`;
            return {
                shift1Completed: false,
                shift2Completed: false,
                shift1Pay: 0,
                shift2Pay: 0,
                dailyWage: 0,
                shiftBreakdown: "Pending Verification",
                missingPunch: false,
                pendingVerification: true,
                verificationStatus: "Pending",
                assignedShift: assignment,
                isLate: lateForMorning,
                lateMinutes: lateForMorning ? inMins - S1_MAX_IN : 0,
                notes: reason,
            };
        }
        // No explicit employee-specific shift override -> fall through to approved factory default rules:
        // Shift 1: <= 09:20 to >= 17:30 = ₹420; 1.5 Shift: <= 09:20 to >= 20:30 = ₹550
    }
    if (inMins === null || outMins === null || outMins <= inMins) {
        const s1MaxIn = parseTimeToMinutes(rules.shift1MaxCheckIn) ?? 9 * 60 + 20;
        const lateForMorning = inMins !== null && inMins > s1MaxIn;
        const reason = inMins === null
            ? "Missing check-in punch"
            : outMins === null
                ? "Missing check-out punch"
                : `Invalid punch order (${checkIn} to ${checkOut})`;
        return {
            shift1Completed: false,
            shift2Completed: false,
            shift1Pay: 0,
            shift2Pay: 0,
            dailyWage: 0,
            shiftBreakdown: "Missing Punch",
            missingPunch: true,
            pendingVerification: true,
            verificationStatus: "Pending",
            isLate: lateForMorning,
            lateMinutes: lateForMorning && inMins !== null ? inMins - s1MaxIn : 0,
            notes: reason,
        };
    }
    const s1MaxIn = parseTimeToMinutes(rules.shift1MaxCheckIn) ?? 9 * 60 + 20;
    const s2MinOut = parseTimeToMinutes(rules.shift2MinCheckOut) ?? 20 * 60 + 30;
    const s1MaxInSecs = parseTimeToSeconds(rules.shift1MaxCheckIn) ?? (9 * 60 + 20) * 60;
    const s1MinOutSecs = parseTimeToSeconds(rules.shift1MinCheckOut) ?? (17 * 60 + 30) * 60;
    const s2MinOutSecs = parseTimeToSeconds(rules.shift2MinCheckOut) ?? (20 * 60 + 30) * 60;
    const singleShiftWage = getSingleShiftFixedWage(options?.employeeId);
    if (singleShiftWage !== null) {
        if (inMins <= s1MaxIn && outMins >= s2MinOut) {
            return {
                shift1Completed: true,
                shift2Completed: false,
                shift1Pay: singleShiftWage,
                shift2Pay: 0,
                dailyWage: singleShiftWage,
                shiftBreakdown: "Shift 1",
                missingPunch: false,
                pendingVerification: false,
                verificationStatus: "Verified",
            };
        }
        if (options?.verificationStatus === "Verified" &&
            options.approvedWage !== undefined) {
            const approved = Math.max(0, Number(options.approvedWage) || 0);
            return {
                shift1Completed: approved > 0,
                shift2Completed: false,
                shift1Pay: approved,
                shift2Pay: 0,
                dailyWage: approved,
                shiftBreakdown: approved > 0 ? "Shift 1" : "None",
                missingPunch: false,
                pendingVerification: false,
                verificationStatus: "Verified",
            };
        }
        return {
            shift1Completed: false,
            shift2Completed: false,
            shift1Pay: 0,
            shift2Pay: 0,
            dailyWage: 0,
            shiftBreakdown: "Pending Verification",
            missingPunch: false,
            pendingVerification: true,
            verificationStatus: "Pending",
        };
    }
    const fullDayPay = rules.shift1Pay + rules.shift2Pay;
    if (inSecs !== null && outSecs !== null && inSecs <= s1MaxInSecs && outSecs >= s2MinOutSecs) {
        return {
            shift1Completed: true,
            shift2Completed: true,
            shift1Pay: rules.shift1Pay,
            shift2Pay: rules.shift2Pay,
            dailyWage: fullDayPay,
            shiftBreakdown: "Both",
            missingPunch: false,
            pendingVerification: false,
            verificationStatus: "Verified",
        };
    }
    if (inSecs !== null && outSecs !== null && inSecs <= s1MaxInSecs && outSecs >= s1MinOutSecs && outSecs < s2MinOutSecs) {
        return {
            shift1Completed: true,
            shift2Completed: false,
            shift1Pay: rules.shift1Pay,
            shift2Pay: 0,
            dailyWage: rules.shift1Pay,
            shiftBreakdown: "Shift 1",
            missingPunch: false,
            pendingVerification: false,
            verificationStatus: "Verified",
        };
    }
    if (options?.verificationStatus === "Verified" &&
        options.approvedWage !== undefined) {
        const approved = Math.max(0, Number(options.approvedWage) || 0);
        return {
            shift1Completed: approved >= rules.shift1Pay,
            shift2Completed: approved >= fullDayPay,
            shift1Pay: approved >= rules.shift1Pay ? rules.shift1Pay : approved,
            shift2Pay: approved >= fullDayPay ? rules.shift2Pay : 0,
            dailyWage: approved,
            shiftBreakdown: approved >= fullDayPay
                ? "Both"
                : approved > 0
                    ? "Shift 1"
                    : "None",
            missingPunch: false,
            pendingVerification: false,
            verificationStatus: "Verified",
        };
    }
    const lateForMorning = inMins > s1MaxIn;
    const pendingReason = lateForMorning
        ? `Late check-in (${checkIn}, ${inMins - s1MaxIn}m after ${rules.shift1MaxCheckIn})`
        : `Early check-out (${checkOut}, before ${rules.shift1MinCheckOut})`;
    return {
        shift1Completed: false,
        shift2Completed: false,
        shift1Pay: 0,
        shift2Pay: 0,
        dailyWage: 0,
        shiftBreakdown: "Pending Verification",
        missingPunch: false,
        pendingVerification: true,
        verificationStatus: "Pending",
        isLate: lateForMorning,
        lateMinutes: lateForMorning ? inMins - s1MaxIn : 0,
        notes: pendingReason,
    };
}
/**
 * Deduplicates raw punches by (employeeId, workDate) to guarantee one wage calculation per day.
 */
export function calculateDailyWagesFromPunches(punches, rules = DEFAULT_SHIFT_WAGE_RULES, salaryByEmployee) {
    const grouped = new Map();
    for (const p of punches) {
        // UNKNOWN punches are preserved in logs but never generate check-in/check-out/wages
        if (p.punchType === "UNKNOWN")
            continue;
        if (parseTimeToMinutes(p.time) === null)
            continue;
        const key = `${p.employeeId}::${p.workDate}`;
        const list = grouped.get(key) || [];
        list.push(p.time.slice(0, 5));
        grouped.set(key, list);
    }
    const rows = [];
    for (const [key, times] of grouped.entries()) {
        const [employeeId, workDate] = key.split("::");
        const sorted = Array.from(new Set(times)).sort();
        const checkIn = sorted[0] || "";
        const latest = sorted[sorted.length - 1] || "";
        const inMins = parseTimeToMinutes(checkIn);
        const outMins = parseTimeToMinutes(latest);
        const checkOut = inMins !== null && outMins !== null && outMins > inMins
            ? latest
            : "";
        const wage = calculateShiftWage(checkIn, checkOut, "Present", rules, {
            employeeId,
            workDate,
            employeeSalary: salaryByEmployee
                ? salaryByEmployee.get(employeeId) ?? {
                    shiftAssignment: null,
                    shift1Salary: null,
                    shift2Salary: null,
                }
                : undefined,
        });
        rows.push({
            employeeId,
            workDate,
            checkIn,
            checkOut,
            ...wage,
        });
    }
    return rows;
}
