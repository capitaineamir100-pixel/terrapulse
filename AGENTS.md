# AGENTS.md — TerraPulse

Ce fichier définit l'architecture, les règles de sécurité, la direction artistique et le plan d'exécution du projet **TerraPulse**. Tout agent IA travaillant sur ce dépôt doit suivre ces directives sans déviation.

---

## 1. Identité du projet

**TerraPulse** est un jeu web coopératif persistant sur carte du monde (~195 pays).
- **Boucle quotidienne (2 min) :** chaque joueur possède un compte rattaché à un **pays d'attache**, réclame ses points du jour, observe le bilan de la veille (*Journal de la Terre*) et exécute **une seule action par journée UTC** sur n'importe quel pays de la carte.
- **Vocation caritative :** modèle transparent **90 % des revenus nets aux ONG / 10 % entretien et amélioration du jeu**, financé par des pubs volontaires (*rewarded ads*) et des dons (*Sanctuaires*).
- **Contrainte absolue :** **aucune IA générative** ne doit être appelée dans la boucle de jeu. Toute la simulation repose sur des règles déterministes côté base de données.

---

## 2. Stack technique obligatoire

- **Frontend :** React + Vite + TypeScript (`strict: true`) + Tailwind CSS
- **Carte du monde :** `d3-geo` + `topojson-client` + `world-atlas` (rendu SVG interactif avec zoom/pan fluide). **Interdit** d'utiliser Google Maps, Mapbox ou des tuiles payantes.
- **Icônes :** `lucide-react`
- **Backend / BDD / Auth / Temps réel :** Supabase (`@supabase/supabase-js`)
- **Déploiement cible :** Vercel ou Cloudflare Pages

---

## 3. Règles de sécurité (Base de données & Client)

- **RLS obligatoire** sur toutes les tables (`countries`, `profiles`, `actions_log`, `daily_reports`, `charity_ledger`).
- **Aucune écriture directe** depuis le client sur `countries`, `actions_log`, `daily_reports`, `charity_ledger` ou les compteurs sensibles de `profiles`.
- Toutes les mutations de jeu passent exclusivement par des fonctions PostgreSQL `SECURITY DEFINER` (`setup_profile`, `claim_daily_points`, `perform_daily_action`) avec `SET search_path = public`.
- Contrainte stricte `UNIQUE (user_id, action_date)` en heure **UTC** pour garantir une seule action par jour.
- Aucune clé secrète (`service_role`) côté frontend : uniquement `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`.

---

## 4. Direction artistique

- Palette **Atlas Océanique & Écologique** : océan profond ardoise-sarcelle (`#0b1a22` → `#112834`), terres colorées selon leur vitalité (`#c46243` fragile → `#d49a45` en transition → `#6eab82` régénéré → `#2b9a6b` florissant), typographie éditoriale (`Fraunces` pour les titres, `Plus Jakarta Sans` pour l'interface, `JetBrains Mono` pour les chiffres et le compteur UTC).
- Interface sobre, fluide et centrée sur la carte plein écran.
