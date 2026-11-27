// Web helpers — pure, unit-tested. Turns what someone types into a safe http(s) URL or a web search.

export const ENGINES = {
  google: { name: 'Google', url: 'https://www.google.com/search?q=' },
  duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=' },
  bing: { name: 'Bing', url: 'https://www.bing.com/search?q=' },
};

const DOMAIN = /^(localhost|(\d{1,3}\.){3}\d{1,3}|([a-z0-9-]+\.)+[a-z]{2,24})(:\d{1,5})?([/?#][^\s]*)?$/i;

/** True when the text is clearly an address, not a search. */
export function looksLikeUrl(text) {
  const t = String(text ?? '').trim();
  if (!t || /\s/.test(t)) return false;
  if (/^https?:\/\//i.test(t)) return true;
  return DOMAIN.test(t);
}

/**
 * Resolve input to {url, kind: 'url'|'search'} or null. Never returns javascript:, data:, file: etc.
 * @param {string} text @param {keyof ENGINES} engine
 */
export function resolve(text, engine = 'google') {
  const t = String(text ?? '').trim();
  if (!t) return null;
  if (/^[a-z][a-z0-9+.-]*:/i.test(t) && !/^https?:\/\//i.test(t) && !DOMAIN.test(t)) {
    return { url: (ENGINES[engine] ?? ENGINES.google).url + encodeURIComponent(t), kind: 'search' };
  }
  if (looksLikeUrl(t)) {
    try {
      const u = new URL(/^https?:\/\//i.test(t) ? t : 'https://' + t);
      if (u.protocol === 'http:' || u.protocol === 'https:') return { url: u.href, kind: 'url' };
    } catch { /* fall through to search */ }
  }
  return { url: (ENGINES[engine] ?? ENGINES.google).url + encodeURIComponent(t), kind: 'search' };
}

/** A short display name for a URL: "github.com". */
export function hostOf(url) { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return url; } }

// Software catalogue: real Flathub app IDs. Descriptions are ours. Installing needs the native build.
export const CATALOGUE = [
  ['Browsers', 'org.mozilla.firefox', 'Firefox', 'Fast, private browser from Mozilla. Included in YUKI OS.'],
  ['Browsers', 'com.google.Chrome', 'Google Chrome', 'Google’s browser. Flathub package is community-maintained.'],
  ['Browsers', 'com.brave.Browser', 'Brave', 'Privacy-focused browser that blocks ads and trackers.'],
  ['Browsers', 'org.chromium.Chromium', 'Chromium', 'The open-source base of Chrome.'],
  ['Browsers', 'com.microsoft.Edge', 'Microsoft Edge', 'Microsoft’s browser.'],
  ['Chat', 'org.telegram.desktop', 'Telegram', 'Messaging with sync across devices.'],
  ['Chat', 'com.discordapp.Discord', 'Discord', 'Voice, video and text for communities.'],
  ['Chat', 'org.signal.Signal', 'Signal', 'End-to-end encrypted messaging.'],
  ['Chat', 'us.zoom.Zoom', 'Zoom', 'Video meetings.'],
  ['Chat', 'org.mozilla.Thunderbird', 'Thunderbird', 'Email, calendar and contacts.'],
  ['Work', 'org.libreoffice.LibreOffice', 'LibreOffice', 'Documents, spreadsheets and presentations.'],
  ['Work', 'org.onlyoffice.desktopeditors', 'ONLYOFFICE', 'Office suite compatible with Microsoft formats.'],
  ['Work', 'md.obsidian.Obsidian', 'Obsidian', 'Notes in plain Markdown files.'],
  ['Work', 'com.visualstudio.code', 'Visual Studio Code', 'Code editor from Microsoft.'],
  ['Media', 'org.videolan.VLC', 'VLC', 'Plays almost any video or audio file.'],
  ['Media', 'com.spotify.Client', 'Spotify', 'Music and podcasts.'],
  ['Media', 'com.obsproject.Studio', 'OBS Studio', 'Screen recording and live streaming.'],
  ['Media', 'org.kde.kdenlive', 'Kdenlive', 'Video editor.'],
  ['Media', 'org.audacityteam.Audacity', 'Audacity', 'Audio recording and editing.'],
  ['Create', 'org.gimp.GIMP', 'GIMP', 'Photo editing.'],
  ['Create', 'org.inkscape.Inkscape', 'Inkscape', 'Vector illustration.'],
  ['Create', 'org.kde.krita', 'Krita', 'Digital painting — great for ink and manga work.'],
  ['Create', 'org.blender.Blender', 'Blender', '3D modelling, animation and rendering.'],
  ['Play', 'com.valvesoftware.Steam', 'Steam', 'Games store and launcher.'],
  ['Play', 'org.libretro.RetroArch', 'RetroArch', 'Front-end for emulators.'],
].map(([cat, id, name, desc]) => ({ cat, id, name, desc, cmd: `flatpak install flathub ${id}`, page: `https://flathub.org/apps/${id}` }));
