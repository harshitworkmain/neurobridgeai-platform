-- ---------- Written by hand ----------
-- A family can put its own goals and home activities into the plan, for example one of the ideas the app shows. It can end
-- what the family added, and nothing a professional added. Professionals keep every right they had.
create function app.made_by_family(child uuid, person uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from app.guardians g where g.child_id = child and g.account_id = person) $$;
--> statement-breakpoint
create function app.may_plan(child uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select app.is_linked(child) or (app.is_guardian(child) and app.has_consent(child, 'care')) $$;
--> statement-breakpoint
revoke execute on function app.made_by_family(uuid, uuid), app.may_plan(uuid) from public;
--> statement-breakpoint
grant execute on function app.made_by_family(uuid, uuid), app.may_plan(uuid) to app_server;
--> statement-breakpoint
drop policy add on app.goals;
--> statement-breakpoint
create policy add on app.goals for insert to app_server with check (
    app.may_plan(child_id) and created_by = app.account_id() and ended_at is null and end_reason is null
);
--> statement-breakpoint
drop policy end_goal on app.goals;
--> statement-breakpoint
create policy end_goal on app.goals for update to app_server
    using (ended_at is null and (app.is_linked(child_id) or (app.may_plan(child_id) and app.made_by_family(child_id, created_by))))
    with check (ended_at is not null and end_reason is not null);
--> statement-breakpoint
drop policy add on app.activities;
--> statement-breakpoint
-- A family adds activities only to its own goals, so the therapist's goals stay as the therapist wrote them.
create policy add on app.activities for insert to app_server with check (
    app.may_plan(child_id) and created_by = app.account_id() and ended_at is null
    and exists (
        select 1 from app.goals g where g.id = goal_id and g.child_id = activities.child_id and g.ended_at is null
            and (app.is_linked(g.child_id) or app.made_by_family(g.child_id, g.created_by))
    )
);
--> statement-breakpoint
drop policy end_activity on app.activities;
--> statement-breakpoint
-- By the goal, not by who added the activity, so ending a family's goal also ends what a professional put under it.
create policy end_activity on app.activities for update to app_server
    using (ended_at is null and (app.is_linked(child_id) or (app.may_plan(child_id)
        and exists (select 1 from app.goals g where g.id = goal_id and app.made_by_family(g.child_id, g.created_by)))))
    with check (ended_at is not null);
