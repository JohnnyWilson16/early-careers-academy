import { redirect } from "next/navigation";
import { getCurrentActor } from "@/server/authorization/actor";
import { homePathFor } from "@/server/authorization/permissions";

export default async function Home() {
  const actor = await getCurrentActor();
  redirect(actor ? homePathFor(actor.roles) : "/login");
}
