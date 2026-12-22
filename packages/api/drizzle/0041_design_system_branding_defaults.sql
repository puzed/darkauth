WITH "palette" ("setting", "family", "color", "previous", "next") AS (VALUES
  ('branding.colors', 'brandColor', 'brandColor', '#6600cc', '#6600cc'),
  ('branding.colors', 'primaryBackgroundColor', 'primaryBackgroundColor', '#6600cc', '#6600cc'),
  ('branding.colors', 'primaryForegroundColor', 'primaryForegroundColor', '#ffffff', '#ffffff'),
  ('branding.colors', 'neutral', 'backgroundColor', '#f3f4f6', '#f7f7f8'),
  ('branding.colors', 'neutral', 'surfaceColor', '#ffffff', '#ffffff'),
  ('branding.colors', 'neutral', 'surfaceRaisedColor', '#f8fafc', '#f0f0f2'),
  ('branding.colors', 'neutral', 'inputBackgroundColor', '#ffffff', '#ffffff'),
  ('branding.colors', 'neutral', 'inputBorderColor', '#cbd5e1', '#85858f'),
  ('branding.colors', 'inputFocusColor', 'inputFocusColor', '#6600cc', '#6600cc'),
  ('branding.colors', 'neutral', 'borderColor', '#e2e8f0', '#e2e2e6'),
  ('branding.colors', 'neutral', 'textColor', '#111827', '#18181b'),
  ('branding.colors', 'neutral', 'textSecondaryColor', '#334155', '#3f3f47'),
  ('branding.colors', 'neutral', 'textMutedColor', '#475569', '#5c5c66'),
  ('branding.colors', 'neutral', 'iconBackgroundColor', '#f8fafc', '#f0f0f2'),
  ('branding.colors', 'iconForegroundColor', 'iconForegroundColor', '#6600cc', '#6600cc'),
  ('branding.colors', 'selectionBackgroundColor', 'selectionBackgroundColor', '#f3f4f6', '#f3ebfd'),
  ('branding.colors', 'selectionBorderColor', 'selectionBorderColor', '#6600cc', '#6600cc'),
  ('branding.colors', 'selectionForegroundColor', 'selectionForegroundColor', '#111827', '#18181b'),
  ('branding.colors', 'authorizeButtonColor', 'authorizeButtonColor', '#16a34a', '#6600cc'),
  ('branding.colors', 'authorizeButtonForegroundColor', 'authorizeButtonForegroundColor', '#ffffff', '#ffffff'),
  ('branding.colors', 'warningColor', 'warningColor', '#d97706', '#8a4b00'),
  ('branding.colors', 'dangerColor', 'dangerColor', '#dc2626', '#b42318'),
  ('branding.colors', 'backgroundGradientStart', 'backgroundGradientStart', '#f3f4f6', NULL),
  ('branding.colors', 'backgroundGradientEnd', 'backgroundGradientEnd', '#eff6ff', NULL),
  ('branding.colors', 'backgroundAngle', 'backgroundAngle', '135deg', NULL),
  ('branding.colors', 'primary', 'primary', '#6600cc', NULL),
  ('branding.colors', 'primaryHover', 'primaryHover', '#2563eb', NULL),
  ('branding.colors', 'primaryLight', 'primaryLight', '#dbeafe', NULL),
  ('branding.colors', 'primaryDark', 'primaryDark', '#1d4ed8', NULL),
  ('branding.colors', 'secondary', 'secondary', '#6b7280', NULL),
  ('branding.colors', 'secondaryHover', 'secondaryHover', '#4b5563', NULL),
  ('branding.colors', 'success', 'success', '#10b981', NULL),
  ('branding.colors', 'error', 'error', '#ef4444', NULL),
  ('branding.colors', 'warning', 'warning', '#f59e0b', NULL),
  ('branding.colors', 'info', 'info', '#6600cc', NULL),
  ('branding.colors', 'text', 'text', '#111827', NULL),
  ('branding.colors', 'textSecondary', 'textSecondary', '#6b7280', NULL),
  ('branding.colors', 'textMuted', 'textMuted', '#9ca3af', NULL),
  ('branding.colors', 'border', 'border', '#e5e7eb', NULL),
  ('branding.colors', 'cardBackground', 'cardBackground', '#ffffff', NULL),
  ('branding.colors', 'cardShadow', 'cardShadow', 'rgba(0,0,0,0.1)', NULL),
  ('branding.colors', 'inputBackground', 'inputBackground', '#ffffff', NULL),
  ('branding.colors', 'inputBorder', 'inputBorder', '#d1d5db', NULL),
  ('branding.colors', 'inputFocus', 'inputFocus', '#6600cc', NULL),
  ('branding.colors_dark', 'brandColor', 'brandColor', '#aec1e0', '#b794ff'),
  ('branding.colors_dark', 'primaryBackgroundColor', 'primaryBackgroundColor', '#c5d3e8', '#b794ff'),
  ('branding.colors_dark', 'primaryForegroundColor', 'primaryForegroundColor', '#1f2937', '#1c0638'),
  ('branding.colors_dark', 'neutral', 'backgroundColor', '#0f172a', '#111113'),
  ('branding.colors_dark', 'neutral', 'surfaceColor', '#111827', '#19191c'),
  ('branding.colors_dark', 'neutral', 'surfaceRaisedColor', '#1f2937', '#242428'),
  ('branding.colors_dark', 'neutral', 'inputBackgroundColor', '#0f172a', '#19191c'),
  ('branding.colors_dark', 'neutral', 'inputBorderColor', '#475569', '#7a7a86'),
  ('branding.colors_dark', 'inputFocusColor', 'inputFocusColor', '#c5d3e8', '#b794ff'),
  ('branding.colors_dark', 'neutral', 'borderColor', '#334155', '#303036'),
  ('branding.colors_dark', 'neutral', 'textColor', '#f8fafc', '#f2f2f4'),
  ('branding.colors_dark', 'neutral', 'textSecondaryColor', '#e2e8f0', '#d0d0d8'),
  ('branding.colors_dark', 'neutral', 'textMutedColor', '#cbd5e1', '#a9a9b4'),
  ('branding.colors_dark', 'neutral', 'iconBackgroundColor', '#1f2937', '#242428'),
  ('branding.colors_dark', 'iconForegroundColor', 'iconForegroundColor', '#aec1e0', '#b794ff'),
  ('branding.colors_dark', 'selectionBackgroundColor', 'selectionBackgroundColor', '#475569', '#2b2040'),
  ('branding.colors_dark', 'selectionBorderColor', 'selectionBorderColor', '#c5d3e8', '#b794ff'),
  ('branding.colors_dark', 'selectionForegroundColor', 'selectionForegroundColor', '#ffffff', '#f2f2f4'),
  ('branding.colors_dark', 'authorizeButtonColor', 'authorizeButtonColor', '#22c55e', '#b794ff'),
  ('branding.colors_dark', 'authorizeButtonForegroundColor', 'authorizeButtonForegroundColor', '#111827', '#1c0638'),
  ('branding.colors_dark', 'warningColor', 'warningColor', '#d97706', '#f0b85a'),
  ('branding.colors_dark', 'dangerColor', 'dangerColor', '#dc2626', '#ff8f85'),
  ('branding.colors_dark', 'backgroundGradientStart', 'backgroundGradientStart', '#1f2937', NULL),
  ('branding.colors_dark', 'backgroundGradientEnd', 'backgroundGradientEnd', '#111827', NULL),
  ('branding.colors_dark', 'backgroundAngle', 'backgroundAngle', '135deg', NULL),
  ('branding.colors_dark', 'primary', 'primary', '#aec1e0', NULL),
  ('branding.colors_dark', 'primaryHover', 'primaryHover', '#9eb3d6', NULL),
  ('branding.colors_dark', 'primaryLight', 'primaryLight', '#374151', NULL),
  ('branding.colors_dark', 'primaryDark', 'primaryDark', '#c5d3e8', NULL),
  ('branding.colors_dark', 'secondary', 'secondary', '#9ca3af', NULL),
  ('branding.colors_dark', 'secondaryHover', 'secondaryHover', '#d1d5db', NULL),
  ('branding.colors_dark', 'success', 'success', '#10b981', NULL),
  ('branding.colors_dark', 'error', 'error', '#ef4444', NULL),
  ('branding.colors_dark', 'warning', 'warning', '#f59e0b', NULL),
  ('branding.colors_dark', 'info', 'info', '#aec1e0', NULL),
  ('branding.colors_dark', 'text', 'text', '#f9fafb', NULL),
  ('branding.colors_dark', 'textSecondary', 'textSecondary', '#d1d5db', NULL),
  ('branding.colors_dark', 'textMuted', 'textMuted', '#9ca3af', NULL),
  ('branding.colors_dark', 'border', 'border', '#374151', NULL),
  ('branding.colors_dark', 'cardBackground', 'cardBackground', '#1f2937', NULL),
  ('branding.colors_dark', 'cardShadow', 'cardShadow', 'rgba(0,0,0,0.3)', NULL),
  ('branding.colors_dark', 'inputBackground', 'inputBackground', '#111827', NULL),
  ('branding.colors_dark', 'inputBorder', 'inputBorder', '#4b5563', NULL),
  ('branding.colors_dark', 'inputFocus', 'inputFocus', '#aec1e0', NULL)
), "stored" AS (
  SELECT "settings"."key" AS "setting", "entry"."key" AS "color", "entry"."value" AS "current",
    "palette"."family", "palette"."next",
    "entry"."value" IS NOT DISTINCT FROM to_jsonb("palette"."previous") AS "untouched"
  FROM "settings"
  CROSS JOIN LATERAL jsonb_each(CASE WHEN jsonb_typeof("settings"."value") = 'object' THEN "settings"."value" ELSE '{}'::jsonb END) AS "entry"
  LEFT JOIN "palette" ON "palette"."setting" = "settings"."key" AND "palette"."color" = "entry"."key"
  WHERE "settings"."key" IN ('branding.colors', 'branding.colors_dark')
), "resolved" AS (
  SELECT "stored".*, bool_and("untouched") OVER (PARTITION BY "setting", "family") AS "replace" FROM "stored"
), "updated" AS (
  SELECT "setting",
    COALESCE(jsonb_object_agg("color", CASE WHEN "replace" THEN to_jsonb("next") ELSE "current" END)
      FILTER (WHERE NOT "replace" OR "next" IS NOT NULL), '{}'::jsonb) AS "value"
  FROM "resolved" GROUP BY "setting"
)
UPDATE "settings" SET "value" = "updated"."value", "updated_at" = now()
FROM "updated" WHERE "settings"."key" = "updated"."setting" AND "settings"."value" <> "updated"."value";
--> statement-breakpoint
UPDATE "settings" SET "default_value" = '{"brandColor": "#6600cc", "primaryBackgroundColor": "#6600cc", "primaryForegroundColor": "#ffffff", "backgroundColor": "#f7f7f8", "surfaceColor": "#ffffff", "surfaceRaisedColor": "#f0f0f2", "inputBackgroundColor": "#ffffff", "inputBorderColor": "#85858f", "inputFocusColor": "#6600cc", "borderColor": "#e2e2e6", "textColor": "#18181b", "textSecondaryColor": "#3f3f47", "textMutedColor": "#5c5c66", "iconBackgroundColor": "#f0f0f2", "iconForegroundColor": "#6600cc", "selectionBackgroundColor": "#f3ebfd", "selectionBorderColor": "#6600cc", "selectionForegroundColor": "#18181b", "authorizeButtonColor": "#6600cc", "authorizeButtonForegroundColor": "#ffffff", "warningColor": "#8a4b00", "dangerColor": "#b42318"}'::jsonb WHERE "key" = 'branding.colors';
--> statement-breakpoint
UPDATE "settings" SET "default_value" = '{"brandColor": "#b794ff", "primaryBackgroundColor": "#b794ff", "primaryForegroundColor": "#1c0638", "backgroundColor": "#111113", "surfaceColor": "#19191c", "surfaceRaisedColor": "#242428", "inputBackgroundColor": "#19191c", "inputBorderColor": "#7a7a86", "inputFocusColor": "#b794ff", "borderColor": "#303036", "textColor": "#f2f2f4", "textSecondaryColor": "#d0d0d8", "textMutedColor": "#a9a9b4", "iconBackgroundColor": "#242428", "iconForegroundColor": "#b794ff", "selectionBackgroundColor": "#2b2040", "selectionBorderColor": "#b794ff", "selectionForegroundColor": "#f2f2f4", "authorizeButtonColor": "#b794ff", "authorizeButtonForegroundColor": "#1c0638", "warningColor": "#f0b85a", "dangerColor": "#ff8f85"}'::jsonb WHERE "key" = 'branding.colors_dark';
--> statement-breakpoint
UPDATE "settings" SET "value" = '{"family": "''Inter Variable'', Inter, system-ui, -apple-system, BlinkMacSystemFont, ''Segoe UI'', sans-serif", "size": "16px", "weight": {"normal": "400", "medium": "500", "bold": "600"}}'::jsonb, "updated_at" = now() WHERE "key" = 'branding.font' AND "value" = '{"family": "system-ui, -apple-system, BlinkMacSystemFont, ''Segoe UI'', Roboto, sans-serif", "size": "16px", "weight": {"normal": "400", "medium": "500", "bold": "700"}}'::jsonb;
--> statement-breakpoint
UPDATE "settings" SET "default_value" = '{"family": "''Inter Variable'', Inter, system-ui, -apple-system, BlinkMacSystemFont, ''Segoe UI'', sans-serif", "size": "16px", "weight": {"normal": "400", "medium": "500", "bold": "600"}}'::jsonb WHERE "key" = 'branding.font';
