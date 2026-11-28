
CREATE TRIGGER IF NOT EXISTS trg_material_approved_notice
AFTER UPDATE OF status ON submissions

WHEN NEW.status = 'approved'
AND OLD.status <> 'approved'
AND OLD.unpublished = 0
AND NEW.unpublished = 0
AND NEW.deleting = 0
AND NEW.material_type IN (
  'Study Notes',
  'Previous Year Question Papers'
)

BEGIN

INSERT INTO notifications (
  submission_id,
  kind,
  title,
  body,
  expires_at
)

SELECT
  NEW.id,

  CASE
    WHEN NEW.material_type = 'Study Notes'
    THEN 'notes'
    ELSE 'pyq'
  END,

  CASE
    WHEN NEW.material_type = 'Study Notes'
    THEN 'New study notes available'
    ELSE 'New question paper available'
  END,

  NEW.subject || ' · Batch ' ||
  NEW.batch || ' · Semester ' ||
  NEW.semester,

  datetime('now', '+7 days')

WHERE NOT EXISTS (
  SELECT 1 FROM notifications
  WHERE submission_id = NEW.id
);

END;

CREATE TRIGGER IF NOT EXISTS trg_remove_material_notices
AFTER DELETE ON submissions

BEGIN

DELETE FROM notifications
WHERE submission_id = OLD.id;

END;

CREATE INDEX IF NOT EXISTS idx_notifications_expiry
ON notifications(expires_at);

CREATE INDEX IF NOT EXISTS idx_notifications_submission
ON notifications(submission_id);

