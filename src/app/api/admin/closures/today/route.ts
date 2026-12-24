import { getClosureActor, respondWith, unauthorized } from "@/lib/closure-http";
import { closeToday, reopenToday } from "@/lib/closure-service";

export async function POST() {
  const actor = await getClosureActor();
  if (!actor) return unauthorized();
  return respondWith(closeToday(actor), 201);
}

export async function DELETE() {
  const actor = await getClosureActor();
  if (!actor) return unauthorized();
  return respondWith(reopenToday(actor));
}
