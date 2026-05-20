import { SAMPLES } from "@/data/samples";

export async function GET() {
  return Response.json({
    samples: SAMPLES.map((s) => ({ id: s.id, name: s.name, blurb: s.blurb, flavor: s.flavor })),
  });
}
