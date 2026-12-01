import {
  boolean,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// ---------- Enums ----------

export const roleEnum = pgEnum("role", ["owner", "manager", "agent"]);

export const leadSourceEnum = pgEnum("lead_source", [
  "property_finder",
  "bayut",
  "dubizzle",
  "meta",
  "google",
  "website",
  "whatsapp",
  "referral",
  "walk_in",
  "other",
]);

export const leadStatusEnum = pgEnum("lead_status", [
  "new",
  "contacted",
  "qualified",
  "viewing",
  "negotiation",
  "won",
  "lost",
]);

export const purposeEnum = pgEnum("purpose", ["buy", "rent", "sell", "let"]);

export const activityTypeEnum = pgEnum("activity_type", [
  "created",
  "duplicate",
  "assignment",
  "status_change",
  "note",
  "call",
  "whatsapp",
  "email",
  "viewing",
]);

export const priorityEnum = pgEnum("priority", ["high", "medium", "low"]);

// ---------- Tables ----------

const timestamps = {
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
};

/** A tenant: one brokerage or developer company. Every other row carries org_id. */
export const organizations = pgTable("organizations", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  /** Key used by portals, websites and webhooks to push leads in. */
  apiKey: text("api_key").notNull().unique(),
  country: text("country").notNull().default("AE"),
  currency: text("currency").notNull().default("AED"),
  ...timestamps,
});

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    role: roleEnum("role").notNull().default("agent"),
    phone: text("phone"),
    /** RERA broker card number (Dubai compliance). */
    brokerCardNo: text("broker_card_no"),
    isActive: boolean("is_active").notNull().default(true),
    /** Whether this user takes part in automatic lead assignment. */
    receivesLeads: boolean("receives_leads").notNull().default(true),
    lastAssignedAt: timestamp("last_assigned_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("users_org_idx").on(t.orgId)],
);

export const leads = pgTable(
  "leads",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    /** Normalised to digits with country code, e.g. 971501234567. */
    phone: text("phone"),
    email: text("email"),
    source: leadSourceEnum("source").notNull().default("other"),
    status: leadStatusEnum("status").notNull().default("new"),
    purpose: purposeEnum("purpose").notNull().default("buy"),
    propertyType: text("property_type"),
    area: text("area"),
    bedrooms: integer("bedrooms"),
    budgetMin: integer("budget_min"),
    budgetMax: integer("budget_max"),
    message: text("message"),
    /** Portal listing reference or campaign id the enquiry came from. */
    externalRef: text("external_ref"),
    score: integer("score").notNull().default(0),
    assignedToId: uuid("assigned_to_id").references(() => users.id, { onDelete: "set null" }),
    firstResponseAt: timestamp("first_response_at", { withTimezone: true }),
    lastActivityAt: timestamp("last_activity_at", { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("leads_org_status_idx").on(t.orgId, t.status),
    index("leads_org_assignee_idx").on(t.orgId, t.assignedToId),
    index("leads_org_phone_idx").on(t.orgId, t.phone),
  ],
);

export const activities = pgTable(
  "activities",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    leadId: uuid("lead_id")
      .notNull()
      .references(() => leads.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    type: activityTypeEnum("type").notNull(),
    body: text("body"),
    meta: jsonb("meta").$type<Record<string, unknown>>(),
    ...timestamps,
  },
  (t) => [index("activities_lead_idx").on(t.leadId, t.createdAt)],
);

export const tasks = pgTable(
  "tasks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orgId: uuid("org_id")
      .notNull()
      .references(() => organizations.id, { onDelete: "cascade" }),
    leadId: uuid("lead_id").references(() => leads.id, { onDelete: "cascade" }),
    assignedToId: uuid("assigned_to_id").references(() => users.id, { onDelete: "set null" }),
    title: text("title").notNull(),
    dueAt: timestamp("due_at", { withTimezone: true }).notNull(),
    priority: priorityEnum("priority").notNull().default("medium"),
    done: boolean("done").notNull().default(false),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index("tasks_org_assignee_idx").on(t.orgId, t.assignedToId, t.done)],
);

export type Organization = typeof organizations.$inferSelect;
export type User = typeof users.$inferSelect;
export type Lead = typeof leads.$inferSelect;
export type Activity = typeof activities.$inferSelect;
export type Task = typeof tasks.$inferSelect;
export type LeadSource = (typeof leadSourceEnum.enumValues)[number];
export type LeadStatus = (typeof leadStatusEnum.enumValues)[number];
export type Purpose = (typeof purposeEnum.enumValues)[number];
export type Priority = (typeof priorityEnum.enumValues)[number];
