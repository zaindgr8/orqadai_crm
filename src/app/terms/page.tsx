import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Terms of Service",
  description:
    "The terms for using Orqad AI CRM, the AI real estate CRM by Techmate Solutions FZ LLC (DevMate Solutions).",
  alternates: { canonical: "/terms" },
};

const SECTIONS: LegalSection[] = [
  {
    title: "1. Who we are",
    paragraphs: [
      "Orqad AI CRM is a product of Techmate Solutions FZ LLC (DevMate Solutions), Dubai, United Arab Emirates. Contact: management@devmatesolutions.com. By creating a workspace or using Orqad AI CRM, you agree to these terms on behalf of your agency.",
    ],
  },
  {
    title: "2. The service",
    paragraphs: [
      "Orqad AI CRM is a customer relationship management platform for real estate brokerages: leads, listings, tasks, team members and client conversations in one place. Agencies can connect their Facebook Page (for Lead Ads) and WhatsApp Business account so leads and messages from those channels appear inside Orqad AI CRM.",
      "We may improve or change features over time. If a change materially reduces the service you pay for, we will tell account owners in advance.",
    ],
  },
  {
    title: "3. Accounts",
    paragraphs: [],
    bullets: [
      "You must give accurate account details and keep your login credentials safe. Activity under your account is your responsibility.",
      "Agency owners and managers control who on their team can access the workspace and which Facebook Pages and WhatsApp numbers are connected.",
      "New workspaces may need approval before full access is granted.",
    ],
  },
  {
    title: "4. Your data",
    paragraphs: [
      "Lead, client and listing data your agency enters or receives through connected channels belongs to your agency. We store and process it only to provide Orqad AI CRM, as described in our Privacy Policy. We do not sell agency or lead data, and we do not use it for advertising.",
      "You are responsible for having the right to collect and use the personal data you put into Orqad AI CRM, including contacting leads who submitted forms or messages to your agency.",
    ],
  },
  {
    title: "5. Connected Meta accounts",
    paragraphs: [
      "When you connect a Facebook Page or WhatsApp Business account, you authorise Orqad AI CRM to receive lead form submissions and WhatsApp messages for that Page or number, and to send WhatsApp messages on your agency's behalf. Your use of Facebook, Lead Ads and WhatsApp remains subject to Meta's own terms and policies, including WhatsApp messaging rules and the 24-hour customer service window.",
      "You can disconnect a Page or number at any time in Integrations. Disconnecting stops new leads and messages arriving through that connection; data already in your workspace stays until you delete it.",
    ],
  },
  {
    title: "6. Acceptable use",
    paragraphs: ["You must not use Orqad AI CRM to:"],
    bullets: [
      "Send spam, unsolicited bulk messages, or messages that break WhatsApp, Meta or UAE marketing rules (including do-not-call / do-not-contact requirements).",
      "Upload or process data you have no right to use, or impersonate another agency or person.",
      "Attempt to access another agency's workspace, probe or disrupt the service, or reverse-engineer it beyond what the law allows.",
      "Publish listings without the permits UAE rules require (for example a valid Trakheesi permit in Dubai).",
    ],
  },
  {
    title: "7. Fees",
    paragraphs: [
      "Fees, seats and billing periods are as agreed with your agency in writing. Third-party costs (for example Meta conversation charges or telephony) are yours unless agreed otherwise. If fees are overdue, we may suspend access after giving notice.",
    ],
  },
  {
    title: "8. Availability and support",
    paragraphs: [
      "We work to keep Orqad AI CRM available and secure, but the service is provided \"as is\" and may be interrupted for maintenance or by failures at our hosting or Meta. Support is available at management@devmatesolutions.com.",
    ],
  },
  {
    title: "9. Liability",
    paragraphs: [
      "To the extent the law allows, Techmate Solutions FZ LLC is not liable for indirect or consequential losses, lost profits, or losses caused by Meta, portal or telecom providers. Nothing in these terms limits liability that cannot be limited under UAE law.",
    ],
  },
  {
    title: "10. Ending the service",
    paragraphs: [
      "You may close your workspace at any time. We may suspend or close a workspace that breaks these terms, after notice where practical. When an account is closed, its data is deleted as described in our Privacy Policy and Data Deletion page.",
    ],
  },
  {
    title: "11. Changes and governing law",
    paragraphs: [
      "We may update these terms; material changes will be notified to account owners and the \"Last updated\" date above will change. These terms are governed by the laws of the United Arab Emirates.",
      "Questions: Techmate Solutions FZ LLC (DevMate Solutions) — management@devmatesolutions.com — orqadcrm.devmatesolutions.com.",
    ],
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms of Service"
      intro="These terms cover the use of Orqad AI CRM by real estate agencies and their teams."
      sections={SECTIONS}
    />
  );
}
