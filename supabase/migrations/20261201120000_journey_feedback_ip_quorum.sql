-- Quorum by distinct network origin: a single IP rotating device UUIDs must not
-- reach the quality-signal threshold. ip_hash is an HMAC (never a raw IP).
-- Rows created before this migration keep ip_hash null and are not counted as
-- distinct origins, so old votes cannot build a signal by themselves.
alter table public.journey_feedback
  add column ip_hash text check (ip_hash is null or length(ip_hash) = 32);

create index journey_feedback_ip_hash_idx on public.journey_feedback (ip_hash) where ip_hash is not null;

drop function public.record_journey_feedback(text[], text[], text, boolean, text);

create function public.record_journey_feedback(
  p_route_keys text[], p_route_names text[], p_device_hash text,
  p_useful boolean, p_reason text default null, p_ip_hash text default null
) returns void language sql security invoker set search_path = '' as $$
  insert into public.journey_feedback (route_keys, route_names, device_hash, useful, reason, ip_hash)
  values (p_route_keys, p_route_names, p_device_hash, p_useful, p_reason, p_ip_hash)
  on conflict (device_hash, route_keys, feedback_day) do update
    set useful = excluded.useful,
        reason = case when excluded.useful then null else coalesce(excluded.reason, journey_feedback.reason) end,
        ip_hash = coalesce(excluded.ip_hash, journey_feedback.ip_hash),
        updated_at = now();
$$;
revoke all on function public.record_journey_feedback(text[], text[], text, boolean, text, text) from public, anon, authenticated;
grant execute on function public.record_journey_feedback(text[], text[], text, boolean, text, text) to service_role;
