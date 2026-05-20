import { NextRequest } from "next/server";
import { PERSONAS, DEBATE_ORDER, type PersonaId } from "@/lib/personas";
import { streamMimo, type ChatMsg } from "@/lib/mimo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface DebateBody {
  source: string;
  contractName?: string;
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as DebateBody;
  if (!body.source || body.source.trim().length < 20) {
    return new Response(JSON.stringify({ error: "source too short" }), { status: 400 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) => {
        controller.enqueue(encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      };

      const replies: Record<string, string> = {};

      try {
        for (const id of DEBATE_ORDER) {
          const persona = PERSONAS[id];
          send("turn_start", {
            id, name: persona.name, title: persona.title,
            emoji: persona.emoji, color: persona.color,
          });

          const messages: ChatMsg[] = [
            { role: "system", content: persona.system },
          ];

          if (id === "foreman") {
            const transcript = (["whitehat", "blackhat", "optimist"] as PersonaId[])
              .map((p) => `## ${PERSONAS[p].name} (${PERSONAS[p].title})\n${replies[p] ?? "(no reply)"}`)
              .join("\n\n");
            messages.push({
              role: "user",
              content: `Here is the council transcript reviewing **${body.contractName ?? "the contract"}**:\n\n${transcript}\n\nNow render the verdict.`,
            });
          } else {
            messages.push({
              role: "user",
              content: `Review this Solidity contract${body.contractName ? ` (named "${body.contractName}")` : ""}:\n\n\`\`\`solidity\n${body.source}\n\`\`\`\n\nGive your verdict in your persona's voice.`,
            });
          }

          let acc = "";
          let reasoningChars = 0;
          try {
            // MiMo v2.5-pro is a reasoning model. Reasoning tokens count toward max_tokens
            // and can easily consume 1000+ before content starts. Give it real headroom.
            for await (const chunk of streamMimo(messages, {
              temperature: id === "foreman" ? 0.3 : 0.7,
              maxTokens: id === "foreman" ? 3000 : 2500,
            })) {
              if (chunk.type === "reasoning") {
                reasoningChars += chunk.text.length;
                // Throttled: only ping client every ~80 reasoning chars so the
                // "thinking…" indicator stays alive without spamming the SSE.
                if (reasoningChars % 80 < chunk.text.length) {
                  send("reasoning", { id, chars: reasoningChars });
                }
              } else {
                acc += chunk.text;
                send("delta", { id, text: chunk.text });
              }
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : String(err);
            send("error", { id, message: msg });
            acc = `(${persona.name} could not respond: ${msg})`;
          }

          if (!acc.trim()) {
            // Reasoning ran but no content emerged — likely max_tokens hit.
            const fallback = `(${persona.name} thought it through but ran out of tokens before delivering a verdict — try a shorter contract or rerun.)`;
            send("delta", { id, text: fallback });
            acc = fallback;
          }

          replies[id] = acc;
          send("turn_end", { id });
        }
        send("done", { ok: true });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        send("fatal", { message: msg });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
