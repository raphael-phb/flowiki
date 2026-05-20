# Guide de déploiement — NoteAcupuncture
## De zéro à en ligne en moins de 2 heures

---

## ÉTAPE 1 — Créer la base de données Supabase (15 min)

1. Va sur https://supabase.com → "Start your project" → connecte avec GitHub
2. Crée un nouveau projet (nom : `noteacupuncture`, choisis la région Europe West)
3. Note ton mot de passe de base de données (tu en auras besoin plus tard)
4. Une fois le projet créé, va dans **SQL Editor** et exécute ce script :

```sql
-- Table des praticiens (extensible multi-compte en V2)
CREATE TABLE praticiens (
  id TEXT PRIMARY KEY DEFAULT 'default',
  nom TEXT,
  email TEXT,
  ecole TEXT DEFAULT 'MTC classique',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

INSERT INTO praticiens (id) VALUES ('default') ON CONFLICT DO NOTHING;

-- Table des patients
CREATE TABLE patients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  praticien_id TEXT REFERENCES praticiens(id) DEFAULT 'default',
  prenom TEXT NOT NULL,
  email TEXT NOT NULL,
  fiche_cumulative TEXT,          -- résumé vivant mis à jour après chaque séance
  nombre_seances INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(praticien_id, email)     -- un patient = un email par praticien
);

-- Table des séances
CREATE TABLE seances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  patient_id UUID REFERENCES patients(id) ON DELETE CASCADE,
  note_praticien TEXT,            -- note clinique structurée
  email_patient TEXT,             -- email envoyé au patient
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Fonction pour incrémenter le compteur de séances
CREATE OR REPLACE FUNCTION increment(x INTEGER)
RETURNS INTEGER AS $$
  SELECT x + 1
$$ LANGUAGE SQL;

-- Index pour les requêtes fréquentes
CREATE INDEX idx_patients_email ON patients(email);
CREATE INDEX idx_seances_patient ON seances(patient_id);
CREATE INDEX idx_seances_date ON seances(created_at DESC);
```

5. Va dans **Settings > API** et note :
   - `Project URL` → c'est ta `NEXT_PUBLIC_SUPABASE_URL`
   - `service_role` key → c'est ta `SUPABASE_SERVICE_KEY` (⚠️ ne jamais la partager)

---

## ÉTAPE 2 — Configurer Resend pour l'envoi d'emails (10 min)

1. Va sur https://resend.com → crée un compte gratuit
2. Dans **Domains**, clique "Add Domain" et entre ton domaine (ex: `tondomaine.fr`)
   - Si tu n'as pas de domaine : achète `noteacupuncture.fr` sur OVH (~7€/an)
   - Ajoute les enregistrements DNS indiqués par Resend chez ton registrar
   - La vérification prend 5-30 minutes
3. Dans **API Keys**, crée une clé → note-la (`re_XXXXX`)
4. Dans `.env.local`, mets `RESEND_FROM_EMAIL=contact@tondomaine.fr`

---

## ÉTAPE 3 — Clé API Mistral (5 min)

1. Va sur https://console.mistral.ai → crée un compte
2. **API Keys** → "Create new key" → copie la clé
3. Pour l'instant tu es sur le tier gratuit (usage personnel)
4. Quand tu as tes premiers clients payants → va dans Billing → ajoute une carte
   Le modèle ne change pas, juste le tier → même clé, même code

---

## ÉTAPE 4 — Clé API OpenAI Whisper (5 min)

1. Va sur https://platform.openai.com → crée un compte
2. **API Keys** → "Create new secret key" → copie la clé
3. Ajoute 5€ de crédit (largement suffisant pour 6 mois de dictées)
4. Coût réel : ~0.006$ par minute d'audio — négligeable

---

## ÉTAPE 5 — Déployer sur Vercel (20 min)

1. **Installe Node.js** si ce n'est pas fait : https://nodejs.org (version LTS)

2. **Installe les dépendances** dans le dossier du projet :
```bash
npm install
```

3. **Teste en local** :
```bash
# Copie le fichier d'exemple
cp .env.local.example .env.local
# Remplis les vraies valeurs dans .env.local
# Lance le serveur
npm run dev
```
Ouvre http://localhost:3000 — l'app doit s'afficher.

4. **Crée un compte Vercel** : https://vercel.com → connecte avec GitHub

5. **Pousse le code sur GitHub** :
```bash
# Dans le dossier du projet
git init
git add .
git commit -m "Initial commit — NoteAcupuncture MVP"
# Crée un repo sur github.com puis :
git remote add origin https://github.com/TON_USERNAME/noteacupuncture.git
git push -u origin main
```

6. **Importe sur Vercel** :
   - Clique "Add New Project" → sélectionne ton repo GitHub
   - Framework Preset : Next.js (détecté automatiquement)
   - Dans **Environment Variables**, ajoute chaque ligne de ton `.env.local`
   - Clique "Deploy"

7. **Ton URL** sera du type `noteacupuncture.vercel.app`
   - Pour un domaine custom : Vercel > Settings > Domains → ajoute `app.tondomaine.fr`

---

## ÉTAPE 6 — Test final (10 min)

1. Ouvre ton URL Vercel
2. Clique l'engrenage → remplis tes paramètres praticien → Enregistrer
3. Entre un prénom et email patient fictif
4. Tape quelques notes de séance dans le champ libre
5. Clique "Générer" → vérifie que les deux documents apparaissent
6. Vérifie l'email en cliquant "Confirmer et envoyer" (avec ton propre email en test)

---

## RÉSUMÉ DES COÛTS MENSUELS

| Service | Usage | Coût |
|---------|-------|------|
| Vercel | Hébergement | Gratuit |
| Supabase | Base de données | Gratuit (jusqu'à 50k lignes) |
| Mistral | Génération IA | ~0,003€/séance → ~0,25€ pour 80 séances |
| Resend | Emails | Gratuit (3 000 emails/mois) |
| Whisper | Transcription | ~0,006$/min → négligeable |
| **TOTAL** | **1 praticien actif** | **< 1€/mois** |

---

## PASSAGE À L'ÉCHELLE (quand tu as 10+ clients)

- Supabase : passe au plan Pro à 25$/mois quand tu approches 50k lignes
- Mistral : active le billing — le prix reste ~0,003€/séance
- Vercel : le plan gratuit couvre largement 100 utilisateurs simultanés

---

## QUESTIONS FRÉQUENTES

**"L'acupuncteur voit les séances des autres patients ?"**
Non — chaque patient est lié à un `praticien_id`. En V1 c'est `'default'` (un seul praticien). Pour le multi-compte, il faudra ajouter un système d'authentification (Supabase Auth — prévu en V2).

**"Les données sont sécurisées ?"**
Supabase héberge en Europe (AWS Frankfurt). Les données ne passent jamais côté client — toutes les requêtes DB se font server-side via la `service_role` key. Ajoute une mention dans tes CGU que les données transitent via Mistral AI (modèles hébergés en Europe).

**"Comment je facture mes clients ?"**
En V1 : virement mensuel ou Stripe manuellement. La V2 peut intégrer Stripe directement.
