/**
 * Demo data for local development: one Dubai brokerage, four users and a
 * spread of leads from different portals. Run with `npm run db:seed`.
 * All logins use the password in SEED_PASSWORD below (local dev only).
 */
import { randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema.ts";
import { ingestLead, type LeadInput } from "../leads/core.ts";

const SEED_PASSWORD = "propmate-demo";

const client = postgres(process.env.DATABASE_URL!, { max: 1 });
const db = drizzle(client, { schema });

async function main() {
  // Safety: the seed wipes every organisation, so it only runs on a local database.
  if (!/@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL ?? "")) {
    throw new Error("Refusing to seed: DATABASE_URL is not a local database. The seed deletes all data.");
  }
  await db.delete(schema.organizations); // cascades to everything

  const [org] = await db
    .insert(schema.organizations)
    .values({
      name: "Marina Heights Real Estate",
      slug: "marina-heights",
      apiKey: `pm_live_${randomBytes(18).toString("hex")}`,
      status: "active",
      seats: 10,
      annualPrice: 10000,
      approvedAt: new Date(),
      accessUntil: new Date(Date.now() + 365 * 86_400_000),
    })
    .returning();

  const passwordHash = await bcrypt.hash(SEED_PASSWORD, 10);
  const people = [
    { name: "Sara Al Mansoori", email: "owner@propmate.test", role: "owner" as const, receivesLeads: false },
    { name: "Omar Haddad", email: "manager@propmate.test", role: "manager" as const, receivesLeads: true },
    { name: "Priya Nair", email: "priya@propmate.test", role: "agent" as const, receivesLeads: true },
    { name: "Daniel Novak", email: "daniel@propmate.test", role: "agent" as const, receivesLeads: true },
  ];
  const users = await db
    .insert(schema.users)
    .values(
      people.map((p, i) => ({
        ...p,
        orgId: org.id,
        passwordHash,
        brokerCardNo: p.role === "owner" ? null : `BRN-${48210 + i}`,
        // Local demo only: the owner can also open /admin.
        isPlatformAdmin: p.role === "owner",
      })),
    )
    .returning();

  const leads: LeadInput[] = [
    { name: "Ahmed Khalil", phone: "050 123 4567", source: "property_finder", area: "Dubai Marina", propertyType: "Apartment", bedrooms: 2, budgetMin: 1_800_000, budgetMax: 2_400_000, message: "Interested in a 2BR with full marina view, ready to move. Cash buyer." },
    { name: "Elena Petrova", phone: "+7 916 555 0192", email: "elena.p@example.com", source: "bayut", area: "Palm Jumeirah", propertyType: "Villa", bedrooms: 4, budgetMin: 12_000_000, budgetMax: 18_000_000, message: "Looking for a signature villa, Golden Visa eligible." },
    { name: "Rahul Mehta", phone: "0559876543", source: "meta", area: "JVC", propertyType: "Apartment", bedrooms: 1, budgetMax: 900_000, message: "Off-plan 1BR with payment plan" },
    { name: "Fatima Al Zaabi", phone: "+971 52 444 1122", source: "website", purpose: "rent", area: "Downtown Dubai", propertyType: "Apartment", bedrooms: 2, budgetMax: 180_000, message: "Yearly rent, 4 cheques, need by January." },
    { name: "James Whitfield", email: "j.whitfield@example.co.uk", phone: "+44 7700 900123", source: "google", area: "Dubai Hills Estate", propertyType: "Townhouse", bedrooms: 3, budgetMin: 3_500_000, budgetMax: 4_500_000 },
    { name: "Li Wei", phone: "+86 138 0013 8000", source: "dubizzle", area: "Business Bay", propertyType: "Apartment", bedrooms: 1, budgetMax: 1_300_000 },
    { name: "Mohammed Saeed", phone: "050 777 8899", source: "referral", purpose: "sell", area: "Arabian Ranches", propertyType: "Villa", bedrooms: 5, budgetMin: 7_000_000, message: "Wants a valuation and to list his villa exclusively." },
    { name: "Hannah Schmidt", phone: "+49 151 2345 6789", source: "whatsapp", area: "Dubai Creek Harbour", propertyType: "Apartment", bedrooms: 2, budgetMax: 2_200_000 },
    // Duplicate enquiry: same person as Ahmed from a different portal.
    { name: "Ahmed K.", phone: "+971501234567", source: "bayut", area: "Dubai Marina", message: "Also saw your listing on Bayut." },
  ];

  const ids: string[] = [];
  for (const l of leads) {
    const r = await ingestLead(db, org.id, l);
    ids.push(r.leadId);
  }

  // Move a few leads along the pipeline so the dashboard has shape.
  const progress: Array<[number, schema.LeadStatus]> = [
    [1, "viewing"],
    [3, "contacted"],
    [4, "qualified"],
    [6, "negotiation"],
    [5, "lost"],
  ];
  for (const [i, status] of progress) {
    await db
      .update(schema.leads)
      .set({ status, firstResponseAt: new Date() })
      .where((await import("drizzle-orm")).eq(schema.leads.id, ids[i]));
  }

  // Inventory: one project with units, and a few listings.
  const [priya, daniel, omar] = [users[2], users[3], users[1]];
  const [project] = await db
    .insert(schema.projects)
    .values({
      orgId: org.id,
      name: "Creek Vista Heights",
      developer: "Emaar",
      area: "Dubai Creek Harbour",
      status: "off_plan",
      handover: "Q4 2027",
      paymentPlan: "60/40",
      startingPrice: 1_450_000,
      description: "Two towers with creek and skyline views. 5% booking, 4% DLD fee waived for launch buyers.",
    })
    .returning();
  await db.insert(schema.units).values(
    [
      ["1204", "Apartment", 1, 780, 1_450_000, "available"],
      ["1507", "Apartment", 2, 1_210, 2_150_000, "reserved"],
      ["1802", "Apartment", 2, 1_240, 2_240_000, "available"],
      ["2201", "Apartment", 3, 1_720, 3_350_000, "sold"],
      ["3001", "Penthouse", 4, 3_900, 8_900_000, "available"],
    ].map(([unitNo, unitType, bedrooms, sizeSqft, price, status]) => ({
      orgId: org.id,
      projectId: project.id,
      unitNo: unitNo as string,
      unitType: unitType as string,
      bedrooms: bedrooms as number,
      sizeSqft: sizeSqft as number,
      price: price as number,
      status: status as schema.UnitStatus,
    })),
  );
  await db.insert(schema.listings).values([
    { orgId: org.id, ref: "PM-1001", title: "Marina view 2-bed, high floor", purpose: "sale", status: "live", propertyType: "Apartment", area: "Dubai Marina", building: "Marina Gate 1", bedrooms: 2, bathrooms: 3, sizeSqft: 1_350, price: 2_300_000, permitNumber: "71234567", agentId: priya.id, description: "Full marina view, vacant on transfer, one parking." },
    { orgId: org.id, ref: "PM-1002", title: "Signature villa on the fronds", purpose: "sale", status: "live", propertyType: "Villa", area: "Palm Jumeirah", building: "Frond G", bedrooms: 5, bathrooms: 6, sizeSqft: 7_100, price: 16_500_000, permitNumber: "71234568", agentId: daniel.id },
    { orgId: org.id, ref: "PM-1003", title: "Downtown 2-bed with Burj view", purpose: "rent", status: "live", propertyType: "Apartment", area: "Downtown Dubai", building: "Burj Royale", bedrooms: 2, bathrooms: 2, sizeSqft: 1_100, price: 175_000, agentId: omar.id },
    { orgId: org.id, ref: "PM-1004", title: "JVC 1-bed off-plan resale", purpose: "sale", status: "draft", propertyType: "Apartment", area: "JVC", bedrooms: 1, sizeSqft: 720, price: 880_000, agentId: priya.id },
  ]);

  // Upcoming site visits and meetings so the calendar has shape.
  const hour = 3_600_000;
  await db.insert(schema.tasks).values([
    { orgId: org.id, leadId: ids[1], assignedToId: daniel.id, title: "Site visit: Palm villa", type: "site_visit", priority: "high", dueAt: new Date(Date.now() + 26 * hour) },
    { orgId: org.id, leadId: ids[4], assignedToId: priya.id, title: "Meeting at office: Dubai Hills options", type: "meeting", priority: "medium", dueAt: new Date(Date.now() + 50 * hour) },
    { orgId: org.id, leadId: ids[0], assignedToId: priya.id, title: "Site visit: Marina Gate 1", type: "site_visit", priority: "high", dueAt: new Date(Date.now() + 75 * hour) },
    { orgId: org.id, leadId: ids[3], assignedToId: omar.id, title: "Call back about cheque plan", type: "callback", priority: "medium", dueAt: new Date(Date.now() + 5 * hour) },
  ]);

  const month = new Date(Date.now() + 4 * hour).toISOString().slice(0, 7);
  await db.insert(schema.targets).values(
    [omar, priya, daniel].map((u) => ({ orgId: org.id, userId: u.id, month, calls: 120, siteVisits: 12, deals: 2 })),
  );

  console.log(`Seeded org "${org.name}" with ${users.length} users and ${leads.length} enquiries.`);
  console.log(`Login: owner@propmate.test / ${SEED_PASSWORD}`);
  console.log(`Lead API key: ${org.apiKey}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => client.end());
