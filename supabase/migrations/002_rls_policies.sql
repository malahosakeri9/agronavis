-- AgroNavis: Migration 002 - Row Level Security (RLS) Policies & Grants

-- Grant schema and table access explicitly for Supabase Data API
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON public.crop_diseases, public.district_soil_data TO anon, authenticated;
GRANT SELECT ON public.community_posts, public.community_comments TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.community_posts, public.community_comments TO authenticated;

GRANT SELECT, INSERT, UPDATE ON public.farmers TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON
    public.farms,
    public.fields,
    public.crops,
    public.equipment,
    public.soil_records,
    public.yields,
    public.farm_tasks,
    public.crop_scans
TO authenticated;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

-- Enable RLS on ALL tables in public schema
ALTER TABLE public.farmers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farms ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.equipment ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.soil_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.yields ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.farm_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crop_diseases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.district_soil_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.crop_scans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_comments ENABLE ROW LEVEL SECURITY;

-- Farmers (profiles)
CREATE POLICY "farmers_select_own" ON public.farmers
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = id);

CREATE POLICY "farmers_insert_own" ON public.farmers
    FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = id);

CREATE POLICY "farmers_update_own" ON public.farmers
    FOR UPDATE TO authenticated
    USING ((select auth.uid()) = id)
    WITH CHECK ((select auth.uid()) = id);

-- Farms
CREATE POLICY "farms_select_own" ON public.farms
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

CREATE POLICY "farms_insert_own" ON public.farms
    FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "farms_update_own" ON public.farms
    FOR UPDATE TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "farms_delete_own" ON public.farms
    FOR DELETE TO authenticated
    USING ((select auth.uid()) = user_id);

-- Fields
CREATE POLICY "fields_select_own" ON public.fields
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

CREATE POLICY "fields_insert_own" ON public.fields
    FOR INSERT TO authenticated
    WITH CHECK (
        (select auth.uid()) = user_id
        AND EXISTS (
            SELECT 1 FROM public.farms f
            WHERE f.id = farm_id AND f.user_id = (select auth.uid())
        )
    );

CREATE POLICY "fields_update_own" ON public.fields
    FOR UPDATE TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK (
        (select auth.uid()) = user_id
        AND EXISTS (
            SELECT 1 FROM public.farms f
            WHERE f.id = farm_id AND f.user_id = (select auth.uid())
        )
    );

CREATE POLICY "fields_delete_own" ON public.fields
    FOR DELETE TO authenticated
    USING ((select auth.uid()) = user_id);

-- Crops
CREATE POLICY "crops_select_own" ON public.crops
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

CREATE POLICY "crops_insert_own" ON public.crops
    FOR INSERT TO authenticated
    WITH CHECK (
        (select auth.uid()) = user_id
        AND EXISTS (
            SELECT 1 FROM public.farms f
            WHERE f.id = farm_id AND f.user_id = (select auth.uid())
        )
    );

CREATE POLICY "crops_update_own" ON public.crops
    FOR UPDATE TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "crops_delete_own" ON public.crops
    FOR DELETE TO authenticated
    USING ((select auth.uid()) = user_id);

-- Equipment
CREATE POLICY "equipment_select_own" ON public.equipment
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

CREATE POLICY "equipment_insert_own" ON public.equipment
    FOR INSERT TO authenticated
    WITH CHECK (
        (select auth.uid()) = user_id
        AND EXISTS (
            SELECT 1 FROM public.farms f
            WHERE f.id = farm_id AND f.user_id = (select auth.uid())
        )
    );

CREATE POLICY "equipment_update_own" ON public.equipment
    FOR UPDATE TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "equipment_delete_own" ON public.equipment
    FOR DELETE TO authenticated
    USING ((select auth.uid()) = user_id);

-- Soil Records
CREATE POLICY "soil_records_select_own" ON public.soil_records
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

CREATE POLICY "soil_records_insert_own" ON public.soil_records
    FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "soil_records_update_own" ON public.soil_records
    FOR UPDATE TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "soil_records_delete_own" ON public.soil_records
    FOR DELETE TO authenticated
    USING ((select auth.uid()) = user_id);

-- Yields
CREATE POLICY "yields_select_own" ON public.yields
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

CREATE POLICY "yields_insert_own" ON public.yields
    FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "yields_update_own" ON public.yields
    FOR UPDATE TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "yields_delete_own" ON public.yields
    FOR DELETE TO authenticated
    USING ((select auth.uid()) = user_id);

-- Farm Tasks
CREATE POLICY "farm_tasks_select_own" ON public.farm_tasks
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

CREATE POLICY "farm_tasks_insert_own" ON public.farm_tasks
    FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "farm_tasks_update_own" ON public.farm_tasks
    FOR UPDATE TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "farm_tasks_delete_own" ON public.farm_tasks
    FOR DELETE TO authenticated
    USING ((select auth.uid()) = user_id);

-- Crop Scans
CREATE POLICY "crop_scans_select_own" ON public.crop_scans
    FOR SELECT TO authenticated
    USING ((select auth.uid()) = user_id);

CREATE POLICY "crop_scans_insert_own" ON public.crop_scans
    FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "crop_scans_update_own" ON public.crop_scans
    FOR UPDATE TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "crop_scans_delete_own" ON public.crop_scans
    FOR DELETE TO authenticated
    USING ((select auth.uid()) = user_id);

-- Reference Catalogs (Public Read-Only)
CREATE POLICY "crop_diseases_public_read" ON public.crop_diseases
    FOR SELECT TO anon, authenticated
    USING (true);

CREATE POLICY "district_soil_data_public_read" ON public.district_soil_data
    FOR SELECT TO anon, authenticated
    USING (true);

-- Community Posts & Comments (Public Read, Authenticated Author Write)
CREATE POLICY "community_posts_public_read" ON public.community_posts
    FOR SELECT TO anon, authenticated
    USING (true);

CREATE POLICY "community_posts_insert_own" ON public.community_posts
    FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "community_posts_update_own" ON public.community_posts
    FOR UPDATE TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "community_posts_delete_own" ON public.community_posts
    FOR DELETE TO authenticated
    USING ((select auth.uid()) = user_id);

CREATE POLICY "community_comments_public_read" ON public.community_comments
    FOR SELECT TO anon, authenticated
    USING (true);

CREATE POLICY "community_comments_insert_own" ON public.community_comments
    FOR INSERT TO authenticated
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "community_comments_update_own" ON public.community_comments
    FOR UPDATE TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

CREATE POLICY "community_comments_delete_own" ON public.community_comments
    FOR DELETE TO authenticated
    USING ((select auth.uid()) = user_id);
