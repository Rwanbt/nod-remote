# Nod Remote — accès Android par tunnel et QR code

Compagnon de Nod : il ouvre un tunnel TLS public OpenTunnel vers l’instance Nod qui tourne
sur l’ordinateur, protège l’accès par un jeton d’appareil et fournit :

- un panneau **Accès mobile** local (`http://127.0.0.1:4311/_nod/panel`) pour générer le QR
  code et le code PIN d’appairage, suivre le tunnel et révoquer des appareils ;
- une page d’appairage **QR + code PIN à 6 chiffres**, sans identifiant Nod à créer ;
- une coque **PWA** installable depuis Chrome Android (manifeste, service worker, icônes),
  qui prépare l’APK WebView prévu ensuite ;
- un proxy qui injecte côté serveur le jeton d’accès de Nod : le téléphone ne le reçoit jamais.

## Prérequis

- Nod lancé depuis les sources (`pnpm dev` ou `pnpm start`) sur `127.0.0.1:4310`.
- Node.js 24.21 ou plus récent.
- Un accès Internet sortant pour le tunnel (aucun compte, aucun domaine, aucun port à ouvrir).

## Lancer

```powershell
pnpm dev                 # terminal 1 : Nod (Docker + PostgreSQL + serveur web)
pnpm remote              # terminal 2 : tunnel + panneau Accès mobile
```

Avec l’application de bureau, le serveur écoute sur `NOD_DESKTOP_PORT` et accepte le cookie du compagnon : lancez le compagnon avec `NOD_DATA_ROOT` pointant sur le profil de l’app (`…/profiles/local`) et `PORT` sur le même port.

Le panneau s’ouvre sur `http://127.0.0.1:4311/_nod/panel`. Le tunnel public ressemble à
`https://nod.<identifiant>.opentunnel.xyz` ; l’identité est conservée dans
`.local/remote/opentunnel` pour garder la même adresse d’un lancement à l’autre.

## Appairer un téléphone

1. Dans le panneau, sélectionner **Générer un code d’appairage**.
2. Scanner le QR code avec l’appareil photo du téléphone.
3. Saisir le code à 6 chiffres affiché à côté du QR.

Le code expire après cinq minutes, ne sert qu’une fois et se verrouille après cinq essais.
L’appareil reçoit un jeton propre, stocké sous forme de condensat dans
`.local/remote/devices.json` ; le révoquer coupe son accès immédiatement.

## Installation en application Android

Ouvrir l’adresse du tunnel dans Chrome, puis **⋮ → Ajouter à l’écran d’accueil**. La coque PWA
fournit l’icône, le mode plein écran et le démarrage direct sur Nod.

## Fichiers

| Chemin                      | Rôle                                                      |
| --------------------------- | --------------------------------------------------------- |
| `remote/server.mjs`         | serveur du compagnon : routage, appairage, panneau, proxy |
| `remote/lib/store.mjs`      | jetons d’appareil (condensats) et sessions d’appairage    |
| `remote/lib/proxy.mjs`      | proxy HTTP/WebSocket vers Nod, injection du jeton d’accès |
| `remote/lib/tunnel.mjs`     | cycle de vie du tunnel OpenTunnel                         |
| `remote/lib/pwa.mjs`        | manifeste, service worker, injection dans la page Nod     |
| `remote/lib/pair-page.mjs`  | page d’appairage QR + PIN                                 |
| `remote/lib/panel-page.mjs` | panneau Accès mobile                                      |
| `.local/remote/`            | état local : appareils, identité du tunnel                |

## Sécurité

- Le tunnel est public : toute requête sans jeton d’appareil valide est renvoyée vers
  l’appairage, sauf les ressources PWA.
- Le jeton d’accès de Nod reste sur l’ordinateur ; le proxy l’ajoute à chaque requête vers
  `127.0.0.1:4310`.
- Le panneau et ses actions ne répondent que depuis la boucle locale, avec un en-tête
  d’application dédié qui bloque les requêtes intersites.
- Les erreurs du tunnel ne contiennent ni jeton ni URL d’appairage.

Désactiver l’accès distant : arrêter `pnpm remote`. Le tunnel se ferme et l’identité reste
réutilisable.
