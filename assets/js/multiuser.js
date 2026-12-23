/* ════════════════════════════════════════════════════════════════════════
   ÉTUDES LIGNES MT-BT · STOCKAGE INTERNE UNIQUEMENT
   ────────────────────────────────────────────────────────────────────────
   La synchronisation temps réel (EMQX / MQTT) et le système de comptes
   (Administrateur / Utilisateur) ont été SUPPRIMÉS à la demande.

   → Toutes les données sont enregistrées EN INTERNE dans l'application
     (LocalStorage) : affaires, catalogue, PV, réglages, états d'avancement.
   → Sauvegarde/Restauration possibles via les exports JSON et Excel
     intégrés à l'application (menus « Options » / « Plus d'actions »).

   Ce module ne conserve que l'interface neutre utilisée par l'application :
   aucun compte, aucun rôle, aucune connexion réseau.
   ════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  function currentUser() { return { id: 'equipe', username: 'equipe', role: 'user', full: 'A. DARRAGE' }; }
  function currentUserId() { return 'equipe'; }
  function currentUserName() { return 'A. DARRAGE'; }
  function isAdmin() { return false; }
  function cloisonEnabled() { return false; }
  function setCloison() {}
  function filterPlist(list) { return Array.isArray(list) ? list.slice() : []; }
  function topUserHtml() { return ''; } /* plus de pastille ni de bouton de synchronisation */
  function applyChrome() {
    try {
      const el = document.getElementById('sidePrepName');
      if (el) el.textContent = currentUserName();
    } catch (e) {}
  }
  function initAfterLoad() {
    try {
      const el = document.getElementById('muLogin');
      if (el && el.parentNode) el.parentNode.removeChild(el);
    } catch (e) {}
    applyChrome();
  }
  function noop() {}
  function markDirty() {}
  function refreshPill() {}

  window.MU = {
    initAfterLoad,
    currentUser, currentUserId, currentUserName,
    isAdmin, cloisonEnabled, setCloison,
    filterPlist, topUserHtml, applyChrome,
    showLogin: noop, hideLogin: noop,
    login: function () { return false; },
    logout: noop,
    markDirty, refreshPill,
    syncNow: noop,
    connectEmqx: function () { return false; },
    testEmqx: function () { return Promise.resolve(false); },
    emqxCfg: function () { return { url: '', clientId: '', user: '', pass: '', topic: '' }; },
    openSyncModal: noop, closeSyncModal: noop,
    noteDeleted: noop, noteRemovedUser: noop,
    consolidationRows: function () { return []; },
    affaireStats: function () { return {}; }
  };
  window.muTopUserHtml = topUserHtml;
})();
