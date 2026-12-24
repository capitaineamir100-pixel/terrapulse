# AGENTS.md — TerraPulse (V2 : Globe 3D & Renaissance Planétaire)

Ce fichier définit l'architecture, le lore, les règles de sécurité, la direction artistique et le plan d'exécution du projet **TerraPulse V2**. Tout agent IA travaillant sur ce dépôt doit suivre ces directives sans déviation.

---

## 1. Identité du projet & Lore (*L’Après-Brume*)

**TerraPulse** est un jeu web coopératif persistant sur un **vrai globe terrestre 3D interactif**, sans aucun pays ni aucune frontière politique.

- **L’Événement :** une escalade climatique suivie d’un échange nucléaire bref mais mondial a plongé la planète sous un voile de cendres. Les nations ont disparu ; les survivants réactivent un satellite d’observation et fondent le réseau **TerraPulse** pour reconstruire l’humanité et soigner la Terre.
- **Unité absolue :** aucun pays, aucun drapeau, aucune frontière. La surface des continents physiques est découpée en **~400 secteurs hexagonaux géodésiques** (`S-001` à `S-400+`) classés uniquement par **biome naturel** (Forêt boréale, Bassin fluvial, Plaine, Hauts plateaux, Littoral, Zone aride, Toundra).
- **Boucle quotidienne (2 minutes) :** chaque joueur est rattaché à un **Refuge d’attache** (un secteur sur le globe), lit le bilan de la veille (*Journal de la Terre* : avancées collectives et aléas climatiques du jour), réclame ses points quotidiens et **pose une seule pierre par journée UTC** sur n’importe quel secteur du globe.
- **Vocation caritative :** modèle transparent **90 % des revenus nets aux ONG / 10 % entretien et amélioration du jeu**, financé par des publicités volontaires (*rewarded ads*) et des dons (*Sanctuaires solidaires*). Jamais de pay-to-win.
- **Contrainte absolue :** **aucune IA générative** ne doit être appelée dans la boucle de jeu. Toute la simulation (progression, propagation d’oasis, aléas climatiques quotidiens, résumés du *Journal de la Terre*) repose sur des règles **100 % déterministes** côté base de données PostgreSQL.

---

## 2. Direction artistique & Vie sur le Globe 3D

Le joueur doit **ressentir la vie qui revient** au fil du temps lorsqu’il tourne le globe et zoome vers la surface :

### Les 4 Ères planétaires (basées sur la Renaissance mondiale 0 → 100 %)
1. **Ère I — Les Cendres (0–25 %)** : atmosphère gris-ocre brumeuse, sols calcinés, quelques zones irradiées rouge-ambre pulsant discrètement, eaux sombres, face nocturne presque éteinte.
2. **Ère II — L’Éclaircie (25–50 %)** : la brume s’allège, les premières lueurs dorées des refuges s’allument la nuit, l’eau redevient claire dans les bassins purifiés.
3. **Ère III — Le Renouveau (50–80 %)** : halo atmosphérique bleu profond, corridors de verdure qui s’étendent de secteur en secteur, constructions minimalistes et sanctuaires visibles en 3D.
4. **Ère IV — La Terre Vive (80–100 %)** : biosphère rétablie, eaux bleues limpides, faune abondante, constellations lumineuses harmonieuses et aurores polaires douces.

### Éléments vivants minimalistes en 3D (zoom sur les secteurs)
Tous rendus de manière performante via **`THREE.InstancedMesh`** (60 fps visés sur smartphone) :
- **Verdure progressive (`vegetation_stage` 0 → 3)** : micro-arbres géométriques minimalistes (cônes/polyèdres verts tendres puis forêts denses) qui poussent sur les hexagones à mesure que `biosphere` monte.
- **Constructions minimalistes (`refuge_stage` 0 → 3)** : petits dômes, tours solaires et abris épurés en relief qui apparaissent et émettent une lueur chaude côté nuit à mesure que `refuges` et `energy` progressent.
- **Retour des eaux (`water_stage` 0 → 3)** : bassins, lacs et reflets bleus turquoise animés qui réapparaissent à la surface des secteurs purifiés et reverdis.
- **Faune vivante (`wildlife_stage` 0 → 3)** : petits bancs d’oiseaux stylisés qui volent doucement en orbite basse autour des secteurs guéris et silhouettes animales minimalistes (troupeaux / poissons en surface sur les littoraux) visibles au zoom lorsque `biosphere >= 55` et `purity >= 60`.

---

## 3. Mécaniques déterministes

### Jauges par secteur (0 à 100)
Chaque secteur possède 4 jauges :
- `purity` (**Pureté / Décontamination**) : tant que `purity < 40`, le secteur est irradié et les autres actions y gagnent **×0,65** d’efficacité (incite à décontaminer collectivement d’abord).
- `biosphere` (**Biosphère & Eaux**) : fait revenir la verdure, les nappes d’eau et la faune.
- `refuges` (**Refuges humains**) : fait apparaître les constructions minimalistes et les lumières nocturnes.
- `energy` (**Énergie propre**) : protège le secteur contre les aléas climatiques quotidiens (`energy >= 55` = bouclier actif).

La **vitalité** du secteur est la moyenne pondérée déterministe :  
`vitality = round(purity * 0.30 + biosphere * 0.30 + refuges * 0.20 + energy * 0.20, 2)`.

### Les 5 Actions quotidiennes (*Poser sa pierre*, 1/jour UTC)
| Action (`action_type`) | Coût | Effet principal | Effet secondaire |
| --- | :---: | --- | --- |
| `decontaminate` — **Décontaminer** | 2 pts | `+3.2 Pureté` | `+0.6 Biosphère` (×1.25 si `purity < 40`) |
| `build_refuge` — **Bâtir un refuge** | 2 pts | `+3.0 Refuges` | `+0.6 Énergie` |
| `reseed` — **Réensemencer** | 2 pts | `+3.0 Biosphère` | `+0.8 Pureté` (fait revenir verdure & faune) |
| `purify_water` — **Purifier l’eau & l’air** | 1 pt | `+1.8 Biosphère` | `+1.5 Pureté` (accessible chaque jour) |
| `solar_sanctuary` — **Sanctuaire solaire** | 3 pts | `+3.2 Énergie` | `+1.2 Refuges`, `+1 Sanctuaire 3D` |

### Cycle quotidien UTC (`run_daily_world_tick`)
Exécuté 1 fois par jour à `00:05 UTC` (via `pg_cron` Supabase ou appel serveur) :
1. **Propagation d’oasis :** tout secteur guéri (`vitality >= 65`) transmet `+0.35 Biosphère` et `+0.25 Pureté` à chacun de ses hexagones voisins.
2. **Aléas climatiques quotidiens :** 3 secteurs non protégés (`energy < 55`), sélectionnés de façon 100 % déterministe par empreinte SHA-256 de la date UTC, subissent un aléa (`acid_storm`, `ash_fall`, `heatwave`) qui réduit légèrement `biosphere` ou `purity` (`-1.5` à `-2.5`) et active un indicateur visuel sur le globe jusqu’au lendemain.
3. **Mise à jour des stades de vie :** recalcul automatique de `water_stage`, `vegetation_stage`, `refuge_stage` et `wildlife_stage` (0..3).
4. **Journal de la Terre :** génération déterministe d’une ligne dans `daily_reports`.

---

## 4. Stack technique obligatoire (V2)

- **Frontend :** React + Vite + TypeScript (`strict: true`) + Tailwind CSS v4
- **Globe 3D :** `three` (WebGL pur avec `InstancedMesh`, shaders légers d’atmosphère, contrôles d’orbite/zoom tactiles et souris fluides). *Interdit d’utiliser Google Maps, Mapbox ou des tuiles payantes.*
- **Données géographiques physiques (build/seed uniquement) :** `world-atlas/land-110m.json` + `topojson-client` + `d3-geo` utilisés uniquement pour générer les ~400 centroïdes terrestres sans frontières.
- **Icônes :** `lucide-react`
- **Backend / BDD / Auth / Temps réel :** Supabase (`@supabase/supabase-js`)
- **Déploiement :** Vercel (connecté au dépôt GitHub `capitaineamir100-pixel/terrapulse`)

### Structure cible du dépôt
```text
terrapulse/
├── AGENTS.md
├── supabase/
│   └── migrations/
│       ├── 001_init_terrapulse.sql      # V1 historique (conservée)
│       ├── 002_seed_countries.sql       # V1 historique (conservée)
│       ├── 003_v2_globe_sectors.sql     # V2 : secteurs, pierres, aléas, RPC & Realtime
│       └── 004_seed_sectors.sql         # V2 : ~400 secteurs terrestres + zones irradiées
├── src/
│   ├── lib/
│   │   ├── supabase.ts
│   │   ├── database.types.ts
│   │   ├── v2.types.ts                  # Types miroirs V2 (Sector, StoneLog, etc.)
│   │   ├── v2Constants.ts               # 5 actions V2, ères, biomes, aléas, couleurs
│   │   └── sectorsSeed.ts               # Données miroir locales (aperçu hors-ligne)
│   ├── hooks/
│   │   ├── useAuth.ts
│   │   ├── useWorldData.ts              # (V2 : chargement sectors + Realtime)
│   │   └── useDailyAction.ts            # (V2 : RPC lay_daily_stone + claim_daily_points)
│   ├── components/
│   │   ├── Globe3D.tsx                  # [À bâtir en Phase 2] Globe Three.js vivant
│   │   ├── ActionDrawer.tsx             # Fiche du secteur sélectionné + 5 actions
│   │   ├── TopBar.tsx                   # Renaissance mondiale, Ère, points, série, UTC
│   │   ├── OnboardingModal.tsx          # Choix pseudo + Refuge d’attache sur le globe
│   │   ├── MorningJournal.tsx           # Journal de la Terre + aléas du jour
│   │   └── CharityLedger.tsx            # Registre transparent 90 % ONG / 10 % jeu
│   ├── App.tsx
│   └── main.tsx
```

---

## 5. Règles de sécurité (Base de données & Client)

- **RLS obligatoire** sur toutes les tables (`sectors`, `profiles`, `stones_log`, `daily_reports`, `charity_ledger`).
- **Aucune écriture directe** depuis le client sur les tables de jeu. Toutes les mutations passent exclusivement par des RPC PostgreSQL `SECURITY DEFINER` avec `SET search_path = public` (`setup_sector_profile`, `claim_daily_points`, `lay_daily_stone`).
- Contrainte stricte `UNIQUE (user_id, action_date)` en heure **UTC** sur `stones_log`.
- Aucune clé secrète (`service_role`) côté frontend : uniquement `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`.

---

## 6. Plan d’exécution V2 (pour reprise fluide)

- [x] **Phase 1 — Fondations & Données V2** : `AGENTS.md` V2, génération des ~400 secteurs géodésiques terrestres avec voisins et cratères irradiés, migrations `003_v2_globe_sectors.sql` & `004_seed_sectors.sql`, types TS (`v2.types.ts`), constantes (`v2Constants.ts`), installation de `three`.
- [x] **Phase 2 — Globe 3D Vivant (`Globe3D.tsx`)** : sphère terrestre + océans animés + atmosphère évolutive selon l’Ère + maillage d’hexagones cliquables + zoom/orbite tactile fluide + `InstancedMesh` pour la verdure, les constructions minimalistes lumineuses, les eaux qui reviennent et les animaux (oiseaux en vol + faune de surface) + marqueurs d’aléas climatiques.
- [x] **Phase 3 — Connexion UI & Hooks V2** : basculer `useWorldData`, `useDailyAction`, `ActionDrawer`, `TopBar`, `OnboardingModal`, `MorningJournal` et `App.tsx` sur `sectors` / `lay_daily_stone`, puis supprimer les fichiers V1 obsolètes.
- [ ] **Phase 4 — Mise en production** : exécution de `003` & `004` dans Supabase, activation du cron quotidien `run_daily_world_tick` (00:05 UTC), tests mobile/desktop et déploiement Vercel.
