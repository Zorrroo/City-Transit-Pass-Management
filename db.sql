-- Create ENUMs for strict data validation
CREATE TYPE user_role AS ENUM ('Commuter', 'Validator', 'Admin');
CREATE TYPE pass_status AS ENUM ('Active', 'Expired');

-- 1. TransportModes Table
CREATE TABLE transport_modes (
    id SERIAL PRIMARY KEY,
    name VARCHAR(50) NOT NULL,
    code VARCHAR(20) UNIQUE NOT NULL -- e.g., 'BUS', 'METRO'
);

-- 2. Users Table
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    mobile VARCHAR(15) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    role user_role DEFAULT 'Commuter' NOT NULL,
    created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- 3. PassTypes Table
CREATE TABLE pass_types (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL, -- e.g., 'Daily Metro+Bus', 'Monthly Bus'
    validity_days INT NOT NULL CHECK (validity_days > 0),
    price DECIMAL(10, 2) NOT NULL CHECK (price >= 0),
    transport_modes TEXT[] NOT NULL, -- Array of transport mode codes, e.g., ARRAY['BUS', 'METRO']
    max_trips_per_day INT -- NULL implies unlimited trips
);

-- 4. UserPasses Table
CREATE TABLE user_passes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    pass_type_id INT NOT NULL REFERENCES pass_types(id),
    pass_code VARCHAR(100) UNIQUE NOT NULL, -- The QR code string
    purchase_date TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
    expiry_date TIMESTAMPTZ NOT NULL,
    status pass_status DEFAULT 'Active' NOT NULL
);

-- 5. Trips Table (Journey History)
CREATE TABLE trips (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_pass_id UUID NOT NULL REFERENCES user_passes(id),
    validated_by UUID NOT NULL REFERENCES users(id), -- Validator who scanned it
    transport_mode VARCHAR(20) NOT NULL REFERENCES transport_modes(code),
    route_info VARCHAR(255),
    validated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
);

-- Speed up pass validation lookups
CREATE INDEX idx_user_passes_pass_code ON user_passes(pass_code);
CREATE INDEX idx_user_passes_user_id ON user_passes(user_id);

-- Speed up trip history queries and anti-passback checks
CREATE INDEX idx_trips_user_pass_id ON trips(user_pass_id);
CREATE INDEX idx_trips_validated_at ON trips(validated_at);

-- Insert Transport Modes
INSERT INTO transport_modes (name, code) VALUES 
('City Bus', 'BUS'),
('Rapid Metro', 'METRO'),
('Water Ferry', 'FERRY');

-- Insert Pass Types
INSERT INTO pass_types (name, validity_days, price, transport_modes, max_trips_per_day) VALUES 
('Daily Bus Pass', 1, 50.00, ARRAY['BUS'], 4),
('Daily Metro+Bus Pass', 1, 150.00, ARRAY['BUS', 'METRO'], NULL),
('Weekly Metro Pass', 7, 600.00, ARRAY['METRO'], 10),
('Monthly All-Access Pass', 30, 2000.00, ARRAY['BUS', 'METRO', 'FERRY'], NULL);