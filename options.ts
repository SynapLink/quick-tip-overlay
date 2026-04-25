interface OptionsSettings {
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
  theme?: string;
}

const DEFAULT_CONFIGS: Record<string, string> = {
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

const DEFAULT_MODELS: Record<string, string> = {
  gemini: 'gemma-4-31b-it',
  openai: 'gpt-5-mini',
  claude: 'claude-haiku-4-5',
  grok: 'grok-4-1-fast-reasoning',
  custom: 'custom-model'
};

const DOCS: Record<string, string> = {
  gemini: "<strong>Available Options:</strong><br/>- <code>temperature</code>: Controls randomness (0.0 to 1.0)<br/>- <code>maxOutputTokens</code>: Maximum generated tokens<br/>- <code>topP</code> / <code>topK</code>: Nucleus sampling<br/>Use <code>{{apiKey}}</code>, <code>{{model}}</code>, and <code>{{prompt}}</code> as string replacements.",
  openai: "<strong>Available Options:</strong><br/>- <code>temperature</code>: Controls randomness (0.0 to 2.0)<br/>- <code>max_tokens</code>: Max length of response<br/>- <code>presence_penalty</code> / <code>frequency_penalty</code>: Repetition control<br/>Use <code>{{apiKey}}</code>, <code>{{model}}</code>, and <code>{{prompt}}</code>.",
  claude: "<strong>Available Options:</strong><br/>- <code>temperature</code>: Controls randomness (0.0 to 1.0)<br/>- <code>max_tokens</code>: Max length of response (Required parameter)<br/>Note: Anthropic CORS requires <code>anthropic-dangerous-direct-browser-access</code> header.<br/>Use <code>{{apiKey}}</code>, <code>{{model}}</code>, and <code>{{prompt}}</code>.",
  grok: "<strong>Available Options:</strong><br/>- <code>temperature</code>: Controls randomness<br/>- <code>max_tokens</code>: Max length of response<br/>Works exactly like OpenAI structure.<br/>Use <code>{{apiKey}}</code>, <code>{{model}}</code>, and <code>{{prompt}}</code>.",
  custom: "<strong>Custom Strategy:</strong><br/>Define your entire request structure here to hit any arbitrary REST endpoint.<br/>Include your HTTP method, url, headers, and body containing <code>{{prompt}}</code>.<br/>Set <code>responsePath</code> using dot notation to extract the string reply (e.g. <code>choices[0].message.content</code>)."
};

const OPTIONS_DEFAULT_SETTINGS: OptionsSettings = {
  provider: 'gemini',
  apiKey: '',
  apiKey2: '',
  model: 'gemma-4-31b-it',
  bottomOffset: 36,
  ttlMs: 4500,
  textColor: '#ffffff',
  advancedMode: false,
  providerConfigs: { ...DEFAULT_CONFIGS },
  simpleWordLimit: 6,
  complexWordLimit: 15,
  theme: 'dark'
};

let currentSettings: OptionsSettings = { ...OPTIONS_DEFAULT_SETTINGS };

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
    'complexWordLimit',
    'theme'
  ]);

  currentSettings = {
    provider: stored.provider || OPTIONS_DEFAULT_SETTINGS.provider,
    apiKey: stored.apiKey || '',
    apiKey2: stored.apiKey2 || '',
    model: stored.model || OPTIONS_DEFAULT_SETTINGS.model,
    bottomOffset: stored.bottomOffset ?? OPTIONS_DEFAULT_SETTINGS.bottomOffset,
    ttlMs: stored.ttlMs ?? OPTIONS_DEFAULT_SETTINGS.ttlMs,
    textColor: stored.textColor || OPTIONS_DEFAULT_SETTINGS.textColor,
    advancedMode: stored.advancedMode || false,
    providerConfigs: stored.providerConfigs || { ...DEFAULT_CONFIGS },
    simpleWordLimit: stored.simpleWordLimit ?? OPTIONS_DEFAULT_SETTINGS.simpleWordLimit,
    complexWordLimit: stored.complexWordLimit ?? OPTIONS_DEFAULT_SETTINGS.complexWordLimit,
    theme: stored.theme || OPTIONS_DEFAULT_SETTINGS.theme
  };

  (document.getElementById('provider') as HTMLSelectElement).value = currentSettings.provider;
  (document.getElementById('apiKey') as HTMLInputElement).value = currentSettings.apiKey;
  (document.getElementById('apiKey2') as HTMLInputElement).value = currentSettings.apiKey2 || '';
  (document.getElementById('model') as HTMLInputElement).value = currentSettings.model;
  (document.getElementById('bottomOffset') as HTMLInputElement).value = String(currentSettings.bottomOffset);
  (document.getElementById('ttlMs') as HTMLInputElement).value = String(currentSettings.ttlMs);
  (document.getElementById('textColor') as HTMLInputElement).value = currentSettings.textColor;
  (document.getElementById('simpleWordLimit') as HTMLInputElement).value = String(currentSettings.simpleWordLimit);
  (document.getElementById('complexWordLimit') as HTMLInputElement).value = String(currentSettings.complexWordLimit);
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

  updateUIState();
}

function handleAdvancedJsonChange() {
  const provider = (document.getElementById('provider') as HTMLSelectElement).value;
  const advancedMode = (document.getElementById('advancedModeToggle') as HTMLInputElement).checked;
  const jsonValue = (document.getElementById('advancedJson') as HTMLTextAreaElement).value;
  
  if (advancedMode) {
    currentSettings.providerConfigs[provider] = jsonValue;
  }
}

async function saveSettings() {
  const provider = (document.getElementById('provider') as HTMLSelectElement).value;
  const apiKey = (document.getElementById('apiKey') as HTMLInputElement).value.trim();
  const apiKey2 = (document.getElementById('apiKey2') as HTMLInputElement).value.trim();
  const model = (document.getElementById('model') as HTMLInputElement).value.trim();
  const bottomOffset = parseInt((document.getElementById('bottomOffset') as HTMLInputElement).value, 10);
  const ttlMs = parseInt((document.getElementById('ttlMs') as HTMLInputElement).value, 10);
  const textColor = (document.getElementById('textColor') as HTMLInputElement).value.trim();
  const simpleWordLimit = parseInt((document.getElementById('simpleWordLimit') as HTMLInputElement).value, 10);
  const complexWordLimit = parseInt((document.getElementById('complexWordLimit') as HTMLInputElement).value, 10);
  const advancedMode = (document.getElementById('advancedModeToggle') as HTMLInputElement).checked;
  const theme = document.documentElement.getAttribute('data-theme') || 'dark';

  if (!apiKey) {
    showStatus('API key is required', true);
    return;
  }

  if (advancedMode) {
    const jsonValue = (document.getElementById('advancedJson') as HTMLTextAreaElement).value;
    try {
      JSON.parse(jsonValue);
      currentSettings.providerConfigs[provider] = jsonValue;
    } catch (e) {
      showStatus('Invalid JSON configuration', true);
      return;
    }
  }

  const newSettings: OptionsSettings = {
    provider,
    apiKey,
    apiKey2,
    model,
    bottomOffset,
    ttlMs,
    textColor,
    advancedMode,
    providerConfigs: currentSettings.providerConfigs,
    simpleWordLimit,
    complexWordLimit,
    theme
  };

  currentSettings = newSettings;
  await chrome.storage.sync.set(newSettings);
  showStatus('Settings saved successfully!');
}

function setupEvents() {
  const form = document.getElementById('settings-form') as HTMLFormElement;
  const resetBtn = document.getElementById('reset-btn') as HTMLButtonElement;
  const providerSelect = document.getElementById('provider') as HTMLSelectElement;
  const advancedToggle = document.getElementById('advancedModeToggle') as HTMLInputElement;
  const jsonArea = document.getElementById('advancedJson') as HTMLTextAreaElement;
  const themeToggle = document.getElementById('theme-toggle') as HTMLButtonElement;

  themeToggle.addEventListener('click', async () => {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', newTheme);
    currentSettings.theme = newTheme;
    await chrome.storage.sync.set({ theme: newTheme });
  });

  providerSelect.addEventListener('change', handleProviderChange);
  advancedToggle.addEventListener('change', updateUIState);
  jsonArea.addEventListener('input', handleAdvancedJsonChange);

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
