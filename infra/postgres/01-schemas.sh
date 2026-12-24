#!/bin/sh
# Joué une seule fois, à la création du volume. Un rôle et un schéma par service :
# un service ne peut pas lire les tables d'un autre.
set -eu

creer() {
  psql -v ON_ERROR_STOP=1 -v role="$1" -v mdp="$2" -U "$POSTGRES_USER" -d "$POSTGRES_DB" <<'SQL'
CREATE ROLE :"role" LOGIN PASSWORD :'mdp';
CREATE SCHEMA :"role" AUTHORIZATION :"role";
ALTER ROLE :"role" SET search_path = :"role";
SQL
}

psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c 'REVOKE ALL ON SCHEMA public FROM PUBLIC'
creer auth "$AUTH_DB_PASSWORD"
creer catalog "$CATALOG_DB_PASSWORD"
creer orders "$ORDER_DB_PASSWORD"
creer delivery "$DELIVERY_DB_PASSWORD"
