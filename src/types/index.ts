export type Currency = 'INR' | 'USD';
export type ThemeMode = 'light' | 'dark';
export type ViewportMode = 'desktop' | 'mobile';
export type ReferenceMode = 'preserve' | 'rewrite';
export type UserRole = 'user' | 'client' | 'admin';
export type UserPlan = 'free' | 'pro';
export type TierKey = 'guest' | 'free' | 'pro' | 'admin';

export interface TokenUsage {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface ReferenceSummary {
  url: string;
  title: string;
  metaDescription: string;
  headings: string[];
  navItems: string[];
  colorHints: string[];
  bodyExcerpt: string;
}

export interface DemoInput {
  businessName: string;
  industry: string;
  description: string;
  services: string;
  contact: string;
  primaryColor: string;
  accentColor: string;
  theme: ThemeMode;
  referenceMode?: ReferenceMode;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface SavedPreviewSummary {
  id: string;
  businessName: string;
  industry: string;
  theme: ThemeMode;
  primaryColor: string;
  accentColor: string;
  version: number;
  createdAt: string;
}

export interface UserQuotaStatus {
  tier: TierKey;
  tierLabel: string;
  askUsed: number;
  askLimit: number;
  previewsUsed: number;
  previewsLimit: number;
  savedPreviewsCount: number;
  savedPreviewsLimit: number;
}

export interface SystemSettings {
  demoEnabled: boolean;
  askEnabled: boolean;
  maintenanceMessage: string;
  demoDailyLimit: number;
  askDailyLimit: number;
  updatedAt: string;
  updatedBy: string;
}

export interface AdminUserRow {
  uid: string;
  email: string;
  displayName: string;
  photoURL: string;
  phone: string;
  company: string;
  useCase: string;
  industry: string;
  role: UserRole;
  plan: UserPlan;
  disabled: boolean;
  createdAt: string;
  lastSeenAt: string;
}

export interface UsageLogRow {
  id: string;
  userId: string;
  tool: string;
  provider: string;
  ok: boolean;
  createdAt: string;
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
}

export interface AdminAuditLogRow {
  id: string;
  actorEmail: string;
  action: string;
  target: string;
  details: string;
  createdAt: string;
}
