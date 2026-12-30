export type Stage = "lead" | "visit" | "negotiation" | "closed" | "lost";
export type AssetType = "residential" | "commercial" | "land" | "industrial" | "other";

export type Deal = {
  id: string;
  owner_id?: string;
  title: string;
  asset_type: AssetType;
  stage: Stage;
  city: string;
  area: string;
  visit_date: string | null;
  typology: string;
  ticket_size: number | null;
  customer_budget: number | null;
  expected_yield_pct: number | null;
  expected_roi_pct: number | null;
  liquidity_days_est: number | null;
  client_phase: "" | "hot" | "warm" | "cold" | "lost";
  close_probability: number | null;
  risk_flags: string;
  contact_id: string | null;
  inventory_status: "available" | "soft_hold" | "blocked" | "sold";
  notes: string;
  status: "open" | "closed" | "lost";
  closed_by_user_name: string;
  closed_at: string | null;
  closure_note: string;
  primary_image_url: string | null;
  last_activity_at: string | null;
  created_at: string;
  updated_at: string;
};

export type DealCreate = Partial<Omit<Deal, "id" | "created_at" | "updated_at" | "last_activity_at">> & {
  title: string;
};

export type ContactProperty = {
  id: string;
  title: string;
  stage: string;
  inventory_status: string;
};

export type Contact = {
  id: string;
  name: string;
  occupation: string;
  phone: string | null;
  email: string | null;
  role: string;
  budget: string;
  tags: string;
  notes: string;
  created_at: string;
  updated_at: string;
  properties: ContactProperty[];
};

export type ContactCreate = {
  name: string;
  occupation?: string;
  phone?: string | null;
  email?: string | null;
  role?: string;
  budget?: string;
  tags?: string;
  notes?: string;
};

export type ContactUpdate = Partial<ContactCreate>;

export type Activity = {
  id: string;
  deal_id: string | null;
  contact_id: string | null;
  kind: string;
  summary: string;
  due_at: string | null;
  completed: boolean;
  created_at: string;
};

export type DealImage = {
  id: string;
  deal_id: string;
  image_url: string;
  filename: string;
  uploaded_at: string;
  is_primary: boolean;
};

export type SequenceStep = {
  id: string;
  delay: string;
  subject: string;
  body: string;
};

export type FollowUpSequence = {
  id: string | null;
  name: string;
  steps: SequenceStep[];
  created_at: string | null;
  updated_at: string | null;
};

export type WhatsAppMessage = {
  id: string;
  contact_id: string;
  direction: "inbound" | "outbound";
  message_body: string;
  timestamp: string;
  status: "sent" | "delivered" | "read" | "failed";
  wa_message_id: string | null;
};

export type WhatsAppConversationSummary = {
  contact_id: string;
  contact_name: string;
  contact_phone: string | null;
  contact_email: string | null;
  latest_message: string;
  latest_direction: "inbound" | "outbound";
  latest_status: "sent" | "delivered" | "read" | "failed";
  latest_timestamp: string | null;
  message_count: number;
};

export type WhatsAppConversation = {
  contact_id: string;
  contact_name: string;
  contact_phone: string | null;
  contact_email: string | null;
  messages: WhatsAppMessage[];
};

export type WhatsAppConfigStatus = {
  configured: boolean;
  missing_fields: string[];
  detail: string;
};

export type LeaderboardRow = {
  user_id: string;
  name: string;
  role: string;
  deals_closed: number;
  deals_total: number;
  contacts_total: number;
  activities_total: number;
  site_visits_total: number;
  follow_ups_total: number;
  revenue_inr: number;
  score: number;
};

export type TargetGoal = {
  id: string;
  owner_id: string;
  enterprise_owner_id: string | null;
  created_by_user_id: string | null;
  subject_user_id: string | null;
  subject_label: string;
  metric: string;
  target_value: number;
  actual_value: number;
  subject_name: string;
  subject_role: string;
  created_at: string;
  updated_at: string;
};

export type TargetGoalCreate = {
  subject_user_id?: string | null;
  subject_label?: string;
  metric: string;
  target_value: number;
};

export type TargetGoalUpdate = Partial<TargetGoalCreate>;

export type RbacMatrix = {
  matrix: Record<string, Record<string, boolean>>;
  updated_at: string | null;
};

export type DealClosureEvent = {
  id: string;
  deal_id: string;
  deal_title: string;
  property_name: string;
  closed_by_name: string;
  closed_at: string;
};

export type Profile = {
  id: string;
  owner_id: string;
  full_name: string;
  phone: string | null;
  whatsapp: string | null;
  company: string;
  city: string;
  areas_served: string;
  specialization: string;
  rera_id: string;
  pan: string;
  gstin: string;
  languages: string;
  bio: string;
  created_at: string;
  updated_at: string;
};
