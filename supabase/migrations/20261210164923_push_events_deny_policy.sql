-- push_events sólo lo usa send-push con la clave de servicio; nadie lo lee desde la app.
create policy push_events_no_access on public.push_events for select to authenticated using (false);
