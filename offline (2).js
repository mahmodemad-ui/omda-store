/* لوحة الإدارة — شغل من غير نت
   المنتجات والشركات اللي بتتضاف والنت مقطوع بتتحفظ على الموبايل (IndexedDB)،
   وبتترفع لوحدها أول ما النت يرجع — مرة واحدة بالظبط، ومفيش حاجة بتضيع.

   ليه مرة واحدة بالظبط: كل عنصر بياخد id ثابت بيتولد على الموبايل وبيتبعت مع الطلب.
   السيرفر بيحفظ بالـid، فلو نفس الطلب اتبعت تاني (النت قطع بعد ما السيرفر حفظ
   وقبل ما الرد يرجع) بيتحدّث نفس المنتج مش بيتعمل واحد جديد. */
(function () {
  'use strict';

  var DB_NAME = 'omda-offline';
  var DB_VER = 1;
  var dbp = null;

  function openDb() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      var r;
      try { r = indexedDB.open(DB_NAME, DB_VER); } catch (e) { rej(e); return; }
      r.onupgradeneeded = function () {
        var d = r.result;
        if (!d.objectStoreNames.contains('queue')) d.createObjectStore('queue', { keyPath: 'key' });
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'k' });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error); };
    });
    return dbp;
  }

  function store(name, mode) {
    return openDb().then(function (d) {
      return d.transaction(name, mode).objectStore(name);
    });
  }

  function wrap(request) {
    return new Promise(function (res, rej) {
      request.onsuccess = function () { res(request.result); };
      request.onerror = function () { rej(request.error); };
    });
  }

  function put(name, val) { return store(name, 'readwrite').then(function (s) { return wrap(s.put(val)); }); }
  function get(name, key) { return store(name, 'readonly').then(function (s) { return wrap(s.get(key)); }); }
  function del(name, key) { return store(name, 'readwrite').then(function (s) { return wrap(s.delete(key)); }); }
  function all(name) { return store(name, 'readonly').then(function (s) { return wrap(s.getAll()); }); }

  function newId(prefix) {
    return (prefix || 'o') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  var listeners = [];
  function notify(ev) {
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](ev); } catch (e) { /* مستمع واقع مش هيوقف الشغل */ }
    }
  }

  function isOffline() {
    try { return navigator.onLine === false; } catch (e) { return false; }
  }

  function isNetError(e) {
    if (!e) return false;
    if (e.name === 'TypeError') return true;
    var m = String(e.message || '');
    return /Failed to fetch|NetworkError|Load failed|network|مفيش اتصال/i.test(m) && !/HTTP/.test(m);
  }

  /* ===== الطابور ===== */

  function add(kind, payload, image) {
    var now = new Date().toISOString();
    var item = {
      key: 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
      kind: kind,
      id: payload.id,
      payload: payload,
      image: image || null,
      createdAt: now,
      attempts: 0,
      lastError: '',
      state: 'pending'
    };
    return put('queue', item).then(function () { notify('added'); return item; });
  }

  function list() {
    return all('queue').then(function (items) {
      return (items || []).sort(function (a, b) {
        return String(a.createdAt).localeCompare(String(b.createdAt));
      });
    });
  }

  function count() {
    return list().then(function (items) { return items.length; });
  }

  function remove(key) {
    return del('queue', key).then(function () { notify('removed'); });
  }

  /* ===== كاش آخر نسخة من الكتالوج ===== */
  function saveCatalog(cat) {
    if (!cat) return Promise.resolve();
    return put('meta', { k: 'catalog', at: new Date().toISOString(), cat: cat }).catch(function () {});
  }

  function loadCatalog() {
    return get('meta', 'catalog').then(function (r) { return r ? r.cat : null; }).catch(function () { return null; });
  }

  /* ===== الرفع ===== */
  var syncing = null;

  function post(item) {
    var url = item.kind === 'brand' ? '/api/admin/brand' : '/api/admin/product';
    var body = item.kind === 'brand' ? { brand: item.payload } : { product: item.payload };
    if (item.image) body[item.kind === 'brand' ? 'logo' : 'image'] = item.image;
    return fetch(url, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body)
    }).then(function (r) {
      if (r.ok) return { ok: true };
      return r.json().catch(function () { return {}; }).then(function (d) {
        return { ok: false, status: r.status, error: (d && d.error) || ('خطأ ' + r.status) };
      });
    });
  }

  function runSync(force) {
    var done = 0, failed = 0, stopped = '';
    return list().then(function (items) {
      if (!items.length) return { done: 0, failed: 0, stopped: 'empty' };
      /* حاجة السيرفر رفضها 3 مرات مش بنعيد عليها لوحدنا تاني — بس لما هو يدوس «ارفع دلوقتي» */
      if (!force) {
        var retryable = items.filter(function (i) { return !(i.state === 'failed' && (i.attempts || 0) >= 3); });
        if (!retryable.length) return { done: 0, failed: 0, stopped: 'waiting-for-tap' };
        items = retryable;
      }
      /* الشركات الأول عشان المنتج يلاقي شركته */
      var ordered = items.filter(function (i) { return i.kind === 'brand'; })
        .concat(items.filter(function (i) { return i.kind !== 'brand'; }));
      var chain = Promise.resolve();
      ordered.forEach(function (item) {
        chain = chain.then(function () {
          if (stopped) return;
          if (isOffline()) { stopped = 'offline'; return; }
          item.state = 'sending';
          return put('queue', item).then(function () {
            return post(item).then(function (r) {
              if (r.ok) {
                done++;
                return del('queue', item.key).then(function () { notify('synced'); });
              }
              if (r.status === 401 || r.status === 403) {
                item.state = 'failed';
                item.lastError = r.error || 'محتاج تدخل تاني بكلمة السر';
                stopped = 'auth';
                return put('queue', item);
              }
              failed++;
              item.state = 'failed';
              item.attempts = (item.attempts || 0) + 1;
              item.lastError = r.error || ('خطأ ' + r.status);
              return put('queue', item);
            }).catch(function (e) {
              /* النت قطع في النص: العنصر يفضل في الطابور زي ما هو */
              item.state = 'pending';
              item.lastError = 'مفيش اتصال';
              stopped = 'offline';
              return put('queue', item);
            });
          });
        });
      });
      return chain.then(function () {
        notify('synced');
        return { done: done, failed: failed, stopped: stopped };
      });
    });
  }

  function sync(opts) {
    opts = opts || {};
    if (isOffline()) return Promise.resolve({ done: 0, failed: 0, stopped: 'offline' });
    if (syncing) return syncing;
    var go = function () {
      syncing = runSync(!!opts.force).then(function (r) { syncing = null; return r; }, function (e) {
        syncing = null;
        return { done: 0, failed: 0, stopped: 'error', error: String(e && e.message || e) };
      });
      return syncing;
    };
    /* تابين مفتوحين على نفس اللوحة: واحد بس يرفع */
    if (navigator.locks && navigator.locks.request) {
      return navigator.locks.request('omda-offline-sync', { ifAvailable: true }, function (lock) {
        if (!lock) return { done: 0, failed: 0, stopped: 'busy' };
        return go();
      });
    }
    return go();
  }

  function init() {
    var p = openDb().then(function () {
      notify('ready');
      return true;
    });
    /* محاولة رفع أول ما الصفحة تفتح، وأول ما النت يرجع، وكل شوية لو فيه حاجة مستنية */
    sync({});
    window.addEventListener('online', function () { notify('online'); sync({}); });
    window.addEventListener('offline', function () { notify('offline'); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'visible') sync({});
    });
    setInterval(function () {
      if (!isOffline()) count().then(function (n) { if (n) sync({}); });
    }, 45000);
    return p;
  }

  window.OmdaOffline = {
    init: init,
    add: add,
    list: list,
    count: count,
    remove: remove,
    sync: sync,
    saveCatalog: saveCatalog,
    loadCatalog: loadCatalog,
    newId: newId,
    isOffline: isOffline,
    isNetError: isNetError,
    onChange: function (fn) { if (typeof fn === 'function') listeners.push(fn); },
    pending: function () {
      return list().then(function (items) {
        return {
          products: items.filter(function (i) { return i.kind !== 'brand'; }),
          brands: items.filter(function (i) { return i.kind === 'brand'; })
        };
      });
    }
  };
})();
