const ABOUT_LINKS = {
  github: 'https://github.com/owenaja12',
  instagram: 'https://www.instagram.com/crownouss/',
  website: 'https://owenaja.web.id'
};
const SUPPORT_EMAIL = 'crownsibarani69@gmail.com';
const APP_METADATA = window.POSO_METADATA || {};
const ABOUT_ICONS = {
  github: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.56.1.76-.24.76-.54v-2.1c-3.1.68-3.76-1.32-3.76-1.32-.5-1.3-1.24-1.65-1.24-1.65-1.01-.7.08-.69.08-.69 1.12.08 1.71 1.15 1.71 1.15 1 1.7 2.62 1.21 3.26.93.1-.73.39-1.21.71-1.49-2.48-.28-5.09-1.24-5.09-5.52 0-1.22.44-2.21 1.15-2.99-.12-.28-.5-1.42.11-2.95 0 0 .94-.3 3.05 1.14a10.6 10.6 0 0 1 5.55 0c2.11-1.44 3.04-1.14 3.04-1.14.61 1.53.23 2.67.11 2.95.72.78 1.15 1.77 1.15 2.99 0 4.29-2.61 5.24-5.1 5.51.4.35.76 1.03.76 2.08v3.1c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z"/></svg>',
  instagram: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/></svg>',
  website: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/></svg>',
  mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
  sun: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>'
};
let supportQrisAvailable = false;

function initAboutPreferences() {
  let mode = 'system';
  try {
    const saved = localStorage.getItem('poso-theme');
    if (['system', 'light', 'dark'].includes(saved)) mode = saved;
  } catch (error) {
    console.warn('Theme preference is unavailable.', error);
  }
  applyAboutTheme(mode);
}

function applyAboutTheme(mode) {
  if (!['system', 'light', 'dark'].includes(mode)) return;
  if (mode === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = mode;
  try {
    if (mode === 'system') localStorage.removeItem('poso-theme');
    else localStorage.setItem('poso-theme', mode);
  } catch (error) {
    console.warn('Could not save theme preference.', error);
  }
}

function changeAboutTheme(mode) {
  applyAboutTheme(mode);
}

function validatedAboutUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) return null;
    if (!Object.values(ABOUT_LINKS).some(link => new URL(link).href === url.href)) return null;
    return url.href;
  } catch {
    return null;
  }
}

function aboutSocialLink(key, label) {
  const href = validatedAboutUrl(ABOUT_LINKS[key]);
  if (!href) return '';
  const nativeLink = window.Capacitor?.getPlatform?.() && window.Capacitor.getPlatform() !== 'web';
  const target = nativeLink ? '' : 'target="_blank"';
  return `<a class="about-social" href="${esc(href)}" ${target} rel="noopener noreferrer" aria-label="Buka ${label} Owen di ${nativeLink ? 'browser eksternal' : 'tab baru'}">${ABOUT_ICONS[key]}<span>${label}</span><span class="about-external" aria-hidden="true">↗</span></a>`;
}

function aboutLibraryList() {
  const libraries = [...(APP_METADATA.packages || []), ...(APP_METADATA.bundledLibraries || [])];
  if (!libraries.length) return '<p class="mut">Informasi library tidak tersedia.</p>';
  return `<ul class="about-credits">${libraries.map(library => `<li><span>${esc(library.name)} <span class="mut">${esc(library.version)}</span></span><span class="mut">${esc(library.license)}</span></li>`).join('')}</ul>`;
}

function aboutLicense() {
  return APP_METADATA.applicationLicense
    ? `License file: <b>${esc(APP_METADATA.applicationLicense)}</b>`
    : 'Lisensi aplikasi belum dinyatakan di repositori.';
}

function drawAbout() {
  const version = APP_METADATA.version ? `v${esc(APP_METADATA.version)}` : 'Versi tidak tersedia';
  const qrisImage = typeof APP_METADATA.supportQrisImage === 'string'
    && /^assets\/support-qris\.(png|jpe?g|webp)$/.test(APP_METADATA.supportQrisImage)
    ? APP_METADATA.supportQrisImage
    : null;
  supportQrisAvailable = false;
  const mailto = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('POSO support: bug report or feature suggestion')}&body=${encodeURIComponent('Hello Owen,\n\nI would like to report a bug or suggest a feature:\n\n')}`;
  const qrisSection = qrisImage
    ? `<section id="about-qris-section" class="about-card" aria-labelledby="about-qris-heading">
      <div class="about-heading-with-icon"><span class="about-donate-icon" aria-hidden="true">♡</span><h2 id="about-qris-heading">Dukung developer</h2></div>
      <p class="mut">Dukungan sepenuhnya sukarela dan tidak membuka atau membatasi fitur aplikasi.</p>
      <div id="support-qris-placeholder" class="about-qris-placeholder"><span class="about-qris-mark" aria-hidden="true">QR</span><span>Memuat QRIS…</span></div>
      <button id="support-qris-preview-button" class="about-qris-preview" type="button" aria-label="Perbesar gambar QRIS dukungan" onclick="showSupportQrisPreview()" hidden><img id="support-qris-image" src="${esc(qrisImage)}" alt="QRIS dukungan sukarela untuk developer" onload="aboutQrisImageLoaded(this)" onerror="aboutQrisImageFailed(this)"><span>Ketuk untuk memperbesar</span></button>
      <p class="about-note">Pembayaran, jika dilakukan, tidak diverifikasi oleh aplikasi.</p>
    </section>`
    : '';

  $('v').innerHTML = `<header class="about-hero">
      <div class="about-logo" aria-hidden="true"><svg viewBox="0 0 64 64"><rect x="3" y="3" width="58" height="58" rx="18"/><path d="M22 46V18h13a10 10 0 0 1 0 20h-5"/><path d="M38 46V29h5a8 8 0 0 1 0 16h-5"/></svg></div>
      <div class="about-kicker">TENTANG APLIKASI</div>
      <h1>POSO</h1>
      <p class="about-lead">Offline Point of Sale</p>
      <div class="about-badges"><span>${version}</span><span>Offline-first</span></div>
      <p class="about-attribution">Dibuat dengan sepenuh hati oleh <b>Owen</b></p>
    </header>

    <section class="about-card" aria-labelledby="about-developer-heading">
      <div class="about-section-heading"><span class="about-avatar" aria-hidden="true">O</span><div><h2 id="about-developer-heading">Tentang developer</h2><p class="mut">Independent Developer</p></div></div>
      <p class="about-bio">Independent developer interested in software engineering, cybersecurity, and lightweight applications.</p>
      <div class="about-social-list">
        ${aboutSocialLink('github', 'GitHub')}
        ${aboutSocialLink('instagram', 'Instagram')}
        ${aboutSocialLink('website', 'Website')}
      </div>
    </section>

    <section class="about-card" aria-labelledby="about-support-heading">
      <div class="about-heading-with-icon">${ABOUT_ICONS.mail}<h2 id="about-support-heading">Kontak & dukungan</h2></div>
      <p class="mut">Laporkan bug atau bagikan saran fitur. Pesan hanya akan dikirim jika kamu menekan tombol email.</p>
      <a class="about-email" href="${mailto}" aria-label="Kirim laporan bug atau saran fitur melalui email">${esc(SUPPORT_EMAIL)}</a>
      <a class="btn about-contact-button" href="${mailto}">Kirim email dukungan</a>
    </section>

    ${qrisSection}

    <section class="about-card" aria-labelledby="about-preferences-heading">
      <div class="about-heading-with-icon">${ABOUT_ICONS.sun}<h2 id="about-preferences-heading">Tampilan</h2></div>
      <label class="about-theme-row" for="about-theme"><span><b>Tema aplikasi</b><small class="mut">Pilih tampilan terang, gelap, atau ikuti perangkat.</small></span>
        <select id="about-theme" aria-label="Pilih tema aplikasi" onchange="changeAboutTheme(this.value)">
          <option value="system" ${!document.documentElement.dataset.theme ? 'selected' : ''}>Sistem</option>
          <option value="light" ${document.documentElement.dataset.theme === 'light' ? 'selected' : ''}>Terang</option>
          <option value="dark" ${document.documentElement.dataset.theme === 'dark' ? 'selected' : ''}>Gelap</option>
        </select>
      </label>
    </section>

    <details class="about-card about-legal">
      <summary>Legal & kredit</summary>
      <div class="about-legal-content">
        <h3>Privasi</h3><p class="mut">Aplikasi ini berjalan offline-first. Tidak ada tautan kebijakan privasi yang dinyatakan di repositori.</p>
        <h3>Lisensi aplikasi</h3><p class="mut">${aboutLicense()}</p>
        <h3>Library pihak ketiga</h3>${aboutLibraryList()}
      </div>
    </details>
    <p class="about-footer">POSO · Offline Point of Sale</p>`;

  const image = $('support-qris-image');
  if (qrisImage && image?.complete) {
    if (image.naturalWidth > 0) aboutQrisImageLoaded(image);
    else aboutQrisImageFailed(image);
  }
}

function aboutQrisImageLoaded(image) {
  if (!image.isConnected || !image.naturalWidth || !image.naturalHeight) return;
  supportQrisAvailable = true;
  const placeholder = $('support-qris-placeholder');
  const preview = $('support-qris-preview-button');
  if (placeholder) placeholder.hidden = true;
  if (preview) preview.hidden = false;
}

function aboutQrisImageFailed(image) {
  supportQrisAvailable = false;
  if (image) image.hidden = true;
  $('about-qris-section')?.remove();
}

function showSupportQrisPreview() {
  if (!supportQrisAvailable) return;
  sheet = 'support-qris';
  drawSheet();
}

function closeSupportQrisPreview() {
  closeS();
  $('support-qris-preview-button')?.focus();
}

function supportQrisSheetHtml() {
  const path = APP_METADATA.supportQrisImage;
  if (!supportQrisAvailable || typeof path !== 'string' || !/^assets\/support-qris\.(png|jpe?g|webp)$/.test(path)) {
    return '<div class="back" onclick="closeS()"></div><section class="pan" role="dialog" aria-modal="true" aria-labelledby="support-qris-dialog-title"><h2 id="support-qris-dialog-title">QRIS</h2><p class="mut">QRIS belum tersedia.</p><button class="btn" onclick="closeS()">Tutup</button></section>';
  }
  return `<div class="back" onclick="closeSupportQrisPreview()"></div><section id="support-qris-dialog" class="pan about-qris-dialog" role="dialog" aria-modal="true" aria-labelledby="support-qris-dialog-title" tabindex="-1">
    <div class="about-dialog-heading"><h2 id="support-qris-dialog-title">Dukung developer</h2><button class="about-close" type="button" aria-label="Tutup pratinjau QRIS" onclick="closeSupportQrisPreview()">×</button></div>
    <p class="mut">Dukungan sepenuhnya sukarela. Aplikasi tidak memverifikasi pembayaran.</p>
    <img class="about-qris-large" src="${esc(path)}" alt="QRIS dukungan sukarela untuk developer">
    <div class="about-qris-actions"><button type="button" onclick="saveSupportQris()">Simpan gambar</button><button type="button" onclick="shareSupportQris()" ${typeof navigator.share === 'function' ? '' : 'hidden'}>Bagikan</button></div>
    <p id="support-qris-feedback" class="mut" aria-live="polite"></p>
  </section>`;
}

function saveSupportQris() {
  const path = APP_METADATA.supportQrisImage;
  if (!supportQrisAvailable || typeof path !== 'string') return;
  const link = document.createElement('a');
  link.href = path;
  link.download = path.split('/').pop();
  document.body.appendChild(link);
  link.click();
  link.remove();
}

async function shareSupportQris() {
  if (!supportQrisAvailable || typeof navigator.share !== 'function') return;
  try {
    const path = APP_METADATA.supportQrisImage;
    const response = await fetch(path);
    if (!response.ok) throw new Error(`QRIS image could not be loaded (${response.status}).`);
    const extension = path.split('.').pop();
    const mime = extension === 'webp' ? 'image/webp' : extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg' : 'image/png';
    const file = new File([await response.blob()], path.split('/').pop(), { type: mime });
    if (!navigator.canShare?.({ files: [file] })) {
      $('support-qris-feedback').textContent = 'Berbagi gambar tidak didukung perangkat ini. Gunakan Simpan gambar.';
      return;
    }
    await navigator.share({ files: [file], title: 'Dukungan QRIS POSO' });
  } catch (error) {
    if (error.name !== 'AbortError') {
      console.error('Could not share support QRIS image.', error);
      const feedback = $('support-qris-feedback');
      if (feedback) feedback.textContent = 'Gambar tidak dapat dibagikan. Coba simpan gambar.';
    }
  }
}

document.addEventListener('keydown', event => {
  if (typeof sheet === 'undefined' || sheet !== 'support-qris') return;
  if (event.key === 'Escape') {
    event.preventDefault();
    closeSupportQrisPreview();
    return;
  }
  if (event.key !== 'Tab') return;
  const dialog = $('support-qris-dialog');
  const focusable = [...dialog.querySelectorAll('button:not([hidden]),a[href],input,select,[tabindex="0"]')];
  if (!focusable.length) return;
  if (event.shiftKey && document.activeElement === focusable[0]) {
    event.preventDefault();
    focusable.at(-1).focus();
  } else if (!event.shiftKey && document.activeElement === focusable.at(-1)) {
    event.preventDefault();
    focusable[0].focus();
  }
});

initAboutPreferences();
