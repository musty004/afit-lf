-- New team roles. Kept in their own file: Postgres needs new enum values committed before they are used.
--   maintenance: runs Campus Issues only.
--   analyst:     reads the dashboard's numbers only. Never sees contact details.
alter type public.staff_role add value if not exists 'maintenance';
alter type public.staff_role add value if not exists 'analyst';
