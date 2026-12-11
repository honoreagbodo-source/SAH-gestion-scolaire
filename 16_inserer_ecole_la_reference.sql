-- ============================================================
-- 16. INSERTION ET GARANTIE D'ÉCOLE LA RÉFÉRENCE DANS SUPABASE (SANS CONFLIT)
-- ============================================================

DO $$
DECLARE
  v_ecole_id uuid;
BEGIN
  -- 1. Récupérer l'ID si l'école existe déjà
  SELECT id INTO v_ecole_id FROM public.ecoles 
  WHERE nom ILIKE '%RÉFÉRENCE%' OR nom ILIKE '%REFERENCE%' OR id = '00000000-0000-0000-0000-000000000001'
  LIMIT 1;

  IF v_ecole_id IS NOT NULL THEN
    UPDATE public.ecoles
    SET 
      nom = 'ÉCOLE LA RÉFÉRENCE',
      lieu = COALESCE(NULLIF(lieu, ''), 'Lomé, Togo'),
      telephone = COALESCE(NULLIF(telephone, ''), '+228 90 00 00 00'),
      iepp = COALESCE(NULLIF(iepp, ''), 'Lomé Centre'),
      devise = 'Discipline - Travail - Succès [SAH_CONFIG]{"plan":"pro","nom_plan":"Pack Établissement Pro","nb_classes_max":15,"modules":["notes_bulletins","absences","comptabilite"],"statut":"actif","quota_telechargements":999999,"telechargements_consommes":0}',
      dre = COALESCE(NULLIF(dre, ''), 'Maritime')
    WHERE id = v_ecole_id;
  ELSE
    INSERT INTO public.ecoles (id, nom, lieu, telephone, iepp, devise, dre)
    VALUES (
      '00000000-0000-0000-0000-000000000001',
      'ÉCOLE LA RÉFÉRENCE',
      'Lomé, Togo',
      '+228 90 00 00 00',
      'Lomé Centre',
      'Discipline - Travail - Succès [SAH_CONFIG]{"plan":"pro","nom_plan":"Pack Établissement Pro","nb_classes_max":15,"modules":["notes_bulletins","absences","comptabilite"],"statut":"actif","quota_telechargements":999999,"telechargements_consommes":0}',
      'Maritime'
    );
    v_ecole_id := '00000000-0000-0000-0000-000000000001';
  END IF;

  -- 2. Classe CM2 A
  IF NOT EXISTS (SELECT 1 FROM public.classes WHERE ecole_id = v_ecole_id AND (nom = 'CM2 A' OR id = 'c1a55e00-0000-4000-a000-000000000001')) THEN
    INSERT INTO public.classes (id, ecole_id, nom, niveau_base, annee_scolaire)
    VALUES ('c1a55e00-0000-4000-a000-000000000001', v_ecole_id, 'CM2 A', 'CM2', '2026-2027')
    ON CONFLICT DO NOTHING;
  END IF;
END $$;

-- 3. Assurer que la lecture des écoles est publique
DROP POLICY IF EXISTS "lecture_publique_ecoles" ON public.ecoles;
CREATE POLICY "lecture_publique_ecoles" ON public.ecoles FOR SELECT USING (true);
