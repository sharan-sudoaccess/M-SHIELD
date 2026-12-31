ALTER TABLE account
  ADD mfa_secret VARCHAR(256) NULL,
  ADD mfa_counter BIGINT NULL,
  ADD recovery_hashes JSON NULL;
