/** Fields that have a "Generate with AI" button. */
export const WRITE_KINDS = [
  "listing_title", "listing_description", "project_notes", "agent_bio", "lead_whatsapp", "new_whatsapp",
  "campaign_brief", "campaign_email", "email_body", "email_signature",
  "handoff_message", "out_of_hours", "lead_criteria", "instagram_dm", "instagram_reply", "business_field",
  "brochure_headline", "brochure_letter", "brochure_tagline", "brochure_about", "brochure_location",
] as const;
export type WriteKind = (typeof WRITE_KINDS)[number];
