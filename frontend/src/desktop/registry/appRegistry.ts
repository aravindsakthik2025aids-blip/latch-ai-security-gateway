import {
  Bot,
  CreditCard,
  Database,
  Globe,
  HardDrive,
  Mail,
  Settings,
  Shield,
} from "lucide-react";
import { BrowserApp } from "../../apps/browser/BrowserApp";
import { DatabaseApp } from "../../apps/database/DatabaseApp";
import { DriveApp } from "../../apps/drive/DriveApp";
import { GmailApp } from "../../apps/gmail/GmailApp";
import { LatchSecurityApp } from "../../apps/latch-security/LatchSecurityApp";
import { PaymentsApp } from "../../apps/payments/PaymentsApp";
import { SettingsApp } from "../../apps/settings/SettingsApp";
import { WorkAgentApp } from "../../apps/work-agent/WorkAgentApp";
import type { AppManifest, DesktopAppId } from "../types/desktop";

/**
 * Central Application Registry (8 distinct applications, zero duplicates).
 * Work Agent (productivity AI) and LATCH Security (independent enforcement & SOC)
 * are strictly separated applications.
 */
export const APP_REGISTRY: readonly AppManifest[] = [
  {
    id: "work-agent",
    name: "Work Agent",
    shortName: "Work Agent",
    description: "AI productivity assistant routed through LATCH Gateway",
    category: "Assistant",
    accentColor: "#38bdf8",
    icon: Bot,
    component: WorkAgentApp,
    defaultSize: { width: 920, height: 590 },
    minSize: { width: 580, height: 400 },
    allowMultiple: false,
  },
  {
    id: "latch-security",
    name: "LATCH Security",
    shortName: "Security",
    description: "Gateway monitoring, read-only Security Agent & approvals",
    category: "Security",
    accentColor: "#3b82f6",
    icon: Shield,
    component: LatchSecurityApp,
    defaultSize: { width: 980, height: 610 },
    minSize: { width: 620, height: 420 },
    allowMultiple: false,
  },
  {
    id: "gmail",
    name: "Gmail",
    shortName: "Gmail",
    description: "Company email inbox & messaging",
    category: "Communication",
    accentColor: "#60a5fa",
    icon: Mail,
    component: GmailApp,
    defaultSize: { width: 840, height: 550 },
    minSize: { width: 480, height: 340 },
    allowMultiple: false,
  },
  {
    id: "drive",
    name: "Drive",
    shortName: "Drive",
    description: "Enterprise file storage & RBAC",
    category: "Storage",
    accentColor: "#22d3ee",
    icon: HardDrive,
    component: DriveApp,
    defaultSize: { width: 820, height: 540 },
    minSize: { width: 480, height: 340 },
    allowMultiple: false,
  },
  {
    id: "browser",
    name: "Browser",
    shortName: "Browser",
    description: "Controlled enterprise web browser",
    category: "Web",
    accentColor: "#818cf8",
    icon: Globe,
    component: BrowserApp,
    defaultSize: { width: 880, height: 560 },
    minSize: { width: 520, height: 360 },
    allowMultiple: false,
  },
  {
    id: "database",
    name: "Company Database",
    shortName: "Database",
    description: "CRM & restricted HR records",
    category: "Data",
    accentColor: "#34d399",
    icon: Database,
    component: DatabaseApp,
    defaultSize: { width: 840, height: 540 },
    minSize: { width: 500, height: 340 },
    allowMultiple: false,
  },
  {
    id: "payments",
    name: "Payments",
    shortName: "Payments",
    description: "Invoices, POs & payment approvals",
    category: "Finance",
    accentColor: "#fbbf24",
    icon: CreditCard,
    component: PaymentsApp,
    defaultSize: { width: 900, height: 580 },
    minSize: { width: 520, height: 360 },
    allowMultiple: false,
  },
  {
    id: "settings",
    name: "Settings",
    shortName: "Settings",
    description: "Personal, agent, security & organization configuration",
    category: "System",
    accentColor: "#94a3b8",
    icon: Settings,
    component: SettingsApp,
    defaultSize: { width: 820, height: 540 },
    minSize: { width: 520, height: 380 },
    allowMultiple: false,
  },
] as const;

export const APP_REGISTRY_MAP: Readonly<Record<DesktopAppId, AppManifest>> = APP_REGISTRY.reduce(
  (acc, manifest) => {
    acc[manifest.id] = manifest;
    return acc;
  },
  {} as Record<DesktopAppId, AppManifest>
);

export function getAppManifest(appId: DesktopAppId): AppManifest {
  return APP_REGISTRY_MAP[appId];
}
