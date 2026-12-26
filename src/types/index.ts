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

export type AgentSkillId =
  | 'chat'
  | 'fetch_url'
  | 'website_builder'
  | 'seo_snapshot'
  | 'invoice_auditor'
  | 'doc_studio'
  | 'brand_snapshot'
  | 'claim_evidence'
  | 'voice_studio'
  | 'rag_sandbox';

export type EnterpriseFeatureFlagId =
  | 'workspace_os'
  | 'playground'
  | 'agent_studio'
  | 'workflow_studio'
  | 'mcp_hub'
  | 'eval_studio'
  | 'model_lab'
  | 'security_lab'
  | 'observability'
  | 'dark_mode';

export interface SystemSettings {
  demoEnabled: boolean;
  askEnabled: boolean;
  agentEnabled?: boolean;
  enabledSkills?: Partial<Record<AgentSkillId, boolean>>;
  featureFlags?: Partial<Record<EnterpriseFeatureFlagId, boolean>>;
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
