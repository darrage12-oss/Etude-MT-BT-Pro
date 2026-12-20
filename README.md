# Études Lignes MT · BT — PRO

Application web professionnelle de **gestion d'affaires, études et chiffrage des réseaux Moyenne Tension (MT) / Basse Tension (BT)**, reprenant l'intégralité des fonctionnalités de l'original :

**SRM Tanger-Tétouan-Al Hoceima · Direction Provinciale d'Ouezzane**
Préparateur de l'application : **A. DARRAGE**

---

## Fonctionnalités

### 📂 Gestion des affaires (portail principal)
- Liste et sélection des affaires (filtrage par année, mois d'étude, signature, statut, recherche rapide)
- Tri par ordre n° affaire (plus récent, plus vieille, alphabétique)
- Regroupement par mois / année
- Indicateurs de signature (vert / bleu / rouge selon la Prestation TTC)
- Statuts : « En étude » / « En clôture »
- Création d'une nouvelle affaire vierge, via un bordereau existant ou un import PDF

### 📋 Étude de l'affaire (onglets)
1. **Affaire** — informations complètes : agent chargé, n° affaire, n° demande, dates, client, objet, commune, province, type de poste, puissance, longueur, structure du projet & des réseaux, origin/autoroute, suivi financier
2. **Piquetage** — levé de profil MT, calcul de longueur, structure des réseaux et natures des câbles
3. **Bordereau** — série des prix MT/BT avec mise à jour automatique après le levé, numérotation auto des prix, import/export, import Bordereau PDF
4. **Prestations** — barème de prestations (raccordement MT/BT, pieutage, etc.), affectation des prestations par voie (MT / BT / PT)
5. **Documents** — génération et téléchargement des documents officiels :
   - Lettre de demande / devis (2 pages, conforme au PDF officiel)
   - Rapport d'étude (PDF haute qualité)
   - Feuille de piquetage (PDF)
   - Bordereau de prix détaillé (PDF)
   - Chiffrage après récolement (PDF)
   - Dossier complet (archive ZIP/WinRAR — 8 PDF séparés)
6. **Catalogue** — gestion du catalogue des prix MT/BT/PT (ajout, modification, suppression, tri par code, calcul automatique, statistiques)
7. **Chiffrage** — évaluation financière complète avec total TTC, prestation TTC, global TTC, montant en toutes lettres (dirhams)

### 📜 Procès-Verbaux (PV)
- Boutons **PV DE PIQUETAGE** / **PV DE RECOLEMENT** (libellés exacts), PV rattachés à l'affaire courante
- **N° de demande automatique** : repris des données de l'affaire (`n° de demande`, sinon n° d'affaire) sur les deux PV — champ modifiable + bouton « 🔄 N° de l'affaire »
- **PV de piquetage aligné sur le PV de récolement** : Demande N°, ligne **OBJET**, **MEMBRES PRESENTS** (« 1- M. … : qualité ») et tableau de signatures numéroté 1..n
- **Signataires dynamiques** : ajouter / supprimer autant de lignes que nécessaire (les deux PV)
- Ajouter / Modifier / Aperçu / Imprimer (Logo SRM obligatoire) / Supprimer

### 🎨 Interface & thème
- 4 thèmes visuels : Émeraude PRO, Bleu Royal PRO, Ardoise PRO, Bordeaux PRO
- 4 langues d'affichage d'interface (FR, et bascule de thème) — l'interface est entièrement en français
- Mise en page responsive (desktop compact)
- Bannière officielle SRM-TTA / DPO Ouezzane avec logo embarqué

### 💾 Données & portabilité
- Stockage local (localStorage) — toutes les affaires sont conservées dans le navigateur
- Sauvegarde / restauration : export d'une affaire (.json), export de toutes les affaires, import JSON
- Import d'un Bordereau existant (PDF, via pdf.js) en nouvelle affaire
- Téléchargement de l'affaire active (.json)

### 📄 Génération de documents imprimables / PDF
- Génération PDF haute qualité (jsPDF + html2canvas) — Rapport d'étude, Bordereau, Feuille d'attachement, Lettre client, Chiffrage après récolement, etc.
- Impression directe avec mise en page A4 dédiée
- Archive ZIP (JSZip) regroupant 8 PDF séparés

---

## Multi-utilisateurs & synchronisation temps réel (EMQX Cloud)

- **Connexion** au lancement (Nom d'utilisateur + Mot de passe), 2 rôles : *Utilisateur (Préparateur)* et *Administrateur* (compte par défaut `admin / admin123`), récupération du mot de passe par Gmail.
- **Cloisonnement** : chaque utilisateur ne voit / ne modifie que ses affaires ; l'administrateur voit tout et gère les comptes (espace *Administration & Consolidation*).
- **Synchronisation temps réel de tous les appareils** via **EMQX Cloud en MQTT over WSS**, canal **`etude_line_mtbt`** :
  - chaque modification (affaire, suppression, compte utilisateur) est publiée immédiatement sur le canal et propagée à tous les appareils connectés ;
  - un appareil qui rejoint le canal demande l'état des autres (message `hello`) et rattrape tout l'historique (dernière modification gagne) ;
  - indicateur dans la barre supérieure : *🟢 En ligne - Synchronisé* / *🔄 Connexion EMQX en cours...* / *🟠 En ligne — non synchronisé* / *🔴 Hors-ligne (sauvegarde locale)*, avec le bouton **🔄 Synchroniser maintenant** ;
  - fenêtre **« ⚡ Synchronisation Temps Réel »** (cliquez sur la pastille d'état ou le bouton de l'espace *Administration*) : canal de l'équipe (**`etude_line_mtbt`** par défaut), boutons **Tester la connexion** et **Forcer l'envoi de toutes mes données**, et *Paramètres du serveur (avancé)* pour l'**URL WSS** (`wss://xxxx.emqxsl.com:8084/mqtt`) + identifiants MQTT ;
- **Offline-First** : tout est d'abord enregistré dans le LocalStorage ; le canal EMQX n'est qu'un miroir temps réel. Sans réseau, l'application fonctionne normalement et se resynchronise au retour d'Internet.
- La **consolidation globale** (export Excel/CSV) regroupe les affaires locales et celles reçues du canal.

---

## Structure du projet

```
etudes-lignes-mt-bt/
├── index.html                  ← point d'entrée (structure de l'interface)
├── manifest.webmanifest        ← PWA (installation, couleurs du thème)
├── favicon.ico + assets/img/   ← icônes & logo officiel SRM-TTA
├── Creer_Raccourci_Bureau.bat  ← raccourci Bureau (Windows)
├── assets/
│   ├── css/
│   │   └── main.css            ← styles complets (thèmes, layout, impression A4)
│   ├── js/
│   │   ├── app.js              ← logique applicative complète (~15 600 lignes)
│   │   │                        · catalogue des prix MT/BT/PT
│   │   │                        · gestion des affaires (CRUD, tri, filtre)
│   │   │                        · bordereau, prestations, chiffrage, documents
│   │   │                        · génération PDF (jsPDF) et ZIP (JSZip)
│   │   │                        · import PDF (pdf.js)
│   │   └── vendor/             ← bibliothèques externes (locales, hors-ligne)
│   │       ├── xlsx.full.min.js      (SheetJS — export Excel)
│   │       ├── jszip.min.js          (JSZip — archives ZIP)
│   │       ├── html2canvas.min.js    (capture HTML → canvas)
│   │       ├── jspdf.umd.min.js      (jsPDF — génération PDF)
│   │       ├── pdf.min.js            (PDF.js — import de bordereaux)
│   │       └── pdf.worker.min.js     (worker PDF.js)
└── README.md
```

> La logique applicative (`assets/js/app.js`) est reprise telle quelle de l'original : un seul fichier JavaScript pour garantir la fidélité fonctionnelle. Les bibliothèques tierces sont **embarquées localement** pour que l'application fonctionne sans connexion internet.

---

## Démarrage

L'application est **100 % statique** — aucun serveur ni build requis :

### Option 1 — Ouvrir directement
Double-cliquez sur `index.html` (fonctionne dans Chrome, Edge, Firefox, Safari).

### Option 2 — Serveur local (recommandé)
```bash
cd etudes-lignes-mt-bt
python3 -m http.server 8080
# puis ouvrir http://localhost:8080
```

### Option 3 — Prévisualisation en direct
Le portail prototype est disponible en live via le serveur de prévisualisation (voir l'aperçu « Études Lignes MT-BT PRO »).

---

## Technologies

| Composant | Technologie |
|---|---|
| Structure | HTML5 + CSS3 (variables CSS, thèmes) |
| Logique | JavaScript vanilla (ES2020) |
| Export Excel | SheetJS (xlsx 0.18.5) — embarqué |
| Archives ZIP | JSZip 3.10.1 — embarqué |
| PDF | jsPDF 2.5.1 + html2canvas 1.4.1 — embarqués |
| Import PDF | PDF.js 3.11.174 — embarqué |
| Polices | Barlow Condensed · IBM Plex Sans · IBM Plex Mono (Google Fonts, avec repli de polices système) |

---

## Correctifs de déploiement (décembre 2026)

Quatre correctifs ont été validés automatiquement (24 vérifications de bout en bout) :

1. **Icône d'application personnalisée** — favicon (16/32/48 px + `favicon.ico`), `apple-touch-icon` (180 px) et icônes PWA (192/512 px) générés depuis le logo SRM-TTA, avec `manifest.webmanifest` et `theme-color` : l'application s'installe sur téléphone/ordinateur et ses favoris affichent le logo officiel.
2. **Affichage immédiat des affaires** — toutes les affaires apparaissent dès l'ouverture (données locales ET affaires reçues par synchronisation EMQX pendant l'écran de connexion), sans aucun clic ; l'écran de démarrage ne peut plus rester vide (initialisation protégée contre les erreurs).
3. **Menu « Plus » entièrement visible** — les panneaux « Plus » de la barre latérale et du dossier s'ouvrent hors zone masquée : aucun bouton (Nettoyer, Importer/Exporter, Sauvegardes…) n'est tronqué ou coupé.
4. **Nettoyage des données locales** — au démarrage, suppression des fichiers et clés de mise à jour inutiles (avec conservation des comptes, de la configuration et de toutes les données de travail) ; bouton « 🧹 Nettoyer les données locales » ajouté dans « Plus » pour le refaire à la demande.

## Harmonisation de l'interface (décembre 2026 — maquette de référence)

L'interface a été harmonisée sur la maquette « Navy BTP » (bb.jpeg) **sans aucune modification fonctionnelle** (champs, calculs, base de données et logique strictement conservés) :

- **Affaire** : héros bandeau (icône + titre + silhouettes de pylônes), cartes de sections numérotées (01→05), libellés au-dessus des champs, saisies arrondies unifiées, boutons segmentés pour l'Isolement, cartes « Structure du Projet / Réseaux ».
- **Piquetage & Feuille de Récolement** (Chiffrage) : même langage visuel — bandeau « Etude de l'affaire », panneaux blancs, onglets réseaux harmonisés, barre d'actions en pastilles, en-têtes de groupes soulignés bleu accent, champs jaunes d'origine remplacés par la palette unifiée (états sémantiques conservés : valeur saisie, base de données, prix fixe).
- **Tous les autres modules** (Bordereau, Prestations, Documents, Base de données, PV, Chiffrage, Administration) : thème unifié (couleurs, typographie, espacements, icônes) sans changement de structure.
- **Ergonomie** : compacité et visibilité — grille 2 colonnes sur l'Affaire, espaces réduits, information visible d'un coup.

Les blocs fonctionnels de la barre latérale (Retour/Avancé, sélection d'affaire, Nouvelle affaire, Plus) sont conservés et habillés aux couleurs de la maquette.

## Évolutions de décembre 2026 (3 demandes)

1. **Feuilles de Piquetage & de Récolement au format du modèle officiel** —
   matrice « N° Support / N° Boîte / Tronçon » × colonnes articles (en-têtes verticaux),
   colonne « Portées », cellules de quantités (virgule décimale), ligne « Total F » avec
   les totaux par colonne ; rendu identique en aperçu, impression et exports
   (`exportRecolExcel`, `appendPiqSheetsToWorkbook` alignés). Style noir & blanc
   (bordures noires) garanti même en thème navy-btp.
2. **Sélection automatique de la famille de support** — choisir un article ou un travail
   support (Fourniture/Pose, Dépose, Transfèrement — Pylône, Poteau Bois ou Poteau B.A)
   coche automatiquement le bouton « Pylone Met. / Poteau Bois / Poteau B.A » ;
   les 3 familles sont listées (la famille active en premier, les 9 références BA imposées
   restent en tête de la liste BA) et le choix ne vide jamais les sélections déjà faites.
3. **Importer tout le projet (.json)** dans le menu « Plus » — la sauvegarde complète
   produite par « Tout exporter » est réimportable en un fichier (fusion par affaire :
   le fichier gagne sur les affaires de même id, les autres sont conservées) ; les
   enveloppes `{plist|projects|affaires:[…]}` et l'affaire unique sont aussi acceptées.

4. **« Levé & Études » réservé aux affaires MT / PT / MT-BT** — pour une affaire BT,
   la ligne « Type poste, Puiss., Nb PT, Longueurs MT/BT » et le bloc « Levé & Isolement »
   (Levé Profil MT, Dossier Tech., EP St, ISOLEMENT 24/36 kV) sont grisé(e)s et inutilisables ;
   ils deviennent actifs dès qu'une section MT ou PT est cochée (le Type poste par défaut
   passe à « Néant » en BT). Les articles 80-02-01 / 80-02-09 ne se synchronisent jamais
   sur une affaire BT, et se rattachent à la section Poste pour une affaire PT seule.

5. **Import multi-comptes** — un export fait depuis un compte administrateur
   s'importe dans le compte d'un utilisateur standard : les affaires importées sont
   automatiquement rattachées à l'utilisateur connecté (sinon elles resteraient
   invisibles du fait du cloisonnement par propriétaire) ; un administrateur qui
   réimporte un fichier en conserve les propriétaires d'origine. Par ailleurs, le
   propriétaire (`owner`) d'une affaire est désormais préservé à chaque modification
   (avant, il était perdu et l'affaire disparaissait de la liste de l'utilisateur).

6. **Filtrage automatique par utilisateur (« cloison »)** — réglage `srm_cloison_v1`
   (`MU.cloisonEnabled()` / `MU.setCloison(on)`), **activé par défaut** : chaque compte
   ne voit que ses affaires. L'**administrateur peut le désactiver** (Administration &
   Consolidation → « Filtrage des affaires par utilisateur ») : tous les comptes voient,
   ouvrent et modifient alors toutes les affaires, sans blocage de droits. Les clés
   `srm_cloison_v1` et `srm_dark_v1` sont protégées dans `LS_KEEP_KEYS`.

7. **Import sans blocage** — tout fichier exporté (sauvegarde complète = tableau,
   enveloppe `{plist|items|projects|affaires}` ou dossier unique) s'importe dans le
   compte courant : propriétaire = importateur (compte standard) ou propriétaire du
   fichier (admin), visible/ouvrable/modifiable immédiatement.

8. **Numérotation propre à chaque utilisateur** — `getNextAffaireNum` ne compte que
   les affaires de l'utilisateur courant, **par année** : chaque compte démarre à
   `SET/DPO/100/AAAA` et s'incrémente automatiquement ; le compteur repart à 100
   chaque nouvelle année.

9. **Liste de filtrage par utilisateur** (« Filtrer par utilisateur », barre de filtres
   de la liste des affaires) = tous les comptes + tous les utilisateurs ayant des
   données (y c. **données importées**, marquées « · importées »).

10. **Icônes SRM & Dark Mode** — icônes = **logo officiel SRM-TTA sur fond blanc**
    (swoosh tricolore + SRM + TTA + libellés), rééchantillonné LANCZOS + accentuation
    (512/192/180/48/32/16 + `favicon.ico` multi-tailles + `logo-srm-1024.png`).
    **Refonte sombre intégrale** : palette uniforme sur toute l'interface — fond
    sombre profond (#0d1520 page, #0e1826 bandeau, sidebar dégradé #0f1a29→#0b1420),
    textes blancs / gris très clair, éléments interactifs distincts (or = actions
    principales, vert/rouge/bleu = états, pastilles sombres à point coloré).
    Changements purement visuels : menus, modules et formulaires inchangés.
    **Référence visuelle = modèle « Conception générée par Claude-opus-5-low » (100%)** :
    sidebar #0a0f16, navigation active bleu vif #2563eb, topbar navy #284265 avec
    boutons uniformes #1a222c, badge Local blanc, bandeau KPI #1c3243, contenu
    #151b24, panneaux #1a222c, champs #0f1620 (bordure #33425a), en-têtes de
    table #1c2633, lignes #1a2a42, chip sélectionné #2563eb, boutons Retour
    #11171f / Avancé #35507c, labels blancs gras. Aucun changement de structure
    ni de fonctionnement — habillage visuel seul.
    **Contrastes WCAG (lisibilité parfaite)** : surfaces claires résiduelles ramenées
    à la palette sombre, textes sombres résiduels éclaircis, texte blanc sur accents
    vifs (vert/bleu) obtenu par fonds approfondis de même teinte, boutons or à texte
    sombre #1f2a3a. Ratios ≥ 4,5:1 sur toutes les vues. Design général inchangé.
    Dark Mode **par défaut**
    (`data-dark="1"`, réglage `srm_dark_v1`, `off` = rendu clair navy-btp) : structure
    navy-btp partagée, variables sombres, champs de saisie parfaitement délimités
    (bordure 1.5 px, focus bleu lumineux), contraste élevé, papiers blancs intacts.

## Fond « gris foncé uniforme » (20/12/2026)

- **Règle** : plus aucun fond blanc dans l'UI (barres d'étape « Réseaux sélectionnés » /
  « Carnets », champs, badge « Local », boutons auto-connexion, wrappers de tableaux,
  filets) — tous remplacés par les gris foncés de la palette modèle
  (#1a222c / #202b38 / #0f1620), aspect uniforme.
- **Dérogations volontaires** (ne pas « corriger ») : les **pastilles or** (`MT`, `BT`,
  `Total TTC` = accents de design) et le **logo officiel** (image bitmap).
- **Garde-fous** : papiers PV / aperçus d'impression / carnets imprimés / filigranes
  restent **blancs** (contre-pieds explicitement réaffirmés en fin de couche CSS).

## Notes

- Les données (affaires, catalogue) sont stockées dans le `localStorage` du navigateur courant. Pour conserver plusieurs affaires, utilisez **Sauvegarder (.json)** / **Tout exporter (.json)** du menu « ⋯ Plus ».
- Les polices Google Fonts sont chargées depuis `fonts.googleapis.com` ; hors connexion, l'application retombe sur des polices système équivalentes.
- Le thème par défaut est le **Dark Mode** (`srm_dark_v1` ; `off` en console → rendu clair navy-btp). La couche navy-btp reste la structure de base (verrou thème unique).
- **Icône sur le Bureau (logo SRM)** : sous Windows, double-cliquez `Creer_Raccourci_Bureau.bat`
  (crée le raccourci « Études Lignes MT-BT » avec le logo) ; manuellement : clic droit sur le
  raccourci → Propriétés → Changer d'icône → `favicon.ico`. Sur Android/iOS : menu du
  navigateur → « Ajouter à l'écran d'accueil » (l'icône est le logo SRM). Chrome/Edge :
  « Installer l'application » crée aussi un raccourci bureau avec ce logo.
- Le worker PDF.js est chargé depuis `assets/js/vendor/pdf.worker.min.js` (chemin relatif via `document.baseURI`) — l'import de bordereaux PDF fonctionne hors-ligne.

---

Préparateur de l'application : **A. DARRAGE**
SRM Tanger-Tétouan-Al Hoceima · Direction Provinciale d'Ouezzane
