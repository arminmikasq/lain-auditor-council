const ROUTER_BASE_URL = process.env.ROUTER_BASE_URL || "http://10.1.1.103:20128/v1";
const ROUTER_API_KEY = process.env.ROUTER_API_KEY!;
const MIMO_MODEL = process.env.MIMO_MODEL || "xmtp/mimo-v2.5-pro";

export interface ChatMsg {
  role: "system" | "user" | "assistant";
  content: string;
}

export type StreamChunk =
  | { type: "reasoning"; text: string }
  | { type: "content"; text: string };

/**
 * Streams MiMo completion. MiMo v2.5-pro is a reasoning model that emits
 * `delta.reasoning_content` (thinking) before `delta.content` (final reply).
 * We yield both as discriminated chunks so callers can show "thinking…" UI
 * and stream the actual answer separately.
 */
export async function* streamMimo(
  messages: ChatMsg[],
  opts: { temperature?: number; maxTokens?: number } = {}
): AsyncGenerator<StreamChunk> {
  const body = {
    model: MIMO_MODEL,
    messages,
    stream: true,
    temperature: opts.temperature ?? 0.7,
    max_tokens: opts.maxTokens ?? 2000,
  };

  const res = await fetch(`${ROUTER_BASE_URL}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ROUTER_API_KEY}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok || !res.body) {
    const text = await res.text().catch(() => "");
    throw new Error(`MiMo upstream error ${res.status}: ${text.slice(0, 200)}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      try {
        const obj = JSON.parse(data);
        const delta = obj.choices?.[0]?.delta;
        if (!delta) continue;
        const reasoning = delta.reasoning_content;
        if (reasoning) yield { type: "reasoning", text: reasoning };
        const content = delta.content;
        if (content) yield { type: "content", text: content };
      } catch {
        // skip malformed frame
      }
    }
  }
}
