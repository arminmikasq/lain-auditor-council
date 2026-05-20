# Lain Auditor Council

> 🔗 **Live demo**: https://lain-auditor-council.vercel.app

Multi-agent smart contract review powered by **MiMo v2.5 Pro**. Paste a Solidity contract and three AI agents debate it live, streamed token-by-token via SSE. A fourth agent delivers the verdict.

## The Council

| Agent | Role | Voice |
|-------|------|-------|
| 🛡️ **Lain** | White-Hat Auditor | OpenZeppelin idioms, line-cited findings, measured |
| 🗡️ **Yor** | Black-Hat Attacker | Attack surface, $ damage estimate, blunt |
| 🚀 **Aria** | VC Optimist | Mechanism design, distribution, founder-fit |
| ⚖️ **Foreman** | Verdict Synth | Security/Investment/Attack scores + DEPLOY/REJECT |

Each speaks in turn. The Foreman never sees the source — only the council transcript — so the synthesis is grounded in the debate, not duplication.

## Why this is interesting (hackathon angle)

- **Multi-agent demo that's actually demoable** — you watch the council think live. No "click button, wait 30s, get JSON".
- **Three personas exploit MiMo's reasoning consistency** under different system prompts in the same session.
- **Token-streaming UX** — SSE event types (`turn_start`, `delta`, `turn_end`, `done`) keep latency feel ~200ms.
- **Built-in honeypot/rugpull samples** so judges can convene the council without writing Solidity themselves.

## Stack

Next.js 16 · React 19 · Tailwind · Framer Motion · MiMo via 9router (`/v1/chat/completions` OpenAI-compatible)

## Run

```bash
npm install
# Edit .env.local with your 9router URL + key
npm run dev
```

Open http://localhost:3000

## Architecture

```
client                                server
──────                                ──────
[Convene Council]  ──POST /api/debate──▶  for each persona in [whitehat, blackhat, optimist, foreman]:
                                            stream MiMo with that persona's system prompt
                                            → SSE: turn_start | delta* | turn_end
                                          (foreman gets the prior 3 transcripts as user msg)
       ▲                                  
       └──── SSE token stream ◀───────────┘
```

Each persona is just a system prompt + temperature in `src/lib/personas.ts`. Add a fourth voice (e.g. "Tokenomics Sceptic") by appending to the array.

## License

MIT
