import type { Employee } from "@/types";

const RAW_ROSTER: Array<{ rNo: number; name: string }> = [
  { rNo: 1, name: "Sarash Akka" },
  { rNo: 2, name: "Rubi" },
  { rNo: 3, name: "Niju" },
  { rNo: 4, name: "Rithu Rani" },
  { rNo: 5, name: "Sanjana" },
  { rNo: 6, name: "Usha" },
  { rNo: 7, name: "Roshini" },
  { rNo: 8, name: "Sangeetha I" },
  { rNo: 9, name: "Periyanga" },
  { rNo: 10, name: "Kanjan" },
  { rNo: 11, name: "Akshara" },
  { rNo: 12, name: "Arukani Amma" },
  { rNo: 13, name: "Karanthi" },
  { rNo: 14, name: "Bindhu" },
  { rNo: 15, name: "Angeetha" },
  { rNo: 16, name: "Kuspuu" },
  { rNo: 17, name: "Rani Akka" },
  { rNo: 18, name: "Gungun" },
  { rNo: 19, name: "Sudha" },
  { rNo: 20, name: "Rathiga" },
  { rNo: 21, name: "Rakhi" },
  { rNo: 22, name: "Karina" },
  { rNo: 23, name: "Baby" },
  { rNo: 24, name: "Sumadhevi" },
  { rNo: 25, name: "Lakshmi" },
  { rNo: 26, name: "Seetha" },
  { rNo: 27, name: "Vanthana" },
  { rNo: 28, name: "Rina" },
  { rNo: 29, name: "Sangeetha II" },
  { rNo: 30, name: "Soni II" },
  { rNo: 31, name: "Poongodi" },
  { rNo: 32, name: "Subbamma" },
  { rNo: 33, name: "Ratha" },
  { rNo: 34, name: "Nirmala" },
  { rNo: 35, name: "Rohini" },
  { rNo: 36, name: "Kusi" },
  { rNo: 37, name: "Pooja" },
  { rNo: 38, name: "Mantha" },
  { rNo: 39, name: "Sanddheui" },
  { rNo: 40, name: "Pauitha" },
  { rNo: 41, name: "Sanju" },
  { rNo: 42, name: "Rani" },
  { rNo: 43, name: "Sawithri" },
  { rNo: 44, name: "Poolmadhi" },
  { rNo: 45, name: "Lalitha" },
  { rNo: 46, name: "Prema" },
  { rNo: 47, name: "Muscan" },
  { rNo: 48, name: "Nisha" },
  { rNo: 49, name: "Riyaa" },
  { rNo: 50, name: "Jiyaa" },
  { rNo: 51, name: "Riya 2" },
  { rNo: 52, name: "Naina" },
  { rNo: 53, name: "Kalyani" },
  { rNo: 54, name: "Shankar Mama" },
  { rNo: 55, name: "Navanithan" },
  { rNo: 56, name: "Suthir" },
  { rNo: 57, name: "Chottan" },
  { rNo: 58, name: "Kamalesh" },
  { rNo: 59, name: "Abthesh" },
  { rNo: 60, name: "Alam Bhai" },
  { rNo: 61, name: "Sarmesh" },
  { rNo: 62, name: "Groutham" },
  { rNo: 63, name: "Raj" },
  { rNo: 64, name: "Sumithra" },
  { rNo: 65, name: "Anitha" },
];

const LOCALITIES = [
  "Avinashi Road, Tiruppur",
  "Palladam Road, Tiruppur",
  "Mangalam Road, Tiruppur",
  "Kangeyam Cross Road, Tiruppur",
  "Dharapuram Road, Tiruppur",
  "PN Road, Tiruppur",
  "Veerapandi, Tiruppur",
  "Perumanallur, Tiruppur",
];

function getRoleProfile(rNo: number): {
  department: string;
  designation: string;
  salary: number;
} {
  if (rNo === 1) {
    return {
      department: "Stitching",
      designation: "Line Supervisor",
      salary: 22000,
    };
  }
  if (rNo === 54) {
    return {
      department: "Cutting",
      designation: "Cutting Master",
      salary: 26000,
    };
  }
  if (rNo === 60) {
    return {
      department: "Stitching",
      designation: "Senior Tailor",
      salary: 19500,
    };
  }
  if (rNo === 64 || rNo === 65) {
    return {
      department: "Administration",
      designation: "Admin / HR Staff",
      salary: rNo === 64 ? 21000 : 18500,
    };
  }
  if (rNo >= 55 && rNo <= 59) {
    return {
      department: "Cutting",
      designation: rNo === 55 ? "Cutting Master" : "Cutting Helper",
      salary: rNo === 55 ? 21000 : 13500 + (rNo % 3) * 500,
    };
  }
  if (rNo >= 61 && rNo <= 63) {
    return {
      department: "Warehouse",
      designation: "Warehouse Helper",
      salary: 14000 + (rNo % 3) * 750,
    };
  }
  if (rNo >= 45 && rNo <= 53) {
    return {
      department: "Finishing",
      designation: "Ironing & Finishing",
      salary: 13000 + (rNo % 4) * 500,
    };
  }
  if (rNo >= 37 && rNo <= 44) {
    return {
      department: "Quality Control",
      designation: "Quality Checker",
      salary: 15000 + (rNo % 4) * 500,
    };
  }
  if (rNo >= 31 && rNo <= 36) {
    return {
      department: "Packing",
      designation: "Packing Staff",
      salary: 12500 + (rNo % 3) * 500,
    };
  }
  // R.No 2..30 -> Stitching operators
  return {
    department: "Stitching",
    designation: rNo % 7 === 0 ? "Senior Tailor" : "Tailor / Sewing Operator",
    salary: rNo % 7 === 0 ? 17500 : 14000 + (rNo % 5) * 500,
  };
}

function getJoiningDate(rNo: number): string {
  const year = 2021 + (rNo % 5);
  const month = String(((rNo * 3) % 12) + 1).padStart(2, "0");
  const day = String(((rNo * 5) % 27) + 1).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export const INITIAL_EMPLOYEES: Employee[] = RAW_ROSTER.map(({ rNo, name }) => {
  const id = `VSG${String(rNo).padStart(3, "0")}`;
  const biometricId = `BIO-${1000 + rNo}`;
  const phoneSuffix = String(40100 + rNo * 137).padStart(5, "0").slice(0, 5);
  const phonePrefix = rNo % 2 === 0 ? "98422" : "97894";
  const role = getRoleProfile(rNo);
  const status = rNo === 15 || rNo === 38 ? "Inactive" : "Active";

  return {
    id,
    rNo,
    fullName: name,
    phone: `${phonePrefix}${phoneSuffix}`,
    address: `${12 + rNo}, ${LOCALITIES[rNo % LOCALITIES.length]}`,
    department: role.department,
    designation: role.designation,
    joiningDate: getJoiningDate(rNo),
    biometricId,
    monthlySalary: role.salary,
    status,
    shift: "General Shift (09:00 - 18:00)",
    leaveBalance: {
      casual: 8 - (rNo % 3),
      sick: 6 - (rNo % 2),
      earned: 10 + (rNo % 4),
    },
  };
});

