import type { Metadata } from "next";
import { LegalPage, type LegalSection } from "@/components/legal-page";

export const metadata: Metadata = {
  title: "Data Deletion",
  description:
    "How to delete your data from Orqad AI CRM — for agency owners, people who submitted a lead form, and Facebook or WhatsApp users.",
  alternates: { canonical: "/data-deletion" },
};

const SECTIONS: LegalSection[] = [
  {
    title: "1. Agency owners and team members",
    paragraphs: [
      "If your agency uses Orqad AI CRM, the account owner can delete the workspace and all associated data from inside Orqad AI CRM (Settings), or by emailing management@devmatesolutions.com with the subject \"Delete my Orqad AI CRM data\" from the account owner's email address.",
      "Disconnecting a Facebook Page or WhatsApp number in Integrations stops new leads and messages arriving, but does not by itself delete data already in the workspace — use the steps above to delete that data too.",
    ],
  },
  {
    title: "2. People who submitted a lead form or sent a message",
    paragraphs: [
      "If you gave your details to a real estate agency through a Facebook lead form, WhatsApp, or another channel, that agency controls your data in Orqad AI CRM. Contact the agency directly and ask them to delete your record — they can remove it from their workspace.",
      "If you cannot reach the agency, email management@devmatesolutions.com with the subject \"Delete my lead data\", the agency's name, and the phone number or email you used. We will forward the request to the agency and confirm once it is handled.",
    ],
  },
  {
    title: "3. Facebook-connected users",
    paragraphs: [
      "If you connected your Facebook account or Page to Orqad AI CRM and want the data Orqad AI CRM holds about you removed, email management@devmatesolutions.com with the subject \"Facebook data deletion\" and include the email address on your Facebook account. You can also remove Orqad AI CRM's access at any time in your Facebook settings under Apps and Websites; disconnecting in Orqad AI CRM Integrations unsubscribes the Page from lead webhooks.",
    ],
  },
  {
    title: "4. WhatsApp users",
    paragraphs: [
      "Messages you sent to an agency's WhatsApp Business number are stored in that agency's Orqad AI CRM workspace. Ask the agency to delete your conversation, or email management@devmatesolutions.com with the subject \"Delete my WhatsApp data\", the agency's name and your phone number, and we will forward the request and confirm once it is handled.",
    ],
  },
  {
    title: "5. What happens after you ask",
    paragraphs: [],
    bullets: [
      "We confirm receipt and may verify your identity (for example, that the request comes from the account owner's email) before deleting.",
      "Workspace and account data is deleted within 30 days of a verified request, including lead records, WhatsApp message history and connected-account tokens.",
      "We keep only what UAE law requires us to keep (for example billing records), and only for as long as required.",
      "We confirm by email when deletion is complete.",
    ],
  },
  {
    title: "6. Contact",
    paragraphs: [
      "Techmate Solutions FZ LLC (DevMate Solutions), Dubai, UAE — management@devmatesolutions.com — orqadcrm.devmatesolutions.com. See also our Privacy Policy for how data is collected and used.",
    ],
  },
];

export default function DataDeletionPage() {
  return (
    <LegalPage
      title="Data Deletion"
      intro="How to delete data held in Orqad AI CRM, a product of Techmate Solutions FZ LLC (DevMate Solutions), Dubai, UAE."
      sections={SECTIONS}
    />
  );
}
