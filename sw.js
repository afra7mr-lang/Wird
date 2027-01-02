/* وِرْد — Service Worker: تخزين مؤقت لفتح أسرع وإتاحة المخزّن دون إنترنت */
"use strict";

var CACHE = "wird-v5";
/* المسارات من جذر نطاق التطبيق حتى يعمل الملف من assets/ أو بجانب index.html */
var BASE = self.registration.scope.replace(/assets\/$/, "");
var INDEX = BASE + "index.html";
var PRECACHE = [
  INDEX,
  BASE + "manifest.webmanifest",
  BASE + "icon-192.png",
  BASE + "icon-512.png",
  BASE + "icon-maskable-512.png",
  BASE + "icon-180.png",
  BASE + "favicon.ico",
  BASE + "assets/manifest.webmanifest",
  BASE + "assets/icon-192.png",
  BASE + "assets/icon-512.png",
  BASE + "assets/icon-maskable-512.png",
  BASE + "assets/icon-180.png",
  BASE + "assets/favicon.ico",
  BASE + "assets/uthmanic-hafs.woff2",
  BASE + "assets/amiri-quran-arabic.woff2",
  BASE + "assets/noto-kufi-arabic.woff2",
  BASE + "assets/noto-kufi-latin.woff2"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(
        PRECACHE.map(function (url) {
          return cache.add(url).catch(function () { /* تجاهل ما تعذّر تخزينه */ });
        })
      );
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (key) { return key !== CACHE; })
            .map(function (key) { return caches.delete(key); })
      );
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;
  /* لا نتدخل في الصوت والفيديو وطلبات النطاقات الجزئية */
  if (request.headers.has("range")) return;
  if (request.destination === "audio" || request.destination === "video") return;

  var url = new URL(request.url);

  /* التنقّل بين الصفحات: الشبكة أولًا، والمخزّن عند انقطاع الإنترنت */
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then(function (response) {
        var copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put(INDEX, copy); });
        return response;
      }).catch(function () {
        return caches.match(INDEX, { ignoreSearch: true });
      })
    );
    return;
  }

  /* ملفات الموقع والخطوط: المخزّن أولًا ثم الشبكة مع تحديث المخزّن */
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then(function (cached) {
        var network = fetch(request).then(function (response) {
          if (response && (response.ok || response.type === "opaque")) {
            var copy = response.clone();
            caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
          }
          return response;
        }).catch(function () { return cached; });
        return cached || network;
      })
    );
  }
});

/* إشعارات Push والتطبيق مغلق: تصل من Firebase Cloud Messaging بعد ربطه،
   وتُعرض هنا سواء جاءت بصيغة notification أو بصيغة data فقط */
self.addEventListener("push", function (event) {
  var payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch (e) {
    try { payload = { data: { body: event.data ? event.data.text() : "" } }; } catch (e2) {}
  }
  var notification = payload.notification || {};
  var data = payload.data || {};
  var title = notification.title || data.title || payload.title || "وِرْد";
  var options = {
    body: notification.body || data.body || payload.body || "",
    dir: "rtl",
    lang: "ar",
    icon: notification.icon || BASE + "assets/icon-192.png",
    badge: BASE + "assets/icon-192.png",
    tag: data.tag || payload.tag || "wird-push",
    data: { url: data.url || payload.url || INDEX }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", function (event) {
  event.notification.close();
  var target = (event.notification.data && event.notification.data.url) || INDEX;
  try {
    var parsed = new URL(target, BASE);
    target = (parsed.origin === self.location.origin) ? parsed.href : INDEX;
  } catch (e) { target = INDEX; }
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if (list[i].url.indexOf(BASE) === 0 && "focus" in list[i]) return list[i].focus();
      }
      if (clients.openWindow) return clients.openWindow(target);
    })
  );
});
