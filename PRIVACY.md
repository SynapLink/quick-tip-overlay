# Quick Tip Overlay privacy policy

Quick Tip Overlay has no server of its own and collects no analytics or usage data.

**What leaves your browser.** When you ask about selected text (shortcut or context menu), that text, your prompt template, and your optional reference file are sent directly from Chrome to the AI provider you configured (Google Gemini, OpenAI, Anthropic, xAI, or a custom endpoint you entered). That provider's own privacy policy governs what it does with the request. Nothing is sent anywhere until you ask.

**What is stored.** Your settings and API keys are kept in Chrome's extension storage (`chrome.storage.sync`, which Chrome may sync across your signed-in browsers). An optional reference file and optional answer history are kept in `chrome.storage.local` on this device only. You can clear history from the popup and remove everything by uninstalling the extension.

**What is never read.** Password fields are never read. The extension does not read page content except the text you select and ask about.

**Sharing.** Your data is not sold, transferred to third parties other than the provider you chose, or used for any purpose other than answering your question.

Contact: open an issue at https://github.com/matthew-demidoff/quick-tip-overlay/issues
