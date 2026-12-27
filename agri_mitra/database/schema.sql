-- Agri Mitra complete MySQL/TiDB-compatible schema.
-- Apply this after creating/selecting the agri_mitra database.
-- Flask creates the same tables automatically for local SQLite development.

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTO_INCREMENT,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    phone VARCHAR(20) UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    preferred_language VARCHAR(20) NOT NULL DEFAULT 'en',
    profile_image_url VARCHAR(500),
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_users_email (email)
);

CREATE TABLE IF NOT EXISTS farms (
    id INTEGER AUTO_INCREMENT,
    user_id INTEGER NOT NULL,
    farm_name VARCHAR(150) NOT NULL,
    area_acres DECIMAL(10, 2), state VARCHAR(100), district VARCHAR(100),
    taluk VARCHAR(100), village VARCHAR(100), latitude DECIMAL(10, 7), longitude DECIMAL(10, 7),
    soil_type VARCHAR(100), irrigation_type VARCHAR(100), soil_ph DECIMAL(5, 2),
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    CONSTRAINT fk_farms_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_farms_user (user_id)
);

CREATE TABLE IF NOT EXISTS crops (
    id INTEGER PRIMARY KEY AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL UNIQUE, scientific_name VARCHAR(150), category VARCHAR(80),
    description TEXT, active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_crops_active (active)
);

CREATE TABLE IF NOT EXISTS crop_cycles (
    id INTEGER PRIMARY KEY AUTO_INCREMENT,
    farm_id INTEGER NOT NULL, crop_id INTEGER NOT NULL, variety VARCHAR(100),
    planting_date DATE, expected_harvest_date DATE, actual_harvest_date DATE,
    status VARCHAR(30) NOT NULL DEFAULT 'planned', notes TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_crop_cycles_farm FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE,
    CONSTRAINT fk_crop_cycles_crop FOREIGN KEY (crop_id) REFERENCES crops(id) ON DELETE RESTRICT,
    INDEX idx_crop_cycles_farm (farm_id), INDEX idx_crop_cycles_crop (crop_id), INDEX idx_crop_cycles_status (status)
);

CREATE TABLE IF NOT EXISTS sensor_readings (
    id INTEGER PRIMARY KEY AUTO_INCREMENT,
    farm_id INTEGER NOT NULL, temperature DECIMAL(6, 2), humidity DECIMAL(6, 2), soil_moisture DECIMAL(6, 2),
    recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_sensor_readings_farm FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE,
    INDEX idx_sensor_readings_farm_time (farm_id, recorded_at)
);

CREATE TABLE IF NOT EXISTS crop_recommendations (
    id INTEGER PRIMARY KEY AUTO_INCREMENT,
    farm_id INTEGER, nitrogen DECIMAL(10, 2), phosphorus DECIMAL(10, 2), potassium DECIMAL(10, 2),
    soil_ph DECIMAL(5, 2), temperature DECIMAL(6, 2), humidity DECIMAL(6, 2), rainfall DECIMAL(10, 2),
    soil_moisture DECIMAL(10, 2), recommended_crop VARCHAR(100) NOT NULL, confidence DECIMAL(8, 6),
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_crop_recommendations_farm FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE SET NULL,
    INDEX idx_crop_recommendations_farm_time (farm_id, created_at)
);

CREATE TABLE IF NOT EXISTS calendar_activities (
    id INTEGER PRIMARY KEY AUTO_INCREMENT,
    farm_id INTEGER NOT NULL, crop_cycle_id INTEGER, title VARCHAR(200) NOT NULL, description TEXT,
    activity_date DATE NOT NULL, priority VARCHAR(20) NOT NULL DEFAULT 'medium',
    status VARCHAR(20) NOT NULL DEFAULT 'pending', completed_at DATETIME,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_calendar_activities_farm FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE,
    CONSTRAINT fk_calendar_activities_cycle FOREIGN KEY (crop_cycle_id) REFERENCES crop_cycles(id) ON DELETE SET NULL,
    INDEX idx_calendar_activities_farm_date (farm_id, activity_date), INDEX idx_calendar_activities_status (status)
);

CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY AUTO_INCREMENT,
    farm_id INTEGER NOT NULL, crop_cycle_id INTEGER, category VARCHAR(50) NOT NULL,
    description VARCHAR(255), amount DECIMAL(12, 2) NOT NULL, expense_date DATE NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_expenses_farm FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE,
    CONSTRAINT fk_expenses_cycle FOREIGN KEY (crop_cycle_id) REFERENCES crop_cycles(id) ON DELETE SET NULL,
    INDEX idx_expenses_farm_date (farm_id, expense_date), INDEX idx_expenses_category (category)
);

CREATE TABLE IF NOT EXISTS harvest_records (
    id INTEGER PRIMARY KEY AUTO_INCREMENT,
    farm_id INTEGER NOT NULL, crop_cycle_id INTEGER, harvest_date DATE NOT NULL,
    quantity DECIMAL(12, 2) NOT NULL, unit VARCHAR(30) NOT NULL DEFAULT 'kg',
    quality_grade VARCHAR(50), notes TEXT, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_harvest_records_farm FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE,
    CONSTRAINT fk_harvest_records_cycle FOREIGN KEY (crop_cycle_id) REFERENCES crop_cycles(id) ON DELETE SET NULL,
    INDEX idx_harvest_records_farm_date (farm_id, harvest_date)
);

CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTO_INCREMENT,
    farm_id INTEGER NOT NULL, harvest_id INTEGER, crop_name VARCHAR(100) NOT NULL,
    mandi_name VARCHAR(150), mandi_location VARCHAR(200), quantity DECIMAL(12, 2) NOT NULL,
    unit VARCHAR(30) NOT NULL DEFAULT 'kg', price_per_unit DECIMAL(12, 2) NOT NULL,
    total_revenue DECIMAL(14, 2) NOT NULL, sale_date DATE NOT NULL, notes TEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_sales_farm FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE,
    CONSTRAINT fk_sales_harvest FOREIGN KEY (harvest_id) REFERENCES harvest_records(id) ON DELETE SET NULL,
    INDEX idx_sales_farm_date (farm_id, sale_date), INDEX idx_sales_harvest (harvest_id)
);

CREATE TABLE IF NOT EXISTS feedback (
    id INTEGER PRIMARY KEY AUTO_INCREMENT,
    user_id INTEGER NOT NULL, rating INTEGER, category VARCHAR(50), message TEXT NOT NULL,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_feedback_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_feedback_user (user_id)
);

CREATE TABLE IF NOT EXISTS field_crop_progress (
    id INTEGER PRIMARY KEY AUTO_INCREMENT,
    farm_id INTEGER NOT NULL, crop_cycle_id INTEGER NOT NULL, recorded_on DATE NOT NULL,
    growth_stage VARCHAR(80), health_score DECIMAL(5, 2), soil_moisture DECIMAL(6, 2),
    notes TEXT, image_url VARCHAR(500), created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_progress_farm FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE CASCADE,
    CONSTRAINT fk_progress_cycle FOREIGN KEY (crop_cycle_id) REFERENCES crop_cycles(id) ON DELETE CASCADE,
    INDEX idx_progress_farm_date (farm_id, recorded_on), INDEX idx_progress_cycle_date (crop_cycle_id, recorded_on)
);

CREATE TABLE IF NOT EXISTS ai_conversations (
    id INTEGER PRIMARY KEY AUTO_INCREMENT,
    user_id INTEGER NOT NULL, farm_id INTEGER, user_message TEXT NOT NULL, ai_response TEXT NOT NULL,
    language VARCHAR(20) NOT NULL DEFAULT 'en', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_ai_conversations_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_ai_conversations_farm FOREIGN KEY (farm_id) REFERENCES farms(id) ON DELETE SET NULL,
    INDEX idx_ai_conversations_user_time (user_id, created_at), INDEX idx_ai_conversations_farm (farm_id)
);

CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTO_INCREMENT,
    user_id INTEGER NOT NULL, title VARCHAR(200) NOT NULL, message TEXT NOT NULL,
    notification_type VARCHAR(50) NOT NULL DEFAULT 'general', is_read BOOLEAN NOT NULL DEFAULT FALSE,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_notifications_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_notifications_user_read_time (user_id, is_read, created_at)
);

CREATE TABLE IF NOT EXISTS revoked_tokens (
    id INTEGER PRIMARY KEY AUTO_INCREMENT,
    jti VARCHAR(36) NOT NULL UNIQUE,
    user_id INTEGER NOT NULL,
    revoked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME NOT NULL,
    CONSTRAINT fk_revoked_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_revoked_tokens_jti (jti),
    INDEX idx_revoked_tokens_user (user_id)
);
