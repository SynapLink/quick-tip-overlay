interface PopupSettings {
  enabled: boolean;
  provider: string;
  model: string;
  copyToClipboard: boolean;
  showLoadingState: boolean;
  historyEnabled: boolean;
  referenceFileEnabled: boolean;
  quickAskEnabled: boolean;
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

const POPUP_DEFAULT_SETTINGS: PopupSettings = {
  enabled: true,
  provider: 'gemini',
  model: 'gemini-2.0-flash',
  copyToClipboard: false,
  showLoadingState: true,
  historyEnabled: false,
  referenceFileEnabled: true,
  quickAskEnabled: true
};

// Display form of a stored shortcut such as "Alt+KeyA" (see options.ts formatShortcut).
function popupFormatShortcut(shortcut: string): string {
  const isMac = /Mac/i.test(navigator.platform);
  return shortcut
    .split('+')
    .map((part) => part === 'Meta' ? (isMac ? 'Cmd' : 'Win') : part.replace(/^(Key|Digit)/, ''))
    .join('+');
}

function byId<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`Missing element: ${id}`);
  }
  return element as T;
}

async function loadPopupSettings(): Promise<PopupSettings> {
  const stored = await chrome.storage.sync.get(Object.keys(POPUP_DEFAULT_SETTINGS));
  return {
    enabled: stored.enabled ?? POPUP_DEFAULT_SETTINGS.enabled,
    provider: stored.provider ?? POPUP_DEFAULT_SETTINGS.provider,
    model: stored.model ?? POPUP_DEFAULT_SETTINGS.model,
    copyToClipboard: stored.copyToClipboard ?? POPUP_DEFAULT_SETTINGS.copyToClipboard,
    showLoadingState: stored.showLoadingState ?? POPUP_DEFAULT_SETTINGS.showLoadingState,
    historyEnabled: stored.historyEnabled ?? POPUP_DEFAULT_SETTINGS.historyEnabled,
    referenceFileEnabled: stored.referenceFileEnabled ?? POPUP_DEFAULT_SETTINGS.referenceFileEnabled,
    quickAskEnabled: stored.quickAskEnabled ?? POPUP_DEFAULT_SETTINGS.quickAskEnabled
  };
}

async function updateSetting(key: keyof PopupSettings, value: boolean) {
  await chrome.storage.sync.set({ [key]: value });
}

async function renderHistory() {
  const historyList = byId<HTMLOListElement>('history-list');
  const emptyHistory = byId<HTMLParagraphElement>('empty-history');
  const response = await chrome.runtime.sendMessage({ type: 'get-history' });
  const history = (response?.history || []) as HistoryEntry[];
  const recent = history.slice(0, 5);

  historyList.textContent = '';
  emptyHistory.style.display = recent.length ? 'none' : 'block';

  for (const entry of recent) {
    const item = document.createElement('li');

    const answer = document.createElement('p');
    answer.className = 'history-answer';
    answer.textContent = entry.answer;

    const selection = document.createElement('p');
    selection.className = 'history-selection';
    selection.textContent = entry.selection;

    item.append(answer, selection);
    historyList.appendChild(item);
  }
}

async function initPopup() {
  const settings = await loadPopupSettings();

  byId('provider-label').textContent = settings.provider;
  byId('model-label').textContent = settings.model;

  const enabled = byId<HTMLInputElement>('enabled');
  const copyToClipboard = byId<HTMLInputElement>('copyToClipboard');
  const showLoadingState = byId<HTMLInputElement>('showLoadingState');
  const historyEnabled = byId<HTMLInputElement>('historyEnabled');
  const referenceFileEnabled = byId<HTMLInputElement>('referenceFileEnabled');
  const quickAskEnabled = byId<HTMLInputElement>('quickAskEnabled');

  enabled.checked = settings.enabled;
  copyToClipboard.checked = settings.copyToClipboard;
  showLoadingState.checked = settings.showLoadingState;
  historyEnabled.checked = settings.historyEnabled;
  referenceFileEnabled.checked = settings.referenceFileEnabled;
  quickAskEnabled.checked = settings.quickAskEnabled;
  const { quickAskShortcut } = await chrome.storage.sync.get('quickAskShortcut');
  byId('quick-ask-shortcut-label').textContent = popupFormatShortcut(quickAskShortcut || 'Alt+KeyA');

  enabled.addEventListener('change', () => updateSetting('enabled', enabled.checked));
  copyToClipboard.addEventListener('change', () => updateSetting('copyToClipboard', copyToClipboard.checked));
  showLoadingState.addEventListener('change', () => updateSetting('showLoadingState', showLoadingState.checked));
  historyEnabled.addEventListener('change', () => updateSetting('historyEnabled', historyEnabled.checked));
  referenceFileEnabled.addEventListener('change', () => updateSetting('referenceFileEnabled', referenceFileEnabled.checked));
  quickAskEnabled.addEventListener('change', () => updateSetting('quickAskEnabled', quickAskEnabled.checked));

  byId<HTMLButtonElement>('open-options').addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  byId<HTMLButtonElement>('clear-history').addEventListener('click', async () => {
    await chrome.runtime.sendMessage({ type: 'clear-history' });
    await renderHistory();
  });

  await renderHistory();
}

document.addEventListener('DOMContentLoaded', () => {
  initPopup().catch((error) => {
    console.error('Failed to initialize popup:', error);
  });
});
