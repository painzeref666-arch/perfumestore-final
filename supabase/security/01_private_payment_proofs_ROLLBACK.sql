-- Emergency rollback for Stage 1 only.
-- This restores public bucket visibility. Use only if the deployed application
-- cannot operate and after assessing the privacy exposure.

begin;
update storage.buckets set public = true where id = 'payment-proofs';
commit;

-- Recreating the former storage policies requires their exact original
-- definitions. Do not assume this rollback restores those policies.
