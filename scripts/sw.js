const version = "nt-VERSION",
  assets = ASSET_LIST;
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("message", (e) =>
  e.waitUntil(
    (async () => {
      const port = e.ports[0];
      try {
        if (e.data === "remove") {
          for (const k of await caches.keys())
            if (k.startsWith("nt-")) await caches.delete(k);
        }
        const c = await caches.open(version);
        if (["eng", "hin"].includes(e.data)) {
          for (const [url, a] of Object.entries(assets)) {
            if ((a.group === "hin" && e.data !== "hin") || (await c.match(url)))
              continue;
            const r = await fetch(url, { cache: "reload" });
            const hash = Array.from(
              new Uint8Array(
                await crypto.subtle.digest(
                  "SHA-256",
                  await r.clone().arrayBuffer(),
                ),
              ),
              (x) => x.toString(16).padStart(2, "0"),
            ).join("");
            if (!r.ok || hash !== a.sha)
              throw Error("Asset mismatch. Reload while online.");
            await c.put(url, r);
          }
        }
        const keys = (await c.keys()).map((k) => new URL(k.url).pathname);
        port.postMessage(
          ["app", "eng", "hin"].map((g) => {
            const subset = Object.keys(assets).filter(
              (k) => assets[k].group === g,
            );
            return {
              group: g,
              ready: subset.every((k) => keys.includes(k)),
              bytes: subset.reduce((n, k) => n + assets[k].bytes, 0),
            };
          }),
        );
      } catch (err) {
        port.postMessage(String(err));
      }
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.search)
    return;
  const url =
    e.request.mode === "navigate" &&
    /^\/(demo|settings|study|review\/[^/]+|cases\/[^/]+|exports|evidence)?$/.test(
      u.pathname,
    )
      ? "/index.html"
      : u.pathname;
  if (!Object.hasOwn(assets, url)) return;
  e.respondWith(
    (async () => {
      const c = await caches.open(version);
      const cached = await c.match(url);
      if (url === "/index.html" || url === "/evidence.json")
        return fetch(e.request).catch(() => cached || Response.error());
      return cached || fetch(e.request);
    })(),
  );
});
