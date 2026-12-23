/* ============================================================================
   SRM-TTA · FICHIER DE DONNÉES LOCAL (lecture/écriture directes)
   ----------------------------------------------------------------------------
   Persistance dans un fichier JSON du dossier du projet, via la File System
   Access API (Chrome / Edge, contexte sécurisé http(s) ou localhost) :

   - « 📁 Lier un fichier de données » (menu Options) : l'utilisateur choisit/
     crée le fichier (ex. etudes-lignes-mt-bt/donnees-srm.json) UNE fois ;
     l'application y écrit ensuite directement à chaque sauvegarde.
   - Au démarrage : si un fichier est lié et l'autorisation accordée, il est
     LU ; s'il contient des données absentes du stockage local, elles sont
     restaurées (rechargement unique).
   - Si l'autorisation doit être renouvelée : encart cliquable explicite.
   - Stockage local / IndexedDB inchangés : ce fichier est une couche
     SUPPLÉMENTAIRE, aucune donnée n'est jamais supprimée.
   - Ouverture directe file:// : selon navigateur, la liaison de fichier peut
     être refusée — un message clair indique alors d'ouvrir via http(s)/localhost.
   ============================================================================ */
(function () {
  'use strict';
  var DB_NAME = 'srm_tta_fichier_v1';
  var STORE = 'kv';
  var HANDLE_KEY = 'handle';
  var WRITE_DELAY = 1200;
  var handle = null;
  var writeTimer = null;
  var writing = false;
  var dirty = false;
  var supported = (typeof window.showSaveFilePicker === 'function');
  var lastError = null;

  function log(m) { try { console.log('[SRM-TTA] ' + m); } catch (e) {} }
  function toastMsg(m) { try { if (typeof window.toast === 'function') window.toast(m); } catch (e) {} }

  /* ----- petite base IndexedDB dédiée : conserve le « handle » du fichier lié ----- */
  function openDb() {
    return new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('IndexedDB indisponible'));
      var rq = indexedDB.open(DB_NAME, 1);
      rq.onupgradeneeded = function () {
        try { if (!rq.result.objectStoreNames.contains(STORE)) rq.result.createObjectStore(STORE); } catch (e) {}
      };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error || new Error('open')); };
    });
  }
  function idbPut(key, val) {
    return openDb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(STORE, 'readwrite');
        try { tx.objectStore(STORE).put(val, key); } catch (e) { db.close(); return rej(e); }
        tx.oncomplete = function () { db.close(); res(); };
        tx.onerror = function () { db.close(); rej(tx.error); };
      });
    });
  }
  function idbGet(key) {
    return openDb().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(STORE, 'readonly');
        var rq = tx.objectStore(STORE).get(key);
        rq.onsuccess = function () { db.close(); res(rq.result); };
        rq.onerror = function () { db.close(); rej(rq.error); };
      });
    });
  }

  /* ----- collecte de toutes les clés de données de l'application ----- */
  function collectLs() {
    var entries = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf('srm') === 0) entries[k] = localStorage.getItem(k);
      }
    } catch (e) {}
    return entries;
  }
  function buildPayload(reason) {
    return {
      app: 'SRM-TTA',
      type: 'donnees-completes',
      version: 'fichier-v1',
      savedAt: Date.now(),
      reason: String(reason || 'auto'),
      entries: collectLs()
    };
  }

  /* ----- écriture directe dans le fichier lié ----- */
  function writeNow(reason) {
    if (window.SRM_SUPPRESS_SAVE) return Promise.resolve(false); /* « Supprimer tout » en cours */
    if (!handle || writing) { if (writing) dirty = true; return Promise.resolve(false); }
    writing = true;
    var payload = buildPayload(reason);
    return Promise.resolve().then(function () {
      return handle.createWritable();
    }).then(function (w) {
      return w.write(new Blob([JSON.stringify(payload, null, 1)], { type: 'application/json' })).then(function () { return w.close(); });
    }).then(function () {
      writing = false;
      lastError = null;
      log('Fichier de données écrit (' + payload.reason + ') : ' + Object.keys(payload.entries).length + ' clé(s).');
      if (dirty) { dirty = false; scheduleWrite('différée'); }
      return true;
    }).catch(function (e) {
      writing = false;
      lastError = e;
      log('Écriture du fichier impossible : ' + (e && e.message));
      return false;
    });
  }
  function scheduleWrite(reason) {
    if (!handle) return;
    try {
      clearTimeout(writeTimer);
      writeTimer = setTimeout(function () { writeNow(reason); }, WRITE_DELAY);
    } catch (e) {}
  }

  /* ----- lecture du fichier lié ----- */
  function readFrom(h) {
    return Promise.resolve().then(function () { return h.getFile(); })
      .then(function (f) { return f.text(); })
      .then(function (t) {
        var o = null;
        try { o = JSON.parse(t); } catch (e) { return null; }
        return (o && o.entries && typeof o.entries === 'object') ? o : null;
      }).catch(function () { return null; });
  }

  /* ----- restauration depuis le fichier : uniquement les clés MANQUANTES ----- */
  function restoreFromPayload(payload) {
    var restored = [];
    if (!payload || !payload.entries) return restored;
    for (var k in payload.entries) {
      try {
        if (localStorage.getItem(k) === null || localStorage.getItem(k) === '') {
          localStorage.setItem(k, payload.entries[k]);
          restored.push(k);
        }
      } catch (e) {}
    }
    return restored;
  }

  /* ----- encart d'autorisation (clic obligatoire = geste utilisateur) ----- */
  function showPermissionBanner() {
    try {
      if (document.getElementById('srmFileBanner')) return;
      var b = document.createElement('div');
      b.id = 'srmFileBanner';
      b.setAttribute('style', 'position:fixed;left:10px;bottom:10px;z-index:1000006;max-width:430px;font:12px/1.5 Inter,system-ui,sans-serif;color:#0f172a;background:#F0FDFA;border:1px solid #99F6E4;border-radius:9px;padding:10px 13px;box-shadow:0 8px 22px rgba(2,8,20,.25);cursor:pointer');
      b.innerHTML = '📁 <b>Fichier de données lié</b> — cliquez ici pour réautoriser la lecture/écriture directe dans « ' + ((handle && handle.name) || 'fichier') + ' ».';
      b.onclick = function () {
        try { b.parentNode.removeChild(b); } catch (e) {}
        Promise.resolve(handle.requestPermission ? handle.requestPermission({ mode: 'readwrite' }) : 'granted').then(function (p) {
          if (p === 'granted') {
            log('Autorisation fichier réaccordée.');
            writeNow('réautorisation').then(function (okw) { if (okw) toastMsg('✅ Fichier de données réactivé : ' + ((handle && handle.name) || '')); });
          } else {
            toastMsg('⚠️ Autorisation refusée — utilisez « 📁 Lier un fichier de données » dans Options.');
          }
        }).catch(function () {});
      };
      (document.body || document.documentElement).appendChild(b);
    } catch (e) {}
  }

  /* ----- liaison d'un fichier (action du menu Options) ----- */
  function lierFichier() {
    if (typeof window.showSaveFilePicker !== 'function') {
      toastMsg('⚠️ Ce navigateur ne prend pas en charge la liaison de fichier — utilisez Chrome ou Edge (version récente), en ouverture via http(s)/localhost.');
      return Promise.resolve(false);
    }
    var opts = {
      suggestedName: 'donnees-srm.json',
      types: [{ description: 'Données SRM-TTA (.json)', accept: { 'application/json': ['.json'] } }]
    };
    return Promise.resolve().then(function () { return window.showSaveFilePicker(opts); }).then(function (h) {
      handle = h;
      return idbPut(HANDLE_KEY, h).catch(function () {}).then(function () {
        return writeNow('liaison');
      }).then(function (ok) {
        if (ok) toastMsg('✅ Fichier de données lié et écrit : « ' + h.name + ' » — lecture/écriture directes actives.');
        else toastMsg('⚠️ Fichier sélectionné mais écriture refusée — réessayez.');
        return ok;
      });
    }).catch(function (e) {
      if (e && (e.name === 'AbortError' || e.name === 'NotAllowedError' && /abort/i.test(e.message || ''))) {
        toastMsg('Liaison annulée.');
      } else {
        var fileMode = (location.protocol === 'file:');
        toastMsg(fileMode
          ? '⚠️ La liaison de fichier est refusée en ouverture directe (file://). Ouvrez l\'application via le serveur local (localhost) ou GitHub Pages.'
          : '⚠️ Liaison impossible : ' + ((e && e.message) || 'erreur inconnue'));
      }
      return false;
    });
  }

  /* ----- démarrage : fichier déjà lié ? ----- */
  function boot() {
    idbGet(HANDLE_KEY).then(function (h) {
      if (!h) return;
      handle = h;
      var permReq = handle.queryPermission ? handle.queryPermission({ mode: 'readwrite' }) : Promise.resolve('granted');
      return Promise.resolve(permReq).then(function (p) {
        if (p === 'granted') {
          return readFrom(handle).then(function (payload) {
            if (payload) {
              var restored = restoreFromPayload(payload);
              if (restored.length) {
                log(restored.length + ' clé(s) restaurée(s) depuis le fichier « ' + handle.name + ' ».');
                toastMsg('✅ Données restaurées depuis le fichier « ' + handle.name + ' ».');
                if (!/[?&]filerestore=/.test(location.search)) {
                  setTimeout(function () { location.replace(location.pathname + '?filerestore=1' + location.hash); }, 700);
                }
                return;
              }
            }
            log('Fichier de données lié : « ' + handle.name + ' » — écritures directes actives.');
            scheduleWrite('démarrage');
          });
        }
        if (p === 'prompt') { showPermissionBanner(); return; }
        log('Autorisation fichier refusée — utilisez « Lier un fichier de données ».');
      });
    }).catch(function () {});
  }

  window.SRMFichier = {
    boot: boot,
    lierFichier: lierFichier,
    writeNow: writeNow,
    scheduleWrite: scheduleWrite,
    isLinked: function () { return !!handle; },
    cancelTimers: function () { try { clearTimeout(writeTimer); } catch (e) {} },
    fileName: function () { return (handle && handle.name) || null; },
    lastError: function () { return lastError; },
    _readFrom: readFrom,
    _restoreFromPayload: restoreFromPayload,
    _setHandleForTest: function (h) { handle = h; }
  };
  window.addEventListener('pagehide', function () { try { if (handle) writeNow('fermeture'); } catch (e) {} });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') { try { if (handle) writeNow('onglet masqué'); } catch (e) {} }
  });
  setInterval(function () { try { if (handle) writeNow('périodique'); } catch (e) {} }, 25000);
  /* Branchement sur la sauvegarde existante (sans la modifier) : chaque
     sauvegarde planifiée déclenche aussi l'écriture du fichier lié. */
  function hookStore() {
    try {
      if (!window.SRMStore || window.SRMStore.__fileHooked) return;
      window.SRMStore.__fileHooked = true;
      var orig = window.SRMStore.scheduleMirror;
      window.SRMStore.scheduleMirror = function (reason) {
        try { orig(reason); } catch (e) {}
        try { scheduleWrite(reason); } catch (e) {}
      };
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', hookStore);
  else hookStore();
  setTimeout(hookStore, 2000);
  boot();
})();
