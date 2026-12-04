-- Exousia & Co. security remediation - Stage 1
-- Apply ONLY after deploying the matching server-side checkout patch.
-- This makes payment proofs private. Service-role server APIs can still upload
-- and issue short-lived signed URLs; browser clients cannot list/read/write them.

begin;

update storage.buckets
set public = false
where id = 'payment-proofs';

do $$
declare p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname = 'storage'
      and tablename = 'objects'
      and (
        policyname ilike '%payment%proof%'
        or policyname ilike '%proof%'
      )
  loop
    execute format('drop policy if exists %I on storage.objects', p.policyname);
  end loop;
end $$;

commit;

-- Verification:
-- select id, public from storage.buckets where id = 'payment-proofs';
-- Expected: public = false
--
-- IMPORTANT:
-- Do not run broad REVOKE/GRANT or disable/enable RLS scripts yet.
-- Other storefront/admin pages still use direct Supabase client operations.
-- Stage 2 must migrate those operations before table privileges are tightened.
