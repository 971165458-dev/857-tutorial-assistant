(async () => {
  if (document.documentElement.dataset.inAppBrowser) return;

  const root = new URL("../../", document.currentScript.src);
  const home = document.body.dataset.page === "home";
  const navigation = home ? document.querySelector(".home-resources") : document.createElement("nav");
  if (!home) {
    navigation.className = "guide-links guide-resources";
    navigation.setAttribute("aria-label", "站点导航");
  }

  let settings = {};
  if (root.protocol !== "file:") {
    try {
      const response = await fetch(new URL("assets/navigation.json", root), {
        cache: "no-cache", signal: AbortSignal.timeout(5000)
      });
      if (response.ok) settings = await response.json();
    } catch {
      // Keep the built-in destinations when offline.
    }
  }
  function destination(key, fallback) {
    const value = settings?.[key];
    if (typeof value === "string" && URL.canParse(value, root)) {
      const url = new URL(value, root);
      if (["https:", "http:"].includes(url.protocol)) return url.href;
    }
    return new URL(fallback, root).href;
  }
  for (const link of document.querySelectorAll(".guide-contacts [data-nav-key]")) {
    link.href = destination(link.dataset.navKey, link.dataset.fallback);
  }
  for (const [title, route] of [
    ["网站导航", "navigation"],
    ["更多服务", "services"],
    ["联系我", "contact"],
  ]) {
    const link = document.createElement("a");
    link.textContent = title;
    link.href = destination(route, route + "/index.html");
    const target = new URL(link.href);
    if (target.origin === location.origin && target.pathname === location.pathname) link.setAttribute("aria-current", "page");
    navigation.append(link);
  }
  if (!home) document.body.append(navigation);
})();
