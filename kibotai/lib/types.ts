import type { MascotConfig } from "@/lib/mascot";

export type PublicUser = {
  id: string;
  email: string;
  name: string;
  plan: string;
  allowance: number;
  usedTokens: number;
  onboarded: boolean;
};

export type HistoryItem = {
  id: string;
  kind: string;
  title: string;
  href: string;
  activityAt: string;
  mascot: MascotConfig | null;
  isConversation?: boolean;
};

export type ModelCardData = {
  ref: string;
  provider: string;
  modelId: string;
  name: string;
  capabilities: string[];
  speed: "fast" | "medium" | "slow" | string;
  cost: "low" | "medium" | "high" | string;
  context?: number | null;
};

export type ChatMessageView = {
  id: string;
  role: string;
  content: string;
  provider?: string | null;
  modelId?: string | null;
  attachments?: { preview?: string; mime?: string; name?: string; href?: string }[];
  createdAt?: string;
  skills?: { id: string; title: string }[];
  replyToId?: string | null;
  quote?: string;
  reactions?: string[];
};
