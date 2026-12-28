<div align="center">

<img src="public/icon-192.png" width="96" alt="Logo de Livre">

# Livre

**Ta bibliothèque et ton suivi de lecture, même sans connexion.**

[Télécharger l'APK Android](https://github.com/scalariapp-byte/Livre.com/releases/latest/download/Livre.apk) · [Ouvrir la version web](https://livre-com.vercel.app) · [Toutes les versions](https://github.com/scalariapp-byte/Livre.com/releases)

</div>

<p align="center">
<img src="docs/captures/accueil.webp" width="24%" alt="Accueil : objectif du jour et lectures en cours">
<img src="docs/captures/biblio.webp" width="24%" alt="Bibliothèque : livres rangés par genre sur des étagères">
<img src="docs/captures/stats.webp" width="24%" alt="Statistiques de lecture">
<img src="docs/captures/compagnon.webp" width="24%" alt="Choix du compagnon de lecture">
</p>

## Ce que ça fait

| | |
|---|---|
| **Ajouter un livre** | Recherche par titre, auteur ou ISBN, scan du code-barres, photo de la couverture, lien Amazon ou saisie à la main. |
| **Bibliothèque** | Étagères rangées par genre, liste à lire, souhaits, livres lus, collections, favoris, notes et citations. |
| **Suivi** | Progression par page ou en pourcentage, minuteur en plein écran, temps restant estimé. |
| **Statistiques** | Objectif annuel, livres, pages et temps par mois, genres, séries de jours, vitesse de lecture. |
| **Prêts et calendrier** | Échéances, retards, séances de lecture prévues, export vers le calendrier du téléphone. |
| **Compagnon** | Un animal qui grandit avec tes lectures, avec sa chambre et des badges à débloquer. |
| **Réglages** | Clair ou sombre, couleurs, objectifs, notifications, sauvegarde et restauration. |

## Installer

- **Android** : télécharge [Livre.apk](https://github.com/scalariapp-byte/Livre.com/releases/latest/download/Livre.apk), ouvre-le et autorise l'installation. L'appli se met ensuite à jour elle-même.
- **iPhone et iPad** : ouvre [la version web](https://livre-com.vercel.app) dans Safari, puis **Partager → Sur l'écran d'accueil**.
- **Ordinateur** : ouvre la version web dans Chrome ou Edge, puis **Installer**.

## Tes données

Elles restent sur ton appareil, sans compte. Une copie est gardée chaque jour (les 7 dernières) ; sur Android, elle est aussi écrite dans `Documents/Livre`.

Internet sert à chercher les livres, leurs couvertures et leurs résumés (Google Books, Open Library, BnF, Wikipédia, Amazon) et à mettre l'appli à jour. Il n'y a pas de synchronisation entre appareils : pour changer de téléphone, exporte puis importe le fichier de sauvegarde.

## Développement

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # tests unitaires (Vitest)
npm run build      # vérification des types + version finale dans dist/
npm run preview    # essayer la version finale
```

React, TypeScript, Vite, Zustand et Capacitor.

<details>
<summary><b>Organisation du code</b></summary>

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

- **Web** : le dépôt contient `vercel.json`. Importe-le sur [Vercel](https://vercel.com) avec les réglages détectés ; chaque commit sur la branche de production redéploie le site.
- **Android** : chaque modification sur `main` compile l'APK et publie une version (`.github/workflows/android.yml`).

</details>

## Licence

Usage personnel gratuit, redistribution et usage commercial interdits sans autorisation : voir [LICENSE](LICENSE).

---

Fait par **MyBlackWhite** · [Site](https://scalariapp-byte.github.io/) · [Toutes les applis](https://scalariapp-byte.github.io/applis.html)
