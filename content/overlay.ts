interface OverlayMessage {
  type: 'show-overlay';
  text: string;
  bottomOffset: number;
  ttlMs: number;
  textColor?: string;
  copyToClipboard?: boolean;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: string;
  highlightEnabled?: boolean;
  highlightColor?: string;
  borderEnabled?: boolean;
  borderColor?: string;
}

// After the extension is reloaded or updated, copies of this script already in open
// tabs stay behind but lose their connection (chrome.runtime.id becomes undefined).
function quickTipExtensionAlive(): boolean {
  try {
    return Boolean(chrome.runtime?.id);
  } catch (e) {
    return false;
  }
}

// Injected into every frame so the Quick Ask shortcut works in editors and forms
// that live in iframes. Only the top frame renders the overlay. The guard checks
// for a *live* earlier copy, so a fresh injection replaces an orphaned one.
if (!(window as any).__quickTipOverlayAlive?.()) {
  (window as any).__quickTipOverlayAlive = quickTipExtensionAlive;
  const isTopFrame = window.top === window;

  let overlayContainer: HTMLElement | null = null;
  let hideTimer: number | null = null;

  const FONT_STACKS: Record<string, string> = {
    system: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif',
    serif: 'Georgia, "Times New Roman", Times, serif',
    mono: '"Cascadia Code", Consolas, "SFMono-Regular", Menlo, Monaco, monospace'
  };

  function isHexColor(value: unknown): value is string {
    return typeof value === 'string' && /^#[0-9A-Fa-f]{6}$/.test(value);
  }

  function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
    return typeof value === 'number' && Number.isFinite(value)
      ? Math.min(max, Math.max(min, value))
      : fallback;
  }

  function resolveFontFamily(fontFamily?: string): string {
    if (!fontFamily) return FONT_STACKS.system;
    if (FONT_STACKS[fontFamily]) return FONT_STACKS[fontFamily];
    return /^[\w\s"',-]{1,120}$/.test(fontFamily) ? fontFamily : FONT_STACKS.system;
  }

  function resolveFontWeight(fontWeight?: string): string {
    return /^(300|400|500|600|700)$/.test(fontWeight || '') ? fontWeight as string : '400';
  }

  function createOverlay(): HTMLElement {
    if (overlayContainer) {
      return overlayContainer;
    }

    const shadowHost = document.createElement('div');
    shadowHost.id = 'gemini-overlay-host';
    shadowHost.style.cssText = `
      position: fixed;
      bottom: 0;
      left: 0;
      pointer-events: none;
      z-index: 2147483646;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    `;

    const shadowRoot = shadowHost.attachShadow({ mode: 'closed' });

    const style = document.createElement('style');
    style.textContent = `
      .overlay-container {
        display: none;
        position: fixed;
        left: 8px;
        bottom: 36px;
        pointer-events: none;
        z-index: 2147483646;
        font-size: 13px;
        line-height: 1.5;
        font-weight: 400;
        color: white;
        max-width: calc(100vw - 16px);
        max-height: 50vh;
        word-wrap: break-word;
        overflow-wrap: break-word;
        border-radius: 6px;
        border: 1px solid transparent;
        background: transparent;
        filter: invert(1);
        mix-blend-mode: difference;
      }
      .overlay-container.visible {
        display: block;
      }
      .overlay-text {
        margin: 0;
        padding: 0;
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
      }
    `;

    const container = document.createElement('div');
    container.className = 'overlay-container';
    container.setAttribute('role', 'status');
    container.setAttribute('aria-live', 'polite');

    const textSpan = document.createElement('span');
    textSpan.className = 'overlay-text';

    container.appendChild(textSpan);
    shadowRoot.appendChild(style);
    shadowRoot.appendChild(container);

    document.documentElement.appendChild(shadowHost);

    overlayContainer = container;
    return container;
  }

  async function showOverlay(message: OverlayMessage) {
    const container = createOverlay();
    const shadowRoot = container.getRootNode() as ShadowRoot;
    const textSpan = shadowRoot.querySelector('.overlay-text') as HTMLElement;

    if (!textSpan) {
      return;
    }

    textSpan.textContent = message.text;
    
    if (message.copyToClipboard) {
      try {
        await navigator.clipboard.writeText(message.text);
      } catch (clipboardError) {
        console.warn('Failed to copy to clipboard:', clipboardError);
      }
    }
    
    if (message.bottomOffset !== undefined && message.bottomOffset !== null) {
      container.style.bottom = `${message.bottomOffset}px`;
    }

    const textColor = isHexColor(message.textColor) ? message.textColor : '#ffffff';
    const highlightEnabled = Boolean(message.highlightEnabled && isHexColor(message.highlightColor));
    const borderEnabled = Boolean(message.borderEnabled && isHexColor(message.borderColor));

    container.style.color = textColor;
    container.style.fontFamily = resolveFontFamily(message.fontFamily);
    container.style.fontSize = `${clampNumber(message.fontSize, 13, 10, 32)}px`;
    container.style.fontWeight = resolveFontWeight(message.fontWeight);
    container.style.backgroundColor = highlightEnabled ? message.highlightColor as string : 'transparent';
    container.style.borderColor = borderEnabled ? message.borderColor as string : 'transparent';
    container.style.padding = highlightEnabled || borderEnabled ? '4px 8px' : '0';

    if (textColor !== '#ffffff' || highlightEnabled || borderEnabled) {
      container.style.filter = 'none';
      container.style.mixBlendMode = 'normal';
    } else {
      container.style.filter = 'invert(1)';
      container.style.mixBlendMode = 'difference';
    }

    container.classList.add('visible');

    if (hideTimer !== null) {
      clearTimeout(hideTimer);
    }

    hideTimer = window.setTimeout(() => {
      container.classList.remove('visible');
      hideTimer = null;
    }, message.ttlMs);
  }

  // Quick Ask shortcut: with text selected, pressing the configured shortcut asks
  // about the selection, like the context menu's Ask. Stored as modifiers plus a
  // physical key code (e.g. "Alt+KeyA") so it is layout-independent and still
  // matches on macOS, where Option+A types "å". A shortcut without Ctrl, Alt or
  // Meta would collide with typing, so it must be double-tapped instead.
  interface QuickAskShortcut {
    ctrl: boolean;
    alt: boolean;
    shift: boolean;
    meta: boolean;
    code: string;
  }

  const DEFAULT_QUICK_ASK_SHORTCUT = 'Alt+KeyA';
  const DOUBLE_TAP_MS = 400;
  let quickAskEnabled = true;
  let quickAskShortcut = parseShortcut(DEFAULT_QUICK_ASK_SHORTCUT) as QuickAskShortcut;
  let lastQuickAskTap = 0;

  function parseShortcut(value: unknown): QuickAskShortcut | null {
    if (typeof value !== 'string' || !value) return null;
    const parts = value.split('+');
    const code = parts.pop();
    if (!code) return null;
    return {
      ctrl: parts.includes('Ctrl'),
      alt: parts.includes('Alt'),
      shift: parts.includes('Shift'),
      meta: parts.includes('Meta'),
      code
    };
  }

  function applyQuickAskSettings(enabled: unknown, shortcut: unknown) {
    if (enabled !== undefined) quickAskEnabled = enabled !== false;
    if (shortcut !== undefined) {
      quickAskShortcut = parseShortcut(shortcut) ?? parseShortcut(DEFAULT_QUICK_ASK_SHORTCUT) as QuickAskShortcut;
    }
  }

  chrome.storage.sync.get(['quickAskEnabled', 'quickAskShortcut']).then((stored) => {
    applyQuickAskSettings(stored.quickAskEnabled ?? true, stored.quickAskShortcut ?? DEFAULT_QUICK_ASK_SHORTCUT);
  }).catch(() => {});

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'sync') return;
    if (changes.quickAskEnabled) applyQuickAskSettings(changes.quickAskEnabled.newValue ?? true, undefined);
    if (changes.quickAskShortcut) {
      applyQuickAskSettings(undefined, changes.quickAskShortcut.newValue ?? DEFAULT_QUICK_ASK_SHORTCUT);
    }
  });

  function isEditableTarget(target: EventTarget | null): boolean {
    const element = target as HTMLElement | null;
    if (!element || !element.tagName) return false;
    const tag = element.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || element.isContentEditable;
  }

  // document.activeElement stops at a shadow host; walk into open shadow roots to
  // reach the field that actually has focus.
  function getDeepActiveElement(): Element | null {
    let active: Element | null = document.activeElement;
    while (active?.shadowRoot?.activeElement) {
      active = active.shadowRoot.activeElement;
    }
    return active;
  }

  // Text selected inside a focused input/textarea is read from the field's own
  // range. Inputs without one (email, number) fall back to the page selection,
  // which Chrome fills from the focused field. Password fields are never read:
  // the page selection would only report masked characters for them anyway.
  function getSelectedText(): string {
    const active = getDeepActiveElement() as HTMLInputElement | HTMLTextAreaElement | null;
    const tag = active?.tagName?.toLowerCase();
    if (active && (tag === 'textarea' || tag === 'input')) {
      if (tag === 'input' && (active as HTMLInputElement).type === 'password') return '';
      try {
        const { selectionStart, selectionEnd, value } = active;
        if (selectionStart !== null && selectionEnd !== null) {
          return selectionEnd > selectionStart ? value.slice(selectionStart, selectionEnd).trim() : '';
        }
      } catch (e) {
        // No selection range for this input type; use the page selection below.
      }
    }
    return window.getSelection()?.toString().trim() || '';
  }

  window.addEventListener('keydown', (event) => {
    // An orphaned copy must not swallow the key, or the live copy never sees it.
    if (!quickAskEnabled || event.repeat || !quickTipExtensionAlive()) return;

    const shortcut = quickAskShortcut;
    if (
      event.code !== shortcut.code ||
      event.ctrlKey !== shortcut.ctrl ||
      event.altKey !== shortcut.alt ||
      event.shiftKey !== shortcut.shift ||
      event.metaKey !== shortcut.meta
    ) {
      return;
    }

    const usesModifier = shortcut.ctrl || shortcut.alt || shortcut.meta;
    if (!usesModifier && (isEditableTarget(event.composedPath()[0] ?? null) || isEditableTarget(getDeepActiveElement()))) {
      return;
    }

    const selection = getSelectedText();
    if (!selection) {
      lastQuickAskTap = 0;
      return;
    }

    // The shortcut is ours while text is selected: keep it away from page
    // shortcuts (e.g. Gmail's "a" = reply all), including a double-tap's first press.
    event.preventDefault();
    event.stopImmediatePropagation();

    if (!usesModifier) {
      const now = Date.now();
      if (now - lastQuickAskTap > DOUBLE_TAP_MS) {
        lastQuickAskTap = now;
        return;
      }
      lastQuickAskTap = 0;
    }

    try {
      chrome.runtime.sendMessage({ type: 'ask-selection', selection }).catch(() => {});
    } catch (e) {
      // Extension was reloaded; this orphaned script can no longer reach it.
    }
  }, true);

  if (isTopFrame) chrome.runtime.onMessage.addListener(
    (message: OverlayMessage, _sender, sendResponse) => {
      if (message && message.type === 'show-overlay') {
        (async () => {
          try {
            await showOverlay(message);
            if (sendResponse) {
              sendResponse({ success: true });
            }
          } catch (error) {
            console.error('Error handling overlay message:', error);
            if (sendResponse) {
              sendResponse({ success: false, error: String(error) });
            }
          }
        })();
        return true;
      }
      return false;
    }
  );
}
