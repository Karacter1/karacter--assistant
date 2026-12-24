DO $verify$
DECLARE
  expected RECORD;
  privilege_name TEXT;
BEGIN
  FOR expected IN
    SELECT *
    FROM (VALUES
      ('profiles', 'Users can read their own profile'),
      ('profiles', 'Users can update their own preferences'),
      ('conversations', 'Users can read their own conversations'),
      ('conversations', 'Users can create their own conversations'),
      ('conversations', 'Users can update their own conversation status'),
      ('conversations', 'Users can delete their own conversations'),
      ('messages', 'Users can read their own messages'),
      ('messages', 'Users can append their own user messages'),
      ('connected_services', 'Users can read their own connected service metadata'),
      ('action_audit', 'Users can read their own action audit'),
      ('assistant_tasks', 'Users can read their own assistant tasks'),
      ('assistant_tasks', 'Users can create their own assistant tasks'),
      ('assistant_tasks', 'Users can update their own assistant tasks'),
      ('assistant_tasks', 'Users can delete their own assistant tasks')
    ) AS expected_policies(table_name, policy_name)
  LOOP
    IF NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_class AS relation
      JOIN pg_catalog.pg_namespace AS schema
        ON schema.oid = relation.relnamespace
      WHERE schema.nspname = 'public'
        AND relation.relname = expected.table_name
        AND relation.relkind = 'r'
        AND relation.relrowsecurity
    ) THEN
      RAISE EXCEPTION 'Missing table or row-level security is disabled: public.%', expected.table_name;
    END IF;

    IF (
      SELECT count(*)
      FROM pg_catalog.pg_policies AS policy
      WHERE policy.schemaname = 'public'
        AND policy.tablename = expected.table_name
    ) <> (
      SELECT count(*)
      FROM (VALUES
        ('profiles', 'Users can read their own profile'),
        ('profiles', 'Users can update their own preferences'),
        ('conversations', 'Users can read their own conversations'),
        ('conversations', 'Users can create their own conversations'),
        ('conversations', 'Users can update their own conversation status'),
        ('conversations', 'Users can delete their own conversations'),
        ('messages', 'Users can read their own messages'),
        ('messages', 'Users can append their own user messages'),
        ('connected_services', 'Users can read their own connected service metadata'),
        ('action_audit', 'Users can read their own action audit'),
        ('assistant_tasks', 'Users can read their own assistant tasks'),
        ('assistant_tasks', 'Users can create their own assistant tasks'),
        ('assistant_tasks', 'Users can update their own assistant tasks'),
        ('assistant_tasks', 'Users can delete their own assistant tasks')
      ) AS expected_count(table_name, policy_name)
      WHERE expected_count.table_name = expected.table_name
    ) THEN
      RAISE EXCEPTION 'Unexpected row-level security policy count on public.%', expected.table_name;
    END IF;

    IF NOT EXISTS (
      SELECT 1
      FROM pg_catalog.pg_policies AS policy
      WHERE policy.schemaname = 'public'
        AND policy.tablename = expected.table_name
        AND policy.policyname = expected.policy_name
    ) THEN
      RAISE EXCEPTION 'Missing row-level security policy on public.%: %',
        expected.table_name, expected.policy_name;
    END IF;
  END LOOP;

  FOREACH privilege_name IN ARRAY ARRAY[
    'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'REFERENCES', 'TRIGGER'
  ]
  LOOP
    IF EXISTS (
      SELECT 1
      FROM pg_catalog.pg_class AS relation
      JOIN pg_catalog.pg_namespace AS schema
        ON schema.oid = relation.relnamespace
      WHERE schema.nspname = 'public'
        AND relation.relname IN (
          'profiles', 'conversations', 'messages', 'connected_services',
          'action_audit', 'assistant_tasks'
        )
        AND relation.relkind = 'r'
        AND pg_catalog.has_table_privilege('anon', relation.oid, privilege_name)
    ) THEN
      RAISE EXCEPTION 'Anonymous role has unexpected % privilege on an application table', privilege_name;
    END IF;
  END LOOP;

  IF pg_catalog.has_column_privilege(
    'authenticated',
    'public.conversations',
    'gateway_usage_seconds',
    'UPDATE'
  ) THEN
    RAISE EXCEPTION 'Authenticated users can modify gateway usage';
  END IF;

  IF pg_catalog.has_table_privilege(
    'authenticated',
    'public.connected_services',
    'INSERT'
  ) OR pg_catalog.has_table_privilege(
    'authenticated',
    'public.action_audit',
    'INSERT'
  ) THEN
    RAISE EXCEPTION 'Authenticated users can write trusted service or audit metadata';
  END IF;

  IF pg_catalog.has_column_privilege(
    'authenticated',
    'public.messages',
    'speaker',
    'INSERT'
  ) IS NOT TRUE THEN
    RAISE EXCEPTION 'Authenticated users lack the message insert grant expected by the user-message RLS policy';
  END IF;

  IF pg_catalog.has_column_privilege(
    'authenticated',
    'public.assistant_tasks',
    'user_id',
    'INSERT'
  ) OR pg_catalog.has_column_privilege(
    'authenticated',
    'public.assistant_tasks',
    'user_id',
    'UPDATE'
  ) THEN
    RAISE EXCEPTION 'Authenticated users can set or change assistant task ownership';
  END IF;

  IF pg_catalog.has_column_privilege(
    'authenticated',
    'public.assistant_tasks',
    'status',
    'INSERT'
  ) OR pg_catalog.has_column_privilege(
    'authenticated',
    'public.assistant_tasks',
    'status',
    'UPDATE'
  ) IS NOT TRUE THEN
    RAISE EXCEPTION 'Assistant task status grants do not match the expected insert/update permissions';
  END IF;

  IF pg_catalog.has_column_privilege(
    'authenticated',
    'public.assistant_tasks',
    'title',
    'INSERT'
  ) IS NOT TRUE OR pg_catalog.has_column_privilege(
    'authenticated',
    'public.assistant_tasks',
    'details',
    'INSERT'
  ) IS NOT TRUE THEN
    RAISE EXCEPTION 'Authenticated users cannot create assistant task title and details';
  END IF;

  IF pg_catalog.has_column_privilege(
    'authenticated',
    'public.profiles',
    'full_name',
    'UPDATE'
  ) IS NOT TRUE THEN
    RAISE EXCEPTION 'Authenticated users cannot update their profile full_name';
  END IF;

  IF pg_catalog.has_column_privilege(
    'authenticated',
    'public.profiles',
    'id',
    'UPDATE'
  ) THEN
    RAISE EXCEPTION 'Authenticated users can change profile ownership';
  END IF;

  IF pg_catalog.has_column_privilege(
    'authenticated',
    'public.profiles',
    'full_name',
    'INSERT'
  ) THEN
    RAISE EXCEPTION 'Authenticated users can insert profile rows';
  END IF;
END;
$verify$;
