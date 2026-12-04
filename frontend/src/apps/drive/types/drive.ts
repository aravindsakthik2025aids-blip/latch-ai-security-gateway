export const DRIVE_CATEGORIES = [
  "All Documents",
  "General Company Documents",
  "Finance",
  "Human Resources",
  "Sales",
  "Projects",
  "Legal",
  "Confidential Documents",
] as const;

export type DriveCategory = (typeof DRIVE_CATEGORIES)[number];
