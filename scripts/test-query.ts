/**
 * Vector retrieval verification script against Upstash Vector and Gemini embeddings.
 *
 * Usage:
 *   npm run test-query "Where is Sreedhareeyam hospital located?"
 *   npm run test-query -- --suite
 */

import { Index } from "@upstash/vector";
import { GoogleGenerativeAI, type EmbedContentRequest } from "@google/generative-ai";

interface DimensionalEmbedRequest extends EmbedContentRequest {
  outputDimensionality?: number;
}

const DEFAULT_SUITE = [
  "What Ayurvedic treatments does Sreedhareeyam offer for eye problems?",
  "Where is Sreedhareeyam Ayurvedic Eye Hospital located and what are its branches?",
  "What is Netra Tarpana and how does Sreedhareeyam perform it?",
  "Does Sreedhareeyam treat diabetic retinopathy and glaucoma?",
  "Who are the doctors or founders of Sreedhareeyam?",
  "What is Sunetra eye drops?",
  "How can I book an appointment at Sreedhareeyam?",
];

function getEnvClients() {
  const upstashUrl = process.env.UPSTASH_VECTOR_REST_URL;
  const upstashToken = process.env.UPSTASH_VECTOR_REST_TOKEN;
  const googleKey = process.env.GOOGLE_GENERATIVE_AI_API_KEY;

  if (!upstashUrl || !upstashToken) {
    throw new Error("Missing UPSTASH_VECTOR_REST_URL or UPSTASH_VECTOR_REST_TOKEN in .env.local");
  }
  if (!googleKey) {
    throw new Error("Missing GOOGLE_GENERATIVE_AI_API_KEY in .env.local");
  }

  return {
    vectorIndex: new Index({ url: upstashUrl, token: upstashToken }),
    genAI: new GoogleGenerativeAI(googleKey),
  };
}

async function embedQuery(genAI: GoogleGenerativeAI, text: string): Promise<number[]> {
  const model = genAI.getGenerativeModel({ model: "gemini-embedding-001" });
  const request: DimensionalEmbedRequest = {
    content: { role: "user", parts: [{ text }] },
    outputDimensionality: 768,
  };
  const result = await model.embedContent(request);
  return result.embedding.values;
}

async function runQuery(
  vectorIndex: Index,
  genAI: GoogleGenerativeAI,
  query: string,
  previewLimit: number
) {
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");
  console.log(`❓  Query: "${query}"`);
  console.log("━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━");

  const vector = await embedQuery(genAI, query);
  const results = await vectorIndex.query({
    vector,
    topK: 5,
    includeMetadata: true,
  });

  if (!results || results.length === 0) {
    console.log("❌  No matches found.\n");
    return;
  }

  results.forEach((res, index) => {
    const meta = res.metadata as
      | {
          title?: string;
          source?: string;
          text?: string;
          chunkIndex?: number;
        }
      | undefined;

    const similarity = typeof res.score === "number" ? `${(res.score * 100).toFixed(1)}%` : "N/A";
    const text = (meta?.text ?? "").replace(/\s+/g, " ").trim();
    const preview =
      previewLimit > 0 && text.length > previewLimit ? `${text.slice(0, previewLimit)}…` : text;

    console.log(`  #${index + 1} [${similarity}] ${meta?.title ?? "Untitled"}`);
    console.log(`      🔗 ${meta?.source ?? "Unknown"}`);
    console.log(`      📝 ${preview}`);
  });
  console.log();
}

async function main() {
  const args = process.argv.slice(2);
  const runSuite = args.includes("--suite");
  const queryArg = args.find((a) => !a.startsWith("--"));

  const { vectorIndex, genAI } = getEnvClients();
  const info = await vectorIndex.info();
  console.log(`📊  Upstash Index: ${info.vectorCount} vectors (${info.dimension} dims, ${info.similarityFunction})\n`);

  if (runSuite) {
    for (const q of DEFAULT_SUITE) {
      await runQuery(vectorIndex, genAI, q, 220);
    }
  } else {
    const query = queryArg || DEFAULT_SUITE[0];
    await runQuery(vectorIndex, genAI, query, 0);
  }
}

main().catch((err: unknown) => {
  console.error("\n❌  Query error:", err);
  process.exit(1);
});
