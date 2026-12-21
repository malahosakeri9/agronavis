-- AgroNavis: AI-Based Crop Disease Detection and Farm Advisory Platform
-- Migration 001: Initial PostgreSQL Schema

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Farmers (Profiles linked 1:1 with auth.users)
CREATE TABLE IF NOT EXISTS public.farmers (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name text NOT NULL DEFAULT '',
    email text,
    phone text,
    preferred_language text NOT NULL DEFAULT 'en' CHECK (preferred_language IN ('en', 'hi', 'bn', 'kn', 'te', 'ta', 'ml')),
    state text DEFAULT 'Karnataka',
    district text DEFAULT 'Davanagere',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Farms
CREATE TABLE IF NOT EXISTS public.farms (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name text NOT NULL,
    state text NOT NULL,
    district text NOT NULL,
    village text,
    total_area_ha numeric(10, 4) NOT NULL DEFAULT 1.0 CHECK (total_area_ha >= 0),
    latitude numeric(9, 6),
    longitude numeric(9, 6),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_farms_user_id ON public.farms(user_id);

-- 3. Fields (GeoJSON polygons + Turf.js calculated area)
CREATE TABLE IF NOT EXISTS public.fields (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name text NOT NULL,
    boundary_geojson jsonb NOT NULL,
    centroid_lat numeric(9, 6),
    centroid_lng numeric(9, 6),
    area_hectares numeric(10, 4) NOT NULL DEFAULT 0 CHECK (area_hectares >= 0),
    area_acres numeric(10, 4) NOT NULL DEFAULT 0 CHECK (area_acres >= 0),
    soil_type text DEFAULT 'Loamy',
    irrigation_type text DEFAULT 'Rainfed',
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_fields_farm_id ON public.fields(farm_id);
CREATE INDEX IF NOT EXISTS idx_fields_user_id ON public.fields(user_id);

-- 4. Crops
CREATE TABLE IF NOT EXISTS public.crops (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
    field_id uuid REFERENCES public.fields(id) ON DELETE SET NULL,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    crop_name text NOT NULL,
    variety text,
    season text DEFAULT 'Kharif',
    sowing_date date NOT NULL,
    expected_harvest_date date,
    area_hectares numeric(10, 4) NOT NULL DEFAULT 1.0 CHECK (area_hectares > 0),
    status text NOT NULL DEFAULT 'active' CHECK (status IN ('planned', 'active', 'harvested')),
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crops_farm_id ON public.crops(farm_id);
CREATE INDEX IF NOT EXISTS idx_crops_user_id ON public.crops(user_id);

-- 5. Equipment
CREATE TABLE IF NOT EXISTS public.equipment (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    name text NOT NULL,
    category text NOT NULL,
    quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 0),
    condition text NOT NULL DEFAULT 'good' CHECK (condition IN ('excellent', 'good', 'needs_repair', 'out_of_service')),
    notes text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_equipment_farm_id ON public.equipment(farm_id);
CREATE INDEX IF NOT EXISTS idx_equipment_user_id ON public.equipment(user_id);

-- 6. Soil Records
CREATE TABLE IF NOT EXISTS public.soil_records (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
    field_id uuid REFERENCES public.fields(id) ON DELETE SET NULL,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    state text,
    district text,
    nitrogen_kg_ha numeric(8, 2) NOT NULL,
    phosphorus_kg_ha numeric(8, 2) NOT NULL,
    potassium_kg_ha numeric(8, 2) NOT NULL,
    ph numeric(4, 2) NOT NULL CHECK (ph >= 0 AND ph <= 14),
    organic_carbon_pct numeric(5, 2),
    source text NOT NULL DEFAULT 'district_estimate' CHECK (source IN ('district_estimate', 'lab_test', 'manual')),
    recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_soil_records_farm_id ON public.soil_records(farm_id);
CREATE INDEX IF NOT EXISTS idx_soil_records_user_id ON public.soil_records(user_id);

-- 7. Yields
CREATE TABLE IF NOT EXISTS public.yields (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
    field_id uuid REFERENCES public.fields(id) ON DELETE SET NULL,
    crop_id uuid REFERENCES public.crops(id) ON DELETE SET NULL,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    crop_name text NOT NULL,
    season text DEFAULT 'Kharif',
    harvest_year integer NOT NULL,
    area_hectares numeric(10, 4) NOT NULL CHECK (area_hectares > 0),
    actual_yield_tonnes numeric(10, 3),
    estimated_yield_tonnes numeric(10, 3),
    notes text,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_yields_farm_id ON public.yields(farm_id);
CREATE INDEX IF NOT EXISTS idx_yields_user_id ON public.yields(user_id);

-- 8. Farm Tasks (Auto-generated Crop Task Timeline)
CREATE TABLE IF NOT EXISTS public.farm_tasks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    farm_id uuid NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
    crop_id uuid REFERENCES public.crops(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title text NOT NULL,
    task_type text NOT NULL CHECK (task_type IN ('sowing', 'irrigation', 'fertilizer', 'scouting', 'harvesting', 'general')),
    due_date date NOT NULL,
    status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'skipped')),
    priority text NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
    description text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_farm_tasks_farm_id ON public.farm_tasks(farm_id);
CREATE INDEX IF NOT EXISTS idx_farm_tasks_crop_id ON public.farm_tasks(crop_id);
CREATE INDEX IF NOT EXISTS idx_farm_tasks_user_id ON public.farm_tasks(user_id);

-- 9. Crop Diseases Reference Catalog (19 crops, 86 classes)
CREATE TABLE IF NOT EXISTS public.crop_diseases (
    id integer PRIMARY KEY,
    class_index integer UNIQUE NOT NULL,
    class_key text UNIQUE NOT NULL,
    crop_name text NOT NULL,
    disease_name text NOT NULL,
    is_healthy boolean NOT NULL DEFAULT false,
    severity text NOT NULL DEFAULT 'Medium',
    pathogen_type text NOT NULL DEFAULT 'Fungal',
    symptoms text NOT NULL,
    treatment text NOT NULL,
    prevention text NOT NULL,
    organic_remedy text NOT NULL DEFAULT '',
    chemical_remedy text NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_crop_diseases_crop_name ON public.crop_diseases(crop_name);

-- 10. District Soil Data Reference Catalog (162 districts across 5 Indian states)
CREATE TABLE IF NOT EXISTS public.district_soil_data (
    id serial PRIMARY KEY,
    state text NOT NULL,
    district text NOT NULL,
    nitrogen_kg_ha numeric(8, 2) NOT NULL,
    phosphorus_kg_ha numeric(8, 2) NOT NULL,
    potassium_kg_ha numeric(8, 2) NOT NULL,
    ph numeric(4, 2) NOT NULL,
    soil_type text NOT NULL,
    n_status text NOT NULL,
    p_status text NOT NULL,
    k_status text NOT NULL,
    ph_status text NOT NULL,
    latitude numeric(9, 6) NOT NULL,
    longitude numeric(9, 6) NOT NULL,
    UNIQUE (state, district)
);
CREATE INDEX IF NOT EXISTS idx_district_soil_state ON public.district_soil_data(state);

-- 11. Crop Scans (AI Disease Detection History & Offline Sync)
CREATE TABLE IF NOT EXISTS public.crop_scans (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    farm_id uuid REFERENCES public.farms(id) ON DELETE SET NULL,
    field_id uuid REFERENCES public.fields(id) ON DELETE SET NULL,
    client_scan_id text,
    crop_name text NOT NULL,
    disease_name text NOT NULL,
    class_key text NOT NULL,
    confidence numeric(5, 4) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
    low_confidence_warning boolean NOT NULL DEFAULT false,
    inference_mode text NOT NULL DEFAULT 'online' CHECK (inference_mode IN ('online', 'offline_onnx')),
    clip_plant_score numeric(5, 4),
    treatment_summary text,
    image_preview_data text,
    synced_from_offline boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_crop_scans_user_id ON public.crop_scans(user_id);
CREATE INDEX IF NOT EXISTS idx_crop_scans_created_at ON public.crop_scans(created_at DESC);

-- 12. Community Posts
CREATE TABLE IF NOT EXISTS public.community_posts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    author_name text NOT NULL,
    author_location text,
    title text NOT NULL,
    content text NOT NULL,
    crop_tag text,
    disease_tag text,
    scan_id uuid REFERENCES public.crop_scans(id) ON DELETE SET NULL,
    likes_count integer NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_community_posts_user_id ON public.community_posts(user_id);
CREATE INDEX IF NOT EXISTS idx_community_posts_created_at ON public.community_posts(created_at DESC);

-- 13. Community Comments
CREATE TABLE IF NOT EXISTS public.community_comments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    author_name text NOT NULL,
    content text NOT NULL,
    is_expert_tip boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_community_comments_post_id ON public.community_comments(post_id);
CREATE INDEX IF NOT EXISTS idx_community_comments_user_id ON public.community_comments(user_id);

-- Automatic updated_at trigger function in private schema (security best practice)
CREATE SCHEMA IF NOT EXISTS private;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

GRANT EXECUTE ON FUNCTION private.set_updated_at() TO authenticated;

CREATE OR REPLACE TRIGGER trg_farmers_updated_at
    BEFORE UPDATE ON public.farmers
    FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE OR REPLACE TRIGGER trg_farms_updated_at
    BEFORE UPDATE ON public.farms
    FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE OR REPLACE TRIGGER trg_fields_updated_at
    BEFORE UPDATE ON public.fields
    FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE OR REPLACE TRIGGER trg_crops_updated_at
    BEFORE UPDATE ON public.crops
    FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE OR REPLACE TRIGGER trg_equipment_updated_at
    BEFORE UPDATE ON public.equipment
    FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE OR REPLACE TRIGGER trg_farm_tasks_updated_at
    BEFORE UPDATE ON public.farm_tasks
    FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

CREATE OR REPLACE TRIGGER trg_community_posts_updated_at
    BEFORE UPDATE ON public.community_posts
    FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();
