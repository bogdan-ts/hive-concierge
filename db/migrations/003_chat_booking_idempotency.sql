alter table demo_booking_intents add column chat_request_id uuid;
alter table demo_booking_intents add unique (session_digest, chat_request_id);
