import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  callChatCompletionWithFailover,
  hasAnyAiProviderConfigured,
  resetProviderCooldowns,
  resolveAiProviders,
} from "@/lib/ai-providers";

function makeOkResponse(content: string) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { role: "assistant", content } }],
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
}

describe("multi-provider AI router (Groq <-> Gemini)", () => {
  beforeEach(() => {
    resetProviderCooldowns();
  });

  it("orders providers according to AI_PRIMARY_PROVIDER and skips unconfigured ones", () => {
    const groqFirst = resolveAiProviders({
      NODE_ENV: "test",
      AI_PRIMARY_PROVIDER: "groq",
      GROQ_API_KEY: "gsk_test",
      GEMINI_API_KEY: "AIza_test",
    });
    expect(groqFirst.map((p) => p.id)).toEqual(["groq", "gemini"]);

    const geminiFirst = resolveAiProviders({
      NODE_ENV: "test",
      AI_PRIMARY_PROVIDER: "gemini",
      GROQ_API_KEY: "gsk_test",
      GEMINI_API_KEY: "AIza_test",
    });
    expect(geminiFirst.map((p) => p.id)).toEqual(["gemini", "groq"]);

    const onlyGemini = resolveAiProviders({
      NODE_ENV: "test",
      AI_PRIMARY_PROVIDER: "groq",
      GEMINI_API_KEY: "AIza_test",
    });
    expect(onlyGemini.map((p) => p.id)).toEqual(["gemini"]);
    expect(hasAnyAiProviderConfigured({ NODE_ENV: "test" })).toBe(false);
  });

  it("fails over from Groq to Gemini on HTTP 503 or network error", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("Service unavailable", { status: 503 }))
      .mockResolvedValueOnce(makeOkResponse("Ответ от Gemini"));

    const result = await callChatCompletionWithFailover({
      messages: [{ role: "user", content: "Привет" }],
      tools: [],
      env: {
        NODE_ENV: "test",
        AI_PRIMARY_PROVIDER: "groq",
        GROQ_API_KEY: "gsk_test",
        GEMINI_API_KEY: "AIza_test",
      },
      fetchImpl: fetchMock,
      nowMs: 1_000_000,
    });

    expect(result.provider).toBe("gemini");
    expect(result.failoverUsed).toBe(true);
    expect(result.message.content).toBe("Ответ от Gemini");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("api.groq.com");
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain(
      "generativelanguage.googleapis.com"
    );
  });

  it("fails over from Gemini to Groq on HTTP 429 when Gemini is primary", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("Rate limit", { status: 429 }))
      .mockResolvedValueOnce(makeOkResponse("Ответ от Groq"));

    const result = await callChatCompletionWithFailover({
      messages: [{ role: "user", content: "Запиши меня" }],
      tools: [],
      env: {
        NODE_ENV: "test",
        AI_PRIMARY_PROVIDER: "gemini",
        GROQ_API_KEY: "gsk_test",
        GEMINI_API_KEY: "AIza_test",
      },
      fetchImpl: fetchMock,
      nowMs: 2_000_000,
    });

    expect(result.provider).toBe("groq");
    expect(result.failoverUsed).toBe(true);
    expect(result.message.content).toBe("Ответ от Groq");
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain(
      "generativelanguage.googleapis.com"
    );
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain("api.groq.com");
  });

  it("respects cooldown period and retries primary after cooldown expires", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      // Call 1: Groq fails -> Gemini succeeds
      .mockRejectedValueOnce(new Error("Connection reset"))
      .mockResolvedValueOnce(makeOkResponse("From Gemini 1"))
      // Call 2 (during cooldown): skips Groq, calls Gemini directly
      .mockResolvedValueOnce(makeOkResponse("From Gemini 2"))
      // Call 3 (after cooldown): retries Groq and succeeds
      .mockResolvedValueOnce(makeOkResponse("Back on Groq"));

    const env: NodeJS.ProcessEnv = {
      NODE_ENV: "test",
      AI_PRIMARY_PROVIDER: "groq",
      GROQ_API_KEY: "gsk_test",
      GEMINI_API_KEY: "AIza_test",
    };

    const r1 = await callChatCompletionWithFailover({
      messages: [{ role: "user", content: "1" }],
      tools: [],
      env,
      fetchImpl: fetchMock,
      nowMs: 100_000,
      cooldownMs: 60_000,
    });
    expect(r1.provider).toBe("gemini");

    const r2 = await callChatCompletionWithFailover({
      messages: [{ role: "user", content: "2" }],
      tools: [],
      env,
      fetchImpl: fetchMock,
      nowMs: 120_000,
      cooldownMs: 60_000,
    });
    expect(r2.provider).toBe("gemini");
    expect(fetchMock).toHaveBeenCalledTimes(3); // Groq skipped on call 2

    const r3 = await callChatCompletionWithFailover({
      messages: [{ role: "user", content: "3" }],
      tools: [],
      env,
      fetchImpl: fetchMock,
      nowMs: 161_000,
      cooldownMs: 60_000,
    });
    expect(r3.provider).toBe("groq");
    expect(r3.failoverUsed).toBe(false);
  });

  it("throws descriptive error when all providers fail", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response("Groq down", { status: 500 }))
      .mockResolvedValueOnce(new Response("Gemini quota", { status: 429 }));

    await expect(
      callChatCompletionWithFailover({
        messages: [{ role: "user", content: "Тест" }],
        tools: [],
        env: {
          NODE_ENV: "test",
          AI_PRIMARY_PROVIDER: "groq",
          GROQ_API_KEY: "gsk_test",
          GEMINI_API_KEY: "AIza_test",
        },
        fetchImpl: fetchMock,
        nowMs: 500_000,
      })
    ).rejects.toThrow(/All AI providers failed/);
  });
});
