-- boundary
DROP TRIGGER IF EXISTS trg_incident_after_insert;
-- boundary
DROP TRIGGER IF EXISTS trg_incident_before_update;
-- boundary
DROP TRIGGER IF EXISTS trg_incident_after_update;


-- boundary
CREATE TRIGGER trg_incident_after_insert
AFTER INSERT ON incident
FOR EACH ROW
BEGIN
    INSERT INTO incident_history
        (incident_id, action, old_status, new_status, changed_by, changed_at)
    VALUES
        (NEW.incident_id, 'CREATED', NULL, NEW.status, COALESCE(@mshield_actor, LEFT(USER(),100)), NEW.created_at);
END;

-- boundary
CREATE TRIGGER trg_incident_before_update
BEFORE UPDATE ON incident
FOR EACH ROW
BEGIN
    IF NEW.status <> OLD.status THEN
        IF NEW.status IN ('Resolved', 'Closed') AND NEW.resolved_at IS NULL THEN
            SET NEW.resolved_at = NOW();
        ELSEIF NEW.status IN ('Open', 'Investigating') THEN
            SET NEW.resolved_at = NULL;
        END IF;
    END IF;
END;

-- boundary
CREATE TRIGGER trg_incident_after_update
AFTER UPDATE ON incident
FOR EACH ROW
BEGIN
    IF NEW.status <> OLD.status THEN
        INSERT INTO incident_history
            (incident_id, action, old_status, new_status, changed_by, changed_at)
        VALUES
            (NEW.incident_id, 'STATUS_CHANGE', OLD.status, NEW.status,
             COALESCE(@mshield_actor, LEFT(USER(),100)), IF(@mshield_seed = 1, COALESCE(NEW.resolved_at, NOW()), NOW()));
    END IF;
END;
