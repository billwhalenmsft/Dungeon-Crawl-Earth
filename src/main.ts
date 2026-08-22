import './style.css';
import { App } from './client/app';

/**
 * Entry point. The App owns everything DOM-side; the core sim under
 * `src/core` never touches the document, which is what lets the same
 * simulation run headless in tests and, later, on a server.
 */
function boot(): void {
  try {
    const app = new App();
    // Debug handle: lets you poke at a live run from the console, and lets the
    // browser smoke test drive the UI without simulating keystrokes.
    // `app.refresh()` re-renders the views after any direct sim call.
    (window as unknown as Record<string, unknown>).dce = app;
  } catch (error) {
    document.body.innerHTML = `
      <div style="padding:40px;font-family:monospace;color:#e08a7a;max-width:640px;margin:0 auto">
        <h1>The dungeon failed to load.</h1>
        <pre style="white-space:pre-wrap">${(error as Error).message}</pre>
      </div>`;
    throw error;
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
