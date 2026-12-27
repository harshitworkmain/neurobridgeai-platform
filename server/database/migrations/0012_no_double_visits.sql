-- ---------- Written by hand ----------
-- A professional can be in one place at a time. The check sees all their visits, also with children the caller may not see,
-- and tells the caller only that the time is taken. It runs after the row rules, so somebody who may not book this professional
-- is refused by those and learns nothing about their calendar. Visits that were already booked stay as they are.
create function app.one_visit_at_a_time() returns trigger language plpgsql security definer set search_path = '' as $$
begin
    -- Two bookings for the same person wait for one another, so both cannot find the time free
    perform pg_advisory_xact_lock(hashtextextended(new.account_id::text, 0));
    if exists (
        select 1 from app.appointments a
        where a.id <> new.id and a.account_id = new.account_id and a.cancelled_at is null
            and a.starts_at < new.starts_at + make_interval(mins => new.minutes)
            and new.starts_at < a.starts_at + make_interval(mins => a.minutes)
    ) then
        raise exception 'This professional already has a visit at that time' using errcode = '23P01';
    end if;
    return null;
end $$;
--> statement-breakpoint
revoke execute on function app.one_visit_at_a_time() from public;
--> statement-breakpoint
create trigger one_visit_at_a_time after insert on app.appointments for each row when (new.cancelled_at is null) execute function app.one_visit_at_a_time();
