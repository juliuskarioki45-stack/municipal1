create or replace view public.public_municipality_identity
with (security_invoker = true) as
select municipality_name, municipality_code
from public.municipality_settings
limit 1;
