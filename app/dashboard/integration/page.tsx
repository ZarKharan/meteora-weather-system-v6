import { redirect } from "next/navigation";

export default function IntegrationRedirectPage() {
  redirect("/dashboard/twin");
}
