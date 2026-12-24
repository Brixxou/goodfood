-- 150 restaurants fictifs : 5 quartiers dans 30 villes, avec la même carte.
-- Les villes sont bien placées ; la rue et l'écart au centre sont inventés.

-- Le même texte donne toujours le même identifiant, donc les liens de démo restent valables.
-- Les chiffres 4 et 8 en font un UUID version 4, que les autres services acceptent.
CREATE FUNCTION pg_temp.identifiant(texte text) RETURNS uuid LANGUAGE sql IMMUTABLE AS
$$ SELECT overlay(overlay(md5(texte) PLACING '4' FROM 13) PLACING '8' FROM 17)::uuid $$;

INSERT INTO restaurants (id, name, street, postal_code, city, lat, lng, open)
SELECT pg_temp.identifiant(v.city || q.nom),
       'GoodFood ' || v.city || ' ' || q.nom,
       q.rue, v.postal_code, v.city,
       v.lat + q.dlat, v.lng + q.dlng,
       -- Un restaurant fermé par endroits, pour montrer le cas pendant la démo.
       NOT (q.nom = 'Ouest' AND v.city IN ('Paris', 'Lyon', 'Lille'))
FROM (VALUES
    ('Paris', '75001', 48.8566, 2.3522), ('Marseille', '13001', 43.2965, 5.3698),
    ('Lyon', '69001', 45.7640, 4.8357), ('Toulouse', '31000', 43.6047, 1.4442),
    ('Nice', '06000', 43.7102, 7.2620), ('Nantes', '44000', 47.2184, -1.5536),
    ('Montpellier', '34000', 43.6108, 3.8767), ('Strasbourg', '67000', 48.5734, 7.7521),
    ('Bordeaux', '33000', 44.8378, -0.5792), ('Lille', '59000', 50.6292, 3.0573),
    ('Rennes', '35000', 48.1173, -1.6778), ('Reims', '51100', 49.2583, 4.0317),
    ('Toulon', '83000', 43.1242, 5.9280), ('Saint-Étienne', '42000', 45.4397, 4.3872),
    ('Le Havre', '76600', 49.4944, 0.1079), ('Grenoble', '38000', 45.1885, 5.7245),
    ('Dijon', '21000', 47.3220, 5.0415), ('Angers', '49000', 47.4784, -0.5632),
    ('Nîmes', '30000', 43.8367, 4.3601), ('Clermont-Ferrand', '63000', 45.7772, 3.0870),
    ('Aix-en-Provence', '13100', 43.5297, 5.4474), ('Le Mans', '72000', 48.0061, 0.1996),
    ('Brest', '29200', 48.3904, -4.4861), ('Tours', '37000', 47.3941, 0.6848),
    ('Amiens', '80000', 49.8941, 2.2958), ('Limoges', '87000', 45.8336, 1.2611),
    ('Metz', '57000', 49.1193, 6.1757), ('Besançon', '25000', 47.2378, 6.0241),
    ('Orléans', '45000', 47.9030, 1.9093), ('Rouen', '76000', 49.4432, 1.0999)
) AS v (city, postal_code, lat, lng)
CROSS JOIN (VALUES
    ('Centre', '1 place du Marché', 0, 0),
    ('Nord', '24 rue des Écoles', 0.012, 0.002),
    ('Sud', '8 avenue de la Gare', -0.011, -0.003),
    ('Est', '15 rue des Jardins', 0.003, 0.016),
    ('Ouest', '42 rue du Moulin', -0.002, -0.015)
) AS q (nom, rue, dlat, dlng);

INSERT INTO dishes (id, restaurant_id, position, name, description, category, price_cents, available)
SELECT pg_temp.identifiant(r.id || p.name), r.id, p.position, p.name, p.description, p.category,
       p.price_cents,
       -- Le plat du jour est épuisé dans les restaurants du nord des villes.
       NOT (p.name = 'Lasagnes maison' AND r.name LIKE '% Nord')
FROM restaurants r
CROSS JOIN (VALUES
    (1, 'Velouté de saison', 'Légumes du moment, crème et croûtons', 'Entrées', 650),
    (2, 'Salade de chèvre chaud', 'Chèvre rôti, miel, noix et jeunes pousses', 'Entrées', 890),
    (3, 'Burger maison', 'Bœuf français, cheddar affiné, oignons confits, frites', 'Plats', 1450),
    (4, 'Burger végétal', 'Galette de pois chiches, avocat, sauce au yaourt, frites', 'Plats', 1390),
    (5, 'Poulet rôti', 'Cuisse fermière, jus au thym, pommes grenaille', 'Plats', 1520),
    (6, 'Lasagnes maison', 'Bœuf mijoté, béchamel, parmesan', 'Plats', 1350),
    (7, 'Bol de saumon', 'Riz vinaigré, saumon, concombre, sésame', 'Plats', 1590),
    (8, 'Tarte au citron', 'Crème de citron, meringue dorée', 'Desserts', 620),
    (9, 'Mousse au chocolat', 'Chocolat noir 70 %, fleur de sel', 'Desserts', 550),
    (10, 'Salade de fruits', 'Fruits frais découpés le matin', 'Desserts', 520),
    (11, 'Limonade artisanale', 'Citron et menthe, 33 cl', 'Boissons', 390),
    (12, 'Eau minérale', 'Bouteille de 50 cl', 'Boissons', 250)
) AS p (position, name, description, category, price_cents);
