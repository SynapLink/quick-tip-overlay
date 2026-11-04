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

if (window.top === window && !(window as any).__quickTipOverlayLoaded) {
  (window as any).__quickTipOverlayLoaded = true;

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

  // Double-tap shortcut: with text selected, pressing the key twice quickly asks
  // about the selection, like the context menu's Ask. Opt-in via the popup.
  const QUICK_ASK_KEY = 'a';
  const DOUBLE_TAP_MS = 400;
  let quickAskEnabled = false;
  let lastQuickAskTap = 0;

  chrome.storage.sync.get('doubleTapAsk').then((stored) => {
    quickAskEnabled = Boolean(stored.doubleTapAsk);
  }).catch(() => {});

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes.doubleTapAsk) {
      quickAskEnabled = Boolean(changes.doubleTapAsk.newValue);
    }
  });

  function isEditableTarget(target: EventTarget | null): boolean {
    const element = target as HTMLElement | null;
    if (!element || !element.tagName) return false;
    const tag = element.tagName.toLowerCase();
    return tag === 'input' || tag === 'textarea' || tag === 'select' || element.isContentEditable;
  }

  window.addEventListener('keydown', (event) => {
    if (!quickAskEnabled || event.repeat || event.key.toLowerCase() !== QUICK_ASK_KEY) return;
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    if (isEditableTarget(event.target) || isEditableTarget(document.activeElement)) return;

    const selection = window.getSelection()?.toString().trim() || '';
    if (!selection) {
      lastQuickAskTap = 0;
      return;
    }

    // While text is selected, keep the key away from page shortcuts (e.g. Gmail's
    // "a" = reply all) so the first tap of a double-tap does not trigger them.
    event.preventDefault();
    event.stopImmediatePropagation();

    const now = Date.now();
    if (now - lastQuickAskTap > DOUBLE_TAP_MS) {
      lastQuickAskTap = now;
      return;
    }

    lastQuickAskTap = 0;
    try {
      chrome.runtime.sendMessage({ type: 'ask-selection', selection }).catch(() => {});
    } catch (e) {
      // Extension was reloaded; this orphaned script can no longer reach it.
    }
  }, true);

  chrome.runtime.onMessage.addListener(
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
