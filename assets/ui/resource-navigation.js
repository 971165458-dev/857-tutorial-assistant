(() => {
  if (document.documentElement.dataset.inAppBrowser) return;

  const root = new URL("../../", document.currentScript.src);
  const home = document.body.dataset.page === "home";
  const navigation = home ? document.querySelector(".home-resources") : document.createElement("nav");
  if (!home) {
    navigation.className = "guide-links guide-resources";
    navigation.setAttribute("aria-label", "站点导航");
  }
  for (const [title, route] of [
    ["网站导航", "navigation"],
    ["更多服务", "services"],
    ["联系我", "contact"],
  ]) {
    const link = document.createElement("a");
    link.textContent = title;
    link.href = new URL(route + "/index.html", root).href;
    if (new URL(link.href).pathname === window.location.pathname) link.setAttribute("aria-current", "page");
    navigation.append(link);
  }
  if (!home) document.body.append(navigation);
})();
