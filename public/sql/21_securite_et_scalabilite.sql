-- ============================================================
-- 21. SÉCURITÉ, INDEX DE PERFORMANCE & SCALABILITÉ MULTI-ÉCOLES
-- Fichier : sql/21_securite_et_scalabilite.sql
-- À exécuter dans votre console Supabase : SQL Editor
-- ============================================================

-- 1. Index de performance pour supporter des centaines d'écoles et milliers d'élèves/comptes
DO $$
BEGIN
  IF to_regclass('public.ecoles') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_ecoles_nom ON public.ecoles (nom);
  END IF;

  IF to_regclass('public.classes') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_classes_ecole_nom ON public.classes (ecole_id, nom);
    CREATE INDEX IF NOT EXISTS idx_classes_enseignant_id ON public.classes (enseignant_id);
  END IF;

  IF to_regclass('public.profiles') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_profiles_ecole_role ON public.profiles (ecole_id, role);
    CREATE INDEX IF NOT EXISTS idx_profiles_classe_id ON public.profiles (classe_id);
    CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles (role);
    CREATE INDEX IF NOT EXISTS idx_profiles_lower_email ON public.profiles (lower(email));
    CREATE INDEX IF NOT EXISTS idx_profiles_lower_identifiant ON public.profiles (lower(identifiant));
  END IF;

  IF to_regclass('public.eleves') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_eleves_ecole_classe_nom ON public.eleves (ecole_id, classe_id, nom);
    CREATE INDEX IF NOT EXISTS idx_eleves_classe_nom ON public.eleves (classe_id, nom);
  END IF;

  IF to_regclass('public.notes') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_notes_ecole_classe_periode ON public.notes (ecole_id, classe_id, periode);
    CREATE INDEX IF NOT EXISTS idx_notes_eleve_periode ON public.notes (eleve_id, periode);
  END IF;

  IF to_regclass('public.paiements_abonnements') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS idx_paiements_statut_date ON public.paiements_abonnements (statut, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_paiements_ecole_date ON public.paiements_abonnements (ecole_id, created_at DESC);
  END IF;
END $$;

-- 2. Optimiser statistiques_reseau_super_admin() par agrégation groupée (sans sous-requêtes corrélées)
CREATE OR REPLACE FUNCTION public.statistiques_reseau_super_admin()
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
DECLARE
  v_role text;
  v_nb_ecoles bigint := 0;
  v_nb_classes bigint := 0;
  v_nb_eleves bigint := 0;
  v_nb_personnel bigint := 0;
  v_par_ecole json := '[]'::json;
BEGIN
  v_role := public.mon_role();
  IF v_role <> 'super_admin' THEN
    RAISE EXCEPTION 'Accès refusé';
  END IF;

  SELECT COUNT(*) INTO v_nb_ecoles FROM public.ecoles;
  SELECT COUNT(*) INTO v_nb_classes FROM public.classes;
  SELECT COUNT(*) INTO v_nb_eleves FROM public.eleves;
  SELECT COUNT(*) INTO v_nb_personnel
  FROM public.profiles
  WHERE lower(coalesce(role, 'en_attente')) <> 'super_admin'
    AND lower(coalesce(email, '')) <> 'honoreagbodo@gmail.com';

  WITH cl_agg AS (
    SELECT ecole_id, COUNT(*)::bigint AS nb_classes
    FROM public.classes
    GROUP BY ecole_id
  ),
  el_agg AS (
    SELECT ecole_id, COUNT(*)::bigint AS nb_eleves
    FROM public.eleves
    GROUP BY ecole_id
  ),
  pr_agg AS (
    SELECT ecole_id, COUNT(*)::bigint AS nb_personnel
    FROM public.profiles
    WHERE lower(coalesce(role, 'en_attente')) <> 'super_admin'
    GROUP BY ecole_id
  )
  SELECT COALESCE(
    json_agg(
      json_build_object(
        'ecole_id', e.id,
        'nb_classes', COALESCE(c.nb_classes, 0),
        'nb_eleves', COALESCE(el.nb_eleves, 0),
        'nb_personnel', COALESCE(pr.nb_personnel, 0)
      )
      ORDER BY e.nom
    ),
    '[]'::json
  ) INTO v_par_ecole
  FROM public.ecoles e
  LEFT JOIN cl_agg c ON c.ecole_id = e.id
  LEFT JOIN el_agg el ON el.ecole_id = e.id
  LEFT JOIN pr_agg pr ON pr.ecole_id = e.id;

  RETURN json_build_object(
    'nb_ecoles', v_nb_ecoles,
    'nb_classes', v_nb_classes,
    'nb_eleves', v_nb_eleves,
    'nb_personnel', v_nb_personnel,
    'par_ecole', v_par_ecole
  );
END;
$$;

REVOKE ALL ON FUNCTION public.statistiques_reseau_super_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.statistiques_reseau_super_admin() TO authenticated, service_role;

-- 3. Durcir creer_nouvelle_ecole : contrôle de nom valide et normalisation stricte
CREATE OR REPLACE FUNCTION public.creer_nouvelle_ecole(
  p_nom text,
  p_lieu text DEFAULT '',
  p_telephone text DEFAULT '',
  p_iepp text DEFAULT '',
  p_devise text DEFAULT 'F CFA',
  p_dre text DEFAULT ''
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nom_clean text;
  v_ecole public.ecoles;
BEGIN
  v_nom_clean := regexp_replace(trim(upper(coalesce(p_nom, ''))), '\s+', ' ', 'g');
  IF length(v_nom_clean) < 2 OR length(v_nom_clean) > 160 THEN
    RAISE EXCEPTION 'Le nom de l''établissement doit contenir entre 2 et 160 caractères.';
  END IF;

  INSERT INTO public.ecoles (nom, lieu, telephone, iepp, devise, dre)
  VALUES (
    v_nom_clean,
    left(trim(coalesce(p_lieu, '')), 140),
    left(trim(coalesce(p_telephone, '')), 60),
    left(trim(coalesce(p_iepp, '')), 120),
    coalesce(nullif(trim(coalesce(p_devise, '')), ''), 'F CFA'),
    left(trim(coalesce(p_dre, '')), 120)
  )
  RETURNING * INTO v_ecole;

  RETURN row_to_json(v_ecole);
END;
$$;

REVOKE ALL ON FUNCTION public.creer_nouvelle_ecole(text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.creer_nouvelle_ecole(text, text, text, text, text, text) TO anon, authenticated, service_role;
