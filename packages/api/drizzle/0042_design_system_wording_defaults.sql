UPDATE "settings" SET
  "value" = "value"
    || CASE WHEN "value"->>'signin' = 'Continue' THEN '{"signin":"Sign in"}'::jsonb ELSE '{}'::jsonb END
    || CASE WHEN "value"->>'authorizeTitle' = 'Authorize Application' THEN '{"authorizeTitle":"Continue to {app}"}'::jsonb ELSE '{}'::jsonb END,
  "default_value" = COALESCE("default_value", '{}'::jsonb) || '{"signin":"Sign in","authorizeTitle":"Continue to {app}"}'::jsonb
WHERE "key" = 'branding.wording' AND jsonb_typeof("value") = 'object';
