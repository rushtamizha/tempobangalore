import { redirect } from "next/navigation";

// Two-step verification was removed (login is ADMIN_EMAIL + ADMIN_PASSWORD only); keep old links working.
export default function MfaPage() {
  redirect("/admin");
}
