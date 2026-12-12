# Netra — RAG Chatbot Architecture

## Overview

**Live Demo:** [netrabot.vercel.app](https://netrabot.vercel.app)

A serverless, multilingual, voice-enabled RAG (Retrieval-Augmented Generation) chatbot for **Sreedhareeyam Ayurvedic Eye Hospital & Research Centre** (`sreedhareeyam.com`). It crawls website documentation into a vector knowledge base and answers user questions grounded in retrieved excerpts — featuring streaming Markdown replies, clickable source citations, 12-language auto-detection and UI localization, hands-free voice input (STT), progressive PCM speech playback (TTS), model failover, and Redis-backed quota management.

*Note: This is an independent learning project and is not officially associated with Sreedhareeyam.*

---

## System Architecture

```mermaid
flowchart LR
    W["🌐 Sreedhareeyam Website"] -->|"Crawl & Index (Offline)"| V["💾 Knowledge Base (Upstash Vector)"]
    U["👤 User (Text or Voice)"] <-->|"Ask & Listen"| A["🌿 Netra App (Next.js)"]
    A <-->|"Search Info"| V
    A <-->|"Chat, STT & TTS"| G["🤖 Gemini AI"]
```

---

### Pipeline 1 — Data Ingestion (Offline)

Runs **locally via `npm run ingest` (`tsx`)** — not deployed as part of the serverless runtime. It supports `--dry-run` inspection and `--fetch-missing` incremental scraping into `scripts/.cache_crawled_pages.json`.

```mermaid
sequenceDiagram
    participant S as scripts/ingest.ts
    participant FC as Firecrawl API
    participant TS as RecursiveCharacterTextSplitter
    participant GE as Gemini gemini-embedding-001
    participant UV as Upstash Vector

    S->>FC: crawlUrl(sreedhareeyam.com) / load cache
    FC-->>S: Pages (markdown + title + url)
    S->>S: Strip navbars, cookie modals, maps, & duplicate paragraphs

    loop For each cleaned page
        S->>TS: splitText(cleanedMarkdown)
        TS-->>S: 900-char chunks (180 overlap)
    end

    loop Batch of 40 chunks
        S->>GE: embedContent(chunk.text, dims=768)
        GE-->>S: 768-dim vectors
        S->>UV: upsert({ id, vector, metadata })
    end

    UV-->>S: Indexed
```

| Step        | Tool                             | Details                                                                 |
| ----------- | -------------------------------- | ----------------------------------------------------------------------- |
| **Scrape**  | Firecrawl                        | Crawls `sreedhareeyam.com`, caches raw Markdown + metadata locally      |
| **Clean**   | Custom sanitizers                | Strips navbars, cookie banners, embedded map noise, and boilerplate     |
| **Chunk**   | `RecursiveCharacterTextSplitter` | 900 chars per chunk, 180-char overlap, cross-page duplicate filtering   |
| **Embed**   | Gemini `gemini-embedding-001`    | 768-dimensional vectors in batches of 40 with 429 retry backoff         |
| **Store**   | Upstash Vector                   | REST-based serverless cosine index storing vectors + source metadata    |

> [!TIP]
> Each vector stores `text`, `source` URL, `title`, and `chunkIndex` in Upstash metadata so runtime answers cite verified links without a separate document database.

---

### Pipeline 2 — Chat / Query & Voice (Runtime)

Runs on **Vercel serverless Node.js route handlers** (`maxDuration = 60`).

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant UI as Chat UI (React)
    participant API as Next.js API Routes
    participant RD as Upstash Redis
    participant GE as Gemini Embeddings / 3.5 Flash Transcribe / 3.8 Flash TTS
    participant UV as Upstash Vector
    participant GM as Gemini 3.5 Flash-Lite

    opt Voice Input
        U->>UI: Speaks (Web Audio VAD auto-send)
        UI->>API: POST /api/transcribe (audio Blob)
        API-->>UI: Native-script transcript + detectedLanguage
    end

    U->>UI: Sends prompt
    UI->>API: POST /api/chat { messages, language }
    API->>RD: consumeFeatureQuota("chat")
    RD-->>API: Allowed / Retry-After
    API->>GE: Detect language + translate non-English search query
    API->>GE: embedContent(query, dims=768)
    GE-->>API: 768-dim query vector
    API->>UV: query(topK=20, + comparison/shop fetch)
    UV-->>API: Relevant chunks (score >= 0.78)
    API->>API: Canonical mirror dedup (top 8) & XML prompt assembly
    API->>GM: streamText(systemPrompt + context + history)
    GM-->>API: UIMessageStream (with 10s first-token failover)
    API-->>UI: Streamed Markdown + source-url citations

    opt Auto-Voice or Listen
        UI->>API: POST /api/tts { text, language }
        API-->>UI: Streaming 24 kHz PCM (cached locally as WAV)
    end
```

| Step                    | Tool                                                               | Details                                                                                                              |
| ----------------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| **Voice Input**         | Web Audio VAD + `gemini-3.5-transcribe`                            | Records via `MediaRecorder`, auto-sends on silence, and normalizes romanized Indic transcripts via `/api/transcribe` |
| **Quota Guard**         | Upstash Redis + `rate-limit.ts`                                    | Enforces rolling RPM, Pacific-midnight RPD, and upstream cooldowns across `/api/chat`, `/api/transcribe`, `/api/tts`, and `/api/limits` |
| **Detect & Translate**  | Local heuristics + `gemini-flash-lite-latest`                      | Detects 12 languages (including Manglish/Hinglish/Tanglish) and translates non-English queries for English search    |
| **Retrieve**            | `gemini-embedding-001` + Upstash Vector                            | Queries top-20 matches (`>= 0.78`), merges comparison/shop lookups, and mirror-deduplicates up to 8 canonical chunks |
| **Generate & Failover** | `@ai-sdk/google` (`gemini-3.5-flash-lite` → `gemini-flash-lite-latest`) | Streams cited Markdown via `UIMessageStream` with 10s first-token failover and mid-stream continuation recovery |
| **Voice Output**        | `gemini-3.8-flash-tts` → `gemini-3.8-flash-lite-tts`               | Strips Markdown via `/api/tts` and streams 24 kHz PCM chunks (cached locally as WAV) into the Web Audio player      |

---

## Project Structure

```
rag-chatbot/
├── src/
│   ├── app/
│   │   ├── globals.css                     # Theme variables, animations, source & modal styles
│   │   ├── icon.svg                        # App favicon
│   │   ├── layout.tsx                      # Root layout, viewport config, & deferred multi-script fonts
│   │   ├── page.tsx                        # Main chat entry page
│   │   └── api/
│   │       ├── chat/route.ts               # POST handler — quota check, RAG, streaming & failover
│   │       ├── limits/route.ts             # GET handler — live chat/STT/TTS quota snapshot
│   │       ├── transcribe/route.ts         # POST handler — Gemini 3.5 Transcribe STT + script normalization
│   │       └── tts/route.ts                # POST handler — Tiered Gemini PCM TTS streaming
│   │
│   ├── components/
│   │   ├── theme-provider.tsx              # next-themes client provider wrapper
│   │   ├── chat/
│   │   │   ├── chat-container.tsx          # Streaming chat shell, i18n sync, audio cache & error handling
│   │   │   ├── chat-input.tsx              # Composer, MediaRecorder VAD capture, stop & quota hints
│   │   │   ├── language-select.tsx         # Read-only status pill for auto-detected/active language
│   │   │   ├── message-bubble.tsx          # Markdown bubble, collapsible citations, listen & copy
│   │   │   ├── message-list.tsx            # Empty-state hero, scroll container, & scroll-to-top FAB
│   │   │   ├── quota-hint.tsx              # Accessible hover/focus/touch tooltip for quota & model status
│   │   │   ├── reset-chat-dialog.tsx       # Native <dialog> confirmation before clearing history
│   │   │   ├── theme-toggle.tsx            # Light / dark mode toggle button
│   │   │   └── water-droplet-effect.tsx    # Pointer click ripple effect (respects reduced motion)
│   │   └── ui/                             # shadcn/ui & Base UI primitives
│   │       ├── avatar.tsx
│   │       ├── badge.tsx
│   │       ├── button.tsx
│   │       ├── input.tsx
│   │       └── scroll-area.tsx
│   │
│   ├── lib/
│   │   ├── chat-errors.ts                  # Error classes & HTTP/stream error classification
│   │   ├── gemini.ts                       # GoogleGenAI client (embeddings, translate, detect, STT, TTS)
│   │   ├── i18n.ts                         # Localized UI copy, prompts, & error strings (12 languages)
│   │   ├── language-detect.ts              # Client/server Unicode script & romanized Indic detection
│   │   ├── languages.ts                    # Supported languages, STT codes, & Unicode script patterns
│   │   ├── pcm-player.ts                   # Web Audio progressive PCM player & RIFF WAV Blob encoder
│   │   ├── prompts.ts                      # Domain boundary rules, persona, & XML context builder
│   │   ├── quota-client.ts                 # Quota header parser, tooltips, & error localization helper
│   │   ├── rag.ts                          # Translation-augmented vector retrieval & mirror dedup
│   │   ├── rate-limit.ts                   # Sliding-window RPM/RPD & Redis-backed quota engine
│   │   ├── speech.ts                       # Markdown-to-speech sanitizer & sentence truncation
│   │   ├── upstash.ts                      # Upstash Vector index client
│   │   └── utils.ts                        # `cn` classname merge utility
│   │
│   └── types/
│       └── index.ts                        # Shared ChatMessage, Source, and Vector metadata types
│
├── scripts/
│   ├── clear-index.ts                      # Utility: reset Upstash Vector index
│   ├── ingest.ts                           # Crawl, clean, chunk, embed, & upsert knowledge base
│   └── test-query.ts                       # CLI verification suite against Upstash Vector
│
├── .env.example                            # Documented environment variable template
├── .env.local                              # Local secrets (gitignored)
├── components.json                         # shadcn/ui configuration
├── eslint.config.mjs                       # ESLint config
├── next.config.ts                          # Next.js configuration
├── package.json                            # Scripts & dependencies
├── postcss.config.mjs                      # Tailwind CSS v4 PostCSS plugin
└── tsconfig.json                           # TypeScript configuration
```

---

## Key Components

### 1. Environment Variables (`.env.local`)

Copy [`.env.example`](./.env.example) to `.env.local`:

```env
# ── Runtime (Next.js App & Vercel) ───────────────────────────────────────────
GOOGLE_GENERATIVE_AI_API_KEY=your_gemini_api_key_here

UPSTASH_VECTOR_REST_URL=https://your-index.upstash.io
UPSTASH_VECTOR_REST_TOKEN=your_upstash_vector_rest_token_here

# Optional: Upstash Redis REST credentials for shared serverless quota tracking
# UPSTASH_REDIS_REST_URL=https://your-redis.upstash.io
# UPSTASH_REDIS_REST_TOKEN=your_upstash_redis_rest_token_here

# ── Offline Ingestion Script (`npm run ingest`) ──────────────────────────────
FIRECRAWL_API_KEY=your_firecrawl_api_key_here

# ── Model & Voice Configuration (Optional Overrides) ─────────────────────────
# GEMINI_MODEL=gemini-3.5-flash-lite
# GEMINI_TRANSCRIBE_MODEL=gemini-3.5-transcribe
# GEMINI_TTS_MODEL=gemini-3.8-flash-tts
# GEMINI_TTS_FALLBACK_MODEL=gemini-3.8-flash-lite-tts
# GEMINI_TTS_VOICE=en-in-csagent-5

# ── Project-Wide Quotas (Pacific day boundaries) ─────────────────────────────
# GEMINI_CHAT_RPM=15
# GEMINI_CHAT_RPD=500
# GEMINI_TRANSCRIBE_RPM=3
# GEMINI_TRANSCRIBE_RPD=25
# GEMINI_TTS_RPM=3
# GEMINI_TTS_RPD=10
# GEMINI_TTS_FALLBACK_RPM=3
# GEMINI_TTS_FALLBACK_RPD=10
```

### 2. API Routes (`src/app/api/*`)

- **`POST /api/chat`**:
  1. Validates recent user/assistant turns and strips unanswered cancelled turns.
  2. Checks/consumes project-wide `"chat"` quota via Upstash Redis (or in-memory fallback).
  3. Detects input language (`detectLanguageFromText` + `detectLanguageWithGemini` fallback for ambiguous short Latin text) and emits `X-Detected-Language`.
  4. Runs parallel query translation + `gemini-embedding-001` embedding + Upstash Vector search with mirror-aware deduplication and product link boosting.
  5. Streams Gemini `gemini-3.5-flash-lite` (`google.interactions`) via Vercel AI SDK `streamText()` with 10s first-token failover to `gemini-flash-lite-latest`, 18s idle chunk guards, and single-error stream termination on mid-stream errors or rate limits.
- **`POST /api/transcribe`**:
  1. Accepts audio clips (up to 10 MB) from `MediaRecorder` and normalizes container MIME types.
  2. Transcribes spoken audio using `gemini-3.5-transcribe` without language-lock bias.
  3. Detects the spoken language and transliterates romanized Indic output (e.g. Manglish, Hinglish) into native script when confirmed by heuristic detection.
- **`POST /api/tts`**:
  1. Sanitizes Markdown and URLs into natural speech (`stripMarkdownForSpeech`, `truncateForSpeech`).
  2. Selects an available TTS tier (`gemini-3.8-flash-tts` -> `gemini-3.8-flash-lite-tts` failover) with deterministic voice/seed settings.
  3. Pulls the first 24 kHz `audio/l16` PCM chunk before returning HTTP 200 so upstream errors or rate limits cleanly fail over or return structured 429/5xx JSON.
- **`GET /api/limits`**:
  Returns live non-mutating RPM/RPD/cooldown availability for `chat`, `transcribe`, and `tts`.

### 3. Chat UI, Voice, & Multilingual UX (`src/components/chat/*`)

- Uses `@ai-sdk/react` `useChat()` with `DefaultChatTransport` to stream tokens, render collapsible source citations, recover/clean up cancelled turns, and parse response quota/language headers immediately.
- **Auto-Detected UI Localization (12 Languages)**: English, Malayalam, Hindi, Tamil, Kannada, Telugu, Marathi, Bengali, Gujarati, Arabic (RTL), Spanish, and French — translating headers, empty-state prompts, error banners, tooltips, and confirmation dialogs automatically when text or voice language changes.
- **Hands-Free Voice Input & Progressive TTS**: MediaRecorder + Web Audio VAD automatically detects end-of-speech pause and submits; synthesized `audio/l16` streams start playing progressively as chunks arrive and cache completed replies in memory as RIFF WAV Blobs for instant replay.

### 4. Ingestion & Verification Scripts (`scripts/*`)

- `npm run ingest` — Crawl `sreedhareeyam.com` (or read `scripts/.cache_crawled_pages.json`), clean boilerplate, chunk into 900-char segments, embed with `gemini-embedding-001`, and upsert into Upstash Vector.
- `npm run ingest -- --dry-run` — Preview cleaned pages and chunk counts without calling Gemini/Upstash APIs.
- `npm run ingest -- --fetch-missing` — Scrape any uncached core eye-care URLs before indexing.
- `npm run test-query -- --suite` — Run sample retrieval queries against Upstash Vector and inspect similarity scores.
- `npm run clear-index` — Reset the Upstash Vector index.

---

## Data Model

### Vector Record (Upstash Vector)

```typescript
{
  id: string;              // Readable URL-derived prefix + chunk index (e.g., "www_sreedhareeyam_com_our_legacy#0")
  vector: number[];        // 768-dim cosine embedding from gemini-embedding-001
  metadata: {
    text: string;          // Chunk text injected into <retrieved_context>
    source: string;        // Canonical source page URL
    title: string;         // Normalized page title
    chunkIndex: number;    // Chunk position within the page
  }
}
```

### Quota State Record (Upstash Redis — `netra:quota:v1:<tierId>`)

```typescript
{
  minuteTimestamps: number[]; // Rolling 60s request timestamps (RPM tracking)
  dayKey: string;             // America/Los_Angeles YYYY-MM-DD key (RPD tracking)
  dayCount: number;           // Requests consumed in the active Pacific day
  cooldownUntil: number;      // Epoch ms until upstream 429/5xx cooldown expires
  cooldownReason: "rpm" | "rpd" | "upstream" | null;
}
```

---

## Tech Stack Summary

| Layer             | Technology                                               | Purpose                                                |
| ----------------- | -------------------------------------------------------- | ------------------------------------------------------ |
| **Framework**     | Next.js 16 (App Router) + React 19 + TypeScript          | Full-stack web app & serverless route handlers         |
| **Styling & UI**  | Tailwind CSS v4 + shadcn/ui + Base UI + Lucide           | Responsive themeable UI, RTL support, & accessibility  |
| **AI Streaming**  | Vercel AI SDK v7 (`useChat`, `streamText`) + `@ai-sdk/google` | Client/server UIMessage streaming + source parts  |
| **LLM & Audio**   | `@google/genai` (Gemini 3.5 Flash-Lite, 3.5 Transcribe, 3.8 Flash / Flash-Lite TTS) | Multilingual chat, STT, & streaming PCM TTS |
| **Embeddings**    | Gemini `gemini-embedding-001` (768 dims)                 | Semantic query & document embeddings                   |
| **Vector DB**     | Upstash Vector (`@upstash/vector`)                       | Serverless cosine similarity retrieval                 |
| **Quota Store**   | Upstash Redis (`@upstash/redis`)                         | Cross-container serverless RPM/RPD & cooldown sync     |
| **Web Audio**     | MediaRecorder API + Web Audio API                        | VAD end-of-speech recording & progressive PCM playback |
| **Ingestion**     | Firecrawl + LangChain `RecursiveCharacterTextSplitter`   | Local site crawling, cleaning, & Markdown chunking     |
| **Hosting**       | Vercel                                                   | Serverless deployment (`maxDuration = 60`)               |
