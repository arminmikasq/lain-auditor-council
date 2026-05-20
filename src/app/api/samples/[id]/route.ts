import { SAMPLES } from "@/data/samples";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ id: string }> }
) {
  const { id } = await ctx.params;
  const sample = SAMPLES.find((s) => s.id === id);
  if (!sample) return new Response("not found", { status: 404 });
  return Response.json(sample);
}
