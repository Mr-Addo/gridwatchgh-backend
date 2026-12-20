-- GridWatch GH Phase B1 schema.
-- API camelCase fields are mapped to snake_case columns in the application
-- query/serialization layer; for example, fullName -> full_name and
-- estimatedDurationMinutes -> estimated_duration_minutes.

CREATE TABLE users (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    full_name TEXT NOT NULL,
    email TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    city TEXT,
    neighborhood TEXT,
    preferred_backup_power_setup TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT users_id_positive CHECK (id > 0),
    CONSTRAINT users_full_name_valid CHECK (
        full_name = btrim(full_name)
        AND char_length(full_name) BETWEEN 1 AND 120
    ),
    CONSTRAINT users_email_normalized CHECK (
        email = lower(btrim(email))
        AND char_length(email) BETWEEN 3 AND 254
    ),
    CONSTRAINT users_password_hash_valid CHECK (char_length(password_hash) > 0),
    CONSTRAINT users_role_valid CHECK (role IN ('user', 'admin')),
    CONSTRAINT users_city_valid CHECK (
        city IS NULL OR (city = btrim(city) AND char_length(city) BETWEEN 1 AND 120)
    ),
    CONSTRAINT users_neighborhood_valid CHECK (
        neighborhood IS NULL
        OR (neighborhood = btrim(neighborhood) AND char_length(neighborhood) BETWEEN 1 AND 120)
    ),
    CONSTRAINT users_backup_setup_valid CHECK (
        preferred_backup_power_setup IS NULL
        OR (
            preferred_backup_power_setup = btrim(preferred_backup_power_setup)
            AND char_length(preferred_backup_power_setup) BETWEEN 1 AND 160
        )
    ),
    CONSTRAINT users_email_unique UNIQUE (email)
);

CREATE TABLE outage_reports (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id INTEGER NOT NULL,
    city TEXT NOT NULL,
    neighborhood TEXT NOT NULL,
    status TEXT NOT NULL,
    estimated_duration_minutes INTEGER,
    notes TEXT,
    reported_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    verified_at TIMESTAMPTZ,
    verified_by INTEGER,
    removed_at TIMESTAMPTZ,
    removed_by INTEGER,

    CONSTRAINT outage_reports_id_positive CHECK (id > 0),
    CONSTRAINT outage_reports_user_fk FOREIGN KEY (user_id) REFERENCES users (id),
    CONSTRAINT outage_reports_verified_by_fk FOREIGN KEY (verified_by) REFERENCES users (id),
    CONSTRAINT outage_reports_removed_by_fk FOREIGN KEY (removed_by) REFERENCES users (id),
    CONSTRAINT outage_reports_city_valid CHECK (
        city = btrim(city) AND char_length(city) BETWEEN 1 AND 120
    ),
    CONSTRAINT outage_reports_neighborhood_valid CHECK (
        neighborhood = btrim(neighborhood) AND char_length(neighborhood) BETWEEN 1 AND 120
    ),
    CONSTRAINT outage_reports_status_valid CHECK (
        status IN ('POWER_ON', 'OUTAGE', 'LOW_VOLTAGE')
    ),
    CONSTRAINT outage_reports_duration_non_negative CHECK (
        estimated_duration_minutes IS NULL OR estimated_duration_minutes >= 0
    ),
    CONSTRAINT outage_reports_notes_valid CHECK (
        notes IS NULL OR (notes = btrim(notes) AND char_length(notes) BETWEEN 1 AND 5000)
    ),
    CONSTRAINT outage_reports_reason_required CHECK (
        estimated_duration_minutes IS NOT NULL
        OR (notes IS NOT NULL AND btrim(notes) <> '')
    ),
    CONSTRAINT outage_reports_verification_consistent CHECK (
        (verified_at IS NULL) = (verified_by IS NULL)
    ),
    CONSTRAINT outage_reports_removal_consistent CHECK (
        (removed_at IS NULL) = (removed_by IS NULL)
    )
);

CREATE TABLE report_confirmations (
    report_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT report_confirmations_pkey PRIMARY KEY (report_id, user_id),
    CONSTRAINT report_confirmations_report_fk
        FOREIGN KEY (report_id) REFERENCES outage_reports (id) ON DELETE CASCADE,
    CONSTRAINT report_confirmations_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE safety_tips (
    id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    category TEXT NOT NULL,
    is_official BOOLEAN NOT NULL DEFAULT FALSE,
    is_published BOOLEAN NOT NULL DEFAULT FALSE,
    author_id INTEGER,
    published_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT safety_tips_id_positive CHECK (id > 0),
    CONSTRAINT safety_tips_author_fk FOREIGN KEY (author_id) REFERENCES users (id),
    CONSTRAINT safety_tips_title_valid CHECK (
        title = btrim(title) AND char_length(title) BETWEEN 1 AND 200
    ),
    CONSTRAINT safety_tips_content_valid CHECK (
        content = btrim(content) AND char_length(content) BETWEEN 1 AND 10000
    ),
    CONSTRAINT safety_tips_category_valid CHECK (
        category = upper(btrim(category))
        AND char_length(category) BETWEEN 1 AND 50
    ),
    CONSTRAINT safety_tips_publication_consistent CHECK (
        (is_published AND published_at IS NOT NULL)
        OR (NOT is_published AND published_at IS NULL)
    )
);

CREATE TABLE tip_bookmarks (
    user_id INTEGER NOT NULL,
    tip_id INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT tip_bookmarks_pkey PRIMARY KEY (user_id, tip_id),
    CONSTRAINT tip_bookmarks_user_fk
        FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
    CONSTRAINT tip_bookmarks_tip_fk
        FOREIGN KEY (tip_id) REFERENCES safety_tips (id) ON DELETE CASCADE
);

CREATE OR REPLACE FUNCTION gridwatch_set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$;

CREATE TRIGGER users_set_updated_at
BEFORE UPDATE ON users
FOR EACH ROW
EXECUTE FUNCTION gridwatch_set_updated_at();

CREATE TRIGGER safety_tips_set_updated_at
BEFORE UPDATE ON safety_tips
FOR EACH ROW
EXECUTE FUNCTION gridwatch_set_updated_at();

CREATE INDEX outage_reports_area_reported_at_idx
    ON outage_reports (city, neighborhood, reported_at DESC)
    WHERE removed_at IS NULL;

CREATE INDEX outage_reports_status_reported_at_idx
    ON outage_reports (status, reported_at DESC)
    WHERE removed_at IS NULL;

CREATE INDEX outage_reports_reported_at_idx
    ON outage_reports (reported_at DESC)
    WHERE removed_at IS NULL;

CREATE INDEX outage_reports_user_id_idx
    ON outage_reports (user_id);

CREATE INDEX outage_reports_removed_at_reported_at_idx
    ON outage_reports (removed_at, reported_at DESC);

CREATE INDEX report_confirmations_user_id_idx
    ON report_confirmations (user_id);

CREATE INDEX safety_tips_published_category_idx
    ON safety_tips (category, published_at DESC)
    WHERE is_published = TRUE;

CREATE INDEX safety_tips_author_id_idx
    ON safety_tips (author_id);

CREATE INDEX tip_bookmarks_tip_id_idx
    ON tip_bookmarks (tip_id);
