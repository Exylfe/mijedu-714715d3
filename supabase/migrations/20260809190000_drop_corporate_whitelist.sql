-- Decommission the Corporate Whitelist feature (mijedu-admin-sidebar-cleanup B1)
-- Feature is unused: 0 rows in production, no client code calls consume_corporate_code
-- after the frontend removal. Drop the function first (it depends on the table via %ROWTYPE).

DROP FUNCTION IF EXISTS public.consume_corporate_code(text, text);
DROP TABLE IF EXISTS public.corporate_whitelist;
