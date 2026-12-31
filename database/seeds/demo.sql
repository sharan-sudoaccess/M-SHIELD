INSERT INTO device (device_id, name, os_type, os_version, owner_name, status) VALUES
    (1, 'Pixel 7',    'Android', '14',   'Alice Johnson', 'Active'),
    (2, 'iPhone 14',  'iOS',     '17.2', 'Bob Smith',     'Active'),
    (3, 'Galaxy S22', 'Android', '13',   'Carol Lee',     'Quarantined'),
    (4, 'OnePlus 11', 'Android', '14',   'David Kim',     'Active'),
    (5, 'iPhone SE',  'iOS',     '16.5', 'Emma Davis',    'Retired');

INSERT INTO application (app_id, device_id, app_name, version, publisher, install_date) VALUES
    (1,  1, 'ChatLeaf',        '2.24.3',  'Leaf Labs', '2024-01-12'),
    (2,  1, 'TorchLeaf',  '1.2',     'BrightApps Inc', '2024-03-02'),
    (3,  2, 'PhotoField',       '312.0',   'Leaf Labs', '2024-02-20'),
    (4,  2, 'CedarPay',      '5.1.0',   'FinCorp',        '2023-11-05'),
    (5,  3, 'ClearVale',    '3.0',     'Vale Studio',     '2024-04-18'),
    (6,  3, 'LetterJet',           '2024.04', 'Letter Labs',     '2023-09-30'),
    (7,  4, 'AudioBox',         '8.9',     'AudioBox AB',     '2024-01-25'),
    (8,  4, 'StreamLake',       '2.2',     'P2P Devs',       '2024-05-01'),
    (9,  5, 'RiverBrowser',          '16.5',    'River Labs',      '2023-06-15'),
    (10, 1, 'ArcadeNest',         '4.5',     'FunZone',        '2024-03-19');

INSERT INTO permission (permission_id, name, risk_level) VALUES
    (1,  'CAMERA',         'High'),
    (2,  'MICROPHONE',     'High'),
    (3,  'LOCATION_FINE',  'High'),
    (4,  'LOCATION_COARSE','Medium'),
    (5,  'READ_CONTACTS',  'High'),
    (6,  'READ_SMS',       'High'),
    (7,  'SEND_SMS',       'High'),
    (8,  'READ_STORAGE',   'Medium'),
    (9,  'WRITE_STORAGE',  'Medium'),
    (10, 'READ_CALL_LOG',  'High'),
    (11, 'INTERNET',       'Low'),
    (12, 'BLUETOOTH',      'Low');

INSERT INTO app_permission (app_id, permission_id) VALUES
    (1, 1), (1, 2), (1, 5), (1, 8), (1, 11),
    (2, 1), (2, 3), (2, 5), (2, 11),
    (3, 1), (3, 2), (3, 4), (3, 8), (3, 11),
    (4, 8), (4, 11),
    (5, 5), (5, 6), (5, 7), (5, 10), (5, 3), (5, 9), (5, 11),
    (6, 5), (6, 8), (6, 11),
    (7, 2), (7, 9), (7, 12), (7, 11),
    (8, 8), (8, 9), (8, 11),
    (9, 4), (9, 11),
    (10, 8), (10, 11), (10, 12);

INSERT INTO vulnerability
    (vuln_id, app_id, title, description, severity, cve_ref, discovered_date) VALUES
    (1, 5, 'SMS exfiltration via excessive permissions',
        'ClearVale reads and forwards SMS messages to an external endpoint.',
        'Critical', NULL, '2024-05-10'),
    (2, 2, 'Unnecessary background location tracking',
        'TorchLeaf collects fine location with no functional need.',
        'High', NULL, '2024-04-22'),
    (3, 8, 'Cleartext data transmission',
        'StreamLake transfers user data over unencrypted HTTP.',
        'High', NULL, '2024-05-14'),
    (4, 4, 'Hardcoded API credentials',
        'CedarPay ships a static API key in the APK, extractable via decompile.',
        'Critical', NULL, '2024-02-01'),
    (5, 3, 'Outdated TLS library',
        'PhotoField build links a TLS library with known downgrade weaknesses.',
        'Medium', NULL, '2024-03-08'),
    (6, 1, 'Unencrypted local backup',
        'ChatLeaf chat backup stored on shared storage without encryption.',
        'Medium', NULL, '2024-03-15'),
    (7, 10, 'Over-privileged storage access',
        'ArcadeNest requests broad storage access beyond its save-file needs.',
        'Low', NULL, '2024-04-02'),
    (8, 5, 'Hidden background data collection',
        'ClearVale harvests contacts and call logs silently on launch.',
        'High', NULL, '2024-05-12');

INSERT INTO analyst (analyst_id, name, email, role) VALUES
    (1, 'Priya Nair',   'priya.nair@example.com',   'Lead Analyst'),
    (2, 'Marcus Chen',  'marcus.chen@example.com',  'Security Analyst'),
    (3, 'Sofia Rossi',  'sofia.rossi@example.com',  'Junior Analyst'),
    (4, 'Tom Baker',    'tom.baker@example.com',    'Incident Manager');

UPDATE device SET department=CASE device_id WHEN 1 THEN 'Finance' WHEN 2 THEN 'Product' WHEN 3 THEN 'Support' ELSE 'Operations' END;
UPDATE vulnerability SET state='Fixed' WHERE vuln_id IN (5,6);
UPDATE vulnerability SET state='In progress' WHERE vuln_id=1;
INSERT INTO incident (incident_id,vuln_id,assigned_analyst_id,title,status,priority,created_at,due_date) VALUES
 (1,1,1,'Review SMS access on ClearVale','Open','High',NOW()-INTERVAL 7 DAY,CURRENT_DATE-INTERVAL 1 DAY),
 (2,4,1,'Rotate exposed CedarPay credentials','Open','High',NOW()-INTERVAL 2 DAY,CURRENT_DATE+INTERVAL 2 DAY),
 (3,3,2,'Review StreamLake transport settings','Open','Medium',NOW()-INTERVAL 4 DAY,CURRENT_DATE+INTERVAL 3 DAY),
 (4,2,3,'Limit background location access','Open','Medium',NOW()-INTERVAL 12 DAY,CURRENT_DATE+INTERVAL 5 DAY),
 (5,8,2,'Check contact access on ClearVale','Open','High',NOW()-INTERVAL 7 DAY,CURRENT_DATE+INTERVAL 4 DAY),
 (6,5,3,'Update PhotoField dependencies','Open','Low',NOW()-INTERVAL 10 DAY,NULL),
 (7,6,4,'Verify ChatLeaf backup settings','Open','Medium',NOW()-INTERVAL 5 DAY,NULL),
 (8,7,NULL,'Triage ArcadeNest storage access','Open','Low',NOW()-INTERVAL 1 DAY,CURRENT_DATE+INTERVAL 7 DAY);
UPDATE incident SET status='Investigating' WHERE incident_id IN (1,3,5);
UPDATE incident SET status='Resolved',resolution='Validated the updated build on the test device.',resolved_at=NOW()-INTERVAL 6 DAY WHERE incident_id=4;
UPDATE incident SET status='Closed',resolution='Verified the dependency update.',resolved_at=NOW()-INTERVAL 3 DAY WHERE incident_id=6;
UPDATE incident SET status='Resolved',resolution='Verified encrypted backup.',resolved_at=NOW()-INTERVAL 1 DAY WHERE incident_id=7;
