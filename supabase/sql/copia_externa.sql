-- Programa la copia semanal cifrada en Drive (función copia-externa): los lunes a las 3:20 UTC. Toma AVISOS_SECRET del
-- trabajo 'avisos-diarios', que ya lo lleva. Sin los secretos COPIA_*, la función contesta sin hacer nada.
do $x$
declare s text;
begin
    select (regexp_match(command, 'x-internal-secret'',\s*''([^'']+)'''))[1] into s from cron.job where jobname = 'avisos-diarios';
    if s is null then raise exception 'El trabajo avisos-diarios no existe o no lleva el secreto'; end if;
    perform cron.unschedule(jobid) from cron.job where jobname = 'copia-externa';
    perform cron.schedule('copia-externa', '20 3 * * 1', format($f$
    select net.http_post(
        url := 'https://avdqtnukgbejorieuunj.supabase.co/functions/v1/copia-externa',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-internal-secret', %L),
        body := '{}'::jsonb, timeout_milliseconds := 90000
    );
$f$, s));
end $x$;
