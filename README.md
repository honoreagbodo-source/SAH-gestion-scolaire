# SAH — Gestion Scolaire (version web / Supabase)

## Où en est-on ?
**Phase 1 livrée** : base de données + authentification + page de connexion.
Restent à faire : Phase 2 (écoles/classes/élèves), Phase 3 (saisie des notes), Phase 4 (rapports et bulletins).

## Étape 1 — Créer les tables dans Supabase
1. Va sur ton projet : https://supabase.com/dashboard/project/zvrhylsllyeuoxgzvpoo
2. Ouvre **SQL Editor** (menu de gauche).
3. Colle le contenu de `sql/01_schema.sql`, clique **Run**.
4. Colle ensuite le contenu de `sql/02_securite_rls.sql`, clique **Run**.
5. Pour débloquer la création autonome d'écoles à l'inscription (directeurs & solo), colle et exécute `sql/11_fix_rls_creation_ecoles.sql`, clique **Run**.

## Étape 2 — Récupérer ta clé publique
1. Va dans **Project Settings > API**.
2. Copie la valeur **anon public**.
3. Colle-la dans `js/supabaseClient.js` à la place de `COLLE_ICI_TA_CLE_ANON_PUBLIC`.

## Étape 3 — Créer ton premier compte (toi, en super_admin)
1. Dans Supabase : **Authentication > Users > Add user** (renseigne un e-mail + mot de passe).
2. Copie l'**UID** généré pour cet utilisateur.
3. Dans **SQL Editor**, exécute (en remplaçant l'UID) :
```sql
insert into profiles (id, role, nom_complet)
values ('COLLE-L-UID-ICI', 'super_admin', 'Ton Nom');
```

## Étape 4 — Tester la page
Ouvre `index.html` dans un navigateur (ou héberge le dossier sur Netlify/Vercel/GitHub Pages —
gratuit, il suffit de glisser-déposer le dossier). Connecte-toi avec l'e-mail/mot de passe créés à l'étape 3.

## Comment seront créés les comptes enseignants (Phase 2)
Un directeur ou super_admin créera un compte Supabase Auth pour chaque enseignant (ou classe/matière
au collège), puis lui associera une ligne dans `profiles` avec `role='enseignant'`, `ecole_id`,
`classe_id` et éventuellement `matiere`. Cela remplace les mots de passe par classe de l'ancien système :
chaque enseignant a désormais son propre compte, et ne voit que sa classe (grâce à la sécurité RLS
déjà en place).

## Différences importantes avec l'ancienne version Apps Script
- Il n'y a plus de génération de PDF via Google Sheets. Les bulletins seront des pages HTML
  imprimables (bouton "Imprimer" → "Enregistrer en PDF" du navigateur), Phase 4.
- Les mots de passe par classe/matière sont remplacés par de vrais comptes (plus sécurisé,
  traçable, et récupérable en cas d'oubli).
- Toute la logique métier (matières par niveau, coefficients, pôles) sera reprise telle quelle
  en JavaScript côté site, pas besoin de la recréer.
