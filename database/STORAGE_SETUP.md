# Supabase Storage (evidence bucket)

After deploying the schema, create a Storage bucket for task evidence:

1. In Supabase Dashboard → Storage, create a new bucket named **evidence**.
2. Set it to **Public** if you want signed URLs for viewing, or **Private** and use signed URLs in the app.
3. Add a policy to allow authenticated users to upload:
   - Policy name: `Allow authenticated uploads`
   - Allowed operation: INSERT
   - Target roles: authenticated
   - USING expression: `true` (or restrict by user if needed)

For RLS on storage objects you can use:
- `bucket_id = 'evidence'` and `auth.uid()::text = (storage.foldername(name))[2]` to allow users to upload only to their own folder.
