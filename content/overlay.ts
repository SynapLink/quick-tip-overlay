interface OverlayMessage {
  type: 'show-overlay';
  text: string;
  bottomOffset: number;
  ttlMs: number;
  textColor?: string;
}

if (window.top === window) {
  let overlayContainer: HTMLElement | null = null;
  let hideTimer: number | null = null;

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

  async function showOverlay(text: string, bottomOffset: number, ttlMs: number, textColor?: string) {
    const container = createOverlay();
    const shadowRoot = container.getRootNode() as ShadowRoot;
    const textSpan = shadowRoot.querySelector('.overlay-text') as HTMLElement;

    if (!textSpan) {
      return;
    }

    textSpan.textContent = text;
    
    try {
      await navigator.clipboard.writeText(text);
    } catch (clipboardError) {
      console.warn('Failed to copy to clipboard:', clipboardError);
    }
    
    if (bottomOffset !== undefined && bottomOffset !== null) {
      container.style.bottom = `${bottomOffset}px`;
    }

    if (textColor && /^#[0-9A-Fa-f]{6}$/.test(textColor)) {
      container.style.color = textColor;
      if (textColor !== '#ffffff') {
        container.style.filter = 'none';
        container.style.mixBlendMode = 'normal';
      } else {
        container.style.filter = 'invert(1)';
        container.style.mixBlendMode = 'difference';
      }
    } else {
      container.style.color = '#ffffff';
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
    }, ttlMs);
  }

  chrome.runtime.onMessage.addListener(
    (message: OverlayMessage, _sender, sendResponse) => {
      if (message && message.type === 'show-overlay') {
        (async () => {
          try {
            await showOverlay(message.text, message.bottomOffset, message.ttlMs, message.textColor);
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
