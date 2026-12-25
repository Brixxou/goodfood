FROM rust:1.100.1-alpine AS construction
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
# Compile les dépendances seules : cette couche reste en cache tant qu'elles ne changent pas.
RUN mkdir src && echo 'fn main() {}' > src/main.rs && touch src/lib.rs && cargo build --release --locked
COPY migrations ./migrations
COPY src ./src
RUN touch src/main.rs src/lib.rs && cargo build --release --locked

FROM alpine:3.25.1
# Correctifs de sécurité parus depuis cette version d'Alpine.
RUN apk upgrade --no-cache && adduser -D -H -u 10001 catalog
COPY --from=construction /app/target/release/catalog /usr/local/bin/catalog
USER 10001
EXPOSE 3000
HEALTHCHECK --interval=5s --timeout=4s --retries=10 CMD wget -q -O /dev/null http://127.0.0.1:3000/health/ready
CMD ["catalog"]
