-- Up Migration
CREATE TABLE orders (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    -- Identifiants de auth et de catalog. Pas de clé étrangère : ce sont les bases d'autres services.
    customer_id uuid NOT NULL,
    customer_name text NOT NULL,
    restaurant_id uuid NOT NULL,
    -- Copies prises à la commande : un prix ou un nom modifié ensuite ne change pas une commande passée.
    restaurant jsonb NOT NULL,
    items jsonb NOT NULL,
    total_cents integer NOT NULL CHECK (total_cents >= 0),
    delivery_address jsonb NOT NULL,
    status text NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK (status IN (
        'PENDING_PAYMENT', 'PAID', 'PREPARING', 'READY', 'DELIVERING', 'DELIVERED', 'PAYMENT_FAILED', 'CANCELLED'
    )),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX orders_client ON orders (customer_id, created_at DESC);
CREATE INDEX orders_restaurant ON orders (restaurant_id, created_at DESC);

CREATE TABLE payments (
    order_id uuid NOT NULL REFERENCES orders (id),
    idempotency_key uuid NOT NULL,
    accepted boolean NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (order_id, idempotency_key)
);
-- Même si le code se trompait, une commande ne peut pas être débitée deux fois.
CREATE UNIQUE INDEX payments_un_seul_debit ON payments (order_id) WHERE accepted;

-- Événements écrits dans la même transaction que la commande, puis envoyés à RabbitMQ.
CREATE TABLE outbox (
    position bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
    type text NOT NULL,
    data jsonb NOT NULL,
    occurred_at timestamptz NOT NULL DEFAULT now(),
    sent_at timestamptz
);
CREATE INDEX outbox_a_envoyer ON outbox (position) WHERE sent_at IS NULL;

-- Événements de delivery déjà traités : RabbitMQ peut livrer deux fois le même.
CREATE TABLE received_events (
    id uuid PRIMARY KEY,
    received_at timestamptz NOT NULL DEFAULT now()
);
