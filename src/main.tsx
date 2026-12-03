import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const rootElement = document.getElementById('root');

function renderBootRecovery(message: string) {
  if (!rootElement) return;
  const wrapper = document.createElement('div');
  wrapper.className = 'mx-auto my-12 max-w-md rounded-xl border border-slate-200 bg-white p-6 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900';

  const heading = document.createElement('h1');
  heading.className = 'text-base font-semibold text-slate-900 dark:text-slate-100';
  heading.textContent = 'Unable to load BuildHire';

  const copy = document.createElement('p');
  copy.className = 'mt-2 text-xs text-slate-600 dark:text-slate-400';
  copy.textContent = message || 'Please refresh to reload the application.';

  const retryBtn = document.createElement('button');
  retryBtn.type = 'button';
  retryBtn.className = 'mt-4 inline-flex items-center rounded-lg bg-orange-600 px-4 py-2 text-xs font-medium text-white hover:bg-orange-700';
  retryBtn.textContent = 'Reload Application';
  retryBtn.addEventListener('click', () => window.location.reload());

  wrapper.append(heading, copy, retryBtn);
  rootElement.replaceChildren(wrapper);
}

function hasRenderedAppShell(): boolean {
  return Boolean(rootElement && rootElement.querySelector('header, main'));
}

if (typeof window !== 'undefined' && rootElement) {
  window.addEventListener('error', (event) => {
    if (!hasRenderedAppShell()) {
      const msg =
        event.error instanceof Error
          ? event.error.message
          : event.message || 'Unexpected script error while starting BuildHire.';
      renderBootRecovery(msg);
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (!hasRenderedAppShell()) {
      const msg =
        event.reason instanceof Error
          ? event.reason.message
          : typeof event.reason === 'string'
            ? event.reason
            : 'Unexpected startup error while loading BuildHire.';
      renderBootRecovery(msg);
    }
  });
}

if (rootElement) {
  try {
    createRoot(rootElement).render(<App />);
  } catch (err) {
    renderBootRecovery(err instanceof Error ? err.message : 'Unexpected startup error.');
  }
}
