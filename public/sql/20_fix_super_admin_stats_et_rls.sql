-- ============================================================
-- 20. CORRECTION STATISTIQUES CRÉATEUR (SUPER ADMIN) & RLS
-- Fichier : sql/20_fix_super_admin_stats_et_rls.sql
-- À exécuter dans votre console Supabase : SQL Editor
-- ============================================================

-- 1. Garantir que public.mon_role() reconnaît toujours honoreagbodo@gmail.com
--    dès que son JWT Supabase Auth est valide, même si public.profiles avait un écart d'ID.
CREATE OR REPLACE FUNCTION public.mon_role()
RETURNS text
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT CASE
    WHEN lower(coalesce(auth.jwt() ->> 'email', '')) = 'honoreagbodo@gmail.com' THEN 'super_admin'
    ELSE COALESCE((SELECT role FROM public.profiles WHERE id = auth.uid()), 'en_attente')
  END;
$$;

REVOKE ALL ON FUNCTION public.mon_role() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.mon_role() TO authenticated, service_role;

-- 2. Synchroniser le profil public.profiles du Créateur avec son vrai ID auth.users
DO $$
DECLARE
  v_auth_id uuid;
BEGIN
  SELECT id INTO v_auth_id
  FROM auth.users
  WHERE lower(coalesce(email, '')) = 'honoreagbodo@gmail.com'
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_auth_id IS NOT NULL THEN
    -- Supprimer d'éventuelles lignes doublons obsolètes portant un autre UUID
    DELETE FROM public.profiles
    WHERE (lower(coalesce(email, '')) = 'honoreagbodo@gmail.com' OR lower(coalesce(identifiant, '')) = 'honore')
      AND id <> v_auth_id;

    INSERT INTO public.profiles (
      id, email, identifiant, nom_complet, role, demande_role, ecole_id, classe_id, titre
    )
    VALUES (
      v_auth_id,
      'honoreagbodo@gmail.com',
      'honore',
      'HONORÉ AGBODO',
      'super_admin',
      'super_admin',
      NULL,
      NULL,
      'M.'
    )
    ON CONFLICT (id) DO UPDATE SET
      email = 'honoreagbodo@gmail.com',
      identifiant = 'honore',
      role = 'super_admin',
      demande_role = 'super_admin',
      ecole_id = NULL,
      classe_id = NULL;
  ELSE
    UPDATE public.profiles
    SET
      role = 'super_admin',
      demande_role = 'super_admin',
      ecole_id = NULL,
      classe_id = NULL,
      identifiant = 'honore',
      email = 'honoreagbodo@gmail.com'
    WHERE lower(coalesce(email, '')) = 'honoreagbodo@gmail.com'
       OR lower(coalesce(identifiant, '')) = 'honore';
  END IF;
END $$;

-- 3. RPC sécurisée pour les statistiques globales et par école du Créateur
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

  SELECT COALESCE(
    json_agg(
      json_build_object(
        'ecole_id', e.id,
        'nb_classes', (SELECT COUNT(*) FROM public.classes c WHERE c.ecole_id = e.id),
        'nb_eleves', (SELECT COUNT(*) FROM public.eleves el WHERE el.ecole_id = e.id),
        'nb_personnel', (
          SELECT COUNT(*) FROM public.profiles p
          WHERE p.ecole_id = e.id
            AND lower(coalesce(p.role, 'en_attente')) <> 'super_admin'
        )
      )
    ),
    '[]'::json
  ) INTO v_par_ecole
  FROM public.ecoles e;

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
