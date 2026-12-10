import { AsphaltEngine } from './game/engine';

async function getCleanStandaloneHtml(): Promise<string> {
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    try {
      const res = await fetch('/api/download-html', { cache: 'no-store' });
      if (res.ok) {
        const text = await res.text();
        if (text.startsWith('<!doctype html>')) return text;
      }
    } catch {
      // fall through to DOM serialization
    }
  }
  const clone = document.documentElement.cloneNode(true) as HTMLElement;
  const bar = clone.querySelector('#dlBar');
  if (bar) bar.remove();
  const ld = clone.querySelector('#ld');
  if (ld) ld.remove();
  return '<!doctype html>\n' + clone.outerHTML;
}

async function copyTextFallback(text: string): Promise<boolean> {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // fall through to textarea copy
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function triggerBlobDownload(html: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'Street_Blaze_HTML5.html';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 1500);
}

function boot(): void {
  const appEl = document.getElementById('app');
  const canvas = document.getElementById('c') as HTMLCanvasElement | null;
  const ld = document.getElementById('ld');
  const dlBar = document.getElementById('dlBar');
  const isOnlineHost = location.protocol === 'http:' || location.protocol === 'https:';
  if (!appEl || !canvas) return;

  const engine = new AsphaltEngine({
    canvas,
    appEl,
    onUiSync: (ui) => {
      if (dlBar) {
        dlBar.style.display = isOnlineHost && ui.mode !== 'race' ? 'flex' : 'none';
      }
    },
  });

  if (dlBar) {
    if (!isOnlineHost) {
      dlBar.style.display = 'none';
    } else {
      dlBar.innerHTML = '';
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'dl-html-btn';
      saveBtn.dataset.testid = 'download-html-btn';
      saveBtn.textContent = 'SAVE .HTML';
      saveBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      saveBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        saveBtn.textContent = 'SAVING...';
        try {
          const html = await getCleanStandaloneHtml();
          triggerBlobDownload(html);
          saveBtn.textContent = 'SAVED!';
        } catch {
          saveBtn.textContent = 'USE COPY ->';
        }
        setTimeout(() => {
          saveBtn.textContent = 'SAVE .HTML';
        }, 2000);
        saveBtn.blur();
        canvas.focus();
      });

      const zipBtn = document.createElement('button');
      zipBtn.type = 'button';
      zipBtn.className = 'dl-html-btn dl-zip-btn';
      zipBtn.dataset.testid = 'download-zip-btn';
      zipBtn.textContent = 'SAVE .ZIP';
      zipBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      zipBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        zipBtn.textContent = 'ZIPPING...';
        try {
          let res = await fetch('/api/download-zip', { cache: 'no-store' });
          if (!res.ok) res = await fetch('/Street_Blaze_GitHub.zip', { cache: 'no-store' });
          if (!res.ok) throw new Error('ZIP unavailable');
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = 'Street_Blaze_GitHub.zip';
          a.style.display = 'none';
          document.body.appendChild(a);
          a.click();
          setTimeout(() => {
            a.remove();
            URL.revokeObjectURL(url);
          }, 1500);
          zipBtn.textContent = 'SAVED!';
        } catch {
          zipBtn.textContent = 'RETRY ZIP';
        }
        setTimeout(() => {
          zipBtn.textContent = 'SAVE .ZIP';
        }, 2000);
        zipBtn.blur();
        canvas.focus();
      });

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'dl-html-btn dl-copy-btn';
      copyBtn.dataset.testid = 'copy-html-btn';
      copyBtn.textContent = 'COPY HTML';
      copyBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
      copyBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        copyBtn.textContent = 'COPYING...';
        const html = await getCleanStandaloneHtml();
        const ok = await copyTextFallback(html);
        copyBtn.textContent = ok ? 'COPIED!' : 'FAILED';
        setTimeout(() => {
          copyBtn.textContent = 'COPY HTML';
        }, 2000);
        copyBtn.blur();
        canvas.focus();
      });

      dlBar.appendChild(saveBtn);
      dlBar.appendChild(zipBtn);
      dlBar.appendChild(copyBtn);
    }
  }

  engine
    .mount()
    .then(() => {
      if (ld) ld.remove();
      if (dlBar && isOnlineHost) {
        dlBar.style.display = engine.S.mode === 'race' ? 'none' : 'flex';
      }
      canvas.focus();
    })
    .catch(() => {
      if (ld) ld.remove();
    });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}
