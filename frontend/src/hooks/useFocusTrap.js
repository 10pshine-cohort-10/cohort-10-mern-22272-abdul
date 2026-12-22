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

const FALLBACK_SELECTORS = [
  'header input:not([disabled]):not([type="hidden"])',
  'main input:not([disabled]):not([type="hidden"])',
  'header button:not([disabled])',
  'main button:not([disabled])',
];

const isRestorable = (element) => {
  if (!element || !element.isConnected || element.disabled) return false;
  if (typeof element.focus !== 'function') return false;
  if (element.closest('[inert]')) return false;
  if (element.getAttribute('aria-hidden') === 'true') return false;

  const style = window.getComputedStyle ? window.getComputedStyle(element) : null;
  if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;

  const rects = typeof element.getClientRects === 'function' ? element.getClientRects() : null;
  if (rects && rects.length > 0) {
    const rect = element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return false;
    if (
      rect.right <= 0 ||
      rect.bottom <= 0 ||
      rect.left >= window.innerWidth ||
      rect.top >= window.innerHeight
    ) {
      return false;
    }
  }
  return true;
};

const findVisibleFallback = () => {
  for (const selector of FALLBACK_SELECTORS) {
    const candidate = Array.from(document.querySelectorAll(selector)).find(isRestorable);
    if (candidate) return candidate;
  }
  return null;
};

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
      if (isRestorable(opener)) {
        opener.focus({ preventScroll: true });
        return;
      }
      const fallback = findVisibleFallback();
      if (fallback) fallback.focus({ preventScroll: true });
    };
  }, [active]);

  return containerRef;
};

export default useFocusTrap;
