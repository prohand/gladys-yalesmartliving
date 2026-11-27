# Yale Smart Living

Cette intégration relie Gladys à une alarme **Yale Smart Living** (centrales
Sync Smart Home Alarm et Smart Home Alarm gérées avec l'application _Yale Smart
Living_) : l'armer ou la désarmer, suivre ses contacts de porte, et verrouiller
ou déverrouiller les serrures connectées Yale associées à la centrale.

Nécessite **Gladys 5.3 ou plus récent**.

## Ce qu'il faut

- La centrale d'alarme, installée et en ligne : l'intégration la lit via le
  cloud Yale, exactement comme l'application. Il n'y a pas de connexion locale.
- L'e-mail et le mot de passe d'un compte Yale Smart Living.
- Pour déverrouiller une serrure depuis Gladys : un code PIN de cette serrure.

> **Conseil :** dans l'application Yale, invitez un second utilisateur juste
> pour Gladys. Votre propre mot de passe n'a alors jamais à être saisi dans
> Gladys, et vous pouvez retirer cet accès à tout moment depuis l'application.

## Installation

1. Installez l'intégration depuis le store Gladys.
2. Dans son onglet **Configuration**, renseignez :
   - **E-mail du compte Yale** et **Mot de passe du compte Yale** ;
   - **Zone de l'alarme** : laissez `1` sauf si votre centrale a plusieurs zones ;
   - **Code PIN des serrures** : seulement pour _déverrouiller_ des portes depuis Gladys ;
   - **Intervalle de rafraîchissement** : fréquence de lecture du cloud, 60 s par défaut.
3. Cliquez sur **Tester la connexion** : la réponse donne le mode actuel de
   l'alarme et le nombre d'appareils trouvés.
4. Ouvrez l'onglet **Découverte** et ajoutez les appareils voulus.

## Les appareils

| Appareil dans Gladys | Fonctionnalités                                                         |
| -------------------- | ----------------------------------------------------------------------- |
| Yale alarm           | Mode de l'alarme (liste), batterie centrale faible, autoprotection      |
| Contact de porte     | Capteur d'ouverture (ouvert / fermé)                                    |
| Serrure connectée    | Verrou (verrouillé / déverrouillé, pilotable), porte (ouverte / fermée) |
| Température          | Température (°C), pour les accessoires qui la donnent                   |

Les détecteurs de mouvement, claviers, sirènes et badges ne sont pas publiés :
le cloud ne donne pas d'état utilisable pour eux quand l'alarme est désarmée.

### Le mode de l'alarme

La fonctionnalité **Alarm mode** a trois valeurs :

| Valeur   | Signification          |
| -------- | ---------------------- |
| `disarm` | Désarmée               |
| `home`   | Armée partielle (nuit) |
| `arm`    | Armée totale (absence) |

Changez-la depuis l'appareil, une scène ou le widget. Gladys affiche le nouveau
mode tout de suite et relit le cloud dix secondes plus tard pour le confirmer.

### Serrures connectées

- **Verrouiller** ne demande rien de plus : la porte doit être fermée.
- **Déverrouiller** demande le **Code PIN des serrures** de la configuration.
  Sans lui, Gladys refuse de déverrouiller et n'interroge jamais le cloud.
- Quand la porte est ouverte, la serrure ne peut pas dire où est son pêne :
  seule la fonctionnalité **Porte** est mise à jour.

## Scènes (Gladys 5.1+)

### Déclencheurs

| Déclencheur                                       | Filtres                      | Variables                         |
| ------------------------------------------------- | ---------------------------- | --------------------------------- |
| Le mode de l'alarme Yale change                   | nouveau mode, changé depuis  | `mode`, `previous_mode`, `origin` |
| Une porte Yale s'ouvre ou se ferme                | porte, état                  | `device_name`, `state`            |
| Une serrure Yale est verrouillée ou déverrouillée | serrure, état, changé depuis | `device_name`, `state`, `origin`  |
| La centrale Yale signale un défaut                | défaut                       | `fault`                           |

Le filtre **changé depuis** distingue un ordre donné par Gladys (`gladys`) de
tout le reste (`yale` : l'application, un clavier, un badge, une clé). Une
scène qui donne un ordre en réponse à un changement doit filtrer sur `yale` :
elle ne pourra jamais se déclencher elle-même.

Un changement est vu à la lecture suivante du cloud, donc jusqu'à un intervalle
de rafraîchissement plus tard.

### Actions

| Action                           | Sorties                                |
| -------------------------------- | -------------------------------------- |
| Changer le mode de l'alarme Yale | `done`, `mode`                         |
| Verrouiller une serrure Yale     | `done`                                 |
| Déverrouiller une serrure Yale   | `done`                                 |
| Lire l'alarme Yale maintenant    | `mode`, `open_doors`, `unlocked_locks` |

Une action refusée par la centrale n'arrête pas la scène : sa sortie `done`
vaut `false`. Ajoutez une condition dessus si la suite de la scène en dépend.

Exemple : _quand la dernière personne part, armer l'alarme, sauf si une porte
est ouverte_ : ajoutez **Lire l'alarme Yale maintenant**, une condition
`open_doors` égale à `0`, puis **Changer le mode de l'alarme Yale** sur
_Armer en total_.

## Widget du tableau de bord

Le widget **Alarme Yale** affiche le mode de l'alarme, la connexion au cloud,
l'état de la centrale et jusqu'à sept portes et serrures.

Il peut aussi afficher les boutons **Armer (total)**, **Armer (partiel)** et
**Désarmer**. Ils sont **désactivés par défaut** : toute personne voyant le
tableau de bord pourrait désarmer l'alarme. Activez-les dans les réglages du
widget uniquement pour un tableau de bord de confiance. Chaque bouton demande
une confirmation.

## Dépannage

| Message ou symptôme                           | Que faire                                                                                                                                                     |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| « Yale a refusé l'e-mail ou le mot de passe » | Vérifiez-les en vous connectant à l'application Yale Smart Living. Après un refus, Gladys attend 5 minutes avant de réessayer, pour ne pas bloquer le compte. |
| « Le cloud Yale est injoignable »             | La centrale ou le cloud Yale est hors ligne. Gladys réessaie à chaque intervalle.                                                                             |
| Pas de mode d'alarme                          | Vérifiez le numéro de **Zone de l'alarme**.                                                                                                                   |
| Un appareil manque                            | Seuls les contacts de porte, serrures et capteurs de température sont publiés. Cliquez sur **Tester la connexion** pour voir ce que la centrale liste.        |
| Le déverrouillage échoue                      | Renseignez le **Code PIN des serrures**, et vérifiez-le sur la serrure.                                                                                       |

## Vie privée et sécurité

- Le mot de passe et le code PIN sont conservés par Gladys comme des secrets.
  Ils ne sont jamais écrits dans les journaux.
- L'intégration ne parle qu'au cloud Yale (`mob.yalehomesystem.co.uk`), en HTTPS.
- Cette intégration n'est ni faite ni approuvée par Yale ou ASSA ABLOY. Elle
  utilise le même service cloud que l'application Yale Smart Living.
