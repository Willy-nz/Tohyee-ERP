import { taxWorkingDaysAfter } from "@/lib/payroll/tax-working-days";
import { parseIsoDate } from "@/lib/dates";
import { ValidationError } from "@/lib/errors";
import { add, dec, type Decimal, isNegative, significantScale, toFixedString, ZERO_DECIMAL } from "@/lib/money/decimal";
import type { PayFrequency } from "./groups";

/**
 * IRD's payday filing "employment information" (EI) file for one approved
 * pay run (examples PF1-PF9). Pure: no database, no
 * network.
 *
 * Source: IRD, Payday Filing File Upload Specification 2026-27 ("version
 * 2027", July 2026), section 3.4: one HEI2 header record (28 fields) and a
 * DEI record per employee (27 fields), comma separated. Summarised in
 * docs/sources/ird-payday-filing-file-spec.md. Amounts and hours are
 * written in hundredths with no decimal point (the spec's example file and
 * its "37.5 hours = 3750"); dates are CCYYMMDD.
 */

/** Spec field 9 (DEI), "Employee Pay cycle". */
export const PAY_CYCLE_CODES: Record<PayFrequency, string> = {
  weekly: "WK",
  fortnightly: "FT",
  four_weekly: "4W",
  monthly: "MT",
};

/** HEI2 field 28. */
const IR_FORM_VERSION = "0001";

export type PaydayFilingHeader = {
  /** 8 or 9 digits. */
  employerIrdNumber: string;
  payDate: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  /** HEI2 field 27, e.g. "Tohyee_Tohyee_v0.3.1". */
  packageIdentifier: string;
};

export type PaydayFilingEmployee = {
  /** 8 or 9 digits. */
  irdNumber: string;
  name: string;
  taxCode: string;
  startDate: string | null;
  finishDate: string | null;
  periodStart: string;
  periodEnd: string;
  payFrequency: PayFrequency;
  /** Hours paid, up to 2 decimal places. */
  hours: string;
  /** Taxable gross earnings (spec field 11). */
  grossEarnings: string;
  paye: string;
  studentLoan: string;
  kiwiSaverDeductions: string;
  /** Employer KiwiSaver contributions net of ESCT. */
  kiwiSaverEmployerNet: string;
  esct: string;
  /** Taxable earnings not liable for the ACC earners' levy (field 13): redundancy. */
  notLiableForAccLevy?: string;
  /** An extra pay taxed at the lowest rate (field 14; spec 5.11.3). */
  lumpSumLowestRate?: boolean;
};

export type PaydayFilingTotals = {
  grossEarnings: string;
  paye: string;
  studentLoan: string;
  kiwiSaverDeductions: string;
  kiwiSaverEmployerNet: string;
  esct: string;
  /** HEI2 field 23. */
  amountsDeducted: string;
};

export type PaydayFilingFile = {
  fileName: string;
  contentType: string;
  content: string;
  employeeLines: number;
  totals: PaydayFilingTotals;
};

/** CCYYMMDD. */
function dateField(date: string, label: string): string {
  return parseIsoDate(date, label).replaceAll("-", "");
}

/**
 * An amount or hours in hundredths with no decimal point and no padding:
 * 2692.31 → "269231", 36 → "3600", 0 → "0".
 */
export function hundredths(value: string, label: string): string {
  const amount = dec(value);
  if (isNegative(amount)) throw new ValidationError(`${label} can't be below zero in the employment information file.`);
  if (significantScale(amount) > 2) throw new ValidationError(`${label} has more than 2 decimal places.`);
  const digits = toFixedString(amount, 2).replace(".", "").replace(/^0+(?=\d)/, "");
  return digits;
}

/** An IRD number of 8 or 9 digits as the file's 9 (a leading 0 for 8 digits). */
export function irdNumberField(value: string, label: string): string {
  const digits = value.replace(/[\s-]/g, "");
  if (!/^\d{8,9}$/.test(digits)) throw new ValidationError(`${label} must have 8 or 9 digits.`);
  const padded = digits.padStart(9, "0");
  if (padded === "000000000") throw new ValidationError(`${label} can't be all zeros.`);
  return padded;
}

const IRD_PRIMARY_WEIGHTS = [3, 2, 7, 6, 5, 4, 3, 2] as const;
const IRD_SECONDARY_WEIGHTS = [7, 4, 3, 2, 5, 2, 7, 6] as const;

/**
 * Whether an IRD number passes IRD's check digit (PF11): 8 or 9 digits
 * between 10,000,000 and 150,000,000, padded to 9; the first 8 weighted
 * 3 2 7 6 5 4 3 2 and summed, modulus 11; a check digit of 10 is worked out
 * again with the second weights 7 4 3 2 5 2 7 6, and 10 again is invalid.
 * (IRD's published check digit validation for IRD numbers.)
 */
export function isValidIrdCheckDigit(value: string): boolean {
  const digits = value.replace(/[\s-]/g, "");
  if (!/^\d{8,9}$/.test(digits)) return false;
  const numeric = Number(digits);
  if (numeric < 10_000_000 || numeric > 150_000_000) return false;
  const padded = digits.padStart(9, "0");
  const base = [...padded.slice(0, 8)].map(Number);
  const checkDigit = Number(padded[8]);
  const check = (weights: readonly number[]): number => {
    const sum = base.reduce((total, digit, index) => total + digit * weights[index], 0);
    const remainder = sum % 11;
    return remainder === 0 ? 0 : 11 - remainder;
  };
  const primary = check(IRD_PRIMARY_WEIGHTS);
  if (primary < 10) return primary === checkDigit;
  const secondary = check(IRD_SECONDARY_WEIGHTS);
  return secondary < 10 && secondary === checkDigit;
}

/** An employee's name with commas replaced by spaces and spaces collapsed. */
export function nameField(name: string): string {
  const cleaned = name.replaceAll(",", " ").replace(/\s+/g, " ").trim();
  if (cleaned === "") throw new ValidationError("An employee on this pay run has no name.");
  if ([...cleaned].length > 255) throw new ValidationError(`${cleaned.slice(0, 40)}…'s name is longer than IRD's 255 characters.`);
  return cleaned;
}

// Payday filing settings

/** The employer's IRD number for the header: 8 or 9 digits, kept as 9. */
export function parseEmployerIrdNumber(input: unknown): string {
  if (typeof input !== "string" || input.trim() === "") throw new ValidationError("Enter the employer's IRD number.");
  if (!/^[\d\s-]+$/.test(input.trim())) throw new ValidationError("The employer's IRD number must have 8 or 9 digits, like 123-456-789.");
  return irdNumberField(input, "The employer's IRD number");
}

/** HEI2 field 7: up to 20 characters, no commas. */
export function parseContactName(input: unknown): string {
  if (typeof input !== "string" || input.trim() === "") throw new ValidationError("Enter the payroll contact's name.");
  const name = input.trim().replace(/\s+/g, " ");
  if (name.includes(",")) throw new ValidationError("The payroll contact's name can't have a comma (IRD's rule).");
  if ([...name].length > 20) throw new ValidationError("The payroll contact's name can be up to 20 characters (IRD's rule), like \"Mere Tipene\".");
  return name;
}

/** HEI2 field 8: a work phone of up to 12 letters and digits; spaces, dashes, brackets, dots and a leading + are dropped. */
export function parseContactPhone(input: unknown): string {
  if (typeof input !== "string" || input.trim() === "") throw new ValidationError("Enter the payroll contact's work phone number.");
  const phone = input.trim().replace(/^\+/, "").replace(/[\s\-().]/g, "");
  if (!/^[0-9A-Za-z]{1,12}$/.test(phone)) {
    throw new ValidationError("The payroll contact's work phone can be up to 12 digits (IRD's rule), like 03 477 1234.");
  }
  return phone;
}

/** HEI2 field 9: up to 60 of A-Z a-z 0-9 @ - _ . , with "@domain" and no ".." (IRD's rules). */
export function parseContactEmail(input: unknown): string {
  if (typeof input !== "string" || input.trim() === "") throw new ValidationError("Enter the payroll contact's email address.");
  const email = input.trim();
  if (email.length > 60) throw new ValidationError("The payroll contact's email can be up to 60 characters (IRD's rule).");
  if (!/^[A-Za-z0-9@\-_.]+$/.test(email)) {
    throw new ValidationError("The payroll contact's email can only use letters, digits and @ - _ . (IRD's rule).");
  }
  if (!/^[^@]+@[^@]+\.[^@]+$/.test(email) || email.includes("..")) {
    throw new ValidationError("Enter the payroll contact's email address, like payroll@example.co.nz.");
  }
  return email;
}

// Due date

/**
 * When the EI is due: "within 2 working days after payday" for the online
 * group (Tax Administration Act 1994 s 23E(2)(b)), working days as the
 * Income Tax Act's s YA 1 defines them (replacing's weekends-only count; docs/sources/working-day-tax.md).
 */
export function paydayFilingDueDate(payDateInput: string): string {
  return taxWorkingDaysAfter(parseIsoDate(payDateInput, "Pay date"), 2);
}

// The file

function sumOf(employees: readonly PaydayFilingEmployee[], pick: (employee: PaydayFilingEmployee) => string): Decimal {
  return employees.reduce((total, employee) => add(total, dec(pick(employee))), ZERO_DECIMAL);
}

function inside(date: string | null, start: string, end: string): boolean {
  return date !== null && date >= start && date <= end;
}

/**
 * Makes the EI file (PF1-PF5): the HEI2 header then a DEI line per
 * employee, in the order given, each line ending CR LF.
 * `fileStem` names it: EI-<pay date>-<fileStem>.csv.
 */
export function makeEmploymentInformationFile(input: {
  header: PaydayFilingHeader;
  employees: readonly PaydayFilingEmployee[];
  fileStem: string;
}): PaydayFilingFile {
  const { header, employees } = input;
  if (employees.length === 0) throw new ValidationError("There's nobody on this pay run, so there's no employment information to file.");
  const payDate = dateField(header.payDate, "Pay date");
  const zero = "0";

  const lines = employees.map((employee) => {
    const label = nameField(employee.name);
    const taxCode = employee.taxCode.trim().replace(/\s+/g, " ").toUpperCase();
    if (!/^[A-Z ]{1,5}$/.test(taxCode)) throw new ValidationError(`${label}'s tax code ${taxCode} doesn't fit IRD's file.`);
    return [
      "DEI",
      irdNumberField(employee.irdNumber, `${label}'s IRD number`),
      label,
      taxCode,
      inside(employee.startDate, employee.periodStart, employee.periodEnd) ? dateField(employee.startDate!, "Start date") : "",
      inside(employee.finishDate, employee.periodStart, employee.periodEnd) ? dateField(employee.finishDate!, "Finish date") : "",
      dateField(employee.periodStart, "Pay period start"),
      dateField(employee.periodEnd, "Pay period end"),
      PAY_CYCLE_CODES[employee.payFrequency],
      hundredths(employee.hours, `${label}'s hours`),
      hundredths(employee.grossEarnings, `${label}'s gross earnings`),
      zero, // prior period gross adjustments
      hundredths(employee.notLiableForAccLevy ?? "0", `${label}'s earnings not liable for the ACC earners' levy`),
      employee.lumpSumLowestRate ? "1" : zero, // lump sum indicator
      hundredths(employee.paye, `${label}'s PAYE`),
      zero, // prior period PAYE adjustment
      zero, // child support
      "", // child support code
      hundredths(employee.studentLoan, `${label}'s student loan`),
      zero, // SLCIR
      zero, // SLBOR
      hundredths(employee.kiwiSaverDeductions, `${label}'s KiwiSaver deductions`),
      hundredths(employee.kiwiSaverEmployerNet, `${label}'s employer KiwiSaver contributions`),
      hundredths(employee.esct, `${label}'s ESCT`),
      zero, // tax credits for payroll donations
      zero, // family tax credits
      zero, // Employee Share Scheme
    ].join(",");
  });

  const total = (pick: (employee: PaydayFilingEmployee) => string) => sumOf(employees, pick);
  const gross = total((employee) => employee.grossEarnings);
  const paye = total((employee) => employee.paye);
  const studentLoan = total((employee) => employee.studentLoan);
  const kiwiSaver = total((employee) => employee.kiwiSaverDeductions);
  const employerNet = total((employee) => employee.kiwiSaverEmployerNet);
  const esct = total((employee) => employee.esct);
  const notLiable = total((employee) => employee.notLiableForAccLevy ?? "0");
  const deducted = [paye, studentLoan, kiwiSaver, employerNet, esct].reduce(add, ZERO_DECIMAL);
  const money = (value: Decimal) => toFixedString(value, 2);

  const packageIdentifier = header.packageIdentifier;
  if (packageIdentifier.length === 0 || packageIdentifier.length > 80 || packageIdentifier.includes(",")) {
    throw new ValidationError("The payroll package identifier must be 1 to 80 characters with no commas.");
  }
  const headerLine = [
    "HEI2",
    irdNumberField(header.employerIrdNumber, "The employer's IRD number"),
    payDate,
    "N", // final return
    "N", // nil return
    "", // PAYE intermediary
    parseContactName(header.contactName),
    parseContactPhone(header.contactPhone),
    parseContactEmail(header.contactEmail),
    String(employees.length),
    hundredths(money(gross), "Total gross earnings"),
    zero, // prior period gross adjustments
    hundredths(money(notLiable), "Total earnings not liable for the ACC earners' levy"),
    hundredths(money(paye), "Total PAYE"),
    zero, // prior period PAYE adjustment
    zero, // child support
    hundredths(money(studentLoan), "Total student loan"),
    zero, // SLCIR
    zero, // SLBOR
    hundredths(money(kiwiSaver), "Total KiwiSaver deductions"),
    hundredths(money(employerNet), "Total employer KiwiSaver contributions"),
    hundredths(money(esct), "Total ESCT"),
    hundredths(money(deducted), "Total amounts deducted"),
    zero, // payroll donations
    zero, // family tax credits
    zero, // Employee Share Scheme
    packageIdentifier,
    IR_FORM_VERSION,
  ].join(",");

  return {
    fileName: `EI-${payDate}-${input.fileStem}.csv`,
    contentType: "text/csv; charset=utf-8",
    content: [headerLine, ...lines].map((line) => `${line}\r\n`).join(""),
    employeeLines: employees.length,
    totals: {
      grossEarnings: money(gross),
      paye: money(paye),
      studentLoan: money(studentLoan),
      kiwiSaverDeductions: money(kiwiSaver),
      kiwiSaverEmployerNet: money(employerNet),
      esct: money(esct),
      amountsDeducted: money(deducted),
    },
  };
}
