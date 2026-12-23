// Carrier ACCOUNT problems (mirrors the API's carrier-problems.ts): what the merchant reads and does.
// The API sends only a code + level; the words live here so they are translated (messages/ui/*.json).
import { tx } from './i18n'
import type { CarrierProblem } from './carrier-problem-rules'

export { failedCarrier, pickCarrier, type CarrierProblem, type CarrierProblemCode } from './carrier-problem-rules'

export interface ProblemCopy { title: string; body: string; steps: string[]; support?: string }

/** Title, explanation and steps for a carrier account problem. Unknown code → the carrier's own words. Pure. */
export function problemCopy(p: CarrierProblem, carrier: string): ProblemCopy {
  switch (p.code) {
    case 'ameex_no_sender':
      return {
        title: tx('Ameex refuse les colis de ce compte'),
        body: tx('Votre compte Ameex n’a pas d’adresse de ramassage, ou votre business n’est pas activé pour la livraison réelle. Ce n’est pas un problème de la commande.'),
        steps: [
          tx('Dans Ameex, ouvrez Mes businesses puis votre business.'),
          tx('Ajoutez une adresse de ramassage (Adresses).'),
          tx('Vérifiez que le business est activé pour la livraison réelle, pas seulement en test.'),
          tx('Revenez ici et renvoyez la commande.'),
        ],
        support: tx('Si Ameex refuse encore, donnez ce message à son support : « Veuillez choisir l’expéditeur ».'),
      }
    case 'key_refused':
      return {
        title: tx('{0} refuse la clé API de votre compte', [carrier]),
        body: p.level === 'blocked'
          ? tx('La clé a sans doute été changée ou supprimée chez {0}. Sellio n’envoie aucun colis à {0} tant qu’elle est refusée.', [carrier])
          : tx('La clé a sans doute été changée ou supprimée chez {0}.', [carrier]),
        steps: [
          tx('Copiez la clé API depuis votre espace {0}.', [carrier]),
          tx('Livraison → {0} → « Modifier » : collez la nouvelle clé et enregistrez.', [carrier]),
        ],
      }
    case 'sendit_pickup_city':
      return {
        title: tx('Ville de ramassage introuvable chez Sendit'),
        body: tx('Sendit ne reconnaît pas la ville de ramassage enregistrée dans Sellio.'),
        steps: [
          tx('Livraison → Sendit → « Modifier ».'),
          tx('Écrivez la ville comme dans votre compte Sendit (ex. Tanger), puis enregistrez.'),
        ],
      }
    case 'elite_store_missing':
      return {
        title: tx('Connexion Elite incomplète'),
        body: tx('La boutique Elite liée à votre token n’est pas enregistrée.'),
        steps: [
          tx('Dans Elite, générez un nouveau token avec l’adresse webhook de Sellio.'),
          tx('Livraison → Elite → « Modifier » : collez le token et enregistrez.'),
        ],
      }
    case 'sandbox_key':
      return {
        title: tx('Clé Ameex de test'),
        body: tx('Avec une clé « test_… », les colis sont fictifs : aucun livreur ne viendra les chercher.'),
        steps: [
          tx('Dans Ameex → API, copiez la clé live.'),
          tx('Livraison → Ameex → « Modifier » : collez-la et enregistrez.'),
        ],
      }
    default:
      return { title: tx('{0} refuse ce compte', [carrier]), body: p.detail, steps: [] }
  }
}
