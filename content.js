(() => {
  if (globalThis.__linkedPilotContentInstalled) {
    return;
  }
  globalThis.__linkedPilotContentInstalled = true;
  let lastInteractedPostContext = null;
  let lockedReplyPostContext = null;
  let lockedReplyPostDetails = null;
  let composerActionInProgress = false;
  let replyButtonObserver = null;
  let replyButtonScanTimer = null;
  let postSelectorDiagnosticsLogged = false;
  const contentListenerAreas = new WeakSet();
  const handledPostEvents = new WeakSet();
  const knownTextElements = new WeakSet();
  const processedTextElements = new WeakSet();
  const injectedRoots = new WeakSet();
  const postRootsByText = new WeakMap();
  const postContextsByRoot = new WeakMap();
  const postContextSignatures = new WeakMap();
  const loggedPostRoots = new WeakSet();
  const loggedUnresolvedTextElements = new WeakSet();
  const postTextSelectors = LinkedPilotSelectors.postText;
  const authorProfileHrefPattern = /^https:\/\/www\.linkedin\.com\/(?:in|company|showcase|school)\//i;
  const postContextAttribute = "data-linkedpilot-post-context";
  const postContextPrefix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  let postContextSequence = 0;

  function isVisible(element) {
    const bounds = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return bounds.width > 0 &&
      bounds.height > 0 &&
      style.visibility !== "hidden" &&
      style.display !== "none";
  }

  function findVisibleMatch(selectors, root = document) {
    for (const selector of selectors) {
      const element = deepQuery(selector, root).find(isVisible);
      if (element) {
        return { element, selector };
      }
    }
    return null;
  }

  function waitForVisibleMatch(selectors, timeoutMs, timeoutMessage) {
    const initialMatch = findVisibleMatch(selectors);
    if (initialMatch) {
      return Promise.resolve(initialMatch);
    }

    return new Promise((resolve, reject) => {
      let completed = false;
      let checkTimer = null;
      let timeoutId;
      let observer;

      const finish = (error, match) => {
        if (completed) {
          return;
        }
        completed = true;
        observer.disconnect();
        window.clearTimeout(timeoutId);
        if (checkTimer !== null) {
          window.clearTimeout(checkTimer);
        }
        if (error) {
          reject(error);
        } else {
          resolve(match);
        }
      };

      const check = () => {
        checkTimer = null;
        const match = findVisibleMatch(selectors);
        if (match) {
          finish(null, match);
        }
      };

      const scheduleCheck = () => {
        if (checkTimer === null) {
          checkTimer = window.setTimeout(check, 150);
        }
      };

      observer = new MutationObserver(scheduleCheck);
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["aria-label", "class", "style", "hidden", "aria-hidden"]
      });
      timeoutId = window.setTimeout(() => {
        const match = findVisibleMatch(selectors);
        if (match) {
          finish(null, match);
        } else {
          finish(new Error(timeoutMessage));
        }
      }, timeoutMs);
      scheduleCheck();
    });
  }

  function deepQuery(selector, root = document) {
    const matches = [...root.querySelectorAll(selector)];
    for (const element of root.querySelectorAll("*")) {
      if (element.shadowRoot) {
        matches.push(...deepQuery(selector, element.shadowRoot));
      }
    }
    return matches;
  }

  function findPostTextElements(root = document) {
    return [...new Set(postTextSelectors.flatMap((selector) => deepQuery(selector, root)))];
  }

  function getAuthorProfileLink(postRoot) {
    for (const selector of LinkedPilotSelectors.postAuthors) {
      const link = deepQuery(selector, postRoot).find((candidate) =>
        authorProfileHrefPattern.test(candidate.href || "")
      );
      if (link) {
        return link;
      }
    }
    return null;
  }

  function hasFeedPostHeading(postRoot) {
    return deepQuery("h2", postRoot).some((heading) =>
      /feed post/i.test(heading.textContent || "")
    );
  }

  function hasPostRootAnchor(postRoot) {
    const hasSemanticIdentity = postRoot.matches("article, [role='article']") &&
      ["data-urn", "data-id", "data-activity-urn", "data-entity-urn"]
        .some((attribute) => postRoot.hasAttribute(attribute));
    return hasFeedPostHeading(postRoot) || hasSemanticIdentity;
  }

  function findPostRootFromText(textElement) {
    if (postRootsByText.has(textElement)) {
      const cachedRoot = postRootsByText.get(textElement);
      if (
        cachedRoot?.isConnected &&
        cachedRoot.contains(textElement) &&
        getAuthorProfileLink(cachedRoot) &&
        hasPostRootAnchor(cachedRoot)
      ) {
        return cachedRoot;
      }
      postRootsByText.delete(textElement);
    }

    let current = textElement;
    for (let depth = 0; current && depth < 12; depth += 1) {
      if (getAuthorProfileLink(current) && hasPostRootAnchor(current)) {
        postRootsByText.set(textElement, current);
        return current;
      }
      current = current.parentElement;
    }
    return null;
  }

  function findPostContext(node) {
    const textElements = findPostTextElements();
    for (const textElement of textElements) {
      const postRoot = findPostRootFromText(textElement);
      if (
        textElement === node ||
        textElement.contains(node) ||
        (postRoot && (postRoot === node || postRoot.contains(node)))
      ) {
        return { textElement, postRoot };
      }
    }
    return null;
  }

  function collectPostContexts() {
    const contexts = [];
    const seenRoots = new Set();
    for (const textElement of findPostTextElements()) {
      const postRoot = findPostRootFromText(textElement);
      if (!postRoot || seenRoots.has(postRoot)) {
        continue;
      }
      seenRoots.add(postRoot);
      contexts.push({ textElement, postRoot });
    }
    return contexts;
  }

  function logPostSelectorDiagnostics() {
    const matches = findPostTextElements();
    const rootCount = collectPostContexts().length;
    const unrelatedMatches = matches.filter((textElement) =>
      !findPostRootFromText(textElement)
    ).length;
    console.log("[LinkedPilot]", "Stable post-text selector probe", {
      selectors: postTextSelectors,
      textElements: matches.length,
      postRootsFound: rootCount,
      unrelatedMatches
    });
    if (!matches.length) {
      console.warn("[LinkedPilot] The stable post-text selector matched zero elements; waiting for feed content.");
    } else if (!rootCount) {
      console.warn("[LinkedPilot] Text elements were found, but no post roots matched the author-link and post-container anchors.");
    } else if (unrelatedMatches > 0) {
      console.warn("[LinkedPilot] The stable text selector also matched elements without valid post roots.", {
        textElements: matches.length,
        postRootsFound: rootCount,
        unrelatedMatches
      });
    }
  }

  function getPostId(post) {
    const attributes = ["data-urn", "data-id", "data-activity-urn", "data-entity-urn"];
    let current = post;
    while (current && current !== document.body) {
      for (const attribute of attributes) {
        const value = current.getAttribute?.(attribute);
        if (value) {
          return value;
        }
      }
      current = current.parentElement || current.getRootNode?.().host || null;
    }
    return "";
  }

  function getPostContextId(postRoot, postText) {
    if (!postRoot) {
      return "";
    }
    let contextId = postRoot.getAttribute(postContextAttribute);
    const textSignature = normalizePostText(postText);
    const previousContext = postContextSignatures.get(postRoot);
    if (!contextId || (previousContext && previousContext.text !== textSignature)) {
      postContextSequence += 1;
      contextId = `${postContextPrefix}-${postContextSequence}`;
      postRoot.setAttribute(postContextAttribute, contextId);
    }
    postContextSignatures.set(postRoot, { id: contextId, text: textSignature });
    return contextId;
  }

  function normalizePostText(value) {
    const safeText = typeof value === "string" ? value : "";
    return (safeText || "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  function contextMatchesPostText(context, expectedPostText) {
    const expectedText = normalizePostText(expectedPostText);
    if (!expectedText) {
      return true;
    }

    const currentText = normalizePostText(
      context.textElement.innerText || context.textElement.textContent || ""
    );
    if (currentText === expectedText) {
      return true;
    }
    const snippet = expectedText.slice(0, Math.min(120, expectedText.length));
    return snippet.length >= 40 && currentText.includes(snippet);
  }

  function cleanAuthorName(value) {
    return value
      .replace(/\s*(?:Verified Profile\b.*|(?:1st|2nd|3rd)\+.*)$/i, "")
      .replace(/\s*['’]s profile\b.*$/i, "")
      .replace(/[\s·•,|–-]+$/, "")
      .trim();
  }

  function getAuthorFromHeading(postRoot) {
    const heading = deepQuery("h2", postRoot).find((candidate) =>
      /feed post/i.test(candidate.textContent || "")
    );
    if (!heading) {
      return "";
    }

    const scopes = [heading.parentElement, heading.parentElement?.parentElement, postRoot]
      .filter(Boolean);
    for (const scope of scopes) {
      const authorSpan = deepQuery("p span", scope).find((span) => {
        const text = span.textContent?.trim() || "";
        return text && !/feed post/i.test(text);
      });
      if (authorSpan) {
        return cleanAuthorName(authorSpan.textContent.trim());
      }
    }
    return "";
  }

  function getPostDetails(context) {
    const textElement = context?.textElement;
    const postRoot = context?.postRoot;
    const text = (textElement?.innerText || textElement?.textContent || "").trim();
    if (!text) {
      throw new Error("Could not read the post text. LinkedIn may have changed its post layout.");
    }

    const authorLink = postRoot ? getAuthorProfileLink(postRoot) : null;
    const ariaLabel = authorLink?.getAttribute("aria-label")?.trim() || "";
    let author = ariaLabel ? cleanAuthorName(ariaLabel) : "";
    let authorSource = author ? "profile link aria-label" : "";
    if (!author && postRoot) {
      author = getAuthorFromHeading(postRoot);
      if (author) {
        authorSource = "Feed post heading sibling/descendant";
      }
    }

    return {
      author,
      text,
      postId: postRoot ? getPostId(postRoot) : "",
      postContextId: getPostContextId(postRoot, text),
      postRootFound: Boolean(postRoot),
      authorSource,
      capturedAt: Date.now()
    };
  }

  function getCurrentPostDetails() {
    if (lockedReplyPostContext && lockedReplyPostDetails) {
      if (
        lockedReplyPostContext.postRoot?.isConnected &&
        lockedReplyPostContext.textElement?.isConnected &&
        contextMatchesPostText(lockedReplyPostContext, lockedReplyPostDetails.text)
      ) {
        return getPostDetails(lockedReplyPostContext);
      }
      const restoredPost = findPostById(
        lockedReplyPostDetails.postId,
        lockedReplyPostDetails.postContextId,
        lockedReplyPostDetails.text
      );
      const restoredContext = collectPostContexts().find((context) =>
        context.postRoot === restoredPost
      );
      if (restoredContext) {
        lockedReplyPostContext = restoredContext;
        logLockedPostStep("restored locked post for Read this post");
        return getPostDetails(restoredContext);
      }
      logLockedPostStep("could not restore locked post for Read this post");
      throw new Error("The locked LinkedIn post is no longer available. Select it again using its LinkedPilot button.");
    }
    const focusedContext = findPostContext(document.activeElement);
    const savedContext = lastInteractedPostContext?.textElement?.isConnected
      ? lastInteractedPostContext
      : null;
    const context = focusedContext || savedContext;
    if (!context) {
      throw new Error("Click or focus a LinkedIn post first, or use its Reply with LinkedPilot button.");
    }
    lastInteractedPostContext = context;
    return getPostDetails(context);
  }

  function findPostById(postId, postContextId, expectedPostText) {
    const contexts = collectPostContexts();
    if (postContextId) {
      const byContextId = contexts.find((context) =>
        getPostContextId(
          context.postRoot,
          context.textElement.innerText || context.textElement.textContent || ""
        ) === postContextId &&
        contextMatchesPostText(context, expectedPostText)
      );
      if (byContextId) {
        return byContextId.postRoot;
      }
    }
    if (postId) {
      const byPostId = contexts.find((context) =>
        getPostId(context.postRoot) === postId &&
        contextMatchesPostText(context, expectedPostText)
      );
      if (byPostId) {
        return byPostId.postRoot;
      }
    }

    const expectedText = normalizePostText(expectedPostText);
    if (expectedText) {
      const matchesByText = contexts.filter((context) =>
        contextMatchesPostText(context, expectedPostText)
      );
      if (matchesByText.length === 1) {
        return matchesByText[0].postRoot;
      }
    }

    const lastContext = lastInteractedPostContext;
    if (
      lastContext?.postRoot?.isConnected &&
      lastContext.textElement.isConnected &&
      lastContext.postRoot.contains(lastContext.textElement) &&
      contextMatchesPostText(lastContext, expectedPostText)
    ) {
      return lastContext.postRoot;
    }
    return null;
  }

  function logLockedPostStep(step, post = lockedReplyPostContext?.postRoot) {
    const text = lockedReplyPostDetails?.text || "";
    console.info("[LinkedPilot] Locked reply post", {
      step,
      author: lockedReplyPostDetails?.author || "(author not found)",
      textSnippet: text.slice(0, 100),
      rootConnected: Boolean(post?.isConnected),
      postId: lockedReplyPostDetails?.postId || ""
    });
  }

  function isEnabledCommentButton(element) {
    return isVisible(element) &&
      element.isConnected &&
      document.body?.contains(element) &&
      !element.disabled &&
      element.getAttribute("aria-disabled") !== "true";
  }

  function isWithinComposedTree(element, ancestor) {
    let current = element;
    while (current) {
      if (current === ancestor) {
        return true;
      }
      current = current.parentElement || current.getRootNode?.().host || null;
    }
    return false;
  }

  function getPostScopes(post, context) {
    const textElement = context?.textElement;
    const scopes = [];
    let current = post;

    for (let depth = 0; current && depth < 12; depth += 1) {
      const postTextElements = findPostTextElements(current);
      if (
        !postTextElements.includes(textElement) ||
        (current !== context?.postRoot && postTextElements.length !== 1) ||
        !getAuthorProfileLink(current) ||
        !hasPostRootAnchor(current)
      ) {
        break;
      }
      scopes.push(current);
      current = current.parentElement || current.getRootNode?.().host || null;
    }
    return scopes;
  }

  function findConnectedCommentEditor(post, context = lockedReplyPostContext) {
    for (const scope of getPostScopes(post, context)) {
      const match = findVisibleMatch(LinkedPilotSelectors.commentEditors, scope);
      if (
        match?.element?.isConnected &&
        document.body?.contains(match.element) &&
        isWithinComposedTree(match.element, scope)
      ) {
        return { ...match, scope };
      }
    }
    return null;
  }

  function findCommentToggleButton(post, context = lockedReplyPostContext) {
    for (const scope of getPostScopes(post, context)) {
      const buttons = [];
      for (const selector of LinkedPilotSelectors.commentOpenButtons) {
        for (const element of deepQuery(selector, scope)) {
          if (
            (element.getAttribute("aria-label") || "").trim().toLowerCase() === "comment" &&
            !element.closest("form") &&
            isEnabledCommentButton(element) &&
            !buttons.some((button) => button.element === element)
          ) {
            buttons.push({ element, selector, scope });
          }
        }
      }
      if (buttons.length === 1) {
        return buttons[0];
      }
      if (buttons.length > 1) {
        return null;
      }
    }
    return null;
  }

  function findCommentEntryTrigger(post, context = lockedReplyPostContext) {
    for (const scope of getPostScopes(post, context)) {
      const triggers = [];
      for (const selector of LinkedPilotSelectors.commentEntryTriggers) {
        for (const element of deepQuery(selector, scope)) {
          if (
            isVisible(element) &&
            element.isConnected &&
            document.body?.contains(element) &&
            !triggers.some((trigger) => trigger.element === element)
          ) {
            triggers.push({ element, selector, scope });
          }
        }
      }
      if (triggers.length === 1) {
        return triggers[0];
      }
      if (triggers.length > 1) {
        const textboxTrigger = triggers.find(({ element }) =>
          element.getAttribute("role") === "textbox"
        );
        if (textboxTrigger) {
          return textboxTrigger;
        }
        return null;
      }
    }
    return null;
  }

  function waitForCommentEditor(post, context, timeoutMs = 5000) {
    return new Promise((resolve, reject) => {
      const startedAt = Date.now();
      const poll = () => {
        if (!post?.isConnected || !document.body?.contains(post)) {
          reject(new Error("The locked LinkedIn post was replaced while waiting for its comment editor."));
          return;
        }
        const match = findConnectedCommentEditor(post, context);
        if (match) {
          logLockedPostStep(`connected comment editor found (${match.selector})`, post);
          resolve(match);
          return;
        }
        if (Date.now() - startedAt >= timeoutMs) {
          console.warn("[LinkedPilot] Comment editor polling timed out", {
            author: lockedReplyPostDetails?.author || "(author not found)",
            textSnippet: (lockedReplyPostDetails?.text || "").slice(0, 100),
            selectors: LinkedPilotSelectors.commentEditors,
            postConnected: post.isConnected,
            lockedPostScopesSearched: getPostScopes(post, context).length
          });
          reject(new Error("LinkedIn did not mount a connected comment editor within the selected post's verified scope within 5 seconds."));
          return;
        }
        window.setTimeout(poll, 150);
      };
      poll();
    });
  }

  async function ensureCommentEditor(post, context) {
    logLockedPostStep("locating comment editor in locked post", post);
    let editorMatch = findConnectedCommentEditor(post, context);
    if (editorMatch) {
      logLockedPostStep(`comment editor already connected (${editorMatch.selector})`, post);
      return editorMatch;
    }

    const commentButton = findCommentToggleButton(post, context);
    if (commentButton) {
      logLockedPostStep(`clicking this post's Comment button (${commentButton.selector})`, post);
      commentButton.element.click();
      editorMatch = await waitForCommentEditor(post, context);
    }

    if (!editorMatch) {
      const entryTrigger = findCommentEntryTrigger(post, context);
      if (!entryTrigger) {
        logLockedPostStep("failed to find this post's Comment button or comment-field trigger", post);
        throw new Error("Could not find this post's own Comment button or comment field.");
      }
      logLockedPostStep(`using comment field trigger fallback (${entryTrigger.selector})`, post);
      entryTrigger.element.click();
      editorMatch = await waitForCommentEditor(post, context);
    }
    if (
      !editorMatch.element.isConnected ||
      !document.body?.contains(editorMatch.element) ||
      !isWithinComposedTree(editorMatch.element, editorMatch.scope)
    ) {
      logLockedPostStep("comment editor disconnected after lookup", post);
      throw new Error("LinkedIn replaced the comment box before it could be used.");
    }
    return editorMatch;
  }

  function fillCommentBox(post, text, context) {
    logLockedPostStep("starting comment insertion", post);
    let editorMatch = findConnectedCommentEditor(post, context);
    if (!editorMatch) {
      logLockedPostStep("failed to find connected comment editor before insertion", post);
      throw new Error("The selected post's comment editor is not connected. LinkedIn may have replaced the post.");
    }

    editorMatch.element.focus();
    logLockedPostStep(`editor focused (${editorMatch.selector})`, post);
    let freshMatch = findConnectedCommentEditor(post, context);
    if (!freshMatch) {
      logLockedPostStep("editor disconnected after focus; retrying fresh lookup", post);
      freshMatch = findConnectedCommentEditor(post, context);
    }
    if (!freshMatch) {
      throw new Error("LinkedIn replaced the comment editor before insertion.");
    }

    logLockedPostStep(`executing insertText into fresh editor (${freshMatch.selector})`, post);
    document.execCommand("insertText", false, text);
    let verificationMatch = findConnectedCommentEditor(post, context);
    if (verificationMatch) {
      verificationMatch.element.dispatchEvent(new InputEvent("input", {
        bubbles: true,
        inputType: "insertText",
        data: text
      }));
    }

    verificationMatch = findConnectedCommentEditor(post, context);
    logLockedPostStep(
      verificationMatch
        ? `verifying fresh editor (${verificationMatch.selector})`
        : "fresh comment editor lookup failed after insertion",
      post
    );
    if (
      !verificationMatch?.element.isConnected ||
      !document.body?.contains(verificationMatch.element) ||
      !verificationMatch.element.textContent.includes(text.slice(0, 20))
    ) {
      throw new Error("The LinkedIn comment box did not accept the reply text.");
    }

    return {
      selector: verificationMatch.selector,
      editor: verificationMatch.element,
      scope: verificationMatch.scope
    };
  }

  function getSelectedPost(postId, postContextId, postText) {
    if (!lockedReplyPostContext || !lockedReplyPostDetails) {
      throw new Error("Select a post with its Reply with LinkedPilot button before inserting a reply.");
    }

    logLockedPostStep("resolving locked post for reply action");
    const requestMatchesLockedPost =
      (!postId || !lockedReplyPostDetails.postId || postId === lockedReplyPostDetails.postId) &&
      (!postContextId || !lockedReplyPostDetails.postContextId ||
        postContextId === lockedReplyPostDetails.postContextId) &&
      (!postText || contextMatchesPostText(lockedReplyPostContext, postText));
    if (!requestMatchesLockedPost) {
      throw new Error("The selected post changed before the reply could be inserted. Select it again.");
    }

    if (
      lockedReplyPostContext.postRoot?.isConnected &&
      lockedReplyPostContext.textElement?.isConnected &&
      lockedReplyPostContext.postRoot.contains(lockedReplyPostContext.textElement) &&
      contextMatchesPostText(lockedReplyPostContext, lockedReplyPostDetails.text)
    ) {
      return lockedReplyPostContext;
    }

    const post = findPostById(
      lockedReplyPostDetails.postId || postId,
      lockedReplyPostDetails.postContextId || postContextId,
      lockedReplyPostDetails.text || postText
    );
    if (!post) {
      logLockedPostStep("failed to resolve locked post root");
      throw new Error("Could not find the selected LinkedIn post. Select it again before replying.");
    }
    const context = collectPostContexts().find((candidate) => candidate.postRoot === post);
    if (!context || !contextMatchesPostText(context, lockedReplyPostDetails.text)) {
      logLockedPostStep("resolved post did not match locked post text", post);
      throw new Error("The resolved LinkedIn post does not match the locked selection. Select it again.");
    }
    lockedReplyPostContext = context;
    logLockedPostStep("locked post root resolved after rerender", post);
    return context;
  }

  async function insertIntoCommentBox(text, postId, postContextId, postText) {
    if (typeof text !== "string" || !text.trim()) {
      throw new Error("There is no reply text to insert.");
    }

    const context = getSelectedPost(postId, postContextId, postText);
    const post = context.postRoot;
    await ensureCommentEditor(post, context);
    const result = fillCommentBox(post, text, context);
    return { selector: result.selector };
  }

  function selectPostAndSend(context, source) {
    const isInjectedButton = source === "injected button";
    if (lockedReplyPostContext && !isInjectedButton) {
      console.info("[LinkedPilot] Ignoring incidental feed interaction; the selected reply post remains locked.", {
        author: lockedReplyPostDetails?.author || "(author not found)",
        textSnippet: (lockedReplyPostDetails?.text || "").slice(0, 100),
        source
      });
      return;
    }

    lastInteractedPostContext = context;
    let selectedPost;
    try {
      selectedPost = getPostDetails(context);
    } catch (error) {
      console.warn("[LinkedPilot] Could not extract the detected post:", error);
      return;
    }
    if (isInjectedButton) {
      lockedReplyPostContext = context;
      lockedReplyPostDetails = selectedPost;
      logLockedPostStep("explicitly selected using injected button", context.postRoot);
    }

    console.log("[LinkedPilot]", "Post detected", {
      source,
      author: selectedPost.author || "(author not found)",
      authorSource: selectedPost.authorSource || "(not found)",
      textLength: selectedPost.text.length,
      postRootFound: selectedPost.postRootFound
    });
    chrome.runtime.sendMessage({
      type: "SELECT_REPLY_POST",
      post: selectedPost
    }).then((response) => {
      if (!response?.ok) {
        console.error("[LinkedPilot] Could not send the selected post to the panel:", response?.error);
      } else if (!response.panelOpened) {
        console.info("[LinkedPilot] Open the side panel from the toolbar to view this post.");
      }
    }).catch((error) => {
      console.error("[LinkedPilot] Could not send the selected post to the panel:", error);
    });
  }

  function handlePostInteraction(event) {
    if (handledPostEvents.has(event)) {
      return;
    }
    handledPostEvents.add(event);
    if (event.target.closest?.("[data-linkedpilot-reply-button]")) {
      return;
    }

    const context = findPostContext(event.target);
    if (context) {
      selectPostAndSend(context, event.type);
    }
  }

  function attachPostContentListeners(textElement) {
    if (contentListenerAreas.has(textElement)) {
      return;
    }
    contentListenerAreas.add(textElement);
    textElement.addEventListener("click", handlePostInteraction, true);
    textElement.addEventListener("focusin", handlePostInteraction, true);
  }

  function logDetectedPost(context) {
    const details = getPostDetails(context);
    console.log("[LinkedPilot]", "Detected post", {
      textLength: details.text.length,
      author: details.author || "(author not found)",
      authorSource: details.authorSource || "(not found)",
      postRootFound: details.postRootFound
    });
    return details;
  }

  function injectReplyButton(context) {
    const postRoot = context.postRoot;
    if (!postRoot) {
      return false;
    }

    if (postRoot.querySelector("[data-linkedpilot-reply-button]")) {
      injectedRoots.add(postRoot);
      return false;
    }
    if (injectedRoots.has(postRoot)) {
      injectedRoots.delete(postRoot);
    }

    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Reply with LinkedPilot";
    button.setAttribute("data-linkedpilot-reply-button", "true");
    button.style.cssText = [
      "display:inline-flex",
      "align-items:center",
      "justify-content:center",
      "margin:8px 0",
      "padding:7px 12px",
      "border:1px solid rgba(255,255,255,.2)",
      "border-radius:999px",
      "background:#0a84d6",
      "box-shadow:0 2px 8px rgba(0,0,0,.2)",
      "color:#fff",
      "font:600 12px -apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",
      "cursor:pointer"
    ].join(";");
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      selectPostAndSend(postContextsByRoot.get(postRoot) || context, "injected button");
    });

    postRoot.appendChild(button);
    injectedRoots.add(postRoot);
    return true;
  }

  function processPostTextElement(textElement) {
    const text = (textElement.innerText || textElement.textContent || "").trim();
    if (!text) {
      return false;
    }

    const detectedContext = {
      textElement,
      postRoot: findPostRootFromText(textElement)
    };
    if (detectedContext.postRoot) {
      getPostContextId(detectedContext.postRoot, text);
      const currentContext = postContextsByRoot.get(detectedContext.postRoot);
      if (
        !currentContext?.textElement?.isConnected ||
        !detectedContext.postRoot.contains(currentContext.textElement)
      ) {
        postContextsByRoot.set(detectedContext.postRoot, detectedContext);
      }
      const context = postContextsByRoot.get(detectedContext.postRoot);
      if (!loggedPostRoots.has(detectedContext.postRoot)) {
        loggedPostRoots.add(detectedContext.postRoot);
        logDetectedPost(context);
      }
    } else if (!loggedUnresolvedTextElements.has(textElement)) {
      loggedUnresolvedTextElements.add(textElement);
      logDetectedPost(detectedContext);
    }

    if (!processedTextElements.has(textElement)) {
      processedTextElements.add(textElement);
      attachPostContentListeners(textElement);
    }
    const context = detectedContext.postRoot
      ? postContextsByRoot.get(detectedContext.postRoot)
      : detectedContext;
    injectReplyButton(context);
    return Boolean(detectedContext.postRoot);
  }

  function scanPostTextElements(source) {
    const textElements = findPostTextElements();
    let newlyObservedTextElements = 0;
    let rootsFound = 0;
    for (const textElement of textElements) {
      if (!knownTextElements.has(textElement)) {
        knownTextElements.add(textElement);
        if (source === "observer") {
          newlyObservedTextElements += 1;
        }
      }
      if (processPostTextElement(textElement)) {
        rootsFound += 1;
      }
    }

    if (source === "load") {
      console.log("[LinkedPilot]", "Expandable post text elements found on load", {
        count: textElements.length,
        postRootsFound: rootsFound
      });
      if (!textElements.length) {
        console.warn("[LinkedPilot] No expandable post text elements found on load; waiting for feed mutations.");
      }
    } else if (newlyObservedTextElements > 0) {
      console.log("[LinkedPilot]", "Expandable post text elements added by observer", {
        count: newlyObservedTextElements,
        totalFound: textElements.length,
        postRootsFound: rootsFound
      });
    }

    if (!postSelectorDiagnosticsLogged && rootsFound > 0) {
      logPostSelectorDiagnostics();
      postSelectorDiagnosticsLogged = true;
    }
    return textElements.length;
  }

  function installReplyButtons() {
    if (!document.documentElement) {
      return;
    }

    replyButtonObserver = new MutationObserver(() => {
      window.clearTimeout(replyButtonScanTimer);
      replyButtonScanTimer = window.setTimeout(() => {
        scanPostTextElements("observer");
      }, 200);
    });
    document.addEventListener("click", handlePostInteraction, true);
    document.addEventListener("focusin", handlePostInteraction, true);
    replyButtonObserver.observe(document.documentElement, {
      childList: true,
      subtree: true
    });
    logPostSelectorDiagnostics();
    postSelectorDiagnosticsLogged = collectPostContexts().length > 0;
    scanPostTextElements("load");
  }

  function isConnectedEditor(match) {
    return Boolean(
      match?.element?.isConnected &&
      document.body?.contains(match.element)
    );
  }

  function logEditorState(stage, match) {
    console.info(
      `[LinkedPilot] ${stage}: editor.isConnected=${Boolean(match?.element?.isConnected)}`,
      {
        selector: match?.selector || null,
        bodyContains: Boolean(match?.element && document.body?.contains(match.element))
      }
    );
    return isConnectedEditor(match);
  }

  function waitForStablePostEditor(timeoutMs = 15000) {
    return new Promise((resolve, reject) => {
      const startedAt = Date.now();
      let consecutiveMatches = 0;

      const poll = () => {
        const match = findVisibleMatch(LinkedPilotSelectors.postEditors);
        const connected = isConnectedEditor(match);

        if (connected) {
          consecutiveMatches += 1;
        } else {
          consecutiveMatches = 0;
        }

        if (consecutiveMatches >= 2) {
          logEditorState("composer became ready", match);
          resolve();
          return;
        }
        if (Date.now() - startedAt >= timeoutMs) {
          logEditorState("composer readiness timed out", match);
          reject(new Error(`LinkedIn's post composer did not become ready within ${Math.ceil(timeoutMs / 1000)} seconds. Confirm LinkedIn is signed in, then retry publishing.`));
          return;
        }

        window.setTimeout(poll, 150);
      };

      window.setTimeout(poll, 150);
    });
  }

  function activateStartPostControl(match) {
    const element = match.element;
    if (
      !element.isConnected ||
      !document.body?.contains(element) ||
      element.disabled ||
      element.getAttribute("aria-disabled") === "true"
    ) {
      throw new Error("LinkedIn's Start a post control is no longer available.");
    }

    element.focus();
    const bounds = element.getBoundingClientRect();
    const clientX = bounds.left + bounds.width / 2;
    const clientY = bounds.top + bounds.height / 2;
    const root = element.getRootNode();
    const hitTarget = typeof root.elementFromPoint === "function"
      ? root.elementFromPoint(clientX, clientY)
      : document.elementFromPoint(clientX, clientY);
    const target = hitTarget && (hitTarget === element || element.contains(hitTarget))
      ? hitTarget
      : element;
    const mouseOptions = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: window,
      clientX,
      clientY,
      button: 0
    };

    if (typeof PointerEvent === "function") {
      target.dispatchEvent(new PointerEvent("pointerdown", {
        ...mouseOptions,
        pointerId: 1,
        pointerType: "mouse",
        isPrimary: true,
        buttons: 1
      }));
    }
    target.dispatchEvent(new MouseEvent("mousedown", { ...mouseOptions, buttons: 1 }));
    if (typeof PointerEvent === "function") {
      target.dispatchEvent(new PointerEvent("pointerup", {
        ...mouseOptions,
        pointerId: 1,
        pointerType: "mouse",
        isPrimary: true,
        buttons: 0
      }));
    }
    target.dispatchEvent(new MouseEvent("mouseup", { ...mouseOptions, buttons: 0 }));
    target.dispatchEvent(new MouseEvent("click", {
      ...mouseOptions,
      buttons: 0,
      detail: 1
    }));

    console.info("[LinkedPilot] Dispatched pointer click to LinkedIn's Start a post control.", {
      selector: match.selector,
      tagName: element.tagName,
      role: element.getAttribute("role"),
      ariaLabel: element.getAttribute("aria-label"),
      eventTarget: target.tagName
    });
  }

  function activateStartPostControlWithKeyboard(element) {
    element.focus();
    element.dispatchEvent(new KeyboardEvent("keydown", {
      key: "Enter",
      code: "Enter",
      bubbles: true,
      cancelable: true
    }));
    element.dispatchEvent(new KeyboardEvent("keyup", {
      key: "Enter",
      code: "Enter",
      bubbles: true,
      cancelable: true
    }));
  }

  function insertText(text) {
    let editorMatch = findVisibleMatch(LinkedPilotSelectors.postEditors);
    logEditorState("fresh lookup before insert", editorMatch);
    let inserted = false;

    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (!isConnectedEditor(editorMatch)) {
        editorMatch = findVisibleMatch(LinkedPilotSelectors.postEditors);
        logEditorState("re-query before insert", editorMatch);
      }
      if (!isConnectedEditor(editorMatch)) {
        continue;
      }

      editorMatch.element.focus();
      if (!logEditorState("after focus", editorMatch)) {
        editorMatch = findVisibleMatch(LinkedPilotSelectors.postEditors);
        logEditorState("re-query after focus", editorMatch);
        continue;
      }

      logEditorState("immediately before execCommand", editorMatch);
      if (!editorMatch.element.isConnected || !isConnectedEditor(editorMatch)) {
        editorMatch = findVisibleMatch(LinkedPilotSelectors.postEditors);
        logEditorState("retry after disconnected check", editorMatch);
        continue;
      }

      document.execCommand("insertText", false, text);
      const afterCommandMatch = findVisibleMatch(LinkedPilotSelectors.postEditors);
      logEditorState("fresh lookup after execCommand", afterCommandMatch);
      if (isConnectedEditor(afterCommandMatch)) {
        afterCommandMatch.element.dispatchEvent(new InputEvent("input", {
          bubbles: true,
          inputType: "insertText",
          data: text
        }));
      }
      inserted = true;
      break;
    }

    if (!inserted) {
      throw new Error("LinkedIn's post editor was replaced before the draft could be inserted.");
    }

    const verificationMatch = findVisibleMatch(LinkedPilotSelectors.postEditors);
    logEditorState("fresh lookup after insert", verificationMatch);
    const verificationText = text.slice(0, 20);
    if (
      !isConnectedEditor(verificationMatch) ||
      !verificationMatch.element.textContent.includes(verificationText)
    ) {
      throw new Error("LinkedIn's visible post editor did not accept the draft text.");
    }

    return verificationMatch;
  }

  async function ensurePostEditorReady() {
    let editorMatch = findVisibleMatch(LinkedPilotSelectors.postEditors);
    if (!logEditorState("initial editor lookup", editorMatch)) {
      let startPostMatch = findVisibleMatch(LinkedPilotSelectors.startPostButtons);
      if (!startPostMatch) {
        console.info("[LinkedPilot] Waiting for LinkedIn's Start a post control to load.");
        startPostMatch = await waitForVisibleMatch(
          LinkedPilotSelectors.startPostButtons,
          30000,
          "Could not find LinkedIn's “Start a post” control within 30 seconds. Wait for the feed to load and confirm LinkedIn is signed in."
        );
      }

      console.info("[LinkedPilot] Start a post control matched selector:", startPostMatch.selector);
      activateStartPostControl(startPostMatch);
      editorMatch = findVisibleMatch(LinkedPilotSelectors.postEditors);
      logEditorState("after opening composer", editorMatch);
      try {
        await waitForStablePostEditor(8000);
      } catch (clickError) {
        editorMatch = findVisibleMatch(LinkedPilotSelectors.postEditors);
        if (isConnectedEditor(editorMatch)) {
          console.warn("[LinkedPilot] The composer appeared but did not stabilize after the initial click; waiting again.", clickError);
          await waitForStablePostEditor(22000);
        } else {
          startPostMatch = findVisibleMatch(LinkedPilotSelectors.startPostButtons);
          if (!startPostMatch) {
            throw clickError;
          }
          console.warn("[LinkedPilot] The pointer click did not open the composer; retrying with Enter.", clickError);
          activateStartPostControlWithKeyboard(startPostMatch.element);
          await waitForStablePostEditor(22000);
        }
      }
    } else {
      await waitForStablePostEditor();
    }

    editorMatch = findVisibleMatch(LinkedPilotSelectors.postEditors);
    if (!logEditorState("after editor settle", editorMatch)) {
      throw new Error("LinkedIn's post editor was replaced before it could be used.");
    }
  }

  function collectEnabledPostButtons(root) {
    const matches = [];
    for (const selector of LinkedPilotSelectors.postButtons) {
      for (const element of deepQuery(selector, root)) {
        const labels = [
          element.getAttribute("aria-label"),
          element.innerText,
          element.textContent
        ].filter(Boolean).map((label) => label.trim());
        if (
          isVisible(element) &&
          element.isConnected &&
          document.body?.contains(element) &&
          labels.some((label) => /^post$/i.test(label)) &&
          !element.disabled &&
          element.getAttribute("aria-disabled") !== "true" &&
          !matches.some((match) => match.element === element)
        ) {
          matches.push({ element, selector });
        }
      }
    }
    return matches;
  }

  function findEnabledPostButton(composer) {
    if (composer && composer !== document) {
      const scopedMatches = collectEnabledPostButtons(composer);
      if (scopedMatches.length === 1) {
        return scopedMatches[0];
      }
      if (scopedMatches.length > 1) {
        return null;
      }
    }

    const pageMatches = collectEnabledPostButtons(document);
    return pageMatches.length === 1 ? pageMatches[0] : null;
  }

  function waitForEnabledPostButton(composer, timeoutMs = 10000) {
    const currentMatch = findEnabledPostButton(composer);
    if (currentMatch) {
      return Promise.resolve(currentMatch);
    }

    return new Promise((resolve, reject) => {
      const observer = new MutationObserver(() => {
        const match = findEnabledPostButton(composer);
        if (match) {
          window.clearTimeout(timeoutId);
          observer.disconnect();
          resolve(match);
        }
      });

      const timeoutId = window.setTimeout(() => {
        observer.disconnect();
        reject(new Error("Could not find a unique enabled Post button in the LinkedIn composer."));
      }, timeoutMs);

      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["aria-disabled", "class", "disabled"]
      });
    });
  }

  function getPostSubmissionMessages() {
    const messages = LinkedInSelectors.postSubmissionMessages
      .flatMap((selector) => deepQuery(selector, document));
    return [...new Set(messages)]
      .filter(isVisible)
      .map((element) => ({
        element,
        text: (element.innerText || element.textContent || "").trim()
      }))
      .filter((message) => message.text);
  }

  function waitForPostSubmission(composer, timeoutMs = 30000) {
    return new Promise((resolve, reject) => {
      const previousMessages = new Map(
        getPostSubmissionMessages().map(({ element, text }) => [element, text])
      );
      let completed = false;
      let timeoutId;
      const observer = new MutationObserver(check);

      const finish = (error) => {
        if (completed) {
          return;
        }
        completed = true;
        window.clearTimeout(timeoutId);
        observer.disconnect();
        if (error) {
          reject(error);
        } else {
          resolve({ confirmed: true });
        }
      };

      function check() {
        const newMessages = getPostSubmissionMessages().filter(({ element, text }) =>
          previousMessages.get(element) !== text
        );
        const errorMessage = newMessages.find(({ text }) =>
          /could not (?:post|share)|couldn't (?:post|be shared)|unable to (?:post|share)|failed to (?:post|share)|something went wrong/i.test(text)
        );
        if (errorMessage) {
          finish(new Error(`LinkedIn reported that the post was not submitted: ${errorMessage.text}`));
          return;
        }

        const successMessage = newMessages.find(({ text }) =>
          /post (?:was|has been) (?:shared|published)|your post is shared|shared successfully|successfully posted|your post is live/i.test(text)
        );
        if (successMessage || (composer && (!composer.isConnected || !isVisible(composer)))) {
          finish();
        }
      }

      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ["class", "style", "hidden", "aria-hidden"]
      });
      timeoutId = window.setTimeout(() => {
        finish(new Error(
          "LinkedIn's Post button was clicked, but the post could not be confirmed within 30 seconds. Check your feed before retrying."
        ));
      }, timeoutMs);
      check();
    });
  }

  async function withComposerAction(action) {
    if (composerActionInProgress) {
      throw new Error("Another LinkedIn composer action is already in progress. Wait for it to finish.");
    }
    composerActionInProgress = true;
    try {
      return await action();
    } finally {
      composerActionInProgress = false;
    }
  }

  async function insertDraft(text) {
    if (typeof text !== "string" || !text.trim()) {
      throw new Error("There is no draft text to insert.");
    }

    return withComposerAction(async () => {
      await ensurePostEditorReady();
      const editorMatch = insertText(text);
      return { selector: editorMatch.selector };
    });
  }

  async function publishDraft(text) {
    if (typeof text !== "string" || !text.trim()) {
      throw new Error("There is no draft text to post.");
    }

    return withComposerAction(() => publishDraftWithLock(text));
  }

  async function publishDraftWithLock(text) {
    await ensurePostEditorReady();
    let editorMatch = findVisibleMatch(LinkedPilotSelectors.postEditors);
    logEditorState("publish editor lookup", editorMatch);
    const currentText = editorMatch?.element?.innerText ||
      editorMatch?.element?.textContent ||
      "";
    if (currentText.trim() === text.trim()) {
      if (!isConnectedEditor(editorMatch)) {
        throw new Error("LinkedIn replaced the filled editor before posting.");
      }
      logEditorState("reusing already-filled editor", editorMatch);
    } else if (currentText.trim()) {
      throw new Error("The composer contains different text. Clear it before using Post on LinkedIn.");
    } else {
      editorMatch = insertText(text);
    }

    const composer = LinkedPilotSelectors.postComposerContainers
      .map((selector) => editorMatch.element.closest(selector))
      .find(Boolean);
    if (!composer) {
      console.info("[LinkedPilot] Composer container not matched; looking for a unique visible Post button.");
    }

    const searchRoot = composer || document;
    await waitForEnabledPostButton(searchRoot);
    const postButtonMatch = findEnabledPostButton(searchRoot);
    if (!postButtonMatch?.element.isConnected || !document.body.contains(postButtonMatch.element)) {
      throw new Error("LinkedIn replaced the Post button before it could be clicked. Nothing was posted.");
    }
    console.info("[LinkedPilot] Post button matched selector:", postButtonMatch.selector);
    postButtonMatch.element.click();
    const submission = await waitForPostSubmission(composer);
    return {
      selector: editorMatch.selector,
      postButtonSelector: postButtonMatch.selector,
      ...submission
    };
  }

  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (
      message?.type !== "LINKEDPILOT_INSERT_DRAFT" &&
      message?.type !== "LINKEDPILOT_PUBLISH_DRAFT" &&
      message?.type !== "LINKEDPILOT_GET_CURRENT_POST" &&
      message?.type !== "LINKEDPILOT_INSERT_COMMENT" &&
      message?.type !== "LINKEDPILOT_CLEAR_REPLY_SELECTION"
    ) {
      return false;
    }

    (async () => {
      try {
        let result;
        if (message.type === "LINKEDPILOT_PUBLISH_DRAFT") {
          result = await publishDraft(message.text);
        } else if (message.type === "LINKEDPILOT_INSERT_DRAFT") {
          result = await insertDraft(message.text);
        } else if (message.type === "LINKEDPILOT_GET_CURRENT_POST") {
          result = { post: getCurrentPostDetails() };
        } else if (message.type === "LINKEDPILOT_CLEAR_REPLY_SELECTION") {
          lastInteractedPostContext = null;
          lockedReplyPostContext = null;
          lockedReplyPostDetails = null;
          console.info("[LinkedPilot] Reply post selection and lock cleared for a fresh panel session.");
          result = {};
        } else {
          result = await insertIntoCommentBox(
            message.text,
            message.postId,
            message.postContextId,
            message.postText
          );
        }
        sendResponse({ ok: true, ...result });
      } catch (error) {
        sendResponse({
          ok: false,
          error: error instanceof Error ? error.message : "Could not complete the LinkedIn action."
        });
      }
    })();

    return true;
  });

  installReplyButtons();
})();
