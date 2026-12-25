"use strict";
(() => {
  // src/page/crunchyroll.ts
  var PLAY = /\/playback\/v\d+\/.+\/play$/;
  var files = /* @__PURE__ */ new Map();
  var manifest = "";
  var pathOf = (url) => {
    try {
      return new URL(String(url), location.href).pathname;
    } catch {
      return "";
    }
  };
  var tell = () => {
    if (files.has(manifest)) window.postMessage({ meanit: "subtitles", url: files.get(manifest) }, location.origin);
  };
  function requested(url) {
    const path = pathOf(url);
    if (!path.endsWith(".mpd") && !path.endsWith(".m3u8")) return;
    if (path.endsWith(".m3u8") && !files.has(path)) return;
    manifest = path;
    tell();
  }
  function started(play) {
    if (play.url) files.set(pathOf(play.url), null);
    for (const [language, video] of Object.entries(play.hardSubs ?? {})) {
      if (video?.url) files.set(pathOf(video.url), /^en\b/.test(language) && play.subtitles?.[language]?.url || null);
    }
    tell();
  }
  if (!window.__meanitPage) {
    window.__meanitPage = true;
    const { fetch } = window;
    window.fetch = function(...args) {
      const input = args[0];
      const url = input instanceof Request ? input.url : input;
      requested(url);
      const answer = fetch.apply(this, args);
      if (PLAY.test(pathOf(url))) answer.then((r) => r.ok ? r.clone().json().then(started) : void 0).catch(() => {
      });
      return answer;
    };
    const { open } = XMLHttpRequest.prototype;
    XMLHttpRequest.prototype.open = function(...args) {
      requested(args[1]);
      if (PLAY.test(pathOf(args[1]))) this.addEventListener("load", () => {
        try {
          started(this.responseType === "json" ? this.response : JSON.parse(this.responseText));
        } catch {
        }
      });
      return open.apply(this, args);
    };
    window.addEventListener("message", (e) => {
      if (e.source === window && e.data?.meanit === "ask") tell();
    });
  }
})();
