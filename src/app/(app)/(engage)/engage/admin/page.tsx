import { redirect } from "next/navigation";

/** Engage is managed together with the CRM now. */
export default function EngageAdmin() {
  redirect("/admin");
}
