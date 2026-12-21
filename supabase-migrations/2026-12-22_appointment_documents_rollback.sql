-- Undoes 2026-12-22_appointment_documents.sql.
--
-- This deletes every document summary directors have added. Briefings already
-- built stay on their appointments (appointments.financial_report is left
-- alone, because the older connection code also uses it). The upload page
-- stops working until the table is added again.

drop table if exists public.appointment_documents;
