-- Read-only catalog export. Contains object definitions and configuration only;
-- no application table rows, auth users, storage objects, credentials, or JWTs.
SELECT jsonb_pretty(
  jsonb_build_object(
    'format', 'mijedu-live-catalog-v1',
    'generated_at', now(),
    'database', current_database(),
    'server_version', current_setting('server_version'),
    'server_version_num', current_setting('server_version_num'),
    'tables', (
      SELECT jsonb_agg(jsonb_build_object(
        'schema', n.nspname,
        'name', c.relname,
        'kind', c.relkind,
        'owner', owner.rolname,
        'persistence', c.relpersistence,
        'rls_enabled', c.relrowsecurity,
        'rls_forced', c.relforcerowsecurity,
        'acl', c.relacl
      ) ORDER BY n.nspname, c.relname)
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_roles owner ON owner.oid = c.relowner
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p')
    ),
    'columns', (
      SELECT jsonb_agg(jsonb_build_object(
        'schema', n.nspname,
        'table', c.relname,
        'position', a.attnum,
        'name', a.attname,
        'type', format_type(a.atttypid, a.atttypmod),
        'not_null', a.attnotnull,
        'default', pg_get_expr(d.adbin, d.adrelid),
        'identity', a.attidentity,
        'generated', a.attgenerated,
        'collation', CASE WHEN a.attcollation <> t.typcollation THEN coll.collname END,
        'acl', a.attacl
      ) ORDER BY n.nspname, c.relname, a.attnum)
      FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_type t ON t.oid = a.atttypid
      LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
      LEFT JOIN pg_collation coll ON coll.oid = a.attcollation
      WHERE n.nspname = 'public'
        AND c.relkind IN ('r', 'p')
        AND a.attnum > 0
        AND NOT a.attisdropped
    ),
    'constraints', (
      SELECT jsonb_agg(jsonb_build_object(
        'schema', n.nspname,
        'table', c.relname,
        'name', con.conname,
        'type', con.contype,
        'definition', pg_get_constraintdef(con.oid, true),
        'deferrable', con.condeferrable,
        'deferred', con.condeferred,
        'validated', con.convalidated
      ) ORDER BY n.nspname, c.relname, con.conname)
      FROM pg_constraint con
      JOIN pg_class c ON c.oid = con.conrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
    ),
    'indexes', (
      SELECT jsonb_agg(jsonb_build_object(
        'schema', n.nspname,
        'table', table_c.relname,
        'name', index_c.relname,
        'definition', pg_get_indexdef(index_c.oid),
        'valid', i.indisvalid,
        'ready', i.indisready
      ) ORDER BY n.nspname, table_c.relname, index_c.relname)
      FROM pg_index i
      JOIN pg_class index_c ON index_c.oid = i.indexrelid
      JOIN pg_class table_c ON table_c.oid = i.indrelid
      JOIN pg_namespace n ON n.oid = table_c.relnamespace
      WHERE n.nspname = 'public'
    ),
    'sequences', (
      SELECT jsonb_agg(jsonb_build_object(
        'schema', n.nspname,
        'name', c.relname,
        'start', s.seqstart,
        'minimum', s.seqmin,
        'maximum', s.seqmax,
        'increment', s.seqincrement,
        'cache', s.seqcache,
        'cycles', s.seqcycle,
        'owned_by_table', owned.relname,
        'owned_by_column', a.attname
      ) ORDER BY n.nspname, c.relname)
      FROM pg_sequence s
      JOIN pg_class c ON c.oid = s.seqrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      LEFT JOIN pg_depend dep ON dep.objid = c.oid AND dep.deptype IN ('a', 'i')
      LEFT JOIN pg_class owned ON owned.oid = dep.refobjid
      LEFT JOIN pg_attribute a ON a.attrelid = dep.refobjid AND a.attnum = dep.refobjsubid
      WHERE n.nspname = 'public'
    ),
    'enum_types', (
      SELECT jsonb_agg(jsonb_build_object(
        'schema', n.nspname,
        'name', t.typname,
        'labels', (
          SELECT jsonb_agg(e.enumlabel ORDER BY e.enumsortorder)
          FROM pg_enum e WHERE e.enumtypid = t.oid
        )
      ) ORDER BY n.nspname, t.typname)
      FROM pg_type t
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public' AND t.typtype = 'e'
    ),
    'table_grants', (
      SELECT jsonb_agg(jsonb_build_object(
        'schema', n.nspname,
        'table', c.relname,
        'grantee', COALESCE(grantee.rolname, 'PUBLIC'),
        'grantor', grantor.rolname,
        'privilege', acl.privilege_type,
        'grantable', acl.is_grantable
      ) ORDER BY n.nspname, c.relname, COALESCE(grantee.rolname, 'PUBLIC'), acl.privilege_type)
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      CROSS JOIN LATERAL aclexplode(c.relacl) acl
      LEFT JOIN pg_roles grantee ON grantee.oid = acl.grantee
      JOIN pg_roles grantor ON grantor.oid = acl.grantor
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p', 'v', 'm', 'S')
    ),
    'column_grants', (
      SELECT jsonb_agg(jsonb_build_object(
        'schema', n.nspname,
        'table', c.relname,
        'column', a.attname,
        'grantee', COALESCE(grantee.rolname, 'PUBLIC'),
        'grantor', grantor.rolname,
        'privilege', acl.privilege_type,
        'grantable', acl.is_grantable
      ) ORDER BY n.nspname, c.relname, a.attname, COALESCE(grantee.rolname, 'PUBLIC'), acl.privilege_type)
      FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      CROSS JOIN LATERAL aclexplode(a.attacl) acl
      LEFT JOIN pg_roles grantee ON grantee.oid = acl.grantee
      JOIN pg_roles grantor ON grantor.oid = acl.grantor
      WHERE n.nspname = 'public' AND a.attnum > 0 AND NOT a.attisdropped
    ),
    'default_privileges', (
      SELECT jsonb_agg(jsonb_build_object(
        'schema', n.nspname,
        'owner', owner.rolname,
        'object_type', d.defaclobjtype,
        'grantee', COALESCE(grantee.rolname, 'PUBLIC'),
        'grantor', grantor.rolname,
        'privilege', acl.privilege_type,
        'grantable', acl.is_grantable
      ) ORDER BY n.nspname, owner.rolname, d.defaclobjtype, COALESCE(grantee.rolname, 'PUBLIC'), acl.privilege_type)
      FROM pg_default_acl d
      LEFT JOIN pg_namespace n ON n.oid = d.defaclnamespace
      JOIN pg_roles owner ON owner.oid = d.defaclrole
      CROSS JOIN LATERAL aclexplode(d.defaclacl) acl
      LEFT JOIN pg_roles grantee ON grantee.oid = acl.grantee
      JOIN pg_roles grantor ON grantor.oid = acl.grantor
      WHERE n.nspname IS NULL OR n.nspname = 'public'
    ),
    'policies', (
      SELECT jsonb_agg(jsonb_build_object(
        'schema', schemaname,
        'table', tablename,
        'name', policyname,
        'permissive', permissive,
        'roles', roles,
        'command', cmd,
        'using', qual,
        'with_check', with_check
      ) ORDER BY schemaname, tablename, policyname)
      FROM pg_policies
      WHERE schemaname = 'public' OR (schemaname = 'storage' AND tablename = 'objects')
    ),
    'functions', (
      SELECT jsonb_agg(jsonb_build_object(
        'schema', n.nspname,
        'name', p.proname,
        'identity_arguments', pg_get_function_identity_arguments(p.oid),
        'result', pg_get_function_result(p.oid),
        'kind', p.prokind,
        'owner', owner.rolname,
        'language', l.lanname,
        'security_definer', p.prosecdef,
        'leakproof', p.proleakproof,
        'strict', p.proisstrict,
        'volatility', p.provolatile,
        'parallel', p.proparallel,
        'settings', p.proconfig,
        'acl', p.proacl,
        'definition', pg_get_functiondef(p.oid)
      ) ORDER BY n.nspname, p.proname, pg_get_function_identity_arguments(p.oid))
      FROM pg_proc p
      JOIN pg_namespace n ON n.oid = p.pronamespace
      JOIN pg_roles owner ON owner.oid = p.proowner
      JOIN pg_language l ON l.oid = p.prolang
      WHERE n.nspname = 'public'
    ),
    'triggers', (
      SELECT jsonb_agg(jsonb_build_object(
        'schema', n.nspname,
        'table', c.relname,
        'name', t.tgname,
        'enabled', t.tgenabled,
        'function_schema', fn.nspname,
        'function_name', p.proname,
        'definition', pg_get_triggerdef(t.oid, true)
      ) ORDER BY n.nspname, c.relname, t.tgname)
      FROM pg_trigger t
      JOIN pg_class c ON c.oid = t.tgrelid
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_proc p ON p.oid = t.tgfoid
      JOIN pg_namespace fn ON fn.oid = p.pronamespace
      WHERE NOT t.tgisinternal
        AND (n.nspname = 'public' OR (n.nspname = 'auth' AND c.relname = 'users') OR (n.nspname = 'storage' AND c.relname = 'objects'))
    ),
    'views', (
      SELECT jsonb_agg(jsonb_build_object(
        'schema', n.nspname,
        'name', c.relname,
        'kind', c.relkind,
        'owner', owner.rolname,
        'options', c.reloptions,
        'acl', c.relacl,
        'definition', pg_get_viewdef(c.oid, true)
      ) ORDER BY n.nspname, c.relname)
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      JOIN pg_roles owner ON owner.oid = c.relowner
      WHERE n.nspname = 'public' AND c.relkind IN ('v', 'm')
    ),
    'storage_buckets', (
      SELECT jsonb_agg(jsonb_build_object(
        'id', id,
        'name', name,
        'public', public,
        'file_size_limit', file_size_limit,
        'allowed_mime_types', allowed_mime_types,
        'created_at', created_at,
        'updated_at', updated_at
      ) ORDER BY id)
      FROM storage.buckets
    ),
    'extensions', (
      SELECT jsonb_agg(jsonb_build_object(
        'name', e.extname,
        'version', e.extversion,
        'schema', n.nspname,
        'relocatable', e.extrelocatable
      ) ORDER BY e.extname)
      FROM pg_extension e
      JOIN pg_namespace n ON n.oid = e.extnamespace
    ),
    'publications', (
      SELECT jsonb_agg(jsonb_build_object(
        'name', p.pubname,
        'all_tables', p.puballtables,
        'insert', p.pubinsert,
        'update', p.pubupdate,
        'delete', p.pubdelete,
        'truncate', p.pubtruncate,
        'tables', (
          SELECT jsonb_agg(jsonb_build_object('schema', n.nspname, 'table', c.relname) ORDER BY n.nspname, c.relname)
          FROM pg_publication_rel pr
          JOIN pg_class c ON c.oid = pr.prrelid
          JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE pr.prpubid = p.oid
        )
      ) ORDER BY p.pubname)
      FROM pg_publication p
    ),
    'live_migration_history', (
      SELECT jsonb_agg(jsonb_build_object(
        'version', version,
        'name', name
      ) ORDER BY version)
      FROM supabase_migrations.schema_migrations
    )
  )
) AS snapshot;
