import { getClosureActor, respondWith, unauthorized } from "@/lib/closure-http";
import { editClosure, removeClosure } from "@/lib/closure-service";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Context) {
  const actor = await getClosureActor();
  if (!actor) return unauthorized();
  return respondWith(editClosure((await params).id, await request.json().catch(() => null), actor));
}

export async function DELETE(_request: Request, { params }: Context) {
  const actor = await getClosureActor();
  if (!actor) return unauthorized();
  return respondWith(removeClosure((await params).id, actor));
}
