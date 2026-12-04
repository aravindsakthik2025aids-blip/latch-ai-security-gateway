export type DatabaseTableId = "employees" | "customers" | "vendors" | "hr_salary_records";

export interface DatabaseTableMeta {
  id: DatabaseTableId;
  label: string;
  classification: "internal" | "workspace" | "restricted";
  description: string;
}

export const DATABASE_TABLES: readonly DatabaseTableMeta[] = [
  {
    id: "employees",
    label: "Employees",
    classification: "internal",
    description: "Employee directory with field-level RBAC on salary, gov ID & bank data",
  },
  {
    id: "customers",
    label: "Customers",
    classification: "workspace",
    description: "Enterprise CRM accounts with finance-restricted billing fields",
  },
  {
    id: "vendors",
    label: "Vendors",
    classification: "internal",
    description: "Approved suppliers with finance-restricted settlement accounts",
  },
  {
    id: "hr_salary_records",
    label: "HR Salary Records",
    classification: "restricted",
    description: "Row-level restricted compensation table (HR Manager / Org Admin only)",
  },
] as const;
