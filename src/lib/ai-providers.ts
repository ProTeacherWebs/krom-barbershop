export type AiProviderId = "groq" | "gemini" | "openai";

export interface AiProviderConfig {
  id: AiProviderId;
  label: string;
  apiKey: string;
  baseUrl: string;
  model: string;
}

export interface OpenAiToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

export interface OpenAiChatMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: OpenAiToolCall[];
  tool_call_id?: string;
}

export interface ChatCompletionResult {
  provider: AiProviderId;
  model: string;
  failoverUsed: boolean;
  message: {
    role: "assistant";
    content: string | null;
    tool_calls?: OpenAiToolCall[];
  };
}

const DEFAULT_COOLDOWN_MS = 60_000;
const providerCooldowns = new Map<AiProviderId, number>();

export function resetProviderCooldowns(): void {
  providerCooldowns.clear();
}

export function resolveAiProviders(
  env: NodeJS.ProcessEnv = process.env
): AiProviderConfig[] {
  const catalog: Record<AiProviderId, AiProviderConfig> = {
    groq: {
      id: "groq",
      label: "Groq (GPT)",
      apiKey: env.GROQ_API_KEY?.trim() ?? "",
      baseUrl: (env.GROQ_BASE_URL?.trim() || "https://api.groq.com/openai/v1").replace(
        /\/$/,
        ""
      ),
      model: env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
    },
    gemini: {
      id: "gemini",
      label: "Google Gemini",
      apiKey: env.GEMINI_API_KEY?.trim() ?? "",
      baseUrl: (
        env.GEMINI_BASE_URL?.trim() ||
        "https://generativelanguage.googleapis.com/v1beta/openai"
      ).replace(/\/$/, ""),
      model: env.GEMINI_MODEL?.trim() || "gemini-2.5-flash",
    },
    openai: {
      id: "openai",
      label: "OpenAI-compatible",
      apiKey: env.AI_API_KEY?.trim() ?? "",
      baseUrl: (env.AI_BASE_URL?.trim() || "https://api.openai.com/v1").replace(
        /\/$/,
        ""
      ),
      model: env.AI_MODEL?.trim() || "gpt-4o-mini",
    },
  };

  const primary = env.AI_PRIMARY_PROVIDER?.toLowerCase().trim() || "groq";
  const order: AiProviderId[] =
    primary === "gemini"
      ? ["gemini", "groq", "openai"]
      : primary === "openai"
        ? ["openai", "groq", "gemini"]
        : ["groq", "gemini", "openai"];

  return order.map((id) => catalog[id]).filter((p) => p.apiKey.length > 0);
}

export function hasAnyAiProviderConfigured(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return resolveAiProviders(env).length > 0;
}

function orderByHealth(
  providers: AiProviderConfig[],
  nowMs: number
): AiProviderConfig[] {
  const healthy: AiProviderConfig[] = [];
  const cooling: AiProviderConfig[] = [];
  for (const p of providers) {
    const until = providerCooldowns.get(p.id) ?? 0;
    if (until > nowMs) {
      cooling.push(p);
    } else {
      healthy.push(p);
    }
  }
  return [...healthy, ...cooling];
}

export async function callChatCompletionWithFailover(params: {
  messages: OpenAiChatMessage[];
  tools: unknown[];
  temperature?: number;
  timeoutMs?: number;
  cooldownMs?: number;
  env?: NodeJS.ProcessEnv;
  fetchImpl?: typeof fetch;
  nowMs?: number;
}): Promise<ChatCompletionResult> {
  const {
    messages,
    tools,
    temperature = 0.2,
    timeoutMs = 15_000,
    cooldownMs = DEFAULT_COOLDOWN_MS,
    env = process.env,
    fetchImpl = fetch,
    nowMs = Date.now(),
  } = params;

  const configured = resolveAiProviders(env);
  if (configured.length === 0) {
    throw new Error("No AI providers configured");
  }

  const candidates = orderByHealth(configured, nowMs);
  const errors: string[] = [];

  for (let i = 0; i < candidates.length; i++) {
    const provider = candidates[i];
    const url = `${provider.baseUrl}/chat/completions`;

    try {
      const res = await fetchImpl(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${provider.apiKey}`,
        },
        body: JSON.stringify({
          model: provider.model,
          messages,
          tools,
          tool_choice: "auto",
          temperature,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (!res.ok) {
        const bodyText = await res.text().catch(() => "");
        const shortErr = `${provider.id} HTTP ${res.status}${bodyText ? `: ${bodyText.slice(0, 180)}` : ""}`;
        console.warn(`[AI Router] Provider failed, switching: ${shortErr}`);
        providerCooldowns.set(provider.id, nowMs + cooldownMs);
        errors.push(shortErr);
        continue;
      }

      const data = (await res.json()) as {
        choices?: Array<{
          message?: {
            role?: string;
            content?: string | null;
            tool_calls?: OpenAiToolCall[];
          };
        }>;
      };

      const msg = data.choices?.[0]?.message;
      if (!msg) {
        const emptyErr = `${provider.id}: empty choices response`;
        console.warn(`[AI Router] Provider failed, switching: ${emptyErr}`);
        providerCooldowns.set(provider.id, nowMs + cooldownMs);
        errors.push(emptyErr);
        continue;
      }

      // Normalize tool_calls so every entry has an ID (some Gemini responses omit it)
      const normalizedToolCalls = Array.isArray(msg.tool_calls)
        ? msg.tool_calls.map((tc, idx) => ({
            id: tc.id || `${provider.id}_call_${nowMs}_${idx}`,
            type: "function" as const,
            function: {
              name: tc.function.name,
              arguments: tc.function.arguments || "{}",
            },
          }))
        : undefined;

      providerCooldowns.delete(provider.id);

      const failoverUsed = i > 0 || provider.id !== configured[0].id;
      return {
        provider: provider.id,
        model: provider.model,
        failoverUsed,
        message: {
          role: "assistant",
          content: msg.content ?? null,
          ...(normalizedToolCalls && normalizedToolCalls.length > 0
            ? { tool_calls: normalizedToolCalls }
            : {}),
        },
      };
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      const netErr = `${provider.id} error: ${reason}`;
      console.warn(`[AI Router] Provider threw error, switching: ${netErr}`);
      providerCooldowns.set(provider.id, nowMs + cooldownMs);
      errors.push(netErr);
    }
  }

  throw new Error(`All AI providers failed (${errors.join(" | ")})`);
}
