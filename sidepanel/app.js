import {
  buildDraftMessages,
  buildReplyMessages,
  DRAFT_TYPES,
  limitDraftLength,
  MAX_DRAFT_CHARACTERS,
  parseDraftResponse,
  parseReplyResponse,
  REPLY_TYPES
} from "../lib/prompts.js";

const tabButtons = [...document.querySelectorAll("[data-tab]")];
const tabPanels = [...document.querySelectorAll("[data-panel]")];
const settingsForm = document.querySelector("#settings-form");
const providerSelect = document.querySelector("#provider");
const providerChoices = [...document.querySelectorAll('input[name="providerChoice"]')];
const apiKeyInput = document.querySelector("#api-key");
const modelInput = document.querySelector("#model-name");
const customEndpointField = document.querySelector("#custom-endpoint-field");
const baseUrlInput = document.querySelector("#base-url");
const saveSettingsButton = document.querySelector("#save-settings");
const testConnectionButton = document.querySelector("#test-connection");
const settingsStatus = document.querySelector("#settings-status");
const voiceDNAForm = document.querySelector("#voice-dna-form");
const voiceDNAInput = document.querySelector("#voice-dna");
const voiceDNAStatus = document.querySelector("#voice-dna-status");
const writeForm = document.querySelector("#write-form");
const ideaInput = document.querySelector("#post-idea");
const toneSelect = document.querySelector("#post-tone");
const tonePicker = document.querySelector("#tone-picker");
const toneTrigger = document.querySelector("#post-tone-trigger");
const toneCurrent = document.querySelector("#post-tone-current");
const toneMenu = document.querySelector("#post-tone-menu");
const toneOptions = [...document.querySelectorAll(".tone-option")];
const generateButton = document.querySelector("#generate-drafts");
const writeStatus = document.querySelector("#write-status");
const draftResults = document.querySelector("#draft-results");
const readThisPostButton = document.querySelector("#read-this-post");
const replyAuthor = document.querySelector("#reply-author");
const replyPostText = document.querySelector("#reply-post-text");
const replyForm = document.querySelector("#reply-form");
const generateRepliesButton = document.querySelector("#generate-replies");
const replyStatus = document.querySelector("#reply-status");
const replyResults = document.querySelector("#reply-results");
const queueList = document.querySelector("#queue-list");
const queueStatus = document.querySelector("#queue-status");
const providerDrafts = {};
let currentProvider = "nvidia";
let voiceDNAReady;
let selectedReplyPost = null;
let queueItems = [];

const QUEUE_STATUSES = Object.freeze(["draft", "scheduled", "due", "done"]);

function startOpeningAnimation() {
  const root = document.documentElement;
  const scrim = document.querySelector("#opening-scrim");
  const brand = document.querySelector("#brand-lockup");

  if (!root.classList.contains("opening-pending")) {
    return;
  }

  if (
    window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
    !brand ||
    !scrim ||
    typeof brand.animate !== "function"
  ) {
    root.classList.remove("opening-pending");
    scrim?.remove();
    return;
  }

  const brandRect = brand.getBoundingClientRect();
  const viewportWidth = root.clientWidth;
  const viewportHeight = root.clientHeight;
  const centerX = viewportWidth / 2 - brandRect.left - brandRect.width / 2;
  const centerY = viewportHeight / 2 - brandRect.top - brandRect.height / 2;
  const startScale = Math.max(1, Math.min(1.62, (viewportWidth - 32) / brandRect.width));
  const centeredTransform = `translate3d(${centerX}px, ${centerY}px, 0) scale(${startScale})`;
  const entranceDuration = 940;
  const holdDuration = 200;
  const dockingDuration = 1040;
  const entranceTotal = entranceDuration + holdDuration;

  root.classList.remove("opening-pending");
  root.classList.add("opening-active");

  const entranceAnimation = brand.animate([
    {
      opacity: 0,
      transform: `${centeredTransform} rotate(-7deg)`,
      offset: 0
    },
    {
      opacity: 1,
      transform: `${centeredTransform} rotate(0deg)`,
      offset: entranceDuration / entranceTotal
    },
    {
      opacity: 1,
      transform: `${centeredTransform} rotate(0deg)`,
      offset: 1
    }
  ], {
    duration: entranceTotal,
    easing: "linear",
    fill: "forwards"
  });

  const brandMark = brand.querySelector(".brand-mark");
  brandMark.animate([
    { opacity: 0, transform: "rotate(-115deg) scale(0.5)" },
    { opacity: 1, transform: "rotate(9deg) scale(1.08)", offset: 0.82 },
    { opacity: 1, transform: "rotate(0deg) scale(1)" }
  ], {
    duration: 1250,
    easing: "cubic-bezier(0.34, 1.56, 0.64, 1)"
  });

  const letterAnimations = [];
  brand.querySelectorAll(".brand-copy h1 .brand-letter").forEach((letter, index) => {
    letterAnimations.push(letter.animate([
      { opacity: 0, transform: "translateY(18px) scale(0.84)" },
      { opacity: 1, transform: "translateY(-4px) scale(1.03)", offset: 0.7 },
      { opacity: 1, transform: "translateY(0) scale(1)" }
    ], {
      duration: 380,
      delay: 420 + index * 52,
      easing: "cubic-bezier(0.22, 1.45, 0.36, 1)",
      fill: "both"
    }));
  });

  entranceAnimation.onfinish = () => {
    const dockingAnimation = brand.animate([
      { opacity: 1, transform: centeredTransform },
      { opacity: 1, transform: "translate3d(0, 0, 0) scale(1)" }
    ], {
      duration: dockingDuration,
      easing: "cubic-bezier(0.4, 0, 0.2, 1)"
    });

    scrim.animate([
      { opacity: 1, offset: 0 },
      { opacity: 1, offset: 70 / dockingDuration },
      { opacity: 0, offset: 1 }
    ], {
      duration: dockingDuration,
      easing: "ease-in-out"
    });

    brand.querySelector(".brand-copy p").animate([
      { opacity: 0, transform: "translateY(4px)" },
      { opacity: 1, transform: "translateY(0)" }
    ], {
      duration: 360,
      delay: 260,
      easing: "ease-out",
      fill: "forwards"
    });

    document.querySelector(".status-pill").animate([
      { opacity: 0, transform: "translateY(5px)" },
      { opacity: 1, transform: "translateY(0)" }
    ], {
      duration: 320,
      delay: 440,
      easing: "ease-out",
      fill: "forwards"
    });

    dockingAnimation.onfinish = () => {
      root.classList.remove("opening-active");
      entranceAnimation.cancel();
      letterAnimations.forEach((animation) => animation.cancel());
      scrim.remove();
    };
  };
}

startOpeningAnimation();

class ReplyResponseError extends Error {
  constructor(message, rawResponse) {
    super(message);
    this.name = "ReplyResponseError";
    this.rawResponse = rawResponse;
  }
}

function activateTab(tabName) {
  for (const button of tabButtons) {
    const isActive = button.dataset.tab === tabName;
    button.classList.toggle("active", isActive);
    button.setAttribute("aria-selected", String(isActive));
  }

  for (const panel of tabPanels) {
    const isActive = panel.dataset.panel === tabName;
    panel.classList.toggle("active", isActive);
    panel.hidden = !isActive;
  }
}

function showStatus(element, message, state) {
  element.textContent = message;
  element.dataset.state = state;
}

function formatQueueTime(time) {
  if (!Number.isFinite(time)) {
    return "Not scheduled";
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(time));
}

function toDateTimeLocalValue(time) {
  if (!Number.isFinite(time)) {
    return "";
  }
  const date = new Date(time);
  const localTime = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return localTime.toISOString().slice(0, 16);
}

async function sendQueueAction(type, data = {}) {
  const response = await chrome.runtime.sendMessage({ type, ...data });
  if (!response?.ok) {
    throw new Error(response?.error || "Could not update the post queue.");
  }
  if (response.alreadyPublishing) {
    throw new Error("This post is already being published. Wait for the result.");
  }
  if (Array.isArray(response.items)) {
    queueItems = response.items;
    renderQueue(queueItems);
  }
  return response;
}

function showQueueActionStatus(response, successMessage) {
  showStatus(
    queueStatus,
    response.warning || successMessage,
    response.warning ? "warning" : "success"
  );
}

async function loadQueue() {
  try {
    const stored = await chrome.storage.local.get("queueItems");
    queueItems = Array.isArray(stored.queueItems) ? stored.queueItems : [];
    renderQueue(queueItems);
  } catch (error) {
    showStatus(queueStatus, error.message || "Could not load the queue.", "error");
  }
}

async function addDraftToQueue(text, status, time) {
  const response = await sendQueueAction("QUEUE_ADD_ITEM", { text, status, time });
  showStatus(
    writeStatus,
    response.warning || (status === "scheduled"
      ? `Draft scheduled for ${formatQueueTime(response.item.time)}.`
      : "Draft saved to the queue."),
    response.warning ? "warning" : "success"
  );
}

function readProviderFields() {
  return {
    apiKey: apiKeyInput.value.trim(),
    model: modelInput.value.trim(),
    baseUrl: baseUrlInput.value.trim()
  };
}

function validateSettings(settings) {
  if (!settings.apiKey || !settings.model) {
    throw new Error("Enter both the API key and model name.");
  }

  if (settings.provider === "custom") {
    let endpoint;
    try {
      endpoint = new URL(settings.baseUrl);
    } catch (error) {
      throw new Error("Enter a valid HTTPS API base URL.");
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
  }
}

function getSettings() {
  return {
    provider: providerSelect.value,
    ...readProviderFields()
  };
}

function displayProviderFields(provider) {
  const saved = providerDrafts[provider] || {};
  apiKeyInput.value = saved.apiKey || "";
  modelInput.value = saved.model || "";
  baseUrlInput.value = saved.baseUrl || "";
  customEndpointField.hidden = provider !== "custom";
  baseUrlInput.required = provider === "custom";
}

function syncProviderChoices(provider) {
  for (const choice of providerChoices) {
    choice.checked = choice.value === provider;
  }
}

function syncTonePicker() {
  const selected = [...toneSelect.options].find((option) => option.value === toneSelect.value);
  if (!selected) {
    throw new Error("The selected tone is not available in the tone menu.");
  }

  toneCurrent.textContent = selected.textContent || selected.value;
  for (const option of toneOptions) {
    const isSelected = option.dataset.tone === selected.value;
    option.setAttribute("aria-selected", String(isSelected));
    option.tabIndex = isSelected ? 0 : -1;
  }
}

function openToneMenu() {
  toneMenu.hidden = false;
  toneTrigger.setAttribute("aria-expanded", "true");
  toneOptions.find((option) => option.getAttribute("aria-selected") === "true")?.focus();
}

function closeToneMenu(restoreFocus = false) {
  toneMenu.hidden = true;
  toneTrigger.setAttribute("aria-expanded", "false");
  if (restoreFocus) {
    toneTrigger.focus();
  }
}

function selectTone(option) {
  const value = option.dataset.tone;
  if (![...toneSelect.options].some((item) => item.value === value)) {
    throw new Error(`The tone "${value}" is not available.`);
  }

  const changed = toneSelect.value !== value;
  toneSelect.value = value;
  syncTonePicker();
  closeToneMenu(true);
  if (changed) {
    toneSelect.dispatchEvent(new Event("change", { bubbles: true }));
  }
}

async function saveSettings() {
  const settings = getSettings();
  validateSettings(settings);
  providerDrafts[settings.provider] = {
    apiKey: settings.apiKey,
    model: settings.model,
    baseUrl: settings.baseUrl
  };

  await chrome.storage.local.set({
    aiProvider: settings.provider,
    aiProviders: providerDrafts
  });
}

async function loadSettings() {
  try {
    const saved = await chrome.storage.local.get([
      "aiProvider",
      "aiProviders",
      "nvidiaApiKey",
      "nvidiaModel"
    ]);
    const storedProviders = saved.aiProviders;
    if (storedProviders && typeof storedProviders === "object") {
      Object.assign(providerDrafts, storedProviders);
    }
    if (
      !providerDrafts.nvidia &&
      (saved.nvidiaApiKey || saved.nvidiaModel)
    ) {
      providerDrafts.nvidia = {
        apiKey: saved.nvidiaApiKey || "",
        model: saved.nvidiaModel || ""
      };
    }

    const selectedProvider = [...providerSelect.options].find(
      (option) => option.value === saved.aiProvider
    );
    currentProvider = selectedProvider ? selectedProvider.value : "nvidia";
    providerSelect.value = currentProvider;
    syncProviderChoices(currentProvider);
    displayProviderFields(currentProvider);
  } catch (error) {
    showStatus(settingsStatus, "Could not load saved settings. Try reloading the extension.", "error");
  }
}

async function loadVoiceDNA() {
  try {
    const saved = await chrome.storage.local.get("voiceDNA");
    voiceDNAInput.value = saved.voiceDNA || "";
  } catch (error) {
    showStatus(voiceDNAStatus, "Could not load saved Voice DNA. Try reloading the extension.", "error");
  }
}

async function handleSaveSettings(event) {
  event.preventDefault();
  saveSettingsButton.disabled = true;
  showStatus(settingsStatus, "Saving settings…", "loading");

  try {
    await saveSettings();
    showStatus(settingsStatus, "Provider settings saved in this browser.", "success");
  } catch (error) {
    showStatus(settingsStatus, error.message || "Could not save provider settings.", "error");
  } finally {
    saveSettingsButton.disabled = false;
  }
}

async function handleSaveVoiceDNA(event) {
  event.preventDefault();
  const saveButton = document.querySelector("#save-voice-dna");
  saveButton.disabled = true;
  showStatus(voiceDNAStatus, "Saving Voice DNA…", "loading");

  try {
    await chrome.storage.local.set({ voiceDNA: voiceDNAInput.value });
    showStatus(voiceDNAStatus, "Voice DNA saved in this browser.", "success");
  } catch (error) {
    showStatus(voiceDNAStatus, error.message || "Could not save Voice DNA.", "error");
  } finally {
    saveButton.disabled = false;
  }
}

async function handleTestConnection() {
  testConnectionButton.disabled = true;
  saveSettingsButton.disabled = true;

  try {
    const settings = getSettings();
    validateSettings(settings);
    let customPermissionRequest = Promise.resolve(true);
    if (settings.provider === "custom") {
      const endpoint = new URL(settings.baseUrl);
      customPermissionRequest = chrome.permissions.request({
        origins: [`${endpoint.origin}/*`]
      });
    }

    showStatus(
      settingsStatus,
      `Saving settings and testing ${providerSelect.selectedOptions[0].text}…`,
      "loading"
    );
    await saveSettings();

    if (!(await customPermissionRequest)) {
      throw new Error("Host access was not granted, so the custom provider could not be contacted.");
    }

    const response = await chrome.runtime.sendMessage({
      type: "LLM",
      messages: [
        {
          role: "user",
          content: "Reply with exactly: LinkedPilot connection successful."
        }
      ]
    });

    if (!response || !response.ok) {
      throw new Error(response?.error || "The connection test did not return a response.");
    }

    const reply = response.text.trim();
    showStatus(
      settingsStatus,
      reply ? `Connection successful: ${reply}` : "Connection successful, but the model returned no text.",
      "success"
    );
  } catch (error) {
    showStatus(settingsStatus, error.message || "Could not test the provider connection.", "error");
  } finally {
    testConnectionButton.disabled = false;
    saveSettingsButton.disabled = false;
  }
}

async function requestDrafts(context, types) {
  const messages = buildDraftMessages({
    ...context,
    types
  });
  const response = await chrome.runtime.sendMessage({
    type: "LLM",
    messages
  });

  if (!response || !response.ok) {
    throw new Error(response?.error || "The AI provider did not return a response.");
  }

  return parseDraftResponse(response.text, types);
}

function displayReplyPost(post) {
  if (selectedReplyPost &&
      getReplyPostIdentity(selectedReplyPost) !== getReplyPostIdentity(post)) {
    replyResults.replaceChildren();
  }
  selectedReplyPost = post;
  replyAuthor.textContent = post.author ? `By ${post.author}` : "Author not identified";
  replyPostText.textContent = post.text;
  replyPostText.classList.remove("empty");
}

function getReplyPostIdentity(post) {
  return JSON.stringify([
    post?.tabId ?? null,
    post?.postId ?? "",
    post?.postContextId ?? "",
    post?.text ?? ""
  ]);
}

function clearReplyPost() {
  selectedReplyPost = null;
  replyAuthor.textContent = "";
  replyPostText.textContent = "No post selected yet.";
  replyPostText.classList.add("empty");
  replyResults.replaceChildren();
  replyStatus.textContent = "";
  delete replyStatus.dataset.state;
}

async function loadReplyPost() {
  try {
    const saved = await chrome.storage.local.get("replyPost");
    if (saved.replyPost?.text) {
      displayReplyPost(saved.replyPost);
      activateTab("reply");
    }
  } catch (error) {
    showStatus(replyStatus, "Could not load the selected post.", "error");
  }
}

async function handleReadThisPost() {
  readThisPostButton.disabled = true;
  showStatus(replyStatus, "Reading the focused LinkedIn post…", "loading");
  try {
    const response = await chrome.runtime.sendMessage({
      type: "READ_CURRENT_POST",
      tabId: selectedReplyPost?.tabId
    });
    if (!response || !response.ok || !response.post?.text) {
      throw new Error(response?.error || "Could not read the focused LinkedIn post.");
    }
    displayReplyPost(response.post);
    showStatus(replyStatus, "Post loaded. Generate replies when you are ready.", "success");
  } catch (error) {
    showStatus(replyStatus, error.message || "Could not read the focused LinkedIn post.", "error");
  } finally {
    readThisPostButton.disabled = false;
  }
}

async function requestReplyDrafts(post) {
  const promptInput = {
    author: post?.author,
    postText: post?.text
  };
  console.log("[LinkedPilot] generateReplies input:", {
    post,
    promptFields: promptInput
  });
  const messages = buildReplyMessages(promptInput);
  const response = await chrome.runtime.sendMessage({
    type: "LLM",
    messages
  });
  if (!response || !response.ok) {
    throw new Error(response?.error || "The AI provider did not return replies.");
  }

  console.log("[LinkedPilot] Reply model raw response:", response.text);
  if (typeof response.text !== "string") {
    let rawResponse = "(missing response.text)";
    if (response.text != null) {
      try {
        rawResponse = JSON.stringify(response.text) || String(response.text);
      } catch (error) {
        console.warn("[LinkedPilot] Could not JSON-serialize the raw reply response.", error);
        rawResponse = String(response.text);
      }
    }
    throw new ReplyResponseError(
      "The AI provider response did not contain text. The raw response is shown below.",
      rawResponse
    );
  }

  const result = parseReplyResponse(response.text);
  if (result.error) {
    throw new ReplyResponseError(result.error, result.rawText);
  }
  return result;
}

function showReplyResponseError(error) {
  const card = document.createElement("article");
  card.className = "card reply-error-card";

  const heading = document.createElement("h3");
  heading.textContent = "Could not read the AI response";
  const message = document.createElement("p");
  message.textContent = error.message;
  const rawResponse = document.createElement("pre");
  rawResponse.className = "reply-error-raw";
  rawResponse.textContent = error.rawResponse || "(empty response)";

  card.append(heading, message, rawResponse);
  replyResults.replaceChildren(card);
  showStatus(replyStatus, error.message, "error");
}

function createReplyCard(draft, post) {
  const replyType = typeof draft?.type === "string" ? draft.type : "Reply";
  const replyText = typeof draft?.text === "string" ? draft.text : "";
  if (typeof draft?.type !== "string" || typeof draft?.text !== "string") {
    console.warn("[LinkedPilot] Reply card is missing a string type or text field; using safe display defaults.", {
      type: draft?.type,
      text: draft?.text
    });
  }

  const card = document.createElement("article");
  card.className = "card draft-card reply-draft-card";

  const heading = document.createElement("div");
  heading.className = "draft-heading";
  const title = document.createElement("h3");
  title.textContent = replyType;
  const count = document.createElement("span");
  count.className = "character-count";
  heading.append(title, count);

  const editor = document.createElement("textarea");
  editor.className = "draft-editor";
  editor.rows = 5;
  editor.setAttribute("aria-label", `${replyType} reply text`);
  editor.value = replyText;

  const updateCount = () => {
    const editorValue = typeof editor.value === "string" ? editor.value : "";
    if (typeof editor.value !== "string") {
      console.warn("[LinkedPilot] Reply editor value was not a string; using an empty value for word counting.");
    }
    const words = (editorValue || "").trim().split(/\s+/).filter(Boolean).length;
    count.textContent = replyType === "Short and warm"
      ? `${words} / 24 words`
      : `${words} words`;
  };
  editor.addEventListener("input", updateCount);
  updateCount();

  const actions = document.createElement("div");
  actions.className = "draft-actions";

  const copyButton = document.createElement("button");
  copyButton.type = "button";
  copyButton.className = "button button-secondary";
  copyButton.textContent = "Copy";
  copyButton.addEventListener("click", async () => {
    copyButton.disabled = true;
    try {
      await navigator.clipboard.writeText(editor.value);
      showStatus(replyStatus, `${replyType} reply copied to clipboard.`, "success");
    } catch (error) {
      showStatus(replyStatus, "Could not copy the reply. Check clipboard permissions and try again.", "error");
    } finally {
      copyButton.disabled = false;
    }
  });

  const insertButton = document.createElement("button");
  insertButton.type = "button";
  insertButton.className = "button button-secondary";
  insertButton.textContent = "Insert into comment box";
  insertButton.addEventListener("click", async () => {
    insertButton.disabled = true;
    showStatus(replyStatus, "Filling the selected post's comment box…", "loading");
    try {
      const response = await chrome.runtime.sendMessage({
        type: "INSERT_REPLY_COMMENT",
        text: editor.value,
        tabId: post.tabId,
        postId: post.postId,
        postContextId: post.postContextId,
        postText: post.text
      });
      if (!response || !response.ok) {
        throw new Error(response?.error || "Could not fill the comment box.");
      }
      showStatus(
        replyStatus,
        `Reply inserted using selector ${response.selector}. It has not been submitted.`,
        "success"
      );
    } catch (error) {
      const insertError = error.message || "Could not insert the reply into the comment box.";
      try {
        await navigator.clipboard.writeText(editor.value);
        showStatus(
          replyStatus,
          `${insertError} The reply was copied to your clipboard instead.`,
          "error"
        );
      } catch (clipboardError) {
        showStatus(
          replyStatus,
          `${insertError} Clipboard fallback also failed; select and copy the reply manually.`,
          "error"
        );
      }
    } finally {
      insertButton.disabled = false;
    }
  });

  actions.append(copyButton, insertButton);
  card.append(heading, editor, actions);
  return card;
}

async function handleGenerateReplies(event) {
  event.preventDefault();
  const targetPost = selectedReplyPost;
  const targetPostIdentity = getReplyPostIdentity(targetPost);
  const postText = typeof targetPost?.text === "string"
    ? targetPost.text
    : "";
  if (typeof targetPost?.text !== "string") {
    console.warn("[LinkedPilot] Selected reply post is missing its string 'text' field.", selectedReplyPost);
  }
  if (!(postText || "").trim()) {
    showStatus(replyStatus, "Read a LinkedIn post before generating replies.", "error");
    return;
  }

  generateRepliesButton.disabled = true;
  replyResults.replaceChildren();
  showStatus(replyStatus, "Generating three replies…", "loading");
  try {
    const result = await requestReplyDrafts(targetPost);
    if (!Array.isArray(result?.drafts) || result.drafts.length === 0) {
      throw new Error("The model response did not contain usable replies.");
    }
    if (getReplyPostIdentity(selectedReplyPost) !== targetPostIdentity) {
      showStatus(
        replyStatus,
        "The selected post changed while replies were generating. Generate replies again for the current post.",
        "warning"
      );
      return;
    }
    replyResults.replaceChildren(
      ...result.drafts.map((draft) => createReplyCard(draft, targetPost))
    );
    showStatus(replyStatus, "Three replies are ready. Edit, copy, or insert one into the comment box.", "success");
  } catch (error) {
    if (error instanceof ReplyResponseError) {
      showReplyResponseError(error);
    } else {
      showStatus(replyStatus, error.message || "Could not generate replies.", "error");
    }
  } finally {
    generateRepliesButton.disabled = false;
  }
}

function createDraftCard(draft, context) {
  const card = document.createElement("article");
  card.className = "card draft-card";
  card.dataset.draftType = draft.type;

  const heading = document.createElement("div");
  heading.className = "draft-heading";

  const title = document.createElement("h3");
  title.textContent = draft.type;
  const count = document.createElement("span");
  count.className = "character-count";

  heading.append(title, count);

  const editor = document.createElement("textarea");
  editor.className = "draft-editor";
  editor.rows = 8;
  editor.maxLength = MAX_DRAFT_CHARACTERS;
  editor.setAttribute("aria-label", `${draft.type} draft text`);
  editor.value = limitDraftLength(draft.text);

  const updateCount = () => {
    count.textContent = `${editor.value.length} / ${MAX_DRAFT_CHARACTERS} characters`;
  };
  editor.addEventListener("input", updateCount);
  updateCount();

  const actions = document.createElement("div");
  actions.className = "draft-actions";

  const copyButton = document.createElement("button");
  copyButton.type = "button";
  copyButton.className = "button button-secondary";
  copyButton.textContent = "Copy";
  copyButton.addEventListener("click", async () => {
    copyButton.disabled = true;
    try {
      await navigator.clipboard.writeText(editor.value);
      showStatus(writeStatus, `${draft.type} draft copied to clipboard.`, "success");
    } catch (error) {
      showStatus(writeStatus, "Could not copy the draft. Check clipboard permissions and try again.", "error");
    } finally {
      copyButton.disabled = false;
    }
  });

  const insertButton = document.createElement("button");
  insertButton.type = "button";
  insertButton.className = "button button-secondary";
  insertButton.textContent = "Insert into LinkedIn";
  insertButton.addEventListener("click", async () => {
    insertButton.disabled = true;
    showStatus(writeStatus, "Opening the LinkedIn composer…", "loading");
    try {
      const response = await chrome.runtime.sendMessage({
        type: "INSERT_DRAFT",
        text: editor.value
      });

      if (!response || !response.ok) {
        throw new Error(response?.error || "LinkedIn could not accept the draft.");
      }

      showStatus(
        writeStatus,
        `Draft inserted into LinkedIn using selector ${response.selector}. It has not been posted.`,
        "success"
      );
    } catch (error) {
      const insertionError = error.message || "Could not insert the draft into LinkedIn.";
      try {
        await navigator.clipboard.writeText(editor.value);
        showStatus(
          writeStatus,
          `${insertionError} The draft was copied to your clipboard instead.`,
          "error"
        );
      } catch (clipboardError) {
        showStatus(
          writeStatus,
          `${insertionError} Clipboard fallback also failed; select and copy the draft manually.`,
          "error"
        );
      }
    } finally {
      insertButton.disabled = false;
    }
  });

  const postButton = document.createElement("button");
  postButton.type = "button";
  postButton.className = "button button-post";
  postButton.textContent = "Post on LinkedIn";
  postButton.addEventListener("click", async () => {
    let confirmed;
    try {
      confirmed = window.confirm(
        "This will publish the draft to LinkedIn. Continue?"
      );
    } catch (error) {
      showStatus(writeStatus, "Could not open the publish confirmation. Use Insert into LinkedIn instead.", "error");
      return;
    }

    if (!confirmed) {
      showStatus(writeStatus, "Posting canceled. Nothing was sent.", "warning");
      return;
    }

    postButton.disabled = true;
    showStatus(writeStatus, "Opening the composer and submitting your post…", "loading");
    try {
      const response = await chrome.runtime.sendMessage({
        type: "PUBLISH_DRAFT",
        text: editor.value
      });

      if (!response || !response.ok) {
        throw new Error(response?.error || "LinkedIn could not submit the post.");
      }
      if (response.confirmed !== true) {
        throw new Error("LinkedIn did not confirm the post. Check your feed before retrying.");
      }

      showStatus(
        writeStatus,
        `LinkedIn confirmed the post using ${response.postButtonSelector}.`,
        "success"
      );
    } catch (error) {
      const publishError = error.message || "Could not publish the draft on LinkedIn.";
      try {
        await navigator.clipboard.writeText(editor.value);
        showStatus(
          writeStatus,
          `${publishError} The draft was copied to your clipboard; check LinkedIn before retrying to avoid a duplicate post.`,
          "error"
        );
      } catch (clipboardError) {
        showStatus(
          writeStatus,
          `${publishError} Clipboard fallback also failed; select and copy the draft manually.`,
          "error"
        );
      }
    } finally {
      postButton.disabled = false;
    }
  });

  const regenerateButton = document.createElement("button");
  regenerateButton.type = "button";
  regenerateButton.className = "button button-primary";
  regenerateButton.textContent = "Regenerate this one";
  regenerateButton.addEventListener("click", async () => {
    regenerateButton.disabled = true;
    showStatus(writeStatus, `Regenerating the ${draft.type} draft…`, "loading");
    try {
      await voiceDNAReady;
      const result = await requestDrafts(context, [draft.type]);
      if (result.drafts.length === 0) {
        throw new Error("The model response did not contain a usable draft.");
      }

      card.replaceWith(createDraftCard(result.drafts[0], context));
      showStatus(
        writeStatus,
        result.fallback
          ? "The response was not valid JSON; showing its text fallback."
          : `${draft.type} draft regenerated.`,
        result.fallback ? "warning" : "success"
      );
    } catch (error) {
      showStatus(writeStatus, error.message || `Could not regenerate the ${draft.type} draft.`, "error");
      regenerateButton.disabled = false;
    }
  });

  actions.append(copyButton, insertButton, postButton, regenerateButton);

  const queueControls = document.createElement("div");
  queueControls.className = "draft-queue-controls";

  const saveToQueueButton = document.createElement("button");
  saveToQueueButton.type = "button";
  saveToQueueButton.className = "button button-secondary";
  saveToQueueButton.textContent = "Save to queue";
  saveToQueueButton.addEventListener("click", async () => {
    saveToQueueButton.disabled = true;
    try {
      await addDraftToQueue(editor.value, "draft", null);
    } catch (error) {
      showStatus(writeStatus, error.message || "Could not save this draft to the queue.", "error");
    } finally {
      saveToQueueButton.disabled = false;
    }
  });

  const scheduleLabel = document.createElement("label");
  scheduleLabel.className = "field-label";
  scheduleLabel.textContent = "Schedule date and time";
  const scheduleInput = document.createElement("input");
  scheduleInput.type = "datetime-local";
  scheduleInput.setAttribute("aria-label", `Schedule ${draft.type} draft date and time`);
  scheduleLabel.appendChild(scheduleInput);

  const scheduleButton = document.createElement("button");
  scheduleButton.type = "button";
  scheduleButton.className = "button button-secondary";
  scheduleButton.textContent = "Schedule";
  scheduleButton.addEventListener("click", async () => {
    const time = Date.parse(scheduleInput.value);
    if (!scheduleInput.value || !Number.isFinite(time) || time <= Date.now()) {
      showStatus(writeStatus, "Choose a future date and time before scheduling.", "error");
      scheduleInput.focus();
      return;
    }

    scheduleButton.disabled = true;
    try {
      await addDraftToQueue(editor.value, "scheduled", time);
    } catch (error) {
      showStatus(writeStatus, error.message || "Could not schedule this draft.", "error");
    } finally {
      scheduleButton.disabled = false;
    }
  });

  queueControls.append(saveToQueueButton, scheduleLabel, scheduleButton);
  card.append(heading, editor, actions, queueControls);
  return card;
}

function renderQueue(items) {
  queueList.replaceChildren();
  const queueEntries = Array.isArray(items) ? items : [];
  if (queueEntries.length === 0) {
    const emptyState = document.createElement("div");
    emptyState.className = "placeholder-card queue-empty";
    const message = document.createElement("p");
    message.textContent = "Your queue is empty. Save or schedule a draft to get started.";
    emptyState.appendChild(message);
    queueList.appendChild(emptyState);
    return;
  }

  for (const status of QUEUE_STATUSES) {
    const statusItems = queueEntries
      .filter((item) => item.status === status)
      .sort((left, right) => {
        if (Number.isFinite(left.time) && Number.isFinite(right.time)) {
          return left.time - right.time;
        }
        return 0;
      });
    if (statusItems.length === 0) {
      continue;
    }

    const group = document.createElement("section");
    group.className = "queue-group";
    const heading = document.createElement("h2");
    heading.textContent = `${status[0].toUpperCase()}${status.slice(1)} (${statusItems.length})`;
    group.appendChild(heading);
    for (const item of statusItems) {
      group.appendChild(createQueueItemCard(item));
    }
    queueList.appendChild(group);
  }
}

function createQueueItemCard(item) {
  const card = document.createElement("article");
  card.className = "card queue-item";

  const heading = document.createElement("div");
  heading.className = "queue-item-heading";
  const title = document.createElement("h3");
  title.textContent = `${item.status[0].toUpperCase()}${item.status.slice(1)} post`;
  const time = document.createElement("span");
  time.className = "queue-item-time";
  time.textContent = formatQueueTime(item.time);
  heading.append(title, time);

  const editor = document.createElement("textarea");
  editor.className = "draft-editor";
  editor.rows = 6;
  editor.maxLength = MAX_DRAFT_CHARACTERS;
  editor.value = typeof item.text === "string" ? item.text : "";
  editor.setAttribute("aria-label", "Queued LinkedIn post text");

  const actions = document.createElement("div");
  actions.className = "queue-item-actions";

  const saveButton = document.createElement("button");
  saveButton.type = "button";
  saveButton.className = "button button-secondary";
  saveButton.textContent = "Save changes";
  saveButton.addEventListener("click", async () => {
    saveButton.disabled = true;
    try {
      const response = await sendQueueAction("QUEUE_UPDATE_ITEM", { id: item.id, text: editor.value });
      showQueueActionStatus(response, "Queue item updated.");
    } catch (error) {
      showStatus(queueStatus, error.message || "Could not update this queue item.", "error");
    } finally {
      saveButton.disabled = false;
    }
  });

  const scheduleLabel = document.createElement("label");
  scheduleLabel.className = "queue-reschedule-label";
  scheduleLabel.textContent = "Reschedule";
  const scheduleInput = document.createElement("input");
  scheduleInput.type = "datetime-local";
  scheduleInput.value = toDateTimeLocalValue(item.time);
  scheduleInput.setAttribute("aria-label", "Reschedule queued post date and time");
  scheduleLabel.appendChild(scheduleInput);

  const rescheduleButton = document.createElement("button");
  rescheduleButton.type = "button";
  rescheduleButton.className = "button button-secondary";
  rescheduleButton.textContent = "Reschedule";
  rescheduleButton.disabled = item.status === "done";
  rescheduleButton.addEventListener("click", async () => {
    const scheduledTime = Date.parse(scheduleInput.value);
    if (!scheduleInput.value || !Number.isFinite(scheduledTime) || scheduledTime <= Date.now()) {
      showStatus(queueStatus, "Choose a future date and time before rescheduling.", "error");
      scheduleInput.focus();
      return;
    }
    rescheduleButton.disabled = true;
    try {
      const response = await sendQueueAction("QUEUE_RESCHEDULE_ITEM", {
        id: item.id,
        time: scheduledTime
      });
      showQueueActionStatus(response, "Queue item rescheduled.");
    } catch (error) {
      showStatus(queueStatus, error.message || "Could not reschedule this queue item.", "error");
    } finally {
      rescheduleButton.disabled = item.status === "done";
    }
  });

  const markPostedButton = document.createElement("button");
  markPostedButton.type = "button";
  markPostedButton.className = "button button-primary";
  markPostedButton.textContent = "Mark as posted";
  markPostedButton.disabled = item.status === "done";
  markPostedButton.addEventListener("click", async () => {
    markPostedButton.disabled = true;
    try {
      const response = await sendQueueAction("QUEUE_MARK_POSTED", { id: item.id });
      showQueueActionStatus(response, "Queue item marked as posted.");
    } catch (error) {
      showStatus(queueStatus, error.message || "Could not mark this item as posted.", "error");
      markPostedButton.disabled = false;
    }
  });

  if (item.status === "due") {
    const publishButton = document.createElement("button");
    publishButton.type = "button";
    publishButton.className = "button button-primary";
    publishButton.textContent = "Publish now";
    publishButton.addEventListener("click", async () => {
      publishButton.disabled = true;
      showStatus(queueStatus, "Publishing the queued post on LinkedIn…", "loading");
      try {
        await sendQueueAction("QUEUE_PUBLISH_NOW", { id: item.id });
        showStatus(queueStatus, "LinkedIn confirmed the queued post.", "success");
      } catch (error) {
        showStatus(queueStatus, error.message || "Could not publish the queued post.", "error");
        publishButton.disabled = false;
      }
    });
    actions.appendChild(publishButton);
  }

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.className = "button button-danger";
  deleteButton.textContent = "Delete";
  deleteButton.addEventListener("click", async () => {
    deleteButton.disabled = true;
    try {
      const response = await sendQueueAction("QUEUE_DELETE_ITEM", { id: item.id });
      showQueueActionStatus(response, "Queue item deleted.");
    } catch (error) {
      showStatus(queueStatus, error.message || "Could not delete this queue item.", "error");
      deleteButton.disabled = false;
    }
  });

  actions.append(saveButton, scheduleLabel, rescheduleButton, markPostedButton, deleteButton);
  card.append(heading, editor, actions);
  return card;
}

async function handleGenerate(event) {
  event.preventDefault();
  const idea = ideaInput.value.trim();
  if (!idea) {
    showStatus(writeStatus, "Enter an idea before generating drafts.", "error");
    ideaInput.focus();
    return;
  }

  generateButton.disabled = true;
  showStatus(writeStatus, "Generating three drafts…", "loading");

  try {
    await voiceDNAReady;
    const context = {
      idea,
      tone: toneSelect.value,
      voiceDNA: voiceDNAInput.value
    };
    const result = await requestDrafts(context, DRAFT_TYPES);
    if (result.drafts.length === 0) {
      throw new Error("The model response did not contain any usable drafts.");
    }

    draftResults.replaceChildren(
      ...result.drafts.map((draft) => createDraftCard(draft, context))
    );
    showStatus(
      writeStatus,
      result.fallback
        ? "The response was not valid JSON; showing its text fallback."
        : "Three drafts are ready. Edit, copy, or regenerate any version.",
      result.fallback ? "warning" : "success"
    );
  } catch (error) {
    showStatus(writeStatus, error.message || "Could not generate drafts.", "error");
  } finally {
    generateButton.disabled = false;
  }
}

for (const button of tabButtons) {
  button.addEventListener("click", () => {
    activateTab(button.dataset.tab);
  });
}

for (const choice of providerChoices) {
  choice.addEventListener("change", () => {
    if (!choice.checked) {
      return;
    }

    providerSelect.value = choice.value;
    providerSelect.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

toneTrigger.addEventListener("click", () => {
  if (toneMenu.hidden) {
    openToneMenu();
  } else {
    closeToneMenu(true);
  }
});

for (const option of toneOptions) {
  option.addEventListener("click", () => {
    selectTone(option);
  });
  option.addEventListener("keydown", (event) => {
    const currentIndex = toneOptions.indexOf(option);
    if (event.key === "Escape") {
      event.preventDefault();
      closeToneMenu(true);
      return;
    }
    if (event.key === "Tab") {
      closeToneMenu();
      return;
    }

    let nextIndex = currentIndex;
    if (event.key === "ArrowDown") {
      nextIndex = Math.min(currentIndex + 1, toneOptions.length - 1);
    } else if (event.key === "ArrowUp") {
      nextIndex = Math.max(currentIndex - 1, 0);
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = toneOptions.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    toneOptions[nextIndex].focus();
  });
}

toneSelect.addEventListener("change", syncTonePicker);
document.addEventListener("pointerdown", (event) => {
  if (!tonePicker.contains(event.target) && !toneMenu.hidden) {
    closeToneMenu();
  }
});

providerSelect.addEventListener("change", () => {
  providerDrafts[currentProvider] = readProviderFields();
  currentProvider = providerSelect.value;
  syncProviderChoices(currentProvider);
  displayProviderFields(currentProvider);
  settingsStatus.textContent = "";
  delete settingsStatus.dataset.state;
});

settingsForm.addEventListener("submit", handleSaveSettings);
voiceDNAForm.addEventListener("submit", handleSaveVoiceDNA);
testConnectionButton.addEventListener("click", handleTestConnection);
writeForm.addEventListener("submit", handleGenerate);
readThisPostButton.addEventListener("click", handleReadThisPost);
replyForm.addEventListener("submit", handleGenerateReplies);
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") {
    return;
  }
  if (changes.queueItems) {
    queueItems = Array.isArray(changes.queueItems.newValue)
      ? changes.queueItems.newValue
      : [];
    renderQueue(queueItems);
  }
  if (changes.replyPost) {
    if (changes.replyPost.newValue?.text) {
      displayReplyPost(changes.replyPost.newValue);
      activateTab("reply");
      showStatus(replyStatus, "Post selected. Generate replies when you are ready.", "success");
    } else {
      clearReplyPost();
    }
  }
});
loadSettings();
voiceDNAReady = loadVoiceDNA();
loadReplyPost();
loadQueue();
