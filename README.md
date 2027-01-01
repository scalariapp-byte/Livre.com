<p align="center">
<img src="public/icon-192.png" width="96" alt="Logo de Livre">
</p>

<h1 align="center">Livre</h1>

<p align="center">Ta bibliothèque et ton suivi de lecture, même sans connexion.</p>

<p align="center">
<a href="https://github.com/scalariapp-byte/Livre.com/releases/latest/download/Livre.apk"><img src="docs/readme/bouton-android.svg" width="440" alt="Télécharger pour Android"></a>
</p>

<p align="center"><sub>Gratuit · Sans compte · Mises à jour dans l'appli</sub></p>

<p align="center">
<a href="https://livre-com.vercel.app"><img src="docs/readme/bouton-web.svg" width="440" alt="Ouvrir la version web"></a>
</p>

<p align="center"><sub>iPhone, iPad et ordinateur</sub></p>

<p align="center">
<a href="https://discord.gg/JAg7dEp3c"><img src="docs/readme/bouton-discord.svg" width="440" alt="Rejoindre le Discord"></a>
</p>

<br>

<p align="center">
<img src="docs/readme/accueil.webp" width="820" alt="Bibliothèque, accueil et statistiques de Livre">
</p>

<h3 align="center">Tout au même endroit</h3>

<p align="center">Ta bibliothèque, l'objectif du jour et tes lectures en cours. En thème clair ou sombre.</p>

<br>

<p align="center">
<img src="docs/readme/bibliotheque.webp" width="820" alt="Livres rangés par genre sur des étagères">
</p>

<h3 align="center">Ta bibliothèque</h3>

<p align="center">Ajoute un livre par titre, auteur, ISBN ou code-barres. Il se range par genre, avec tes notes, tes citations et tes souhaits.</p>

<br>

<p align="center">
<img src="docs/readme/suivi.webp" width="820" alt="Lecture en cours et statistiques">
</p>

<h3 align="center">Ton suivi</h3>

<p align="center">Note ta page ou lance le minuteur : Livre estime le temps restant et suit ton objectif, tes séries de jours et ta vitesse.</p>

<br>

<p align="center">
<img src="docs/readme/compagnon.webp" width="820" alt="Choix du compagnon de lecture">
</p>

<h3 align="center">Ton compagnon</h3>

<p align="center">Un animal qui grandit avec tes lectures, avec sa chambre et des badges à débloquer.</p>

## Installer

<p align="center">
<a href="https://github.com/scalariapp-byte/Livre.com/releases/latest/download/Livre.apk"><img src="docs/readme/bouton-android.svg" width="440" alt="Télécharger pour Android"></a>
</p>

- **Android** : télécharge [Livre.apk](https://github.com/scalariapp-byte/Livre.com/releases/latest/download/Livre.apk), ouvre-le et autorise l'installation.
- **iPhone et iPad** : ouvre [la version web](https://livre-com.vercel.app) dans Safari, puis **Partager → Sur l'écran d'accueil**.
- **Ordinateur** : ouvre la version web dans Chrome ou Edge, puis **Installer**.

## Tes données

Elles restent sur ton appareil, sans compte. Une copie est gardée chaque jour (les 7 dernières) ; sur Android, elle est aussi écrite dans `Documents/Livre`.

Internet sert à chercher les livres, leurs couvertures et leurs résumés (Google Books, Open Library, BnF, Wikipédia, Amazon) et à mettre l'appli à jour. Il n'y a pas de synchronisation entre appareils : pour changer de téléphone, exporte puis importe le fichier de sauvegarde.

## En savoir plus

<details>
<summary><b>Toutes les fonctions</b></summary>
<br>

- **Ajouter un livre** : Recherche par titre, auteur ou ISBN, scan du code-barres, photo de la couverture, lien Amazon ou saisie à la main.
- **Bibliothèque** : Étagères rangées par genre, liste à lire, souhaits, livres lus, collections, favoris, notes et citations.
- **Suivi** : Progression par page ou en pourcentage, minuteur en plein écran, temps restant estimé.
- **Statistiques** : Objectif annuel, livres, pages et temps par mois, genres, séries de jours, vitesse de lecture.
- **Prêts et calendrier** : Échéances, retards, séances de lecture prévues, export vers le calendrier du téléphone.
- **Compagnon** : Un animal qui grandit avec tes lectures, avec sa chambre et des badges à débloquer.
- **Réglages** : Clair ou sombre, couleurs, objectifs, notifications, sauvegarde et restauration.

</details>

<details>
<summary><b>Développement</b></summary>
<br>

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests unitaires (Vitest)
npm run build      # vérification des types + version finale dans dist/
npm run preview    # essayer la version finale
```

React, TypeScript, Vite, Zustand et Capacitor.

</details>

<details>
<summary><b>Organisation du code</b></summary>
<br>

```
src/
  types/            modèle de données (Book, ReadingSession, ReadingPlan, Loan, Settings)
  store/            état Zustand persisté dans IndexedDB (repli localStorage) + état UI
  lib/              logique pure : stats, dates, API livres, validation (zod), alertes, ics, démo
  components/ui     système de design (Button, Sheet, Field, Segmented, Toast, Confirm…)
  components/books  couverture, cartes, formulaires, feuilles d'ajout/progression
  components/layout shell (barre latérale ≥1024 px, barre d'onglets mobile), palette, notifications
  components/charts graphiques SVG maison
  pages/            écrans (chargés à la demande)
```

Règle centrale : toute progression positive crée une `ReadingSession`, et les statistiques de pages et de temps en dérivent toutes. Les pages déjà lues d'un livre ajouté « en cours » ne comptent pas comme lues aujourd'hui.

</details>

<details>
<summary><b>Mise en ligne</b></summary>
<br>

- **Web** : le dépôt contient `vercel.json`. Importe-le sur [Vercel](https://vercel.com) avec les réglages détectés ; chaque commit sur la branche de production redéploie le site.
- **Android** : chaque modification sur `main` compile l'APK et publie une version (`.github/workflows/android.yml`).

</details>

## Licence

Usage personnel gratuit, redistribution et usage commercial interdits sans autorisation : voir [LICENSE](LICENSE).

---

<p align="center">
Fait par <b>MyBlackWhite</b> · <a href="https://scalariapp-byte.github.io/">Site</a> · <a href="https://scalariapp-byte.github.io/applis.html">Toutes les applis</a> · <a href="https://github.com/scalariapp-byte/Livre.com/releases">Toutes les versions</a>
</p>
