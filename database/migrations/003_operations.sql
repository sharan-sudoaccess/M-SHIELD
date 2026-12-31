ALTER TABLE device ADD department VARCHAR(80) NOT NULL DEFAULT '', ADD archived_at DATETIME NULL;
ALTER TABLE analyst ADD archived_at DATETIME NULL;
ALTER TABLE application ADD archived_at DATETIME NULL;
ALTER TABLE permission ADD archived_at DATETIME NULL;
ALTER TABLE vulnerability ADD remediation VARCHAR(2000) NOT NULL DEFAULT '',
 ADD state ENUM('Open','In progress','Fixed','Accepted') NOT NULL DEFAULT 'Open',
 ADD archived_at DATETIME NULL;
ALTER TABLE incident ADD due_date DATE NULL, ADD resolution VARCHAR(2000) NOT NULL DEFAULT '',
 ADD duplicate_of INT NULL, ADD archived_at DATETIME NULL, ADD revision INT NOT NULL DEFAULT 1,
 ADD FOREIGN KEY (duplicate_of) REFERENCES incident(incident_id) ON DELETE RESTRICT;
ALTER TABLE incident_history DROP FOREIGN KEY fk_history_incident,
 ADD CONSTRAINT fk_history_protected FOREIGN KEY (incident_id) REFERENCES incident(incident_id) ON DELETE RESTRICT;

CREATE TABLE account (
 id INT AUTO_INCREMENT PRIMARY KEY, username VARCHAR(48) NOT NULL UNIQUE,
 password_hash VARCHAR(200) NOT NULL, role ENUM('admin','analyst','viewer') NOT NULL,
 analyst_id INT UNIQUE, enabled BOOLEAN NOT NULL DEFAULT TRUE,
 FOREIGN KEY(analyst_id) REFERENCES analyst(analyst_id)
);
CREATE TABLE login_session (
 token CHAR(64) PRIMARY KEY, user_id INT NOT NULL, expires DATETIME NOT NULL,
 FOREIGN KEY(user_id) REFERENCES account(id), INDEX(expires)
);
CREATE TABLE activity (
 id BIGINT AUTO_INCREMENT PRIMARY KEY, actor VARCHAR(64) NOT NULL,
 entity VARCHAR(32) NOT NULL, record_id INT NOT NULL, action VARCHAR(32) NOT NULL,
 details JSON NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
 INDEX(entity,record_id,id)
);
CREATE TABLE case_note (
 id INT AUTO_INCREMENT PRIMARY KEY, incident_id INT NOT NULL, author VARCHAR(48) NOT NULL,
 body VARCHAR(4000) NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(incident_id) REFERENCES incident(incident_id)
);
CREATE TABLE evidence (
 id INT AUTO_INCREMENT PRIMARY KEY, incident_id INT NOT NULL, author VARCHAR(48) NOT NULL,
 filename VARCHAR(120) NOT NULL, content MEDIUMBLOB NOT NULL, digest CHAR(64) NOT NULL,
 created_at DATETIME DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(incident_id) REFERENCES incident(incident_id)
);
CREATE TABLE settings (id INT PRIMARY KEY, demo BOOLEAN NOT NULL DEFAULT FALSE);
INSERT INTO settings(id) VALUES(1);
