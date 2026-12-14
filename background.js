import { getCustomProviderOrigin, requestCompletion } from "./lib/api.js";

const QUEUE_STORAGE_KEY = "queueItems";
const QUEUE_ALARM_PREFIX = "linkedpilot-queue:";
const QUEUE_ERROR_PREFIX = "linkedpilot-queue-error:";
const QUEUE_PUBLISHED_PREFIX = "linkedpilot-published:";
const QUEUE_NOTIFICATION_ICON = chrome.runtime.getURL("icons/notification.png");
const LINKEDIN_FEED_URL = "https://www.linkedin.com/feed/";
const activeQueuePublications = new Set();
let queueMutationTail = Promise.resolve();
let replyPostWriteTail = Promise.resolve();
let linkedInDraftOperationTail = Promise.resolve();

function withQueueMutation(operation) {
  const operationPromise = queueMutationTail.then(operation, operation);
  queueMutationTail = operationPromise.catch(() => {});
  return operationPromise;
}

function createQueueId() {
  if (typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

async function getQueueItems() {
  const stored = await chrome.storage.local.get(QUEUE_STORAGE_KEY);
  return Array.isArray(stored[QUEUE_STORAGE_KEY]) ? stored[QUEUE_STORAGE_KEY] : [];
}

function saveReplyPost(post) {
  const writePromise = replyPostWriteTail.then(async () => {
    const stored = await chrome.storage.local.get("replyPost");
    const previousPost = stored.replyPost;
    if (
      Number.isFinite(previousPost?.capturedAt) &&
      Number.isFinite(post.capturedAt) &&
      previousPost.capturedAt > post.capturedAt
    ) {
      return previousPost;
    }
    await chrome.storage.local.set({ replyPost: post });
    return post;
  });
  replyPostWriteTail = writePromise.catch(() => {});
  return writePromise;
}

function clearReplyPost() {
  const clearPromise = replyPostWriteTail.then(() =>
    chrome.storage.local.remove("replyPost")
  );
  replyPostWriteTail = clearPromise.catch(() => {});
  return clearPromise;
}

function queueAlarmName(id) {
  return `${QUEUE_ALARM_PREFIX}${id}`;
}

async function reconcileQueueAlarms() {
  const overdueItemIds = await withQueueMutation(async () => {
    const existingAlarms = await chrome.alarms.getAll();
    await Promise.all(existingAlarms
      .filter((alarm) => alarm.name.startsWith(QUEUE_ALARM_PREFIX))
      .map((alarm) => chrome.alarms.clear(alarm.name)));

    const items = await getQueueItems();
    const now = Date.now();
    let itemsChanged = false;
    const overdueIds = [];
    for (const item of items) {
      if (item.status !== "scheduled") {
        continue;
      }
      if (!Number.isFinite(item.time)) {
        console.error("[LinkedPilot] Scheduled queue item has an invalid time; marking it due.", item.id);
        item.status = "due";
        itemsChanged = true;
      } else if (item.time <= now) {
        item.status = "due";
        itemsChanged = true;
        overdueIds.push(item.id);
      } else {
        await chrome.alarms.create(queueAlarmName(item.id), { when: item.time });
      }
    }
    if (itemsChanged) {
      await saveQueueItems(items);
    }
    return overdueIds;
  });

  for (const itemId of overdueItemIds) {
    await publishQueueItem(itemId).catch((error) => {
      console.error("[LinkedPilot] Could not publish a missed scheduled post:", { itemId, error });
    });
  }
  return getQueueItems();
}

async function saveQueueItems(items) {
  await chrome.storage.local.set({ [QUEUE_STORAGE_KEY]: items });
  return items;
}

async function handleQueueCommand(message) {
  const result = await withQueueMutation(async () => {
    const items = await getQueueItems();
    let item;
    let notificationIds = [];

    if (message.type === "QUEUE_ADD_ITEM") {
      if (typeof message.text !== "string" || !message.text.trim()) {
        throw new Error("Queue items need post text.");
      }
      if (message.status !== "draft" && message.status !== "scheduled") {
        throw new Error("New queue items must be saved as drafts or scheduled.");
      }
      if (message.status === "scheduled" &&
          (!Number.isFinite(message.time) || message.time <= Date.now())) {
        throw new Error("Choose a future date and time to schedule this post.");
      }
      item = {
        id: createQueueId(),
        text: message.text,
        status: message.status,
        time: message.status === "scheduled" ? message.time : null
      };
      items.push(item);
    } else {
      if (typeof message.id !== "string" || !message.id) {
        throw new Error("A queue item ID is required.");
      }
      const itemIndex = items.findIndex((entry) => entry.id === message.id);
      if (itemIndex === -1) {
        throw new Error("That queue item no longer exists.");
      }
      item = items[itemIndex];
      if (activeQueuePublications.has(item.id)) {
        throw new Error("That post is currently being published. Wait for the result before changing or deleting it.");
      }

      if (message.type === "QUEUE_UPDATE_ITEM") {
        if (typeof message.text !== "string" || !message.text.trim()) {
          throw new Error("Queue post text cannot be empty.");
        }
        item = { ...item, text: message.text };
      } else if (message.type === "QUEUE_RESCHEDULE_ITEM") {
        if (!Number.isFinite(message.time) || message.time <= Date.now()) {
          throw new Error("Choose a future date and time to reschedule this post.");
        }
        if (item.status === "done") {
          throw new Error("Posted items cannot be rescheduled.");
        }
        item = { ...item, status: "scheduled", time: message.time };
      } else if (message.type === "QUEUE_MARK_POSTED") {
        item = { ...item, status: "done" };
        notificationIds = [`${QUEUE_ERROR_PREFIX}${message.id}`];
      } else if (message.type === "QUEUE_DELETE_ITEM") {
        items.splice(itemIndex, 1);
        item = null;
        notificationIds = [
          `${QUEUE_ERROR_PREFIX}${message.id}`,
          `${QUEUE_PUBLISHED_PREFIX}${message.id}`
        ];
      } else {
        throw new Error(`Unsupported queue operation: ${message.type}`);
      }
      if (item) {
        items[itemIndex] = item;
      }
    }

    return {
      item,
      items: await saveQueueItems(items),
      notificationIds
    };
  });

  const warnings = [];
  try {
    result.items = await reconcileQueueAlarms();
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown alarm error.";
    console.error("[LinkedPilot] Queue data was saved, but alarm reconciliation failed:", error);
    warnings.push(`Queue changes were saved, but schedule alarms could not be refreshed: ${reason}`);
    result.items = await getQueueItems();
  }
  for (const notificationId of result.notificationIds) {
    try {
      await chrome.notifications.clear(notificationId);
    } catch (error) {
      const reason = error instanceof Error ? error.message : "Unknown notification error.";
      console.error("[LinkedPilot] Could not clear a queue notification:", { notificationId, error });
      warnings.push(`Queue changes were saved, but a notification could not be cleared: ${reason}`);
    }
  }
  const { notificationIds, ...commandResult } = result;
  if (warnings.length > 0) {
    commandResult.warning = warnings.join(" ");
  }
  return commandResult;
}

async function createQueueNotification(notificationId, title, message) {
  await chrome.notifications.create(notificationId, {
    type: "basic",
    iconUrl: QUEUE_NOTIFICATION_ICON,
    title,
    message
  });
}

async function handleQueueAlarm(alarm) {
  if (!alarm.name.startsWith(QUEUE_ALARM_PREFIX)) {
    return;
  }
  const itemId = alarm.name.slice(QUEUE_ALARM_PREFIX.length);
  const action = await withQueueMutation(async () => {
    const items = await getQueueItems();
    const index = items.findIndex((item) => item.id === itemId);
    if (index === -1 || items[index].status !== "scheduled") {
      return "ignore";
    }
    if (!Number.isFinite(items[index].time) || items[index].time > Date.now()) {
      return "reconcile";
    }

    items[index] = { ...items[index], status: "due" };
    await saveQueueItems(items);
    return "publish";
  });
  if (action === "reconcile") {
    await reconcileQueueAlarms();
  }
  if (action === "publish") {
    await publishQueueItem(itemId);
  }
}

function waitForTabComplete(tabId, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    let finished = false;
    const cleanup = () => {
      clearTimeout(timeoutId);
      chrome.tabs.onUpdated.removeListener(onUpdated);
    };
    const finish = (error) => {
      if (finished) {
        return;
      }
      finished = true;
      cleanup();
      if (error) {
        reject(error);
      } else {
        resolve();
      }
    };
    const onUpdated = (updatedTabId, changeInfo) => {
      if (updatedTabId === tabId && changeInfo.status === "complete") {
        finish();
      }
    };
    const timeoutId = setTimeout(() => {
      finish(new Error("LinkedIn did not finish loading within 30 seconds."));
    }, timeoutMs);

    chrome.tabs.onUpdated.addListener(onUpdated);
    chrome.tabs.get(tabId).then((tab) => {
      if (tab.status === "complete") {
        finish();
      }
    }).catch((error) => finish(error));
  });
}

async function publishQueueItem(itemId) {
  let acquiredPublication = false;
  let postConfirmed = false;
  try {
    const publication = await withQueueMutation(async () => {
      if (activeQueuePublications.has(itemId)) {
        return { alreadyPublishing: true };
      }
      const items = await getQueueItems();
      const item = items.find((entry) => entry.id === itemId);
      if (!item || item.status !== "due") {
        throw new Error("The due post is no longer available to publish.");
      }
      activeQueuePublications.add(itemId);
      return { item };
    });
    if (publication.alreadyPublishing) {
      return { ok: true, alreadyPublishing: true, items: await getQueueItems() };
    }
    acquiredPublication = true;
    const item = publication.item;

    console.info("[LinkedPilot] Scheduled publish: opening LinkedIn feed.", { itemId });
    const tab = await chrome.tabs.create({
      url: LINKEDIN_FEED_URL,
      active: true
    });
    if (!tab.id) {
      throw new Error("Could not open a LinkedIn tab for the queued post.");
    }
    await waitForTabComplete(tab.id);
    console.info("[LinkedPilot] Scheduled publish: LinkedIn feed loaded.", { itemId, tabId: tab.id });
    await ensureLinkedInContentScript(tab.id);

    await withQueueMutation(async () => {
      const latestItems = await getQueueItems();
      const latestItem = latestItems.find((entry) => entry.id === itemId);
      if (!latestItem || latestItem.status !== "due" || latestItem.text !== item.text) {
        throw new Error("The queued post changed before LinkedIn could receive it. Nothing was submitted.");
      }
    });

    console.info("[LinkedPilot] Scheduled publish: asking LinkedIn to publish.", { itemId, tabId: tab.id });
    const response = await chrome.tabs.sendMessage(tab.id, {
      type: "LINKEDPILOT_PUBLISH_DRAFT",
      text: item.text
    });
    if (!response?.ok) {
      throw new Error(response?.error || "LinkedIn could not publish the queued post.");
    }
    if (response.confirmed !== true) {
      throw new Error("LinkedIn did not confirm the scheduled post. Check your feed before retrying.");
    }
    postConfirmed = true;

    const latestItems = await withQueueMutation(async () => {
      const currentItems = await getQueueItems();
      const latestIndex = currentItems.findIndex((entry) => entry.id === itemId);
      const currentItem = currentItems[latestIndex];
      if (!currentItem || currentItem.status !== "due" || currentItem.text !== item.text) {
        throw new Error("LinkedIn confirmed the post, but its queue item changed before completion could be saved.");
      }
      currentItems[latestIndex] = { ...currentItem, status: "done" };
      return saveQueueItems(currentItems);
    });
    try {
      await chrome.alarms.clear(queueAlarmName(itemId));
    } catch (error) {
      console.error("[LinkedPilot] Could not clear the completed post's alarm:", { itemId, error });
    }
    try {
      await chrome.notifications.clear(`${QUEUE_ERROR_PREFIX}${itemId}`);
    } catch (error) {
      console.error("[LinkedPilot] Could not clear the scheduled-post error notification:", error);
    }
    try {
      await createQueueNotification(
        `${QUEUE_PUBLISHED_PREFIX}${itemId}`,
        "Scheduled post confirmed",
        "LinkedIn confirmed the scheduled post."
      );
    } catch (error) {
      console.error("[LinkedPilot] LinkedIn confirmed the post, but its success notification failed:", error);
    }
    return { ok: true, items: latestItems };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Could not publish the queued post.";
    const message = postConfirmed
      ? `LinkedIn confirmed the post, but its queue status could not be saved: ${reason}. Check your feed before retrying.`
      : reason;
    console.error("[LinkedPilot] Could not publish queued post:", { itemId, error });
    await createQueueNotification(
      `${QUEUE_ERROR_PREFIX}${itemId}`,
      postConfirmed ? "Post confirmed; queue status not saved" : "LinkedPilot could not confirm the post",
      message.slice(0, 200)
    ).catch((notificationError) => {
      console.error("[LinkedPilot] Could not show the scheduled-post failure notification:", notificationError);
    });
    const latestItems = await getQueueItems();
    return { ok: false, error: message, items: latestItems };
  } finally {
    if (acquiredPublication) {
      activeQueuePublications.delete(itemId);
    }
  }
}

function isLinkedInTab(tab) {
  if (!tab?.url) {
    return false;
  }
  try {
    const url = new URL(tab.url);
    return url.protocol === "https:" && url.hostname === "www.linkedin.com";
  } catch (error) {
    return false;
  }
}

async function getActiveLinkedInTab() {
  const [activeTab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true
  });
  if (!activeTab?.id) {
    throw new Error("Could not identify the active tab. Open LinkedIn and try again.");
  }
  if (!isLinkedInTab(activeTab)) {
    throw new Error("The active tab is not LinkedIn. Switch to linkedin.com and try again.");
  }
  return activeTab;
}

async function getLinkedInTabById(tabId) {
  let tab;
  try {
    tab = await chrome.tabs.get(tabId);
  } catch {
    throw new Error("The LinkedIn tab containing the selected post is no longer available.");
  }
  if (!isLinkedInTab(tab)) {
    throw new Error("The LinkedIn tab containing the selected post is no longer available.");
  }
  return tab;
}

function isLinkedInFeedTab(tab) {
  if (!isLinkedInTab(tab)) {
    return false;
  }
  try {
    return new URL(tab.url).pathname.startsWith("/feed");
  } catch (error) {
    return false;
  }
}

async function getOrOpenLinkedInFeedTab() {
  const [activeTab] = await chrome.tabs.query({
    active: true,
    lastFocusedWindow: true
  });
  const linkedInTabs = await chrome.tabs.query({
    url: "https://www.linkedin.com/*"
  });
  const sameWindowTabs = linkedInTabs.filter((tab) =>
    tab.id && tab.windowId === activeTab?.windowId
  );
  let tab = isLinkedInTab(activeTab)
    ? activeTab
    : sameWindowTabs.find(isLinkedInFeedTab) || sameWindowTabs[0];

  if (!tab?.id) {
    console.info("[LinkedPilot] No LinkedIn tab is open; opening the feed.");
    tab = await chrome.tabs.create({ url: LINKEDIN_FEED_URL, active: true });
  } else {
    const update = { active: true };
    if (!isLinkedInFeedTab(tab)) {
      update.url = LINKEDIN_FEED_URL;
    }
    tab = await chrome.tabs.update(tab.id, update);
  }
  if (!tab?.id) {
    throw new Error("Could not open or activate a LinkedIn feed tab.");
  }

  await waitForTabComplete(tab.id);
  return chrome.tabs.get(tab.id);
}

async function ensureLinkedInContentScript(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["lib/selectors.js", "content.js"]
  });
}

async function performDraftAction(text, action) {
  const linkedinTab = await getOrOpenLinkedInFeedTab();
  await ensureLinkedInContentScript(linkedinTab.id);
  const response = await chrome.tabs.sendMessage(linkedinTab.id, {
    type: action === "publish" ? "LINKEDPILOT_PUBLISH_DRAFT" : "LINKEDPILOT_INSERT_DRAFT",
    text
  });
  if (!response?.ok) {
    throw new Error(response?.error || "LinkedIn could not accept the draft.");
  }
  return response;
}

function sendDraftToLinkedInTab(text, action) {
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("There is no draft text to insert.");
  }

  const operation = linkedInDraftOperationTail.then(
    () => performDraftAction(text, action),
    () => performDraftAction(text, action)
  );
  linkedInDraftOperationTail = operation.catch(() => {});
  return operation;
}

async function readCurrentLinkedInPost(tabId) {
  const sourceTab = Number.isInteger(tabId)
    ? await getLinkedInTabById(tabId)
    : await getActiveLinkedInTab();
  await ensureLinkedInContentScript(sourceTab.id);
  const response = await chrome.tabs.sendMessage(sourceTab.id, {
    type: "LINKEDPILOT_GET_CURRENT_POST"
  });
  if (!response?.ok || !response.post?.text) {
    throw new Error(response?.error || "Could not read the focused LinkedIn post.");
  }
  const post = { ...response.post, tabId: sourceTab.id };
  return saveReplyPost(post);
}

async function insertReplyIntoSourceTab(tabId, text, postId, postContextId, postText) {
  if (typeof text !== "string" || !text.trim()) {
    throw new Error("There is no reply text to insert.");
  }
  if (!Number.isInteger(tabId)) {
    throw new Error("Select the LinkedIn post again before inserting a reply.");
  }
  await getLinkedInTabById(tabId);
  await ensureLinkedInContentScript(tabId);
  const response = await chrome.tabs.sendMessage(tabId, {
    type: "LINKEDPILOT_INSERT_COMMENT",
    text,
    postId,
    postContextId,
    postText
  });
  if (!response?.ok) {
    throw new Error(response?.error || "Could not insert the reply into the comment box.");
  }
  return response;
}

chrome.runtime.onInstalled.addListener(async () => {
  try {
    await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  } catch (error) {
    console.error("Could not configure the LinkedPilot side panel:", error);
  }
  try {
    await reconcileQueueAlarms();
  } catch (error) {
    console.error("Could not restore LinkedPilot queue alarms after installation:", error);
  }
});

chrome.runtime.onStartup.addListener(() => {
  reconcileQueueAlarms().catch((error) => {
    console.error("Could not restore LinkedPilot queue alarms on browser startup:", error);
  });
});

chrome.alarms.onAlarm.addListener((alarm) => {
  handleQueueAlarm(alarm).catch((error) => {
    console.error("Could not process a LinkedPilot queue alarm:", error);
  });
});

chrome.action.onClicked.addListener((tab) => {
  const openPanel = chrome.sidePanel.open({ windowId: tab.windowId });
  clearReplyPost().catch((error) => {
    console.error("Could not clear the previous LinkedPilot reply post:", error);
  });
  openPanel.catch((error) => {
    console.error("Could not open the LinkedPilot side panel:", error);
  });

  chrome.tabs.query({ url: "https://www.linkedin.com/*" })
    .then((linkedinTabs) => Promise.all(linkedinTabs
      .filter((linkedinTab) => linkedinTab.id)
      .map((linkedinTab) => ensureLinkedInContentScript(linkedinTab.id)
        .then(() => chrome.tabs.sendMessage(linkedinTab.id, {
          type: "LINKEDPILOT_CLEAR_REPLY_SELECTION"
        }))
        .catch((error) => {
          console.warn("Could not clear the previous LinkedIn reply selection:", {
            tabId: linkedinTab.id,
            error
          });
        }))))
    .catch((error) => {
      console.warn("Could not find LinkedIn tabs to clear the previous reply selection:", error);
    });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "QUEUE_PUBLISH_NOW") {
    publishQueueItem(message.id)
      .then(sendResponse)
      .catch((error) => {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : "Could not publish the queued post."
        });
      });
    return true;
  }

  if ([
    "QUEUE_ADD_ITEM",
    "QUEUE_UPDATE_ITEM",
    "QUEUE_RESCHEDULE_ITEM",
    "QUEUE_MARK_POSTED",
    "QUEUE_DELETE_ITEM"
  ].includes(message?.type)) {
    (async () => {
      try {
        const result = await handleQueueCommand(message);
        sendResponse({ ok: true, ...result });
      } catch (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : "Could not update the post queue."
        });
      }
    })();
    return true;
  }

  if (message?.type === "SELECT_REPLY_POST") {
    let panelOpenPromise = Promise.resolve(false);
    if (sender.tab?.id && isLinkedInTab(sender.tab)) {
      try {
        panelOpenPromise = chrome.sidePanel.open({ tabId: sender.tab.id })
          .then(() => true)
          .catch((error) => {
            console.warn("Could not open the LinkedPilot side panel:", error);
            return false;
          });
      } catch (error) {
        console.warn("Could not open the LinkedPilot side panel:", error);
      }
    }

    (async () => {
      try {
        if (!sender.tab?.id || !isLinkedInTab(sender.tab)) {
          throw new Error("The selected post did not come from a LinkedIn tab.");
        }
        if (typeof message.post?.text !== "string" || !message.post.text.trim()) {
          throw new Error("The selected post has no readable text.");
        }
        const post = { ...message.post, tabId: sender.tab.id };
        await saveReplyPost(post);
        sendResponse({ ok: true, panelOpened: await panelOpenPromise });
      } catch (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : "Could not save the selected LinkedIn post."
        });
      }
    })();
    return true;
  }

  if (message?.type === "READ_CURRENT_POST") {
    (async () => {
      try {
        const post = await readCurrentLinkedInPost(message.tabId);
        sendResponse({ ok: true, post });
      } catch (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : "Could not read the LinkedIn post."
        });
      }
    })();
    return true;
  }

  if (message?.type === "INSERT_REPLY_COMMENT") {
    (async () => {
      try {
        const result = await insertReplyIntoSourceTab(
          message.tabId,
          message.text,
          message.postId,
          message.postContextId,
          message.postText
        );
        sendResponse({ ok: true, selector: result.selector });
      } catch (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : "Could not insert the reply into LinkedIn."
        });
      }
    })();
    return true;
  }

  if (message?.type === "INSERT_DRAFT" || message?.type === "PUBLISH_DRAFT") {
    (async () => {
      try {
        const action = message.type === "PUBLISH_DRAFT" ? "publish" : "insert";
        const result = await sendDraftToLinkedInTab(message.text, action);
        sendResponse({
          ok: true,
          selector: result.selector,
          postButtonSelector: result.postButtonSelector,
          confirmed: result.confirmed === true
        });
      } catch (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : "Could not insert the draft into LinkedIn."
        });
      }
    })();
    return true;
  }

  if (message?.type !== "LLM") {
    return false;
  }

  (async () => {
    try {
      if (!Array.isArray(message.messages) || message.messages.length === 0) {
        throw new Error("The request must include at least one chat message.");
      }

      const settings = await chrome.storage.local.get([
        "aiProvider",
        "aiProviders",
        "nvidiaApiKey",
        "nvidiaModel"
      ]);
      const provider = settings.aiProvider || "nvidia";
      const providerSettings = settings.aiProviders?.[provider] || (
        provider === "nvidia"
          ? { apiKey: settings.nvidiaApiKey, model: settings.nvidiaModel }
          : {}
      );
      if (provider === "custom") {
        const origin = getCustomProviderOrigin(providerSettings.baseUrl);
        const hasHostPermission = await chrome.permissions.contains({
          origins: [`${origin}/*`]
        });
        if (!hasHostPermission) {
          throw new Error("Custom provider access has not been granted. Open Settings and use Test connection for this endpoint.");
        }
      }
      const text = await requestCompletion({
        ...providerSettings,
        provider,
        messages: message.messages
      });

      sendResponse({ ok: true, text });
    } catch (error) {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : "The AI provider request failed."
      });
    }
  })();

  return true;
});
