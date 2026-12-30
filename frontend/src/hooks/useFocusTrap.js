import { useEffect, useRef } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

const FALLBACK_SELECTOR =
  'header input, header button:not([disabled]), main button:not([disabled]), main input:not([disabled])';

const getFocusable = (container) =>
  Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR)).filter(
    (element) =>
      !element.hasAttribute('hidden') &&
      element.getAttribute('aria-hidden') !== 'true' &&
      element.style.display !== 'none'
  );

const useFocusTrap = (active = true) => {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!active) return undefined;
    const container = containerRef.current;
    if (!container) return undefined;

    const opener = document.activeElement;
    const root = document.getElementById('root');
    if (root) root.setAttribute('inert', '');
    const initialTarget =
      container.querySelector('[data-autofocus]') ||
      getFocusable(container)[0] ||
      container;
    initialTarget.focus({ preventScroll: true });

    const handleKeyDown = (event) => {
      if (event.key !== 'Tab') return;
      const focusable = getFocusable(container);
      if (!focusable.length) {
        event.preventDefault();
        container.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const current = document.activeElement;
      if (event.shiftKey) {
        if (current === first || !container.contains(current)) {
          event.preventDefault();
          last.focus();
        }
      } else if (current === last || !container.contains(current)) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (root) root.removeAttribute('inert');
      if (opener && opener.isConnected && typeof opener.focus === 'function') {
        opener.focus({ preventScroll: true });
        return;
      }
      const fallback = document.querySelector(FALLBACK_SELECTOR);
      if (fallback) fallback.focus({ preventScroll: true });
    };
  }, [active]);

  return containerRef;
};

export default useFocusTrap;
