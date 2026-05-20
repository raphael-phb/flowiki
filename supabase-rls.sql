-- ═══════════════════════════════════════════════════════════════
-- FLOWIKI — Politiques RLS + Trigger création praticien
-- À exécuter dans Supabase SQL Editor AVANT le déploiement
-- ═══════════════════════════════════════════════════════════════

-- Activer RLS sur les trois tables
ALTER TABLE praticiens ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE seances ENABLE ROW LEVEL SECURITY;

-- Politique praticiens : chaque praticien ne voit que sa propre ligne
CREATE POLICY "praticien_self" ON praticiens
FOR ALL USING (auth.uid()::text = id);

-- Politique patients : chaque praticien ne voit que ses patients
CREATE POLICY "patients_own" ON patients
FOR ALL USING (praticien_id = auth.uid()::text);

-- Politique séances : accès via les patients du praticien
CREATE POLICY "seances_own" ON seances
FOR ALL USING (
  patient_id IN (
    SELECT id FROM patients WHERE praticien_id = auth.uid()::text
  )
);

-- ── Trigger : crée automatiquement une ligne praticien à l'inscription ──
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.praticiens (id, email)
  VALUES (NEW.id::TEXT, NEW.email)
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
