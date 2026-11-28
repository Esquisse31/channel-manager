# Channel Manager : Airbnb + Booking

Une petite application web pour gérer une location saisonnière louée sur **Airbnb** et **Booking.com** :

- **Synchronisation des calendriers** par iCal, automatique toutes les 20 minutes, ou à la demande avec un bouton.
- **Alerte en rouge** quand deux séjours se chevauchent (double réservation).
- **Page « Aujourd'hui »** : arrivées, départs et ménages du jour, avec boutons Appeler et Messages.
- **Planning en frise** : une ligne par logement, plusieurs semaines visibles d'un coup. On clique sur deux jours pour bloquer ou réserver, et sur un séjour pour ouvrir sa fiche dans un panneau latéral.
- **Calendrier du mois** : une couleur par plateforme, blocages manuels, réservations directes.
- **Fiches réservation** : montant, commission, téléphone, notes, ménage.
- **Statistiques** : occupation, revenus bruts et nets par mois et par plateforme.
- **Planning des ménages** et **modèles de messages** à copier en un clic.
- **Export CSV** pour la comptabilité.

> **Pourquoi Next.js + SQLite ?** Next.js réunit l'interface et le serveur dans un seul projet, à lancer avec une seule commande.
> SQLite stocke toutes les données dans un seul fichier, sans serveur de base de données à installer, et une copie de ce fichier suffit comme sauvegarde.
> Prisma garantit que les données lues et écrites ont toujours la bonne forme.

---

## 1. Installation (une seule fois)

1. **Installer Node.js** : téléchargez la version « LTS » sur <https://nodejs.org> et lancez l'installateur.
2. **Ouvrir le Terminal** (Applications → Utilitaires → Terminal) et aller dans le dossier de l'application :

```bash
cd ~/Downloads/"Channel manager"
```

3. **Installer les composants** de l'application (quelques minutes) :

```bash
npm install
```

4. **Préparer l'application.** Cette commande vous demande de choisir votre **mot de passe**, puis crée la base de données :

```bash
npm run setup
```

Le mot de passe et les réglages sont enregistrés dans le fichier `.env`. Vous pouvez le modifier avec TextEdit. Ce fichier est caché : appuyez sur Cmd + Maj + . dans le Finder pour l'afficher.

## 2. Lancement sur votre ordinateur

```bash
npm run lancer
```

Ouvrez ensuite <http://localhost:3000> dans votre navigateur. Pour arrêter l'application, appuyez sur `Ctrl + C` dans le Terminal.

> En local, Airbnb et Booking **ne peuvent pas** lire votre calendrier : il faut que l'application soit en ligne (section 5).
> Le local sert à essayer l'application.

## 3. Premiers pas dans l'application

1. **Logements** : un logement « Mon logement » est créé au premier lancement. Renommez-le, complétez l'adresse, la capacité, les heures d'arrivée et de départ et les taux de commission (15 % Airbnb et 17 % Booking par défaut). Ajoutez vos autres logements avec « + Ajouter un logement ».
2. Dans la fiche du logement, **section 1** : collez l'URL iCal **d'export** d'Airbnb et celle de Booking (voir section 4), puis cliquez sur « Enregistrer et tester ».
3. **Section 2** : copiez les deux URL de l'application et collez-les dans Airbnb et Booking (voir section 4).
4. Complétez les réservations importées : nom du voyageur, montant, téléphone. Les calendriers iCal ne transmettent **ni le nom ni le prix**.

### Les deux URL d'export
Chaque logement a **une URL pour Airbnb et une URL pour Booking** :

- l'URL donnée à Airbnb contient les réservations Booking, les réservations directes et les blocages manuels ;
- l'URL donnée à Booking contient les réservations Airbnb, les réservations directes et les blocages manuels.

Ainsi, aucune plateforme ne reçoit ses propres réservations en retour. Cela évite les boucles et les dates qui restent bloquées après une annulation.
Ces URL contiennent un **jeton secret** : ne les partagez pas. En cas de doute, le bouton « Générer une nouvelle URL secrète » en crée une nouvelle. Il faudra alors la recoller dans la plateforme.

### Bloquer des dates
Bloquez toujours vos dates **dans l'application** (Planning : cliquez sur le premier jour puis sur la dernière nuit, puis « Bloquer »), pas directement dans Airbnb ou Booking : seuls les blocages faits dans l'application sont transmis aux deux plateformes.

## 4. Où trouver les URL iCal dans Airbnb et Booking

*Les intitulés exacts peuvent varier légèrement selon les mises à jour des plateformes.*

### Airbnb (site web, compte hôte)
1. **Annonces** → cliquez sur votre annonce → onglet **Disponibilités** (ou **Calendrier**).
2. Descendez jusqu'à **Synchronisation des calendriers** (ou « Connecter des calendriers »).
3. **Exporter le calendrier** : copiez le lien en `.ics`. Collez-le dans l'application, champ **Airbnb** de la section 1.
4. **Importer un calendrier** : collez l'URL « À coller dans Airbnb » de l'application (section 2) et nommez-la « Channel Manager ».

### Booking.com (Extranet)
1. **Tarifs et disponibilités** → **Synchroniser les calendriers** (ou « Synchronisation des calendriers »).
2. **Exporter le calendrier** : copiez le lien. Collez-le dans l'application, champ **Booking** de la section 1.
3. **Importer un calendrier** (« Ajouter une connexion de calendrier ») : collez l'URL « À coller dans Booking » de l'application.

### Limites des calendriers iCal (à connaître)
- **Pas de temps réel.** L'application relit Airbnb et Booking toutes les 20 minutes. En revanche, Airbnb et Booking relisent les calendriers importés à leur propre rythme, en général **toutes les 1 à 3 heures**. Une double réservation reste donc possible pendant ce délai. C'est la raison d'être de l'alerte rouge.
- **Peu d'informations.** Airbnb envoie « Reserved », un lien vers la réservation et les 4 derniers chiffres du téléphone. Booking envoie seulement « CLOSED – Not available », que ce soit une réservation ou une fermeture manuelle. Le reste est à saisir à la main, et les synchronisations n'écrasent jamais vos saisies.
- **Annulations.** Un séjour à venir qui disparaît du flux passe en « Annulée ». Les séjours passés ne sont jamais annulés.
- **Échos.** Si une plateforme renvoie exactement les dates qu'elle a reçues de l'application, ce n'est pas compté comme une double réservation. Le séjour apparaît en pointillés, marqué « Écho ».

## 5. Mise en ligne gratuite (Render + Turso + cron-job.org)

Airbnb et Booking doivent pouvoir lire votre URL iCal à toute heure : l'application doit tourner sur un serveur en ligne.
Cette solution utilise trois services qui ont une offre **gratuite** (leurs conditions peuvent évoluer : vérifiez-les à l'inscription) :

- **Render** fait tourner l'application ;
- **Turso** garde vos données (base SQLite en ligne) ;
- **cron-job.org** appelle l'application toutes les 10 minutes. Sans lui, Render met en veille les applications gratuites, et la synchronisation s'arrêterait.

### Étape 1 : mettre le code sur GitHub
1. Créez un compte gratuit sur <https://github.com> et installez **GitHub Desktop** (<https://desktop.github.com>).
2. Dans GitHub Desktop, faites **File → Add Local Repository** et choisissez le dossier de l'application. Acceptez de **créer un dépôt** (« create a repository »).
3. Si des fichiers apparaissent dans l'onglet *Changes*, écrivez « Première version » en bas à gauche, puis cliquez sur **Commit to main**.
4. Cliquez sur **Publish repository**, en laissant **« Keep this code private » coché**.

Votre mot de passe (fichier `.env`) et vos données (dossier `data/`) ne sont **pas** envoyés sur GitHub.

### Étape 2 : créer la base de données sur Turso
1. Créez un compte sur <https://turso.tech>. La connexion avec GitHub est la plus simple.
2. Créez une base de données (**Create Database**). Nommez-la par exemple `channel-manager` et choisissez une région en Europe.
3. Notez deux informations :
   - l'**URL** de la base, qui commence par `libsql://` et se termine par `.turso.io` ;
   - un **jeton d'accès** : bouton *Create Token* ou *Generate Token*. Gardez-le secret.

### Étape 3 : mettre l'application en ligne sur Render
1. Créez un compte sur <https://render.com> avec GitHub.
2. Cliquez sur **New → Blueprint**, choisissez votre dépôt. Render lit le fichier `render.yaml` et prépare un service web **Free**.
3. Render vous demande les valeurs suivantes :

| Variable | Valeur |
|---|---|
| `DATABASE_URL` | l'URL Turso (`libsql://….turso.io`) |
| `TURSO_AUTH_TOKEN` | le jeton Turso |
| `APP_PASSWORD` | votre mot de passe : **long** (12 caractères ou plus), car l'application est sur Internet |
| `PUBLIC_URL` | `https://channel-manager.onrender.com` (à corriger à l'étape 5 si Render donne une autre adresse) |

   `SESSION_SECRET` est généré automatiquement.
4. Lancez le déploiement. La première construction prend environ 5 à 10 minutes.
5. Dans le service, Render affiche votre adresse (par ex. `https://channel-manager-abcd.onrender.com`). Si elle est différente de `PUBLIC_URL`, corrigez `PUBLIC_URL` dans **Environment**, puis enregistrez : Render redémarre l'application.

### Étape 4 : empêcher la mise en veille (cron-job.org)
1. Créez un compte gratuit sur <https://cron-job.org>.
2. Créez une tâche (**Create cronjob**) :
   - URL : `https://VOTRE-ADRESSE.onrender.com/api/health`
   - Fréquence : **toutes les 10 minutes**.

L'adresse `/api/health` répond seulement « ok » : elle ne montre aucune donnée.

### Étape 5 : brancher Airbnb et Booking
1. Ouvrez votre adresse Render et connectez-vous.
2. Dans **Logements & synchro**, renommez le logement et collez les URL iCal d'export d'Airbnb et de Booking.
3. Copiez les deux URL de l'application (section 2 de la page) dans Airbnb et Booking (« Importer un calendrier »).
4. Le lendemain, vérifiez que la page Logements indique « Synchro OK ».

Utilisez ensuite **uniquement la version en ligne**, qui fonctionne aussi sur téléphone. La version de votre ordinateur a sa propre base de données, séparée.

**Mises à jour** : après chaque modification, cliquez sur **Commit** puis **Push** dans GitHub Desktop. Render remet en ligne automatiquement.
**Sauvegardes** : Turso garde un historique de la base (voir la section *Backups* ou *Point-in-time restore* de votre base).

### Alternative payante, sans veille ni cron
Railway (environ 5 $/mois), avec un volume monté sur `/app/data`, utilise le même `Dockerfile` et n'a besoin ni de Turso ni de cron-job.org.

## 6. Pour aller plus loin

| Commande | Rôle |
|---|---|
| `npm run lancer` | compile puis lance l'application |
| `npm run dev` | mode développement (rechargement automatique) |
| `npm test` | lance les tests automatiques (import/export iCal, chevauchements, statistiques, session) |

Organisation du code :
- `src/lib/ical/` : lecture (`parse.ts`) et écriture (`generate.ts`) des fichiers iCal
- `src/lib/reconcile.ts` : comparaison entre le flux reçu et la base (création, mise à jour, annulation)
- `src/lib/overlaps.ts` : détection des doubles réservations et des échos
- `src/lib/export-events.ts` : choix des dates envoyées à chaque plateforme
- `src/lib/sync.ts` : synchronisation (téléchargement et journal)
- `src/lib/pricing.ts` : calcul des prix conseillés
- `src/lib/db.ts` : connexion à la base (fichier local ou Turso)
- `scripts/migrate.mjs` : mise à jour de la base au démarrage
- `src/instrumentation.ts` : synchronisation automatique au démarrage du serveur
- `src/app/` : les écrans ; `src/app/ical/[token]/route.ts` : l'URL publique d'export
- `prisma/schema.prisma` : le modèle de données
