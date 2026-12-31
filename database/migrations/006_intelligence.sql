CREATE TABLE advisory_cache (
 cve VARCHAR(30) PRIMARY KEY,
 cvss DECIMAL(3,1) NULL,
 score_version VARCHAR(8) NULL,
 kev_date DATE NULL,
 nvd_at DATETIME NULL,
 epss DECIMAL(9,8) NULL,
 epss_date DATE NULL,
 epss_at DATETIME NULL
);
ALTER TABLE vulnerability ADD verified_by VARCHAR(48) NULL, ADD verified_at DATETIME NULL;
