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
  promptTemplate: string;
  systemPrompt: string;
  geminiSettings: GeminiSettings;
  referenceFileEnabled: boolean;
}

// Optional user-attached file whose text is sent alongside every query. The file
// body lives in chrome.storage.local (sync storage is too small); only the on/off
// toggle is a synced setting.
interface ReferenceFile {
  name: string;
  size: number;
  // 'pdf' files hold base64 in content and are sent as a native document part;
  // entries saved before PDF support have no kind and are text.
  kind?: 'text' | 'pdf';
  content: string;
  truncated: boolean;
  updatedAt: number;
}

// Providers whose APIs accept an inline PDF document. xAI's chat endpoint and
// arbitrary custom endpoints do not.
const PDF_PROVIDERS = ['gemini', 'claude', 'openai'];

// Gemini-only generation controls, merged into the request body for the gemini
// provider. Anything left at its default ('default' / empty / false) is omitted so
// the provider config template governs.
interface GeminiSettings {
  temperature: number;
  topP: number;
  maxOutputTokens: number;
  thinkingLevel: string;
  mediaResolution: string;
  stopSequences: string[];
  safetyThreshold: string;
  googleSearch: boolean;
  urlContext: boolean;
  googleMaps: boolean;
  codeExecution: boolean;
  functionCalling: boolean;
  functionDeclarations: string;
  structuredOutput: boolean;
  responseSchema: string;
}

const DEFAULT_SYSTEM_PROMPT =
  'You are a concise assistant. Answer questions about the selected text directly, without preamble.';

const DEFAULT_PROMPT_TEMPLATE =
  'Answer the query concisely. Use around {{simpleWordLimit}} words for simple questions, and up to {{complexWordLimit}} words for ones that need detail.\n\nQuery: {{selection}}';

const DEFAULT_GEMINI_SETTINGS: GeminiSettings = {
  temperature: 0.2,
  topP: 0.95,
  maxOutputTokens: 512,
  thinkingLevel: 'default',
  mediaResolution: 'default',
  stopSequences: [],
  safetyThreshold: 'default',
  googleSearch: false,
  urlContext: false,
  googleMaps: false,
  codeExecution: false,
  functionCalling: false,
  functionDeclarations: '',
  structuredOutput: false,
  responseSchema: ''
};

const THINKING_BUDGETS: Record<string, number> = {
  off: 0,
  dynamic: -1,
  low: 1024,
  medium: 8192,
  high: 24576
};

const MEDIA_RESOLUTIONS: Record<string, string> = {
  low: 'MEDIA_RESOLUTION_LOW',
  medium: 'MEDIA_RESOLUTION_MEDIUM',
  high: 'MEDIA_RESOLUTION_HIGH'
};

const SAFETY_THRESHOLDS: Record<string, string> = {
  block_none: 'BLOCK_NONE',
  block_few: 'BLOCK_ONLY_HIGH',
  block_some: 'BLOCK_MEDIUM_AND_ABOVE',
  block_most: 'BLOCK_LOW_AND_ABOVE'
};

const SAFETY_CATEGORIES = [
  'HARM_CATEGORY_HARASSMENT',
  'HARM_CATEGORY_HATE_SPEECH',
  'HARM_CATEGORY_SEXUALLY_EXPLICIT',
  'HARM_CATEGORY_DANGEROUS_CONTENT'
];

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
    url: "https://generativelanguage.googleapis.com/v1beta/models/{{model}}:generateContent",
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": "{{apiKey}}"
    },
    body: {
      system_instruction: { parts: [{ text: "{{system}}" }] },
      contents: [{ parts: [{ text: "{{prompt}}" }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 512, topP: 0.95 }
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
      messages: [
        { role: "system", content: "{{system}}" },
        { role: "user", content: "{{prompt}}" }
      ],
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
      max_tokens: 512,
      system: "{{system}}",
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
      messages: [
        { role: "system", content: "{{system}}" },
        { role: "user", content: "{{prompt}}" }
      ],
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
  model: 'gemini-2.0-flash',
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
  complexWordLimit: 15,
  promptTemplate: DEFAULT_PROMPT_TEMPLATE,
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
  geminiSettings: { ...DEFAULT_GEMINI_SETTINGS },
  referenceFileEnabled: true
};

let lastClickTime = 0;
const RATE_LIMIT_MS = 300;
const MAX_SELECTION_LENGTH = 2000;
const MAX_HISTORY_ITEMS = 25;
const REQUEST_TIMEOUT_MS = 20000;
const REFERENCE_FILE_TIMEOUT_MS = 60000;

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
    'complexWordLimit',
    'promptTemplate',
    'systemPrompt',
    'geminiSettings',
    'referenceFileEnabled'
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
    complexWordLimit: stored.complexWordLimit ?? DEFAULT_SETTINGS.complexWordLimit,
    promptTemplate: stored.promptTemplate ?? DEFAULT_SETTINGS.promptTemplate,
    systemPrompt: stored.systemPrompt ?? DEFAULT_SETTINGS.systemPrompt,
    geminiSettings: { ...DEFAULT_GEMINI_SETTINGS, ...(stored.geminiSettings ?? {}) },
    referenceFileEnabled: stored.referenceFileEnabled ?? DEFAULT_SETTINGS.referenceFileEnabled
  };
}

async function loadReferenceFile(settings: Required<ExtensionSettings>): Promise<ReferenceFile | null> {
  if (!settings.referenceFileEnabled) return null;
  const stored = await chrome.storage.local.get('referenceFile');
  const file = stored.referenceFile as ReferenceFile | undefined;
  return file && typeof file.content === 'string' && file.content.trim() ? file : null;
}

function isPdfReference(file: ReferenceFile | null): boolean {
  return file?.kind === 'pdf';
}

// Inserts the reference file into the prompt. If the template references
// {{fileContent}} the user controls placement; otherwise the file is prepended
// as a delimited block so existing templates keep working unchanged. PDFs travel
// as a separate document part (see attachPdfToBody), so the prompt only points
// at them.
function buildPromptText(
  selection: string,
  settings: Required<ExtensionSettings>,
  referenceFile: ReferenceFile | null
): string {
  const template = settings.promptTemplate;
  const usesPlaceholder = /\{\{fileContent\}\}/.test(template);
  const isPdf = isPdfReference(referenceFile);
  const promptText = replacePlaceholders(template, {
    selection,
    simpleWordLimit: String(settings.simpleWordLimit),
    complexWordLimit: String(settings.complexWordLimit),
    fileName: referenceFile?.name ?? '',
    fileContent: isPdf ? `[attached PDF: ${referenceFile?.name}]` : referenceFile?.content ?? ''
  });

  if (!referenceFile || usesPlaceholder) {
    return promptText;
  }

  if (isPdf) {
    return (
      `Use the attached PDF document "${referenceFile.name}" as the primary source when it is relevant to the query.\n\n` +
      promptText
    );
  }

  return (
    'Use the reference document below as the primary source when it is relevant to the query.\n\n' +
    `<reference_document name="${referenceFile.name}">\n${referenceFile.content}\n</reference_document>\n\n` +
    promptText
  );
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

function replacePlaceholders(template: string, replacements: Record<string, string>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (match, key: string) =>
    Object.prototype.hasOwnProperty.call(replacements, key) ? replacements[key] : match
  );
}

function interpolateValue(value: unknown, replacements: Record<string, string>): unknown {
  if (typeof value === 'string') {
    return replacePlaceholders(value, replacements);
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

function extractErrorMessage(responseText: string): string {
  try {
    const data = JSON.parse(responseText);
    const message = data?.error?.message ?? data?.error ?? data?.message;
    if (typeof message === 'string' && message) {
      return message.slice(0, 200);
    }
  } catch (e) {
    // fall through to raw text
  }
  return responseText.slice(0, 200);
}

interface ModelsEndpoint {
  url: string;
  headers: Record<string, string>;
  arrayPath: string;
  generateContentOnly?: boolean;
}

// Each built-in provider exposes a model-list endpoint. The custom provider has no
// standard one, so it is intentionally absent (listing is disabled for it).
const PROVIDER_MODELS_ENDPOINTS: Record<string, ModelsEndpoint> = {
  gemini: {
    url: 'https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000',
    headers: { 'x-goog-api-key': '{{apiKey}}' },
    arrayPath: 'models',
    generateContentOnly: true
  },
  openai: {
    url: 'https://api.openai.com/v1/models',
    headers: { Authorization: 'Bearer {{apiKey}}' },
    arrayPath: 'data'
  },
  claude: {
    url: 'https://api.anthropic.com/v1/models?limit=1000',
    headers: {
      'x-api-key': '{{apiKey}}',
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    arrayPath: 'data'
  },
  grok: {
    url: 'https://api.x.ai/v1/models',
    headers: { Authorization: 'Bearer {{apiKey}}' },
    arrayPath: 'data'
  }
};

async function listProviderModels(provider: string, apiKey: string): Promise<string[]> {
  const endpoint = PROVIDER_MODELS_ENDPOINTS[provider];
  if (!endpoint) {
    throw new Error(`Model listing is not available for "${provider}"`);
  }
  if (!apiKey) {
    throw new Error('No API key available');
  }

  const headers = interpolateValue(endpoint.headers, { apiKey }) as Record<string, string>;

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let response: Response;
  try {
    response = await fetch(endpoint.url, { method: 'GET', headers, signal: controller.signal });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') {
      throw new Error(`Request timed out after ${REQUEST_TIMEOUT_MS / 1000}s`);
    }
    throw e;
  } finally {
    clearTimeout(timeout);
  }

  const responseText = await response.text();
  if (!response.ok) {
    throw new Error(`API error (${response.status}): ${extractErrorMessage(responseText)}`);
  }

  let data: any;
  try {
    data = JSON.parse(responseText);
  } catch (e) {
    throw new Error('Failed to parse models response JSON');
  }

  const rawList = endpoint.arrayPath
    .split('.')
    .reduce((acc: any, key) => (acc == null ? acc : acc[key]), data);

  if (!Array.isArray(rawList)) {
    throw new Error('Unexpected models response shape');
  }

  const models = rawList
    .filter((item: any) => {
      if (!endpoint.generateContentOnly) return true;
      const methods = item?.supportedGenerationMethods;
      return Array.isArray(methods) ? methods.includes('generateContent') : true;
    })
    .map((item: any) => String(item?.id ?? item?.name ?? '').replace(/^models\//, ''))
    .filter(Boolean);

  return Array.from(new Set(models)).sort();
}

function parseJsonObject(value: string): Record<string, unknown> | null {
  if (!value.trim()) return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch (e) {
    return null;
  }
}

function parseJsonArray(value: string): unknown[] | null {
  if (!value.trim()) return null;
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : null;
  } catch (e) {
    return null;
  }
}

function applyGeminiSettings(body: any, gs: GeminiSettings): void {
  if (!body || typeof body !== 'object') return;

  const generationConfig =
    body.generationConfig && typeof body.generationConfig === 'object' ? body.generationConfig : {};

  if (Number.isFinite(gs.temperature)) generationConfig.temperature = gs.temperature;
  if (Number.isFinite(gs.topP)) generationConfig.topP = gs.topP;
  if (Number.isFinite(gs.maxOutputTokens)) generationConfig.maxOutputTokens = gs.maxOutputTokens;
  if (gs.stopSequences.length) generationConfig.stopSequences = gs.stopSequences;

  const thinkingBudget = THINKING_BUDGETS[gs.thinkingLevel];
  if (thinkingBudget !== undefined) generationConfig.thinkingConfig = { thinkingBudget };

  const mediaResolution = MEDIA_RESOLUTIONS[gs.mediaResolution];
  if (mediaResolution) generationConfig.mediaResolution = mediaResolution;

  if (gs.structuredOutput) {
    generationConfig.responseMimeType = 'application/json';
    const schema = parseJsonObject(gs.responseSchema);
    if (schema) generationConfig.responseSchema = schema;
  }

  body.generationConfig = generationConfig;

  const threshold = SAFETY_THRESHOLDS[gs.safetyThreshold];
  if (threshold) {
    body.safetySettings = SAFETY_CATEGORIES.map((category) => ({ category, threshold }));
  }

  const tools: any[] = Array.isArray(body.tools) ? [...body.tools] : [];
  if (gs.googleSearch) tools.push({ googleSearch: {} });
  if (gs.urlContext) tools.push({ urlContext: {} });
  if (gs.googleMaps) tools.push({ googleMaps: {} });
  if (gs.codeExecution) tools.push({ codeExecution: {} });
  if (gs.functionCalling) {
    const declarations = parseJsonArray(gs.functionDeclarations);
    if (declarations && declarations.length) tools.push({ functionDeclarations: declarations });
  }
  if (tools.length) body.tools = tools;
}

// The last user message's content, in whatever shape the provider uses.
function findLastUserMessage(messages: unknown): any | null {
  if (!Array.isArray(messages)) return null;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]?.role === 'user') return messages[i];
  }
  return null;
}

function toContentParts(content: unknown): any[] {
  if (Array.isArray(content)) return content;
  return typeof content === 'string' ? [{ type: 'text', text: content }] : [];
}

// Adds the PDF as a native document part next to the prompt, using each
// provider's inline-file format. Runs on the interpolated body so it also works
// with edited advanced configs, as long as they keep the standard message shape.
function attachPdfToBody(provider: string, body: any, file: ReferenceFile): void {
  if (!PDF_PROVIDERS.includes(provider)) {
    throw new Error('PDF reference files work with Gemini, Claude, and OpenAI. Attach a text file for this provider.');
  }
  if (!body || typeof body !== 'object') {
    throw new Error('Cannot attach PDF: request body is missing');
  }

  if (provider === 'gemini') {
    const contents = Array.isArray(body.contents) ? body.contents : null;
    const target = contents?.[contents.length - 1];
    if (!target || !Array.isArray(target.parts)) {
      throw new Error('Cannot attach PDF: expected body.contents[].parts in the Gemini config');
    }
    target.parts.unshift({ inline_data: { mime_type: 'application/pdf', data: file.content } });
    return;
  }

  const message = findLastUserMessage(body.messages);
  if (!message) {
    throw new Error('Cannot attach PDF: no user message found in the provider config');
  }

  const documentPart = provider === 'claude'
    ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: file.content } }
    : { type: 'file', file: { filename: file.name, file_data: `data:application/pdf;base64,${file.content}` } };

  message.content = [documentPart, ...toContentParts(message.content)];
}

async function callAIProvider(
  selection: string,
  settings: Required<ExtensionSettings>,
  referenceFile: ReferenceFile | null = null,
  useFallbackKey = false
): Promise<string> {
  const truncated = selection.slice(0, MAX_SELECTION_LENGTH);
  const promptText = buildPromptText(truncated, settings, referenceFile);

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
      prompt: promptText,
      system: settings.systemPrompt
    });
  } catch (e) {
    throw new Error('Advanced JSON config parsing failed: ' + String(e));
  }

  if (settings.provider === 'gemini' && configObj.body) {
    applyGeminiSettings(configObj.body, settings.geminiSettings);
  }

  if (referenceFile && isPdfReference(referenceFile)) {
    attachPdfToBody(settings.provider, configObj.body, referenceFile);
  }

  const { url, method, headers, body, responsePath } = configObj;

  if (!url) throw new Error('API URL is missing in config');
  if (!responsePath) throw new Error('responsePath is missing in config');

  // Documents take noticeably longer to process, so allow extra time.
  const timeoutMs = referenceFile ? REFERENCE_FILE_TIMEOUT_MS : REQUEST_TIMEOUT_MS;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  let response: Response;
  try {
    response = await fetch(url, {
      method: method || 'POST',
      headers: headers || { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') {
      throw new Error(`Request timed out after ${timeoutMs / 1000}s`);
    }
    throw e;
  } finally {
    clearTimeout(timeout);
  }

  const responseText = await response.text();

  if (!response.ok) {
    if (response.status === 429 && !useFallbackKey && settings.apiKey2) {
      // Retry with fallback key
      return callAIProvider(selection, settings, referenceFile, true);
    }
    throw new Error(`API error (${response.status}): ${extractErrorMessage(responseText)}`);
  }

  let data: any;
  try {
    data = JSON.parse(responseText);
  } catch (e) {
    throw new Error('Failed to parse response JSON');
  }

  const extractedText = resolveJsonPath(data, responsePath);

  if (extractedText === null) {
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
  await askAboutSelection(info.selectionText || '', tab);
}

// Shared by the context menu and the double-tap keyboard shortcut.
async function askAboutSelection(rawSelection: string, tab?: chrome.tabs.Tab) {
  const now = Date.now();
  if (now - lastClickTime < RATE_LIMIT_MS) {
    return;
  }
  lastClickTime = now;

  const selection = rawSelection.trim();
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

    const referenceFile = await loadReferenceFile(settings);
    const answer = await callAIProvider(selection, settings, referenceFile);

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

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'ask-selection') {
    askAboutSelection(String(message.selection || ''), sender.tab);
    return false;
  }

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

  if (message?.type === 'list-models') {
    (async () => {
      try {
        const settings = await loadSettings();
        const provider = message.provider || settings.provider;
        const apiKey = message.apiKey || settings.apiKey;
        const models = await listProviderModels(provider, apiKey);
        sendResponse({ success: true, models });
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
