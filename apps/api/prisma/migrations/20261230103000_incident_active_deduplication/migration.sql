DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM "Incident"
    WHERE "status" IN ('OPEN', 'ACKNOWLEDGED')
    GROUP BY "ruleId", "serverId"
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION
      'Cannot create active incident uniqueness index: resolve duplicate OPEN or ACKNOWLEDGED incidents first';
  END IF;
END
$$;

CREATE UNIQUE INDEX "Incident_ruleId_serverId_active_key"
ON "Incident" ("ruleId", "serverId")
WHERE "status" IN ('OPEN', 'ACKNOWLEDGED');
