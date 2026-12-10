const inAppBrowser = /MicroMessenger|(?:^|[\s(])QQ(?:\/|\s|$)/i.test(navigator.userAgent);
if (inAppBrowser) document.documentElement.dataset.inAppBrowser = "true";
