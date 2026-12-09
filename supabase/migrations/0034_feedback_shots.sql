-- P-ARV-4 / ARV-123: screenshots sent with feedback. A private bucket, one folder per account
-- (`<user_id>/<uuid>.jpg|png`). Only the server reads it: the sender and /admin see them through
-- routes that check who's asking. Account deletion removes the folder (store.deleteAccount).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('feedback-shots', 'feedback-shots', false, 4194304, array['image/jpeg', 'image/png'])
on conflict (id) do nothing;
