-- Adresses relatives au site web, qui héberge les photos dans apps/web/public/plats.
UPDATE dishes SET image_url = '/plats/' || p.fichier || '.webp'
FROM (VALUES
    ('Velouté de saison', 'veloute'), ('Salade de chèvre chaud', 'chevre'),
    ('Burger maison', 'burger'), ('Burger végétal', 'burger-vegetal'),
    ('Poulet rôti', 'poulet'), ('Lasagnes maison', 'lasagnes'), ('Bol de saumon', 'saumon'),
    ('Tarte au citron', 'tarte-citron'), ('Mousse au chocolat', 'mousse'), ('Salade de fruits', 'fruits'),
    ('Limonade artisanale', 'limonade'), ('Eau minérale', 'eau')
) AS p (plat, fichier)
WHERE dishes.name = p.plat;
