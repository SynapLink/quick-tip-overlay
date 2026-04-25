interface ExtensionSettings {
  enabled: boolean;
  provider: string;
  apiKey: string;
  apiKey2?: string;
  model: string;
  bottomOffset: number;
  ttlMs: number;
  textColor: string;
  copyToClipboard: boolean;
  showLoadingState: boolean;
  historyEnabled: boolean;
  fontFamily: string;
  fontSize: number;
  fontWeight: string;
  highlightEnabled: boolean;
  highlightColor: string;
  borderEnabled: boolean;
  borderColor: string;
  advancedMode: boolean;
  providerConfigs: Record<string, string>;
  simpleWordLimit: number;
  complexWordLimit: number;
}

interface HistoryEntry {
  id: string;
  createdAt: number;
  provider: string;
  model: string;
  pageUrl?: string;
  selection: string;
  answer: string;
}

const DEFAULT_PROVIDER_CONFIGS: Record<string, string> = {
  gemini: JSON.stringify({
    url: "https://generativelanguage.googleapis.com/v1beta/models/{{model}}:generateContent?key={{apiKey}}",
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: {
      contents: [{ parts: [{ text: "{{prompt}}" }] }],
      generationConfig: { temperature: 0.2 }
    },
    responsePath: "candidates[0].content.parts[0].text"
  }, null, 2),
  openai: JSON.stringify({
    url: "https://api.openai.com/v1/chat/completions",
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer {{apiKey}}"
    },
    body: {
      model: "{{model}}",
      messages: [{ role: "user", content: "{{prompt}}" }],
      temperature: 0.2
    },
    responsePath: "choices[0].message.content"
  }, null, 2),
  claude: JSON.stringify({
    url: "https://api.anthropic.com/v1/messages",
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": "{{apiKey}}",
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true"
    },
    body: {
      model: "{{model}}",
      max_tokens: 300,
      messages: [{ role: "user", content: "{{prompt}}" }]
    },
    responsePath: "content[0].text"
  }, null, 2),
  grok: JSON.stringify({
    url: "https://api.x.ai/v1/chat/completions",
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer {{apiKey}}"
    },
    body: {
      model: "{{model}}",
      messages: [{ role: "user", content: "{{prompt}}" }],
      temperature: 0.2
    },
    responsePath: "choices[0].message.content"
  }, null, 2),
  custom: JSON.stringify({
    url: "https://api.example.com/v1/completions",
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": "Bearer {{apiKey}}"
    },
    body: {
      prompt: "{{prompt}}"
    },
    responsePath: "response.text"
  }, null, 2)
};

const DEFAULT_SETTINGS: Required<ExtensionSettings> = {
  enabled: true,
  provider: 'gemini',
  apiKey: '',
  apiKey2: '',
  model: 'gemma-4-31b-it',
  bottomOffset: 36,
  ttlMs: 4500,
  textColor: '#ffffff',
  copyToClipboard: false,
  showLoadingState: true,
  historyEnabled: false,
  fontFamily: 'system',
  fontSize: 13,
  fontWeight: '400',
  highlightEnabled: false,
  highlightColor: '#111111',
  borderEnabled: false,
  borderColor: '#ffffff',
  advancedMode: false,
  providerConfigs: { ...DEFAULT_PROVIDER_CONFIGS },
  simpleWordLimit: 6,
  complexWordLimit: 15
};

let lastClickTime = 0;
const RATE_LIMIT_MS = 300;
const MAX_SELECTION_LENGTH = 2000;
const MAX_HISTORY_ITEMS = 25;

async function loadSettings(): Promise<Required<ExtensionSettings>> {
  const stored = await chrome.storage.sync.get([
    'enabled',
    'provider',
    'apiKey',
    'apiKey2',
    'model',
    'bottomOffset',
    'ttlMs',
    'textColor',
    'copyToClipboard',
    'showLoadingState',
    'historyEnabled',
    'fontFamily',
    'fontSize',
    'fontWeight',
    'highlightEnabled',
    'highlightColor',
    'borderEnabled',
    'borderColor',
    'advancedMode',
    'providerConfigs',
    'simpleWordLimit',
    'complexWordLimit'
  ]);

  return {
    enabled: stored.enabled ?? DEFAULT_SETTINGS.enabled,
    provider: stored.provider ?? DEFAULT_SETTINGS.provider,
    apiKey: stored.apiKey ?? DEFAULT_SETTINGS.apiKey,
    apiKey2: stored.apiKey2 ?? '',
    model: stored.model ?? DEFAULT_SETTINGS.model,
    bottomOffset: stored.bottomOffset ?? DEFAULT_SETTINGS.bottomOffset,
    ttlMs: stored.ttlMs ?? DEFAULT_SETTINGS.ttlMs,
    textColor: stored.textColor ?? DEFAULT_SETTINGS.textColor,
    copyToClipboard: stored.copyToClipboard ?? DEFAULT_SETTINGS.copyToClipboard,
    showLoadingState: stored.showLoadingState ?? DEFAULT_SETTINGS.showLoadingState,
    historyEnabled: stored.historyEnabled ?? DEFAULT_SETTINGS.historyEnabled,
    fontFamily: stored.fontFamily ?? DEFAULT_SETTINGS.fontFamily,
    fontSize: stored.fontSize ?? DEFAULT_SETTINGS.fontSize,
    fontWeight: stored.fontWeight ?? DEFAULT_SETTINGS.fontWeight,
    highlightEnabled: stored.highlightEnabled ?? DEFAULT_SETTINGS.highlightEnabled,
    highlightColor: stored.highlightColor ?? DEFAULT_SETTINGS.highlightColor,
    borderEnabled: stored.borderEnabled ?? DEFAULT_SETTINGS.borderEnabled,
    borderColor: stored.borderColor ?? DEFAULT_SETTINGS.borderColor,
    advancedMode: stored.advancedMode ?? false,
    providerConfigs: { ...DEFAULT_PROVIDER_CONFIGS, ...(stored.providerConfigs ?? {}) },
    simpleWordLimit: stored.simpleWordLimit ?? DEFAULT_SETTINGS.simpleWordLimit,
    complexWordLimit: stored.complexWordLimit ?? DEFAULT_SETTINGS.complexWordLimit
  };
}

async function appendHistory(entry: Omit<HistoryEntry, 'id' | 'createdAt'>) {
  const stored = await chrome.storage.local.get('history');
  const history = Array.isArray(stored.history) ? stored.history as HistoryEntry[] : [];
  const nextEntry: HistoryEntry = {
    ...entry,
    id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    createdAt: Date.now(),
    selection: entry.selection.slice(0, 500),
    answer: entry.answer.slice(0, 1000)
  };

  await chrome.storage.local.set({
    history: [nextEntry, ...history].slice(0, MAX_HISTORY_ITEMS)
  });
}

function interpolateValue(value: unknown, replacements: Record<string, string>): unknown {
  if (typeof value === 'string') {
    return Object.entries(replacements).reduce(
      (result, [key, replacement]) => result.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), replacement),
      value
    );
  }

  if (Array.isArray(value)) {
    return value.map((item) => interpolateValue(item, replacements));
  }

  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, nestedValue]) => [
        key,
        interpolateValue(nestedValue, replacements)
      ])
    );
  }

  return value;
}

function resolveJsonPath(obj: any, path: string): string | null {
  try {
    const parts = path.split(/(?:\.|\[|\])/).filter(Boolean);
    let current = obj;
    for (const part of parts) {
      if (current === undefined || current === null) return null;
      current = current[part];
    }
    return typeof current === 'string' ? current : JSON.stringify(current);
  } catch (e) {
    return null;
  }
}

async function callAIProvider(
  selection: string,
  settings: Required<ExtensionSettings>,
  useFallbackKey = false
): Promise<string> {
  const truncated = selection.slice(0, MAX_SELECTION_LENGTH);
  const promptText = `Answer the following query concisely. For simple queries, use 1-${settings.simpleWordLimit} words. For complex questions that require more detail, provide a comprehensive answer up to ${settings.complexWordLimit} words: ${truncated}`;

  const apiKey = useFallbackKey && settings.apiKey2 ? settings.apiKey2 : settings.apiKey;
  
  if (!apiKey) {
    throw new Error('No API key available');
  }

  let configString = settings.providerConfigs[settings.provider];
  if (!configString) {
    throw new Error('Config missing for provider: ' + settings.provider);
  }

  let configObj: any;
  try {
    const templateObj = JSON.parse(configString);
    configObj = interpolateValue(templateObj, {
      apiKey,
      model: settings.model,
      prompt: promptText
    });
  } catch (e) {
    throw new Error('Advanced JSON config parsing failed: ' + String(e));
  }

  const { url, method, headers, body, responsePath } = configObj;

  if (!url) throw new Error('API URL is missing in config');
  if (!responsePath) throw new Error('responsePath is missing in config');

  const response = await fetch(url, {
    method: method || 'POST',
    headers: headers || { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });

  const responseText = await response.text();

  if (!response.ok) {
    if (response.status === 429 && !useFallbackKey && settings.apiKey2) {
      // Retry with fallback key
      return callAIProvider(selection, settings, true);
    }
    throw new Error(`API error (${response.status}): ${responseText.slice(0, 100)}`);
  }

  let data: any;
  try {
    data = JSON.parse(responseText);
  } catch (e) {
    throw new Error('Failed to parse response JSON');
  }

  const extractedText = resolveJsonPath(data, responsePath);

  if (!extractedText) {
    const responsePreview = responseText.slice(0, 300);
    throw new Error(`Failed to extract text from path '${responsePath}'. Response: ${responsePreview}...`);
  }

  return extractedText.trim();
}

async function sendOverlayMessage(
  tabId: number,
  text: string,
  bottomOffset: number,
  ttlMs: number,
  settings: Required<ExtensionSettings>
) {
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tabId },
      files: ['dist/content/overlay.js'],
    }).catch(() => {});

    await new Promise((resolve) => setTimeout(resolve, 50));

    const response = await chrome.tabs.sendMessage(tabId, {
      type: 'show-overlay',
      text: text,
      bottomOffset: bottomOffset,
      ttlMs: ttlMs,
      textColor: settings.textColor,
      copyToClipboard: settings.copyToClipboard,
      fontFamily: settings.fontFamily,
      fontSize: settings.fontSize,
      fontWeight: settings.fontWeight,
      highlightEnabled: settings.highlightEnabled,
      highlightColor: settings.highlightColor,
      borderEnabled: settings.borderEnabled,
      borderColor: settings.borderColor,
    }).catch(() => null);
    
  } catch (msgError) {
    console.error('Failed to send overlay:', msgError);
    try {
      await new Promise((resolve) => setTimeout(resolve, 200));
      await chrome.tabs.sendMessage(tabId, {
        type: 'show-overlay',
        text: text,
        bottomOffset: bottomOffset,
        ttlMs: ttlMs,
        textColor: settings.textColor,
        copyToClipboard: settings.copyToClipboard,
        fontFamily: settings.fontFamily,
        fontSize: settings.fontSize,
        fontWeight: settings.fontWeight,
        highlightEnabled: settings.highlightEnabled,
        highlightColor: settings.highlightColor,
        borderEnabled: settings.borderEnabled,
        borderColor: settings.borderColor,
      }).catch(() => null);
    } catch (retryError) {}
  }
}

async function handleContextMenuClick(
  info: chrome.contextMenus.OnClickData,
  tab?: chrome.tabs.Tab
) {
  const now = Date.now();
  if (now - lastClickTime < RATE_LIMIT_MS) {
    return;
  }
  lastClickTime = now;

  const selection = info.selectionText?.trim() || '';
  if (!selection || !tab?.id) {
    return;
  }

  try {
    const settings = await loadSettings();

    if (!settings.enabled) {
      return;
    }

    if (!settings.apiKey) {
      await sendOverlayMessage(
        tab.id,
        'Set API key in extension options.',
        settings.bottomOffset,
        settings.ttlMs,
        settings
      );
      return;
    }

    if (settings.showLoadingState) {
      await sendOverlayMessage(
        tab.id,
        'Thinking...',
        settings.bottomOffset,
        Math.max(settings.ttlMs, 30000),
        settings
      );
    }

    const answer = await callAIProvider(selection, settings);

    await sendOverlayMessage(tab.id, answer, settings.bottomOffset, settings.ttlMs, settings);

    if (settings.historyEnabled) {
      await appendHistory({
        provider: settings.provider,
        model: settings.model,
        pageUrl: tab.url,
        selection,
        answer
      });
    }
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error occurred';

    if (tab?.id) {
      await sendOverlayMessage(
        tab.id,
        `Error: ${errorMessage.slice(0, 100)}`,
        DEFAULT_SETTINGS.bottomOffset,
        DEFAULT_SETTINGS.ttlMs,
        DEFAULT_SETTINGS
      );
    }
  }
}

function createContextMenu() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'ai-ask',
      title: 'Ask',
      contexts: ['selection'],
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  createContextMenu();
});

chrome.contextMenus.onClicked.addListener(handleContextMenuClick);

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'test-provider') {
    (async () => {
      try {
        const settings = await loadSettings();
        const answer = await callAIProvider('Reply with exactly one short confirmation word.', settings);
        sendResponse({ success: true, answer });
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
        sendResponse({ success: false, error: errorMessage });
      }
    })();
    return true;
  }

  if (message?.type === 'get-history') {
    (async () => {
      const stored = await chrome.storage.local.get('history');
      sendResponse({ success: true, history: Array.isArray(stored.history) ? stored.history : [] });
    })();
    return true;
  }

  if (message?.type === 'clear-history') {
    (async () => {
      await chrome.storage.local.set({ history: [] });
      sendResponse({ success: true });
    })();
    return true;
  }

  return false;
});
