# Intégration TikTok dans les Réels Kelo Social

## Périmètre de la première version

Cette intégration concerne exclusivement `/reels`. Le fil classique `/feed` n'est pas modifié.

- Les vidéos AT Protocol continuent d'être lues avec le lecteur HLS existant.
- Les vidéos TikTok sont rendues dans le lecteur vertical avec le lecteur officiel TikTok Embed Player.
- Les utilisateurs peuvent coller une URL de vidéo publique TikTok. L'API valide l'hôte et le format, résout les liens courts TikTok et récupère les métadonnées via `https://www.tiktok.com/oembed`.
- Aucun fichier vidéo TikTok n'est téléchargé, copié ou ré-hébergé par Kelo Social.
- Le mélange initial est simple : une vidéo TikTok après trois vidéos AT Protocol dans « Pour toi ».

## Curation et stockage

Il n'y a pas de nouvelle base de données SQL à déployer. Les sélections sont stockées comme records AT Protocol dans le dépôt du compte administrateur Kelo, sur le PDS existant.

| Collection | Rôle | Champs principaux |
|---|---|---|
| `eu.kelosocial.reels.tiktokcreator` | Créateurs choisis par Kelo | `handle`, `profileUrl`, `displayName`, `status`, `createdAt` |
| `eu.kelosocial.reels.tiktokvideo` | Vidéos référencées | `id`, `videoId`, `url`, `authorName`, `authorUrl`, `title`, `thumbnailUrl`, `source`, `status`, `createdAt`, `addedBy` |
| `eu.kelosocial.reels.tiktokblock` | Créateurs bloqués | `handle`, `createdAt` |

Les records de curation sont publiés par le compte technique configuré avec `KELO_ADMIN_ATPROTO_IDENTIFIER`, `KELO_ADMIN_ATPROTO_PASSWORD` et `KELO_ADMIN_PDS_URL`. Les vidéos `curated` ne sont visibles dans le fil que si leur créateur est toujours sélectionné. Les vidéos `community` soumises par les utilisateurs sont visibles sauf si le créateur est bloqué. Un blocage retire les vidéos existantes et empêche les nouveaux liens de ce compte.

## Endpoints

### Application Kelo Social

- `GET /api/reels/tiktok` : vidéos TikTok actives du fil Réels.
- `POST /api/reels/tiktok` : ajoute une URL soumise par un utilisateur connecté ; le corps contient `url` et `session`.
- `POST /api/admin/reels/tiktok` : actions de curation authentifiées par une session administrateur (`list`, `creator`, `video`, `block`).
- `GET /api/internal/reels/tiktok` : lecture de la console de modération, protégée par Bearer token.
- `POST /api/internal/reels/tiktok` : ajout d'un créateur, d'une vidéo ou blocage.
- `DELETE /api/internal/reels/tiktok` : retrait d'un créateur/vidéo ou déblocage.

### Console de modération

- `/dashboard/reels` : sélection des créateurs, ajout des vidéos, blocage et retrait.
- `/api/reels` : proxy serveur-à-serveur ; le secret n'est jamais transmis au navigateur.

## Configuration serveur

Même secret aléatoire de 64 caractères dans les deux services :

- Render / service `kelo-social` : `KELO_REELS_ADMIN_TOKEN`.
- Vercel / projet `moderation-pds-kelosocial-eu` : `KELO_SOCIAL_REELS_ADMIN_TOKEN`.
- Vercel : `KELO_SOCIAL_REELS_API_URL=https://kelosocial.eu`.

Ne jamais préfixer le secret par `NEXT_PUBLIC_`.

## Demandes de certification Kelo Social pour les créateurs TikTok

- Après connexion OAuth TikTok, le créateur peut soumettre une demande de certification Kelo Social depuis `/tiktok/connect`.
- Les demandes sont stockées dans le dépôt AT Protocol administrateur, collection `eu.kelosocial.reels.tiktokcertification`, avec un statut `pending`, `approved` ou `rejected`.
- L’administration Kelo Social dispose d’une page `/admin/tiktok-certifications` pour examiner, approuver ou refuser les demandes.
- L’API de demande utilise exclusivement la session TikTok chiffrée et httpOnly. Elle ne crée pas de session AT Protocol et ne donne aucun droit d’écriture dans Kelo Social.
- Le badge de certification TikTok Kelo est distinct de la coche de vérification native TikTok.

## Limites fonctionnelles connues

1. oEmbed fournit les métadonnées d'une URL vidéo, pas une liste des vidéos récentes d'un créateur. Dans cette version, la sélection d'un compte et l'ajout de chaque vidéo sont deux opérations distinctes.
2. Pour lister automatiquement les publications d'un créateur, il faudra passer par le Display API TikTok avec l'autorisation OAuth et le scope `video.list` du créateur.
3. Le lecteur embarqué reste contrôlé par TikTok. Le lecteur officiel accepte les messages `play`, `pause`, `mute`, `unMute` et expose des événements d'état et de temps. L'autoplay peut être refusé par le navigateur.
4. Si TikTok retire ou privatise une vidéo, le lecteur officiel renvoie une erreur INVALID_VIDEO ; Kelo relance alors oEmbed côté serveur et marque le record removed si TikTok confirme que la vidéo n’est plus intégrable. Les erreurs réseau temporaires ne retirent pas la vidéo.

## Hors périmètre de cette première version

- demandes officielles des créateurs non-inscrits et portail dédié ;
- demandes de retrait automatisées ;
- historique de visionnage, centres d'intérêt et recommandations personnalisées ;
- signaux de visionnage, likes, skips et partages TikTok ;
- analyse RGPD complète et interface de suppression des préférences.
