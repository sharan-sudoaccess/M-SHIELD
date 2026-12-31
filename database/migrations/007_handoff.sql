ALTER TABLE incident
 ADD handoff_to INT NULL,
 ADD handoff_reason VARCHAR(500) NULL,
 ADD handoff_by VARCHAR(48) NULL,
 ADD FOREIGN KEY (handoff_to) REFERENCES analyst(analyst_id) ON DELETE RESTRICT;
