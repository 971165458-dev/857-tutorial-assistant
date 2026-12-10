(() => {
  if (document.documentElement.dataset.inAppBrowser) return;
  const options = document.querySelector("[data-account-options]");
  if (!options) return;

  for (const account of assistantAccounts) {
    const card = document.createElement("a");
    card.className = "account-option";
    card.href = account.href;

    const badge = document.createElement("span");
    badge.className = "account-icon";
    badge.classList.add(account.id);
    badge.setAttribute("aria-hidden", "true");
    if (account.icon) {
      const icon = document.createElement("img");
      icon.src = account.icon;
      icon.alt = "";
      badge.append(icon);
    } else {
      badge.textContent = account.name.slice(0, 1);
    }

    const name = document.createElement("span");
    name.className = "account-name";
    name.textContent = account.name;
    const subtitle = document.createElement("small");
    subtitle.textContent = account.subtitle ?? "";
    name.append(subtitle);

    card.append(badge, name);
    options.append(card);
  }
})();
