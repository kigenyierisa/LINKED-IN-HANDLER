const OPENAI_COMPATIBLE_PROVIDERS = {
  nvidia: {
    name: "NVIDIA",
    endpoint: "https://integrate.api.nvidia.com/v1/chat/completions"
  },
  openai: {
    name: "OpenAI",
    endpoint: "https://api.openai.com/v1/chat/completions"
  },
  openrouter: {
    name: "OpenRouter",
    endpoint: "https://openrouter.ai/api/v1/chat/completions"
  }
};

const PROVIDER_NAMES = {
  anthropic: "Anthropic",
  gemini: "Google Gemini",
  custom: "Custom provider"
};
const SUPPORTED_PROVIDERS = new Set([
  ...Object.keys(OPENAI_COMPATIBLE_PROVIDERS),
  ...Object.keys(PROVIDER_NAMES)
]);
const API_REQUEST_TIMEOUT_MS = 90000;

function getCustomEndpoint(baseUrl) {
  let endpoint;
  try {
    endpoint = new URL(baseUrl);
  } catch (error) {
    throw new Error("Enter a valid HTTPS API base URL for the custom provider.");
  }

  if (
    endpoint.protocol !== "https:" ||
    endpoint.username ||
    endpoint.password ||
    endpoint.search ||
    endpoint.hash
  ) {
    throw new Error("The custom provider URL must be HTTPS and must not include credentials or query parameters.");
  }

  const path = endpoint.pathname.replace(/\/+$/, "");
  endpoint.pathname = path.endsWith("/chat/completions")
    ? path
    : `${path}/chat/completions`;
  return endpoint.toString();
}

export function getCustomProviderOrigin(baseUrl) {
  return new URL(getCustomEndpoint(baseUrl)).origin;
}

function getProviderName(provider) {
  return OPENAI_COMPATIBLE_PROVIDERS[provider]?.name || PROVIDER_NAMES[provider] || "AI provider";
}

function getRequest(provider, { apiKey, model, baseUrl, messages }) {
  const headers = { "Content-Type": "application/json" };
  let endpoint;
  let body;

  if (OPENAI_COMPATIBLE_PROVIDERS[provider]) {
    endpoint = OPENAI_COMPATIBLE_PROVIDERS[provider].endpoint;
    body = { model, messages };
    headers.Authorization = `Bearer ${apiKey}`;
  } else if (provider === "custom") {
    endpoint = getCustomEndpoint(baseUrl);
    body = { model, messages };
    headers.Authorization = `Bearer ${apiKey}`;
  } else if (provider === "anthropic") {
    endpoint = "https://api.anthropic.com/v1/messages";
    headers["x-api-key"] = apiKey;
    headers["anthropic-version"] = "2023-06-01";
    const systemMessages = messages
      .filter((message) => message.role === "system")
      .map((message) => message.content);
    body = {
      model,
      max_tokens: 4096,
      messages: messages
        .filter((message) => message.role !== "system")
        .map((message) => ({ role: message.role, content: message.content }))
    };
    if (systemMessages.length > 0) {
      body.system = systemMessages.join("\n\n");
    }
  } else if (provider === "gemini") {
    endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
    headers["x-goog-api-key"] = apiKey;
    const systemMessages = messages
      .filter((message) => message.role === "system")
      .map((message) => message.content);
    body = {
      contents: messages
        .filter((message) => message.role !== "system")
        .map((message) => ({
          role: message.role === "assistant" ? "model" : "user",
          parts: [{ text: message.content }]
        }))
    };
    if (systemMessages.length > 0) {
      body.systemInstruction = { parts: [{ text: systemMessages.join("\n\n") }] };
    }
  } else {
    throw new Error("Choose a supported AI provider in Settings.");
  }

  return { endpoint, headers, body };
}

function extractText(provider, result) {
  if (provider === "anthropic") {
    return result?.content
      ?.filter((item) => item.type === "text")
      .map((item) => item.text)
      .join("") || "";
  }
  if (provider === "gemini") {
    return result.candidates?.[0]?.content?.parts
      ?.map((part) => part.text || "")
      .join("") || "";
  }
  return result?.choices?.[0]?.message?.content;
}

function getErrorMessage(provider, status) {
  const name = getProviderName(provider);
  if (status === 401 || status === 403) {
    return `${name} rejected the API key or access. Check your key, model access, and provider settings.`;
  }
  if (status === 429) {
    return `${name} rate limit or quota reached. Wait a little, then try again.`;
  }
  return `${name} returned an error (${status}). Check the model name and provider settings, then try again.`;
}

export async function requestCompletion({ provider, apiKey, model, baseUrl, messages }) {
  if (!SUPPORTED_PROVIDERS.has(provider)) {
    throw new Error("Choose an AI provider in Settings.");
  }
  if (typeof apiKey !== "string" || !apiKey.trim()) {
    throw new Error(`Add your ${getProviderName(provider)} API key in Settings.`);
  }
  if (typeof model !== "string" || !model.trim()) {
    throw new Error(`Add a model name for ${getProviderName(provider)} in Settings.`);
  }
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error("The request must include at least one chat message.");
  }
  if (messages.some((message) =>
    !message ||
    !["system", "user", "assistant"].includes(message.role) ||
    typeof message.content !== "string"
  )) {
    throw new Error("The request contains an unsupported chat message.");
  }

  const settings = {
    provider,
    apiKey: apiKey.trim(),
    model: model.trim(),
    baseUrl: typeof baseUrl === "string" ? baseUrl.trim() : "",
    messages
  };
  const { endpoint, headers, body } = getRequest(provider, settings);

  const controller = new AbortController();
  let timedOut = false;
  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, API_REQUEST_TIMEOUT_MS);
  let response;
  let result;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal
    });
    if (response.ok) {
      result = await response.json();
    }
  } catch (error) {
    if (timedOut) {
      throw new Error("The AI provider request timed out after 90 seconds. Try again.");
    }
    if (response) {
      throw new Error(`${getProviderName(provider)} returned an unreadable response. Try again.`);
    }
    throw new Error(
      `Could not reach ${getProviderName(provider)}. Check your internet connection and provider URL.`
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (!response.ok) {
    throw new Error(getErrorMessage(provider, response.status));
  }

  const text = extractText(provider, result);
  if (typeof text !== "string" || !text.trim()) {
    throw new Error(`${getProviderName(provider)} returned no text. Check the model name and try again.`);
  }

  return text;
}
