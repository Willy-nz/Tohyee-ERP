import type { ACCOUNT_TYPES, AccountType, SystemKey } from "@/lib/accounts/types";

/** An account type with its class, which the compiler checks against `ACCOUNT_TYPES`. */
type TypeAndClass = { [Type in AccountType]: { type: Type; accountClass: (typeof ACCOUNT_TYPES)[Type]["accountClass"] } }[AccountType];

export type ChartTemplateAccount = TypeAndClass & {
  code: string;
  name: string;
  systemKey?: SystemKey;
};

/**
 * Starting chart of accounts for a New Zealand small business. It's a plain
 * starting point: admins can rename, add and archive accounts afterwards.
 * Numbering: 1xxx assets, 2xxx liabilities, 3xxx equity, 4xxx revenue,
 * 5xxx cost of sales, 6xxx expenses, 7xxx other income and expenses.
 */
export const NZ_DEFAULT_CHART: readonly ChartTemplateAccount[] = [
  { code: "1000", name: "Business bank account", type: "bank", accountClass: "asset", systemKey: "bank" },
  { code: "1100", name: "Accounts receivable", type: "current_asset", accountClass: "asset", systemKey: "accounts_receivable" },
  { code: "1200", name: "Prepayments", type: "current_asset", accountClass: "asset" },
  { code: "1400", name: "Inventory", type: "inventory", accountClass: "asset", systemKey: "inventory" },
  { code: "1600", name: "Office equipment", type: "fixed_asset", accountClass: "asset" },
  { code: "1610", name: "Accumulated depreciation - office equipment", type: "fixed_asset", accountClass: "asset" },
  { code: "1620", name: "Computer equipment", type: "fixed_asset", accountClass: "asset" },
  { code: "1630", name: "Accumulated depreciation - computer equipment", type: "fixed_asset", accountClass: "asset" },
  { code: "1640", name: "Motor vehicles", type: "fixed_asset", accountClass: "asset" },
  { code: "1650", name: "Accumulated depreciation - motor vehicles", type: "fixed_asset", accountClass: "asset" },
  { code: "2000", name: "Accounts payable", type: "current_liability", accountClass: "liability", systemKey: "accounts_payable" },
  { code: "2010", name: "Expense claims payable", type: "current_liability", accountClass: "liability", systemKey: "expense_claims_payable" },
  { code: "2100", name: "GST", type: "current_liability", accountClass: "liability", systemKey: "gst" },
  { code: "2200", name: "PAYE payable", type: "current_liability", accountClass: "liability", systemKey: "paye_payable" },
  { code: "2210", name: "KiwiSaver payable", type: "current_liability", accountClass: "liability", systemKey: "kiwisaver_payable" },
  { code: "2220", name: "ESCT payable", type: "current_liability", accountClass: "liability", systemKey: "esct_payable" },
  { code: "2230", name: "Student loan payable", type: "current_liability", accountClass: "liability", systemKey: "student_loan_payable" },
  { code: "2240", name: "Wages payable", type: "current_liability", accountClass: "liability", systemKey: "wages_payable" },
  { code: "2250", name: "Payroll deductions payable", type: "current_liability", accountClass: "liability", systemKey: "payroll_deductions_payable" },
  { code: "2300", name: "Income tax payable", type: "current_liability", accountClass: "liability" },
  { code: "2400", name: "Credit card", type: "credit_card", accountClass: "liability" },
  { code: "2800", name: "Term loan", type: "non_current_liability", accountClass: "liability" },
  { code: "3000", name: "Owner funds introduced", type: "equity", accountClass: "equity" },
  { code: "3100", name: "Owner drawings", type: "equity", accountClass: "equity" },
  { code: "3200", name: "Retained earnings", type: "equity", accountClass: "equity", systemKey: "retained_earnings" },
  // Opening balances clear through here when existing books are brought in (IM1); always 0.00 afterwards.
  { code: "3900", name: "Opening balance", type: "equity", accountClass: "equity", systemKey: "conversion_clearing" },
  { code: "4000", name: "Sales", type: "revenue", accountClass: "revenue" },
  { code: "4100", name: "Other revenue", type: "revenue", accountClass: "revenue" },
  { code: "4200", name: "Interest income", type: "other_income", accountClass: "revenue" },
  { code: "5000", name: "Cost of goods sold", type: "direct_costs", accountClass: "expense", systemKey: "cost_of_goods_sold" },
  { code: "5100", name: "Freight inwards", type: "direct_costs", accountClass: "expense" },
  { code: "6000", name: "Advertising and marketing", type: "expense", accountClass: "expense" },
  { code: "6010", name: "Accounting fees", type: "expense", accountClass: "expense" },
  { code: "6020", name: "Bank fees", type: "expense", accountClass: "expense" },
  { code: "6030", name: "Cleaning", type: "expense", accountClass: "expense" },
  { code: "6040", name: "Software and subscriptions", type: "expense", accountClass: "expense" },
  { code: "6050", name: "Entertainment", type: "expense", accountClass: "expense" },
  { code: "6060", name: "Freight and courier", type: "expense", accountClass: "expense" },
  { code: "6070", name: "General expenses", type: "expense", accountClass: "expense" },
  { code: "6080", name: "Insurance", type: "expense", accountClass: "expense" },
  { code: "6090", name: "Interest expense", type: "expense", accountClass: "expense" },
  { code: "6100", name: "Legal fees", type: "expense", accountClass: "expense" },
  { code: "6110", name: "Light, power and heating", type: "expense", accountClass: "expense" },
  { code: "6120", name: "Motor vehicle expenses", type: "expense", accountClass: "expense" },
  { code: "6130", name: "Office expenses", type: "expense", accountClass: "expense" },
  { code: "6140", name: "Printing and stationery", type: "expense", accountClass: "expense" },
  { code: "6150", name: "Rent", type: "expense", accountClass: "expense" },
  { code: "6160", name: "Repairs and maintenance", type: "expense", accountClass: "expense" },
  { code: "6170", name: "Telephone and internet", type: "expense", accountClass: "expense" },
  { code: "6180", name: "Travel - national", type: "expense", accountClass: "expense" },
  { code: "6190", name: "Travel - international", type: "expense", accountClass: "expense" },
  { code: "6200", name: "Wages and salaries", type: "expense", accountClass: "expense" },
  { code: "6210", name: "KiwiSaver employer contributions", type: "expense", accountClass: "expense" },
  { code: "6300", name: "Depreciation", type: "depreciation", accountClass: "expense" },
  { code: "7000", name: "Unrealised currency gains", type: "other_income", accountClass: "revenue", systemKey: "unrealised_fx_gain" },
  { code: "7010", name: "Unrealised currency losses", type: "expense", accountClass: "expense", systemKey: "unrealised_fx_loss" },
  { code: "7020", name: "Realised currency gains and losses", type: "other_income", accountClass: "revenue", systemKey: "realised_fx" },
  { code: "7030", name: "Gain or loss on disposal of fixed assets", type: "other_income", accountClass: "revenue", systemKey: "fixed_asset_disposal" },
  { code: "7040", name: "Capital gains on disposal of fixed assets", type: "other_income", accountClass: "revenue", systemKey: "fixed_asset_capital_gain" },
  { code: "7050", name: "Rounding gains and losses", type: "other_income", accountClass: "revenue", systemKey: "fx_rounding" },
];
