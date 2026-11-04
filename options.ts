interface OptionsSettings {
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
  quickAskEnabled: boolean;
  quickAskShortcut: string;
  theme?: string;
}

// Stored as modifiers plus KeyboardEvent.code, matched by content/overlay.ts.
const DEFAULT_QUICK_ASK_SHORTCUT = 'Alt+KeyA';
const MODIFIER_CODES = /^(Control|Alt|Shift|Meta|OS)(Left|Right)?$/;

// Caps keep chrome.storage.local well under quota and requests at a sane size.
const REFERENCE_FILE_MAX_BYTES = 5 * 1024 * 1024;
const REFERENCE_FILE_MAX_CHARS = 200000;
// Providers that accept inline PDF documents (mirrors PDF_PROVIDERS in background.ts).
const OPTIONS_PDF_PROVIDERS = ['gemini', 'claude', 'openai'];

const OPTIONS_DEFAULT_SYSTEM_PROMPT =
  'You are a concise assistant. Answer questions about the selected text directly, without preamble.';

const OPTIONS_DEFAULT_PROMPT_TEMPLATE =
  'Answer the query concisely. Use around {{simpleWordLimit}} words for simple questions, and up to {{complexWordLimit}} words for ones that need detail.\n\nQuery: {{selection}}';

const OPTIONS_DEFAULT_GEMINI_SETTINGS: GeminiSettings = {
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

const DEFAULT_CONFIGS: Record<string, string> = {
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

const DEFAULT_MODELS: Record<string, string> = {
  gemini: 'gemini-2.0-flash',
  openai: 'gpt-5-mini',
  claude: 'claude-haiku-4-5',
  grok: 'grok-4-1-fast-reasoning',
  custom: 'custom-model'
};

const DOCS: Record<string, string> = {
  gemini: "<strong>Available Options:</strong><br/>- <code>temperature</code>: Controls randomness (0.0 to 1.0)<br/>- <code>maxOutputTokens</code>: Maximum generated tokens<br/>- <code>topP</code> / <code>topK</code>: Nucleus sampling<br/>- <code>system_instruction</code>: Persona / behavior (fed from the System Prompt field)<br/>- <code>safetySettings</code>: Add to relax content filters<br/>The key is sent in the <code>x-goog-api-key</code> header. Use <code>{{apiKey}}</code>, <code>{{model}}</code>, <code>{{prompt}}</code>, and <code>{{system}}</code> as string replacements.",
  openai: "<strong>Available Options:</strong><br/>- <code>temperature</code>: Controls randomness (0.0 to 2.0)<br/>- <code>max_tokens</code>: Max length of response<br/>- <code>presence_penalty</code> / <code>frequency_penalty</code>: Repetition control<br/>Use <code>{{apiKey}}</code>, <code>{{model}}</code>, and <code>{{prompt}}</code>.",
  claude: "<strong>Available Options:</strong><br/>- <code>temperature</code>: Controls randomness (0.0 to 1.0)<br/>- <code>max_tokens</code>: Max length of response (Required parameter)<br/>Note: Anthropic CORS requires <code>anthropic-dangerous-direct-browser-access</code> header.<br/>Use <code>{{apiKey}}</code>, <code>{{model}}</code>, and <code>{{prompt}}</code>.",
  grok: "<strong>Available Options:</strong><br/>- <code>temperature</code>: Controls randomness<br/>- <code>max_tokens</code>: Max length of response<br/>Works exactly like OpenAI structure.<br/>Use <code>{{apiKey}}</code>, <code>{{model}}</code>, and <code>{{prompt}}</code>.",
  custom: "<strong>Custom Strategy:</strong><br/>Define your entire request structure here to hit any arbitrary REST endpoint.<br/>Include your HTTP method, url, headers, and body containing <code>{{prompt}}</code>.<br/>Set <code>responsePath</code> using dot notation to extract the string reply (e.g. <code>choices[0].message.content</code>)."
};

const OPTIONS_DEFAULT_SETTINGS: OptionsSettings = {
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
  providerConfigs: { ...DEFAULT_CONFIGS },
  simpleWordLimit: 6,
  complexWordLimit: 15,
  promptTemplate: OPTIONS_DEFAULT_PROMPT_TEMPLATE,
  systemPrompt: OPTIONS_DEFAULT_SYSTEM_PROMPT,
  geminiSettings: { ...OPTIONS_DEFAULT_GEMINI_SETTINGS },
  referenceFileEnabled: true,
  quickAskEnabled: true,
  quickAskShortcut: DEFAULT_QUICK_ASK_SHORTCUT,
  theme: 'dark'
};

let currentSettings: OptionsSettings = { ...OPTIONS_DEFAULT_SETTINGS };

function readNumberInput(id: string, fallback: number, min: number, max: number): number | null {
  const value = parseInt((document.getElementById(id) as HTMLInputElement).value, 10);
  if (!Number.isFinite(value) || value < min || value > max) {
    showStatus(`${id} must be between ${min} and ${max}`, true);
    return null;
  }
  return value;
}

function readFloatInput(id: string, min: number, max: number): number | null {
  const value = parseFloat((document.getElementById(id) as HTMLInputElement).value);
  if (!Number.isFinite(value) || value < min || value > max) {
    showStatus(`${id} must be between ${min} and ${max}`, true);
    return null;
  }
  return value;
}

function isJsonArray(value: string): boolean {
  try {
    return Array.isArray(JSON.parse(value));
  } catch (e) {
    return false;
  }
}

function isJsonObject(value: string): boolean {
  try {
    const parsed = JSON.parse(value);
    return parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed);
  } catch (e) {
    return false;
  }
}

function populateGeminiSettings(gs: GeminiSettings) {
  (document.getElementById('gemTemperature') as HTMLInputElement).value = String(gs.temperature);
  (document.getElementById('gemTopP') as HTMLInputElement).value = String(gs.topP);
  (document.getElementById('gemMaxOutputTokens') as HTMLInputElement).value = String(gs.maxOutputTokens);
  (document.getElementById('gemThinkingLevel') as HTMLSelectElement).value = gs.thinkingLevel;
  (document.getElementById('gemMediaResolution') as HTMLSelectElement).value = gs.mediaResolution;
  (document.getElementById('gemStopSequences') as HTMLInputElement).value = gs.stopSequences.join(', ');
  (document.getElementById('gemSafetyThreshold') as HTMLSelectElement).value = gs.safetyThreshold;
  (document.getElementById('gemGoogleSearch') as HTMLInputElement).checked = gs.googleSearch;
  (document.getElementById('gemUrlContext') as HTMLInputElement).checked = gs.urlContext;
  (document.getElementById('gemGoogleMaps') as HTMLInputElement).checked = gs.googleMaps;
  (document.getElementById('gemCodeExecution') as HTMLInputElement).checked = gs.codeExecution;
  (document.getElementById('gemFunctionCalling') as HTMLInputElement).checked = gs.functionCalling;
  (document.getElementById('gemFunctionDeclarations') as HTMLTextAreaElement).value = gs.functionDeclarations;
  (document.getElementById('gemStructuredOutput') as HTMLInputElement).checked = gs.structuredOutput;
  (document.getElementById('gemResponseSchema') as HTMLTextAreaElement).value = gs.responseSchema;
}

function readGeminiSettings(): GeminiSettings | null {
  const temperature = readFloatInput('gemTemperature', 0, 2);
  const topP = readFloatInput('gemTopP', 0, 1);
  const maxOutputTokens = readNumberInput('gemMaxOutputTokens', OPTIONS_DEFAULT_GEMINI_SETTINGS.maxOutputTokens, 1, 65536);
  if (temperature === null || topP === null || maxOutputTokens === null) {
    return null;
  }

  const functionCalling = (document.getElementById('gemFunctionCalling') as HTMLInputElement).checked;
  const functionDeclarations = (document.getElementById('gemFunctionDeclarations') as HTMLTextAreaElement).value.trim();
  if (functionCalling && functionDeclarations && !isJsonArray(functionDeclarations)) {
    showStatus('Function declarations must be a JSON array', true);
    return null;
  }

  const structuredOutput = (document.getElementById('gemStructuredOutput') as HTMLInputElement).checked;
  const responseSchema = (document.getElementById('gemResponseSchema') as HTMLTextAreaElement).value.trim();
  if (structuredOutput && responseSchema && !isJsonObject(responseSchema)) {
    showStatus('Response schema must be a JSON object', true);
    return null;
  }

  const stopSequences = (document.getElementById('gemStopSequences') as HTMLInputElement).value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

  return {
    temperature,
    topP,
    maxOutputTokens,
    thinkingLevel: (document.getElementById('gemThinkingLevel') as HTMLSelectElement).value,
    mediaResolution: (document.getElementById('gemMediaResolution') as HTMLSelectElement).value,
    stopSequences,
    safetyThreshold: (document.getElementById('gemSafetyThreshold') as HTMLSelectElement).value,
    googleSearch: (document.getElementById('gemGoogleSearch') as HTMLInputElement).checked,
    urlContext: (document.getElementById('gemUrlContext') as HTMLInputElement).checked,
    googleMaps: (document.getElementById('gemGoogleMaps') as HTMLInputElement).checked,
    codeExecution: (document.getElementById('gemCodeExecution') as HTMLInputElement).checked,
    functionCalling,
    functionDeclarations,
    structuredOutput,
    responseSchema
  };
}

function readHexColor(id: string, fallback: string): string {
  const value = (document.getElementById(id) as HTMLInputElement).value.trim();
  return /^#[0-9A-Fa-f]{6}$/.test(value) ? value : fallback;
}

function showStatus(message: string, isError = false) {
  const statusEl = document.getElementById('status');
  if (!statusEl) return;

  statusEl.textContent = message;
  statusEl.className = `status-message ${isError ? 'error' : 'success'}`;
  statusEl.style.display = 'block';

  setTimeout(() => {
    statusEl.style.display = 'none';
  }, 3000);
}

function updateUIState() {
  const provider = (document.getElementById('provider') as HTMLSelectElement).value;
  const advancedMode = (document.getElementById('advancedModeToggle') as HTMLInputElement).checked;

  const geminiCard = document.getElementById('geminiSettingsCard');
  if (geminiCard) geminiCard.style.display = provider === 'gemini' ? 'block' : 'none';
  
  // Model logic
  const modelInput = document.getElementById('model') as HTMLInputElement;
  if (!currentSettings.providerConfigs) {
     currentSettings.providerConfigs = { ...DEFAULT_CONFIGS };
  }
  
  // Advanced logic
  const advancedSection = document.getElementById('advancedSection');
  const advancedJson = document.getElementById('advancedJson') as HTMLTextAreaElement;
  const docBlock = document.getElementById('docBlock');

  if (advancedMode) {
    if (advancedSection) advancedSection.style.display = 'block';
    const currentJson = currentSettings.providerConfigs[provider] || DEFAULT_CONFIGS[provider];
    advancedJson.value = currentJson;
    if (docBlock) docBlock.innerHTML = DOCS[provider] || "";
  } else {
    if (advancedSection) advancedSection.style.display = 'none';
  }
}

async function loadOptionsSettings() {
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
    'referenceFileEnabled',
    'quickAskEnabled',
    'quickAskShortcut',
    'theme'
  ]);

  currentSettings = {
    enabled: stored.enabled ?? OPTIONS_DEFAULT_SETTINGS.enabled,
    provider: stored.provider || OPTIONS_DEFAULT_SETTINGS.provider,
    apiKey: stored.apiKey || '',
    apiKey2: stored.apiKey2 || '',
    model: stored.model || OPTIONS_DEFAULT_SETTINGS.model,
    bottomOffset: stored.bottomOffset ?? OPTIONS_DEFAULT_SETTINGS.bottomOffset,
    ttlMs: stored.ttlMs ?? OPTIONS_DEFAULT_SETTINGS.ttlMs,
    textColor: stored.textColor || OPTIONS_DEFAULT_SETTINGS.textColor,
    copyToClipboard: stored.copyToClipboard ?? OPTIONS_DEFAULT_SETTINGS.copyToClipboard,
    showLoadingState: stored.showLoadingState ?? OPTIONS_DEFAULT_SETTINGS.showLoadingState,
    historyEnabled: stored.historyEnabled ?? OPTIONS_DEFAULT_SETTINGS.historyEnabled,
    fontFamily: stored.fontFamily || OPTIONS_DEFAULT_SETTINGS.fontFamily,
    fontSize: stored.fontSize ?? OPTIONS_DEFAULT_SETTINGS.fontSize,
    fontWeight: stored.fontWeight || OPTIONS_DEFAULT_SETTINGS.fontWeight,
    highlightEnabled: stored.highlightEnabled ?? OPTIONS_DEFAULT_SETTINGS.highlightEnabled,
    highlightColor: stored.highlightColor || OPTIONS_DEFAULT_SETTINGS.highlightColor,
    borderEnabled: stored.borderEnabled ?? OPTIONS_DEFAULT_SETTINGS.borderEnabled,
    borderColor: stored.borderColor || OPTIONS_DEFAULT_SETTINGS.borderColor,
    advancedMode: stored.advancedMode || false,
    providerConfigs: { ...DEFAULT_CONFIGS, ...(stored.providerConfigs || {}) },
    simpleWordLimit: stored.simpleWordLimit ?? OPTIONS_DEFAULT_SETTINGS.simpleWordLimit,
    complexWordLimit: stored.complexWordLimit ?? OPTIONS_DEFAULT_SETTINGS.complexWordLimit,
    promptTemplate: stored.promptTemplate ?? OPTIONS_DEFAULT_SETTINGS.promptTemplate,
    systemPrompt: stored.systemPrompt ?? OPTIONS_DEFAULT_SETTINGS.systemPrompt,
    geminiSettings: { ...OPTIONS_DEFAULT_GEMINI_SETTINGS, ...(stored.geminiSettings || {}) },
    referenceFileEnabled: stored.referenceFileEnabled ?? OPTIONS_DEFAULT_SETTINGS.referenceFileEnabled,
    quickAskEnabled: stored.quickAskEnabled ?? OPTIONS_DEFAULT_SETTINGS.quickAskEnabled,
    quickAskShortcut: stored.quickAskShortcut || OPTIONS_DEFAULT_SETTINGS.quickAskShortcut,
    theme: stored.theme || OPTIONS_DEFAULT_SETTINGS.theme
  };

  (document.getElementById('enabled') as HTMLInputElement).checked = currentSettings.enabled;
  (document.getElementById('provider') as HTMLSelectElement).value = currentSettings.provider;
  (document.getElementById('apiKey') as HTMLInputElement).value = currentSettings.apiKey;
  (document.getElementById('apiKey2') as HTMLInputElement).value = currentSettings.apiKey2 || '';
  (document.getElementById('model') as HTMLInputElement).value = currentSettings.model;
  (document.getElementById('bottomOffset') as HTMLInputElement).value = String(currentSettings.bottomOffset);
  (document.getElementById('ttlMs') as HTMLInputElement).value = String(currentSettings.ttlMs);
  (document.getElementById('textColor') as HTMLInputElement).value = currentSettings.textColor;
  (document.getElementById('copyToClipboard') as HTMLInputElement).checked = currentSettings.copyToClipboard;
  (document.getElementById('showLoadingState') as HTMLInputElement).checked = currentSettings.showLoadingState;
  (document.getElementById('historyEnabled') as HTMLInputElement).checked = currentSettings.historyEnabled;
  (document.getElementById('fontFamily') as HTMLSelectElement).value = currentSettings.fontFamily;
  (document.getElementById('fontSize') as HTMLInputElement).value = String(currentSettings.fontSize);
  (document.getElementById('fontWeight') as HTMLSelectElement).value = currentSettings.fontWeight;
  (document.getElementById('highlightEnabled') as HTMLInputElement).checked = currentSettings.highlightEnabled;
  (document.getElementById('highlightColor') as HTMLInputElement).value = currentSettings.highlightColor;
  (document.getElementById('borderEnabled') as HTMLInputElement).checked = currentSettings.borderEnabled;
  (document.getElementById('borderColor') as HTMLInputElement).value = currentSettings.borderColor;
  (document.getElementById('simpleWordLimit') as HTMLInputElement).value = String(currentSettings.simpleWordLimit);
  (document.getElementById('complexWordLimit') as HTMLInputElement).value = String(currentSettings.complexWordLimit);
  (document.getElementById('systemPrompt') as HTMLTextAreaElement).value = currentSettings.systemPrompt;
  (document.getElementById('promptTemplate') as HTMLTextAreaElement).value = currentSettings.promptTemplate;
  populateGeminiSettings(currentSettings.geminiSettings);
  (document.getElementById('referenceFileEnabled') as HTMLInputElement).checked = currentSettings.referenceFileEnabled;
  (document.getElementById('quickAskEnabled') as HTMLInputElement).checked = currentSettings.quickAskEnabled;
  setRecordedShortcut(currentSettings.quickAskShortcut);
  await renderReferenceFileStatus();
  (document.getElementById('advancedModeToggle') as HTMLInputElement).checked = currentSettings.advancedMode;
  document.documentElement.setAttribute('data-theme', currentSettings.theme || 'dark');

  updateUIState();
}

function handleProviderChange() {
  const provider = (document.getElementById('provider') as HTMLSelectElement).value;
  const modelInput = document.getElementById('model') as HTMLInputElement;
  
  // Only auto-fill model if it's currently empty or running a preset
  const isDefaultModel = Object.values(DEFAULT_MODELS).includes(modelInput.value) || modelInput.value === '';
  if (isDefaultModel) {
    modelInput.value = DEFAULT_MODELS[provider] || '';
  }

  resetModelSuggestions();
  updateUIState();
  renderReferenceFileStatus();
}

function handleAdvancedJsonChange() {
  const provider = (document.getElementById('provider') as HTMLSelectElement).value;
  const advancedMode = (document.getElementById('advancedModeToggle') as HTMLInputElement).checked;
  const jsonValue = (document.getElementById('advancedJson') as HTMLTextAreaElement).value;
  
  if (advancedMode) {
    currentSettings.providerConfigs[provider] = jsonValue;
  }
}

function getEffectiveConfigString(provider: string): string {
  const advancedMode = (document.getElementById('advancedModeToggle') as HTMLInputElement).checked;
  if (advancedMode) {
    const raw = (document.getElementById('advancedJson') as HTMLTextAreaElement).value;
    if (raw.trim()) return raw;
  }
  return currentSettings.providerConfigs[provider] || DEFAULT_CONFIGS[provider] || '';
}

// Request access to the configured endpoint's origin so custom hosts can be
// fetched from the service worker. Built-in providers are already in
// host_permissions, so request() resolves without a prompt for those. Must run
// inside a user gesture.
async function ensureHostPermission(provider: string): Promise<void> {
  let origin: string;
  try {
    const config = JSON.parse(getEffectiveConfigString(provider));
    const url = String(config.url || '').replace(/\{\{[^}]*\}\}/g, '');
    origin = `${new URL(url).origin}/*`;
  } catch {
    return;
  }

  try {
    await chrome.permissions.request({ origins: [origin] });
  } catch {
    // If the request is rejected the fetch will fail later with a clearer message.
  }
}

async function saveSettings(): Promise<boolean> {
  const enabled = (document.getElementById('enabled') as HTMLInputElement).checked;
  const provider = (document.getElementById('provider') as HTMLSelectElement).value;
  const apiKey = (document.getElementById('apiKey') as HTMLInputElement).value.trim();
  const apiKey2 = (document.getElementById('apiKey2') as HTMLInputElement).value.trim();
  const model = (document.getElementById('model') as HTMLInputElement).value.trim();
  const bottomOffset = readNumberInput('bottomOffset', OPTIONS_DEFAULT_SETTINGS.bottomOffset, 0, 200);
  const ttlMs = readNumberInput('ttlMs', OPTIONS_DEFAULT_SETTINGS.ttlMs, 1000, 30000);
  const textColor = readHexColor('textColor', OPTIONS_DEFAULT_SETTINGS.textColor);
  const copyToClipboard = (document.getElementById('copyToClipboard') as HTMLInputElement).checked;
  const showLoadingState = (document.getElementById('showLoadingState') as HTMLInputElement).checked;
  const historyEnabled = (document.getElementById('historyEnabled') as HTMLInputElement).checked;
  const fontFamily = (document.getElementById('fontFamily') as HTMLSelectElement).value;
  const fontSize = readNumberInput('fontSize', OPTIONS_DEFAULT_SETTINGS.fontSize, 10, 32);
  const fontWeight = (document.getElementById('fontWeight') as HTMLSelectElement).value;
  const highlightEnabled = (document.getElementById('highlightEnabled') as HTMLInputElement).checked;
  const highlightColor = readHexColor('highlightColor', OPTIONS_DEFAULT_SETTINGS.highlightColor);
  const borderEnabled = (document.getElementById('borderEnabled') as HTMLInputElement).checked;
  const borderColor = readHexColor('borderColor', OPTIONS_DEFAULT_SETTINGS.borderColor);
  const simpleWordLimit = readNumberInput('simpleWordLimit', OPTIONS_DEFAULT_SETTINGS.simpleWordLimit, 1, 100);
  const complexWordLimit = readNumberInput('complexWordLimit', OPTIONS_DEFAULT_SETTINGS.complexWordLimit, 1, 500);
  const systemPrompt = (document.getElementById('systemPrompt') as HTMLTextAreaElement).value.trim();
  const promptTemplate = (document.getElementById('promptTemplate') as HTMLTextAreaElement).value.trim()
    || OPTIONS_DEFAULT_SETTINGS.promptTemplate;
  const geminiSettings = readGeminiSettings();
  const referenceFileEnabled = (document.getElementById('referenceFileEnabled') as HTMLInputElement).checked;
  const quickAskEnabled = (document.getElementById('quickAskEnabled') as HTMLInputElement).checked;
  const quickAskShortcut = recordedShortcut;
  const advancedMode = (document.getElementById('advancedModeToggle') as HTMLInputElement).checked;
  const theme = document.documentElement.getAttribute('data-theme') || 'dark';

  if (
    bottomOffset === null ||
    ttlMs === null ||
    fontSize === null ||
    simpleWordLimit === null ||
    complexWordLimit === null ||
    geminiSettings === null
  ) {
    return false;
  }

  if (!apiKey) {
    showStatus('API key is required', true);
    return false;
  }

  if (!promptTemplate.includes('{{selection}}')) {
    showStatus('Prompt template must include {{selection}}', true);
    return false;
  }

  if (advancedMode) {
    const jsonValue = (document.getElementById('advancedJson') as HTMLTextAreaElement).value;
    try {
      JSON.parse(jsonValue);
      currentSettings.providerConfigs[provider] = jsonValue;
    } catch (e) {
      showStatus('Invalid JSON configuration', true);
      return false;
    }
  }

  const newSettings: OptionsSettings = {
    enabled,
    provider,
    apiKey,
    apiKey2,
    model,
    bottomOffset,
    ttlMs,
    textColor,
    copyToClipboard,
    showLoadingState,
    historyEnabled,
    fontFamily,
    fontSize,
    fontWeight,
    highlightEnabled,
    highlightColor,
    borderEnabled,
    borderColor,
    advancedMode,
    providerConfigs: currentSettings.providerConfigs,
    simpleWordLimit,
    complexWordLimit,
    promptTemplate,
    systemPrompt,
    geminiSettings,
    referenceFileEnabled,
    quickAskEnabled,
    quickAskShortcut,
    theme
  };

  await ensureHostPermission(provider);

  currentSettings = newSettings;
  await chrome.storage.sync.set(newSettings);
  showStatus('Settings saved successfully!');
  return true;
}

async function testProvider() {
  const testBtn = document.getElementById('test-provider-btn') as HTMLButtonElement;
  testBtn.disabled = true;
  testBtn.textContent = 'Testing...';

  try {
    const saved = await saveSettings();
    if (!saved) return;

    const response = await chrome.runtime.sendMessage({ type: 'test-provider' });
    if (response?.success) {
      showStatus(`Provider test passed: ${response.answer}`);
    } else {
      showStatus(`Provider test failed: ${response?.error || 'Unknown error'}`, true);
    }
  } finally {
    testBtn.disabled = false;
    testBtn.textContent = 'Test Provider';
  }
}

async function loadModels() {
  const btn = document.getElementById('load-models-btn') as HTMLButtonElement;
  const hint = document.getElementById('model-hint') as HTMLElement;
  const datalist = document.getElementById('model-suggestions') as HTMLDataListElement;
  const provider = (document.getElementById('provider') as HTMLSelectElement).value;
  const apiKey = (document.getElementById('apiKey') as HTMLInputElement).value.trim();

  if (provider === 'custom') {
    hint.textContent = 'Model listing is not available for the custom provider.';
    return;
  }
  if (!apiKey) {
    hint.textContent = 'Enter an API key first to load models.';
    return;
  }

  btn.disabled = true;
  btn.textContent = 'Loading...';
  try {
    const response = await chrome.runtime.sendMessage({ type: 'list-models', provider, apiKey });
    if (response?.success && Array.isArray(response.models)) {
      datalist.textContent = '';
      for (const id of response.models as string[]) {
        const option = document.createElement('option');
        option.value = id;
        datalist.appendChild(option);
      }
      hint.textContent = response.models.length
        ? `${response.models.length} models loaded. Click the field to pick one.`
        : 'No models returned for this key.';
    } else {
      hint.textContent = `Could not load models: ${response?.error || 'Unknown error'}`;
    }
  } finally {
    btn.disabled = false;
    btn.textContent = 'Load Models';
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function renderReferenceFileStatus() {
  const status = document.getElementById('referenceFileStatus') as HTMLElement;
  const removeBtn = document.getElementById('referenceFileRemove') as HTMLButtonElement;
  const stored = await chrome.storage.local.get('referenceFile');
  const file = stored.referenceFile;

  if (!file || typeof file.content !== 'string') {
    status.textContent = 'No file attached.';
    removeBtn.disabled = true;
    return;
  }

  removeBtn.disabled = false;

  if (file.kind === 'pdf') {
    const provider = (document.getElementById('provider') as HTMLSelectElement).value;
    status.textContent = `Attached: ${file.name} (PDF, ${formatBytes(file.size)}), sent as a document.` +
      (OPTIONS_PDF_PROVIDERS.includes(provider)
        ? ''
        : ' This provider does not accept PDFs; switch to Gemini, Claude, or OpenAI, or attach a text file.');
    return;
  }

  const chars = file.content.length.toLocaleString();
  status.textContent = `Attached: ${file.name} (${formatBytes(file.size)}, ${chars} characters)` +
    (file.truncated ? ` - truncated to the first ${REFERENCE_FILE_MAX_CHARS.toLocaleString()} characters.` : '.');
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  // Chunked so String.fromCharCode does not exceed the argument limit.
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

function isPdfBytes(buffer: ArrayBuffer): boolean {
  const header = new Uint8Array(buffer, 0, Math.min(5, buffer.byteLength));
  return String.fromCharCode(...header) === '%PDF-';
}

async function attachPdfFile(file: File) {
  let buffer: ArrayBuffer;
  try {
    buffer = await file.arrayBuffer();
  } catch (e) {
    showStatus('Could not read the file', true);
    return;
  }

  if (!isPdfBytes(buffer)) {
    showStatus('This file does not look like a valid PDF', true);
    return;
  }

  await chrome.storage.local.set({
    referenceFile: {
      name: file.name,
      size: file.size,
      kind: 'pdf',
      content: arrayBufferToBase64(buffer),
      truncated: false,
      updatedAt: Date.now()
    }
  });

  await renderReferenceFileStatus();
  showStatus(`Attached ${file.name}`);
}

async function handleReferenceFileSelected(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;

  if (file.size > REFERENCE_FILE_MAX_BYTES) {
    showStatus(`File is too large (max ${formatBytes(REFERENCE_FILE_MAX_BYTES)})`, true);
    return;
  }

  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    await attachPdfFile(file);
    return;
  }

  let text: string;
  try {
    text = await file.text();
  } catch (e) {
    showStatus('Could not read the file', true);
    return;
  }

  // NUL characters are a reliable sign of a binary format (PDF, DOCX, images)
  // that would reach the model as garbage.
  if (text.includes('\u0000')) {
    showStatus('Only PDF and text-based files are supported (e.g. .pdf, .txt, .md, .csv, .json)', true);
    return;
  }
  if (!text.trim()) {
    showStatus('The file is empty', true);
    return;
  }

  const truncated = text.length > REFERENCE_FILE_MAX_CHARS;
  await chrome.storage.local.set({
    referenceFile: {
      name: file.name,
      size: file.size,
      content: truncated ? text.slice(0, REFERENCE_FILE_MAX_CHARS) : text,
      truncated,
      updatedAt: Date.now()
    }
  });

  await renderReferenceFileStatus();
  showStatus(truncated ? `Attached ${file.name} (truncated)` : `Attached ${file.name}`);
}

async function removeReferenceFile() {
  await chrome.storage.local.remove('referenceFile');
  await renderReferenceFileStatus();
  showStatus('Reference file removed.');
}

let recordedShortcut = DEFAULT_QUICK_ASK_SHORTCUT;

// Display form of a stored shortcut: "Alt+KeyA" -> "Alt+A".
function formatShortcut(shortcut: string): string {
  const isMac = /Mac/i.test(navigator.platform);
  return shortcut
    .split('+')
    .map((part) => part === 'Meta' ? (isMac ? 'Cmd' : 'Win') : part.replace(/^(Key|Digit)/, ''))
    .join('+');
}

function shortcutFromEvent(event: KeyboardEvent): string {
  const parts: string[] = [];
  if (event.ctrlKey) parts.push('Ctrl');
  if (event.altKey) parts.push('Alt');
  if (event.shiftKey) parts.push('Shift');
  if (event.metaKey) parts.push('Meta');
  parts.push(event.code);
  return parts.join('+');
}

function shortcutUsesModifier(shortcut: string): boolean {
  return /(^|\+)(Ctrl|Alt|Meta)\+/.test(shortcut);
}

function setRecordedShortcut(shortcut: string) {
  recordedShortcut = shortcut;
  (document.getElementById('quickAskShortcut') as HTMLInputElement).value = formatShortcut(shortcut);
}

function handleShortcutKeydown(event: KeyboardEvent) {
  // Let Tab move focus so the field is not a keyboard trap.
  if (event.key === 'Tab' && !event.ctrlKey && !event.altKey && !event.metaKey) return;

  event.preventDefault();
  event.stopPropagation();
  const input = event.target as HTMLInputElement;
  const hint = document.getElementById('quickAskShortcutHint') as HTMLElement;

  if (event.key === 'Escape') {
    input.blur();
    return;
  }

  // Wait for a non-modifier key; show the modifiers held so far.
  if (!event.code || MODIFIER_CODES.test(event.code)) {
    const held = shortcutFromEvent(event).split('+').slice(0, -1);
    input.value = held.length ? `${formatShortcut(held.join('+'))}+...` : '';
    return;
  }

  setRecordedShortcut(shortcutFromEvent(event));
  hint.textContent = shortcutUsesModifier(recordedShortcut)
    ? 'Click Save Configuration to apply.'
    : 'No Ctrl, Alt, or Cmd: this shortcut must be pressed twice quickly. Click Save Configuration to apply.';
  input.blur();
}

function resetModelSuggestions() {
  const datalist = document.getElementById('model-suggestions') as HTMLDataListElement;
  const hint = document.getElementById('model-hint') as HTMLElement;
  datalist.textContent = '';
  hint.textContent = 'Click Load Models to fetch current model IDs for this provider.';
}

function setupEvents() {
  const form = document.getElementById('settings-form') as HTMLFormElement;
  const resetBtn = document.getElementById('reset-btn') as HTMLButtonElement;
  const providerSelect = document.getElementById('provider') as HTMLSelectElement;
  const advancedToggle = document.getElementById('advancedModeToggle') as HTMLInputElement;
  const jsonArea = document.getElementById('advancedJson') as HTMLTextAreaElement;
  const themeToggle = document.getElementById('theme-toggle') as HTMLButtonElement;
  const testProviderBtn = document.getElementById('test-provider-btn') as HTMLButtonElement;

  themeToggle.addEventListener('click', async () => {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    currentSettings.theme = newTheme;
    await chrome.storage.sync.set({ theme: newTheme });
  });

  const loadModelsBtn = document.getElementById('load-models-btn') as HTMLButtonElement;

  providerSelect.addEventListener('change', handleProviderChange);
  advancedToggle.addEventListener('change', updateUIState);
  jsonArea.addEventListener('input', handleAdvancedJsonChange);
  testProviderBtn.addEventListener('click', testProvider);
  loadModelsBtn.addEventListener('click', loadModels);
  (document.getElementById('referenceFileInput') as HTMLInputElement)
    .addEventListener('change', handleReferenceFileSelected);
  (document.getElementById('referenceFileRemove') as HTMLButtonElement)
    .addEventListener('click', removeReferenceFile);

  const shortcutInput = document.getElementById('quickAskShortcut') as HTMLInputElement;
  shortcutInput.addEventListener('keydown', handleShortcutKeydown);
  shortcutInput.addEventListener('focus', () => { shortcutInput.value = ''; });
  shortcutInput.addEventListener('blur', () => setRecordedShortcut(recordedShortcut));
  (document.getElementById('quickAskShortcutReset') as HTMLButtonElement).addEventListener('click', () => {
    setRecordedShortcut(DEFAULT_QUICK_ASK_SHORTCUT);
    (document.getElementById('quickAskShortcutHint') as HTMLElement).textContent =
      'Reset to Alt+A. Click Save Configuration to apply.';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await saveSettings();
  });

  resetBtn.addEventListener('click', () => {
    if (confirm("Reset all settings and provider configurations back to defaults?")) {
      currentSettings = { ...OPTIONS_DEFAULT_SETTINGS, providerConfigs: { ...DEFAULT_CONFIGS } };
      chrome.storage.sync.clear().then(() => {
        loadOptionsSettings();
        showStatus('All settings reset to defaults.');
      });
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  loadOptionsSettings();
  setupEvents();
});
