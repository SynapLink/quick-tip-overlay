interface ExtensionSettings {
  provider: string;
  apiKey: string;
  apiKey2?: string;
  model: string;
  bottomOffset: number;
  ttlMs: number;
  textColor: string;
  advancedMode: boolean;
  providerConfigs: Record<string, string>;
  simpleWordLimit: number;
  complexWordLimit: number;
}

const DEFAULT_SETTINGS: Required<ExtensionSettings> = {
  provider: 'gemini',
  apiKey: '',
  apiKey2: '',
  model: 'gemma-4-31b-it',
  bottomOffset: 36,
  ttlMs: 4500,
  textColor: '#ffffff',
  advancedMode: false,
  providerConfigs: {},
  simpleWordLimit: 6,
  complexWordLimit: 15
};

let lastClickTime = 0;
const RATE_LIMIT_MS = 300;
const MAX_SELECTION_LENGTH = 2000;

async function loadSettings(): Promise<Required<ExtensionSettings>> {
  const stored = await chrome.storage.sync.get([
    'provider',
    'apiKey',
    'apiKey2',
    'model',
    'bottomOffset',
    'ttlMs',
    'textColor',
    'advancedMode',
    'providerConfigs',
    'simpleWordLimit',
    'complexWordLimit'
  ]);

  return {
    provider: stored.provider ?? DEFAULT_SETTINGS.provider,
    apiKey: stored.apiKey ?? DEFAULT_SETTINGS.apiKey,
    apiKey2: stored.apiKey2 ?? '',
    model: stored.model ?? DEFAULT_SETTINGS.model,
    bottomOffset: stored.bottomOffset ?? DEFAULT_SETTINGS.bottomOffset,
    ttlMs: stored.ttlMs ?? DEFAULT_SETTINGS.ttlMs,
    textColor: stored.textColor ?? DEFAULT_SETTINGS.textColor,
    advancedMode: stored.advancedMode ?? false,
    providerConfigs: stored.providerConfigs ?? {},
    simpleWordLimit: stored.simpleWordLimit ?? DEFAULT_SETTINGS.simpleWordLimit,
    complexWordLimit: stored.complexWordLimit ?? DEFAULT_SETTINGS.complexWordLimit
  };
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
  // Escaping explicitly for JSON string interpolation
  const safePrompt = truncated.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n').replace(/\r/g, '\\r');
  const promptText = `You are an AI assistant. Answer the following query concisely. For simple queries, use 1-${settings.simpleWordLimit} words. For complex questions that require more detail, provide a comprehensive answer up to ${settings.complexWordLimit} words: ${safePrompt}`;

  const apiKey = useFallbackKey && settings.apiKey2 ? settings.apiKey2 : settings.apiKey;
  
  if (!apiKey) {
    throw new Error('No API key available');
  }

  // Determine what JSON config to use
  let configString = settings.providerConfigs[settings.provider];
  if (!configString) {
    throw new Error('Config missing for provider: ' + settings.provider);
  }

  // String replacements
  let interpolatedString = configString
    .replace(/\{\{apiKey\}\}/g, apiKey)
    .replace(/\{\{model\}\}/g, settings.model)
    .replace(/\{\{prompt\}\}/g, promptText);

  let configObj: any;
  try {
    configObj = JSON.parse(interpolatedString);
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
  textColor: string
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
      textColor: textColor,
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
        textColor: textColor,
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

    if (!settings.apiKey) {
      await sendOverlayMessage(
        tab.id,
        'Set API key in extension options.',
        settings.bottomOffset,
        settings.ttlMs,
        settings.textColor
      );
      return;
    }

    const answer = await callAIProvider(selection, settings);

    await sendOverlayMessage(tab.id, answer, settings.bottomOffset, settings.ttlMs, settings.textColor);
  } catch (error) {
    const errorMessage =
      error instanceof Error ? error.message : 'Unknown error occurred';

    if (tab?.id) {
      await sendOverlayMessage(
        tab.id,
        `Error: ${errorMessage.slice(0, 100)}`,
        DEFAULT_SETTINGS.bottomOffset,
        DEFAULT_SETTINGS.ttlMs,
        DEFAULT_SETTINGS.textColor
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

// Open Options Page when Extension Icon is clicked
chrome.action.onClicked.addListener(() => {
  chrome.runtime.openOptionsPage();
});
