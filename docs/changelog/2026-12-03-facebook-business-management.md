# 2026-12-03 — Permission `business_management` pour les Pages d'un portefeuille Business

## Contexte

Préparation de la mise en production : création de l'app Meta de production
« LA BUISSE - prod » (`2258563661671030`), cas d'utilisation « Tout gérer sur
votre Page » avec Facebook Login for Business, comme l'app de préprod.

La Page de production, « Ville de La Buisse » (`762483050438395`), appartient au
portefeuille Business du même nom, où le compte de Maxime a un accès partiel. Au
Graph Explorer, avec l'app de prod et `pages_show_list`, `GET me/accounts` ne
renvoyait que les deux Pages gérées en direct (dont la Page de test de la
préprod), **pas** la Page de la Ville, même cochée dans la boîte de dialogue ;
`GET 762483050438395` répondait `(#100) Object does not exist, cannot be loaded
due to missing permission`.

Avec `business_management` en plus, la Page remonte, avec les tâches `MANAGE` et
`CREATE_CONTENT`. Or AgoraPilot retrouve la Page à connecter dans
`/me/accounts` (`FacebookOAuthClient.findManagedPage`) : sans cette permission,
la connexion du canal en production aurait échoué avec « Le compte Facebook
connecté n'administre pas la Page ».

## Changements

Dans le dépôt :

- `FacebookConnectionService.SCOPES` demande aussi `business_management`. Elle
  n'est pas exigée au retour : si elle est refusée et que la Page n'apparaît
  pas, le motif existant (« n'administre pas la Page ») s'affiche déjà.
- `FacebookConnectionServiceTest` : l'URL de la boîte de dialogue porte les
  quatre permissions.
- [`configuration-meta.md`](../configuration-meta.md) : quatrième permission,
  vérification au Graph Explorer avant déploiement, piste ajoutée au dépannage,
  App Review à confirmer aussi pour `business_management`.
- `CampaignControllerTest.creeLaCampagne` : sans rapport avec Facebook, mais
  bloquant. Le test créait une campagne débutant le `2026-12-01`, refusée comme
  passée depuis cette date (400 au lieu de 201) : dates repoussées en 2099, comme
  dans les autres tests de contrôleur.

Hors dépôt :

- **App Meta de prod** : domaine `agorapilot.fr`, plateforme Site web
  `https://agorapilot.fr/`, URI `https://agorapilot.fr/api/channels/facebook/callback`,
  OAuth client et web, HTTPS imposé, mode strict ; permissions `pages_show_list`,
  `pages_read_engagement`, `pages_manage_posts` et `business_management` « Prêtes
  pour le test ». App non publiée (mode développement).
- **App Meta de préprod** : `business_management` y figurait déjà ; rien à changer.
- **Environnement GitHub `production`** : `FACEBOOK_CLIENT_ID`,
  `FACEBOOK_CLIENT_SECRET` et `FACEBOOK_PAGE_ID` (`762483050438395`) renseignés.
  L'environnement `preprod` est inchangé.

## Vérification

- Graph Explorer, app de prod : `me/accounts?fields=id,name,tasks` renvoie
  « Ville de La Buisse » avec `business_management`, pas sans.
- `cd apps/back && mvn -B verify` : vert (710 tests), après la correction de
  `CampaignControllerTest`, qui échouait aussi sur `develop`.
- Reste à constater en préprod, après fusion, qu'une reconnexion du canal avec
  la nouvelle permission aboutit toujours.

## Commit

Voir la PR `claude/facebook-business-management`.
