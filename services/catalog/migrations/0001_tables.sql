CREATE TABLE restaurants (
    id uuid PRIMARY KEY,
    name text NOT NULL,
    street text NOT NULL,
    postal_code text NOT NULL CHECK (postal_code ~ '^\d{5}$'),
    city text NOT NULL,
    lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
    lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
    open boolean NOT NULL DEFAULT true,
    image_url text
);

CREATE INDEX restaurants_ville ON restaurants (lower(city), name);
CREATE INDEX restaurants_nom ON restaurants (name, id);

CREATE TABLE dishes (
    id uuid PRIMARY KEY,
    restaurant_id uuid NOT NULL REFERENCES restaurants (id),
    -- Ordre d'affichage dans le menu.
    position integer NOT NULL,
    name text NOT NULL,
    description text NOT NULL,
    category text NOT NULL,
    price_cents integer NOT NULL CHECK (price_cents >= 0),
    available boolean NOT NULL DEFAULT true,
    image_url text
);

CREATE INDEX dishes_menu ON dishes (restaurant_id, position);
