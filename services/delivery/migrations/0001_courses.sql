CREATE TABLE deliveries (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Identifiant de order. Une commande ne donne qu'une course, même si l'événement arrive deux fois.
    order_id uuid NOT NULL UNIQUE,
    status text NOT NULL CHECK (status IN ('WAITING', 'AVAILABLE', 'ASSIGNED', 'PICKED_UP', 'DELIVERED')),
    restaurant jsonb NOT NULL,
    customer_name text NOT NULL,
    delivery_address jsonb NOT NULL,
    -- Identifiant du livreur dans auth.
    courier_id uuid CHECK ((courier_id IS NULL) = (status IN ('WAITING', 'AVAILABLE'))),
    -- Dernier itinéraire rendu par le fournisseur de cartes. Le redemander marche même s'il tombe ensuite.
    route jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX deliveries_disponibles ON deliveries (created_at) WHERE status = 'AVAILABLE';
CREATE INDEX deliveries_livreur ON deliveries (courier_id, created_at) WHERE status IN ('ASSIGNED', 'PICKED_UP');

-- Commandes prêtes dont le paiement n'est pas encore arrivé : RabbitMQ ne garantit pas l'ordre.
CREATE TABLE ready_orders (
    order_id uuid PRIMARY KEY
);

-- Événements déjà traités : RabbitMQ peut livrer deux fois le même.
CREATE TABLE received_events (
    id uuid PRIMARY KEY,
    received_at timestamptz NOT NULL DEFAULT now()
);

-- Événements écrits dans la même transaction que la course, puis envoyés à RabbitMQ.
CREATE TABLE outbox (
    position bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    type text NOT NULL,
    data jsonb NOT NULL,
    occurred_at timestamptz NOT NULL DEFAULT now(),
    sent_at timestamptz
);
CREATE INDEX outbox_a_envoyer ON outbox (position) WHERE sent_at IS NULL;
