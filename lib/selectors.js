globalThis.LinkedPilotSelectors = Object.freeze({
  startPostButtons: Object.freeze([
    "button.share-box-feed-entry__trigger",
    '[data-control-name="share.newPost"]',
    'button[aria-label*="Start a post" i]',
    '[role="button"][aria-label*="Start a post" i]'
  ]),
  postEditors: Object.freeze([
    '[role="textbox"][contenteditable="true"]',
    'p.ProseMirror[contenteditable="true"]',
    ".share-creation-state__text-editor [contenteditable='true']",
    ".share-box__modal [contenteditable='true']",
    "[data-test-modal='share-box'] [contenteditable='true']",
    "[contenteditable='true'][data-placeholder*='Share your thoughts' i]",
    "[contenteditable='true'][aria-label*='Share your thoughts' i]",
    "[role='dialog'] [contenteditable='true'][data-placeholder*='Share your thoughts' i]",
    "[contenteditable='true'][data-placeholder*='What do you want to talk about' i]",
    "[role='dialog'] [data-placeholder*='What do you want to talk about' i]",
    "[role='dialog'] [contenteditable='true'][aria-label*='Text editor for creating content' i]"
  ]),
  postComposerContainers: Object.freeze([
    "[role='dialog']",
    ".share-creation-state",
    ".share-creation-state__modal",
    ".share-box-feed-entry__modal",
    ".share-box-feed-entry__container",
    ".share-box__modal",
    "[data-test-modal='share-box']",
    "form"
  ]),
  postButtons: Object.freeze([
    "[data-control-name='share.post']",
    "button.share-actions__primary-action",
    "button[aria-label='Post']",
    "[role='dialog'] button[aria-label='Post']",
    "button"
  ]),
  postAuthors: Object.freeze([
    "a[href]"
  ]),
  postText: Object.freeze([
    '[data-testid="expandable-text-box"]',
    '[data-test-id="main-feed-activity-card"] .update-components-text',
    ".feed-shared-update-v2__description"
  ]),
  postSubmissionMessages: Object.freeze([
    "[role='alert']",
    "[role='status']",
    ".artdeco-toast-item__message"
  ]),
  commentEditors: Object.freeze([
    'p.ProseMirror[contenteditable="true"]',
    '[role="textbox"][contenteditable="true"]',
    ".comments-comment-box__form [contenteditable='true']",
    "[contenteditable='true'][data-placeholder*='Add a comment' i]",
    "[contenteditable='true'][aria-label*='Write a comment' i]",
    "[role='textbox'][contenteditable='true'][aria-label*='comment' i]",
    "[role='textbox'][contenteditable='true'][data-placeholder*='comment' i]",
    '[contenteditable="true"]'
  ]),
  commentOpenButtons: Object.freeze([
    'button[aria-label="Comment"]',
    '[role="button"][aria-label="Comment"]'
  ]),
  commentEntryTriggers: Object.freeze([
    '[role="textbox"][aria-label*="comment" i]',
    '[role="textbox"][data-placeholder*="comment" i]',
    '[aria-label*="Add a comment" i]',
    '[data-placeholder*="Add a comment" i]'
  ])
});
