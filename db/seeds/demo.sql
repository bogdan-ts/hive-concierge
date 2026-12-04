begin;
insert into locations (id, name, address, timezone, source_url, source_checked_on)
values ('hive-lavender', 'The Hive Lavender', 'Level 6, 1 Kallang Junction, Singapore 339263',
'Asia/Singapore', 'https://thehive.com/singapore/lavender/', '2026-12-04')
on conflict do nothing;

-- Room identifiers, names and amenities below are demo fixtures; rates are public reference rates before GST.
insert into spaces (id, location_id, name, capacity, amenities, hourly_rate_minor) values
('lavender-2', 'hive-lavender', 'Demo 2-seat meeting room', 2, array['wifi','whiteboard'], 2500),
('lavender-4', 'hive-lavender', 'Demo 4-seat meeting room', 4, array['wifi','whiteboard','projector'], 4500),
('lavender-8', 'hive-lavender', 'Demo 8-seat meeting room', 8, array['wifi','whiteboard','projector'], 5500),
('lavender-14', 'hive-lavender', 'Demo 14-seat meeting room', 14, array['wifi','whiteboard','projector','display'], 8000)
on conflict do nothing;

-- Synthetic operating policy: weekdays 09:00-18:00; holidays are not modelled.
insert into business_hours (location_id, iso_weekday, opens_at, closes_at)
select 'hive-lavender', day, '09:00'::time, '18:00'::time from generate_series(1,5) as day
on conflict do nothing;
commit;
