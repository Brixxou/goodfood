-- Up Migration
CREATE TABLE users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Toujours enregistré en minuscules.
    email text NOT NULL UNIQUE CHECK (email = lower(email)),
    name text NOT NULL,
    role text NOT NULL CHECK (role IN ('client', 'restaurant', 'livreur', 'admin')),
    -- Identifiant du restaurant dans catalog. Pas de clé étrangère : c'est la base d'un autre service.
    restaurant_id uuid CHECK ((role = 'restaurant') = (restaurant_id IS NOT NULL)),
    password_hash text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
