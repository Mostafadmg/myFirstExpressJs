-- Development sample data for Marketspace.
-- Run schema.sql first, then run this whole file.

INSERT INTO users (
  name,
  role,
  bio,
  location,
  avatar_path,
  cover_photo_path,
  email,
  password_hash
)
VALUES
  (
    'Mostafa Adel',
    'seller',
    'I make small-batch goods and teach Saturday workshops.',
    'Cairo',
    'profiles/avatars/mostafa-adel.png',
    'profiles/covers/mostafa-adel-cover.png',
    'mostafa@marketspace.test',
    '$argon2id$v=19$m=65536,p=4,t=3$+g4lbEXAGtG57NLqbbJV3g$0Rl/JlIXviVAp6rfWZfQHxanzLZpGa3+Tdl4QXisSA8'
  ),
  (
    'Nora Hale',
    'seller',
    'Ceramics, slow mornings, and one-hour lessons.',
    'Portland',
    'profiles/avatars/nora-hale.png',
    'profiles/covers/nora-hale-cover.png',
    'nora@marketspace.test',
    '$argon2id$v=19$m=65536,p=4,t=3$Jc/UBwSTt+zmyHMeRrG4WA$w18wQ2cCKTQR+CzRGqkh0tS9T80c9Tcg/yK6k5FekC4'
  ),
  (
    'Lina Ortega',
    'buyer',
    'Collecting objects that will still look right in ten years.',
    'Lisbon',
    'profiles/avatars/lina-ortega.png',
    'profiles/covers/lina-ortega-cover.png',
    'lina@marketspace.test',
    '$argon2id$v=19$m=65536,p=4,t=3$b847BLJderaZAhZuWutTtA$T2g0ignbovgrNkEa8eno423C1+WMoS8E5bhEAn3Zpoc'
  ),
  (
    'Idris Cole',
    'admin',
    'Keeps the floor honest.',
    'London',
    'profiles/avatars/idris-cole.png',
    'profiles/covers/idris-cole-cover.png',
    'idris@marketspace.test',
    '$argon2id$v=19$m=65536,p=4,t=3$Ovu1/yHqkLjAwrVDa1AVMg$bqnsXP3Z1fkElqODM++X3EAD641Nt9yZ6yikDXNXqpE'
  ),
  (
    'Amina Yusuf',
    'buyer',
    'Finding useful objects made with care.',
    'Nairobi',
    'profiles/avatars/amina-yusuf.png',
    'profiles/covers/amina-yusuf-cover.png',
    'amina@marketspace.test',
    '$argon2id$v=19$m=65536,p=4,t=3$kGEHO4NykpPkWI3v4sma6Q$nYJjCiwOGHG870DzxxL2u61U2RRpeCNWCsxh3uhk02M'
  ),
  (
    'Jules Martin',
    'buyer',
    'Interested in good design and things built to last.',
    'Montreal',
    'profiles/avatars/jules-martin.png',
    'profiles/covers/jules-martin-cover.png',
    'jules@marketspace.test',
    '$argon2id$v=19$m=65536,p=4,t=3$H7nlezIcYVIHV8ikqNPc7g$cBPRw4oGBZoPg3mbHu5gccdxecMVzPusX8Wi2tgrTE4'
  ),
  (
    'Sana Rahman',
    'buyer',
    'Plants, handmade pieces, and a calmer home.',
    'Dhaka',
    'profiles/avatars/sana-rahman.png',
    'profiles/covers/sana-rahman-cover.png',
    'sana@marketspace.test',
    '$argon2id$v=19$m=65536,p=4,t=3$CYl2/Iy8eoS4YsbX2FQHfA$moABWUBgOECY+i+RXsywDp+ozNM0AsdWDZ/VPYOGCaA'
  ),
  (
    'Owen Price',
    'buyer',
    'Looking for thoughtful gifts from independent makers.',
    'Bristol',
    'profiles/avatars/owen-price.png',
    'profiles/covers/owen-price-cover.png',
    'owen@marketspace.test',
    '$argon2id$v=19$m=65536,p=4,t=3$fhDDj/UIZgOMF8RGvD/xag$c24oGfZf5OMv2TumY0vQ6KPFnDrXXfJdgfRwjRkDRUY'
  )
ON CONFLICT (name) DO UPDATE
SET
  role = EXCLUDED.role,
  bio = EXCLUDED.bio,
  location = EXCLUDED.location,
  avatar_path = EXCLUDED.avatar_path,
  cover_photo_path = EXCLUDED.cover_photo_path,
  email = EXCLUDED.email,
  password_hash = EXCLUDED.password_hash;
-- ---------------------------------------------------------------------------------------------------------------------------------------------------

INSERT INTO categories (slug, name)
VALUES
  ('home', 'Home'),
  ('audio', 'Audio'),
  ('wear', 'Wear'),
  ('plants', 'Plants'),
  ('workshop', 'Workshops')
ON CONFLICT (slug) DO UPDATE
SET name = EXCLUDED.name;

TRUNCATE TABLE reviews, comments, listing_photos, listings RESTART IDENTITY;

INSERT INTO listings (seller_id, title, description, price, type, category_id, stock)
SELECT
  seller.id,
  sample.title,
  sample.description,
  sample.price,
  sample.type,
  category.id,
  sample.stock
FROM (VALUES
  ('Mostafa Adel', 'Walnut headphone stand', 'A solid walnut cradle that keeps a pair of headphones off the desk.', 4800, 'product', 'home', 6),
  ('Mostafa Adel', 'Studio headphones', 'Closed-back pair for late mixing sessions. Comes with a spare cable.', 18900, 'product', 'audio', 4),
  ('Nora Hale', 'Linen field jacket', 'Undyed linen, two patch pockets, cut to wear over a shirt.', 22000, 'product', 'wear', 3),
  ('Nora Hale', 'Ceramic pour-over set', 'Speckled stoneware dripper and a matching 300ml server.', 6400, 'product', 'home', 8),
  ('Mostafa Adel', 'Leather weekender', 'Full-grain leather, brass hardware, fits a weekend and a book.', 34000, 'product', 'wear', 2),
  ('Nora Hale', 'Monstera in a clay pot', 'An established plant in a hand-thrown pot. Local pickup.', 7200, 'product', 'plants', 5),
  ('Mostafa Adel', 'Field watch', 'Brushed steel, leather strap, a quiet face. Ships with a travel pouch.', 27500, 'product', 'wear', 7),
  ('Mostafa Adel', 'Court sneakers', 'Leather upper, gum sole, made to be worn in, not kept in a box.', 12800, 'product', 'wear', 9),
  ('Nora Hale', 'Oak desk lamp', 'A weighted base and a linen shade. Warm bulb included.', 9600, 'product', 'home', 4),
  ('Mostafa Adel', 'Saturday knife sharpening', 'Bring up to four knives. An hour at the bench, edges you can trust.', 4500, 'service', 'workshop', NULL),
  ('Nora Hale', 'Living-room styling hour', 'We rearrange what you already own. One room, one hour, a short list of what to add later.', 8000, 'service', 'workshop', NULL),
  ('Mostafa Adel', 'Film camera lesson', 'Load a roll, meter by eye, and leave with twelve frames you meant.', 6000, 'service', 'workshop', NULL),
  ('Nora Hale', 'Clay bowl throwing', 'A wheel, a lump of stoneware, and a bowl you take home to dry.', 5500, 'service', 'workshop', NULL),
  ('Mostafa Adel', 'Travel speaker', 'Small enough for a bag, loud enough for a kitchen. USB-C.', 7900, 'product', 'audio', 11)
) AS sample(seller_name, title, description, price, type, category_slug, stock)
JOIN users AS seller ON seller.name = sample.seller_name
JOIN categories AS category ON category.slug = sample.category_slug;

INSERT INTO listing_photos (listing_id, file_path, sort_order)
SELECT listing.id, sample.file_path, sample.sort_order
FROM (VALUES
  ('Walnut headphone stand', 'listings/walnut-headphone-stand-01.jpg', 0),
  ('Walnut headphone stand', 'listings/walnut-headphone-stand-02.jpg', 1),
  ('Studio headphones', 'listings/studio-headphones-01.jpg', 0),
  ('Studio headphones', 'listings/studio-headphones-02.jpg', 1),
  ('Linen field jacket', 'listings/linen-field-jacket-01.jpg', 0),
  ('Linen field jacket', 'listings/linen-field-jacket-02.jpg', 1),
  ('Ceramic pour-over set', 'listings/ceramic-pour-over-set-01.jpg', 0),
  ('Ceramic pour-over set', 'listings/ceramic-pour-over-set-02.jpg', 1),
  ('Leather weekender', 'listings/leather-weekender-01.jpg', 0),
  ('Leather weekender', 'listings/leather-weekender-02.jpg', 1),
  ('Monstera in a clay pot', 'listings/monstera-in-a-clay-pot-01.jpg', 0),
  ('Monstera in a clay pot', 'listings/monstera-in-a-clay-pot-02.jpg', 1),
  ('Field watch', 'listings/field-watch-01.jpg', 0),
  ('Field watch', 'listings/field-watch-02.jpg', 1),
  ('Court sneakers', 'listings/court-sneakers-01.jpg', 0),
  ('Court sneakers', 'listings/court-sneakers-02.jpg', 1),
  ('Oak desk lamp', 'listings/oak-desk-lamp-01.jpg', 0),
  ('Oak desk lamp', 'listings/oak-desk-lamp-02.jpg', 1),
  ('Saturday knife sharpening', 'listings/saturday-knife-sharpening-01.jpg', 0),
  ('Saturday knife sharpening', 'listings/saturday-knife-sharpening-02.jpg', 1),
  ('Living-room styling hour', 'listings/living-room-styling-hour-01.jpg', 0),
  ('Living-room styling hour', 'listings/living-room-styling-hour-02.jpg', 1),
  ('Film camera lesson', 'listings/film-camera-lesson-01.jpg', 0),
  ('Film camera lesson', 'listings/film-camera-lesson-02.jpg', 1),
  ('Clay bowl throwing', 'listings/clay-bowl-throwing-01.jpg', 0),
  ('Clay bowl throwing', 'listings/clay-bowl-throwing-02.jpg', 1),
  ('Travel speaker', 'listings/travel-speaker-01.jpg', 0),
  ('Travel speaker', 'listings/travel-speaker-02.jpg', 1)
) AS sample(listing_title, file_path, sort_order)
JOIN listings AS listing ON listing.title = sample.listing_title;

INSERT INTO comments (listing_id, user_id, body)
SELECT listing.id, author.id, sample.body
FROM (VALUES
  ('Walnut headphone stand', 'Lina Ortega', 'The walnut grain looks beautiful on my desk, and the stand feels sturdy.'),
  ('Walnut headphone stand', 'Amina Yusuf', 'Would this fit larger over-ear headphones? The base looks nicely balanced.'),
  ('Studio headphones', 'Jules Martin', 'The closed-back design is great for recording at home.'),
  ('Studio headphones', 'Lina Ortega', 'How long is the included cable? I need enough room to move around.'),
  ('Linen field jacket', 'Sana Rahman', 'The natural linen colour works with almost everything I own.'),
  ('Linen field jacket', 'Amina Yusuf', 'Is the fit relaxed enough for a light jumper underneath?'),
  ('Ceramic pour-over set', 'Lina Ortega', 'The matching dripper and server make a lovely morning coffee set.'),
  ('Ceramic pour-over set', 'Owen Price', 'Does the dripper fit a standard paper filter?'),
  ('Leather weekender', 'Idris Cole', 'The brass details and leather look like they will age really well.'),
  ('Leather weekender', 'Jules Martin', 'Would it fit under an airline seat as a personal item?'),
  ('Monstera in a clay pot', 'Sana Rahman', 'The clay pot is a great touch. How tall is the plant including the pot?'),
  ('Monstera in a clay pot', 'Amina Yusuf', 'I like that this is available for local pickup.'),
  ('Field watch', 'Owen Price', 'The simple dial is exactly what I have been looking for.'),
  ('Field watch', 'Idris Cole', 'Does the travel pouch come with the watch?'),
  ('Court sneakers', 'Lina Ortega', 'The gum sole and clean shape look great together.'),
  ('Court sneakers', 'Sana Rahman', 'Do these fit true to size?'),
  ('Oak desk lamp', 'Jules Martin', 'Would the shade work with a warm white bulb?'),
  ('Oak desk lamp', 'Amina Yusuf', 'This would be perfect on a bedside table.'),
  ('Saturday knife sharpening', 'Lina Ortega', 'Can I bring kitchen knives with different blade lengths?'),
  ('Saturday knife sharpening', 'Jules Martin', 'I have four knives ready. Should I book a time in advance?'),
  ('Living-room styling hour', 'Amina Yusuf', 'I like the idea of making better use of the furniture I already have.'),
  ('Living-room styling hour', 'Sana Rahman', 'Can we focus on a small living room and storage layout?'),
  ('Film camera lesson', 'Idris Cole', 'I have never loaded film before. Is the lesson suitable for a beginner?'),
  ('Film camera lesson', 'Owen Price', 'Do I need to bring my own camera?'),
  ('Clay bowl throwing', 'Lina Ortega', 'This sounds like a fun first pottery class.'),
  ('Clay bowl throwing', 'Jules Martin', 'How long does the session usually take?'),
  ('Travel speaker', 'Sana Rahman', 'USB-C charging is handy. How many hours does the battery last?'),
  ('Travel speaker', 'Amina Yusuf', 'Small enough for a bag but still loud enough for the kitchen sounds ideal.')
) AS sample(listing_title, author_name, body)
JOIN listings AS listing ON listing.title = sample.listing_title
JOIN users AS author ON author.name = sample.author_name;


INSERT INTO reviews (listing_id, user_id, rating, body)
SELECT listing.id, author.id, sample.rating, sample.body
FROM (VALUES
  ('Walnut headphone stand', 'Lina Ortega', 5, 'Sits exactly where I wanted it. The grain is the whole point.'),
  ('Walnut headphone stand', 'Owen Price', 4, 'Heavier than the photo suggests, in a good way.'),
  ('Walnut headphone stand', 'Jules Martin', 5, 'The cradle is wide enough for my over-ear pair.'),

  ('Studio headphones', 'Amina Yusuf', 4, 'Closed enough that the rest of the flat cannot hear the mix.'),
  ('Studio headphones', 'Sana Rahman', 5, 'The spare cable mattered the first week.'),
  ('Studio headphones', 'Idris Cole', 3, 'Comfortable for an hour. The headband pressed after that.'),

  ('Linen field jacket', 'Lina Ortega', 5, 'Undyed linen, and it already looks better than the day it arrived.'),
  ('Linen field jacket', 'Jules Martin', 4, 'Room for a jumper. The pockets sit where my hands actually are.'),
  ('Linen field jacket', 'Owen Price', 4, 'Wrinkles immediately, which is the linen doing its job.'),

  ('Ceramic pour-over set', 'Amina Yusuf', 5, 'The dripper and the server belong together on the counter.'),
  ('Ceramic pour-over set', 'Sana Rahman', 4, 'Fits a standard paper filter. The speckled glaze is quiet.'),
  ('Ceramic pour-over set', 'Idris Cole', 5, 'Coffee tastes the same. The table looks better.'),

  ('Leather weekender', 'Owen Price', 5, 'Brass hardware, and the leather already darkened at the handle.'),
  ('Leather weekender', 'Lina Ortega', 4, 'A weekend and a book fit. A laptop is a squeeze.'),
  ('Leather weekender', 'Amina Yusuf', 5, 'It went under the seat on a short flight.'),

  ('Monstera in a clay pot', 'Jules Martin', 5, 'The plant arrived upright and the pot is the part I notice.'),
  ('Monstera in a clay pot', 'Sana Rahman', 4, 'Taller than I expected once the pot is counted.'),
  ('Monstera in a clay pot', 'Owen Price', 3, NULL),

  ('Field watch', 'Idris Cole', 4, 'The face stays quiet. The pouch came in the box.'),
  ('Field watch', 'Lina Ortega', 5, 'Brushed steel, and it does not shout from across the room.'),
  ('Field watch', 'Amina Yusuf', 4, 'The strap was stiff for two days, then it settled.'),

  ('Court sneakers', 'Sana Rahman', 5, 'True to size. The gum sole is the part people comment on.'),
  ('Court sneakers', 'Jules Martin', 3, NULL),
  ('Court sneakers', 'Owen Price', 4, 'Worn in by the end of the first week, not ruined.'),

  ('Oak desk lamp', 'Amina Yusuf', 5, 'The base stays put when I move the shade.'),
  ('Oak desk lamp', 'Lina Ortega', 4, 'Warm bulb included, and it is actually warm.'),
  ('Oak desk lamp', 'Idris Cole', 4, 'Lives on a bedside table now. The shade is linen, not paper.'),

  ('Saturday knife sharpening', 'Jules Martin', 5, 'Left with four knives that actually cut tomatoes.'),
  ('Saturday knife sharpening', 'Owen Price', 5, 'An hour at the bench, and he explained the angle.'),
  ('Saturday knife sharpening', 'Sana Rahman', 4, 'Booked ahead. Different blade lengths were fine.'),

  ('Living-room styling hour', 'Amina Yusuf', 4, 'We moved what I already owned. The room got quieter.'),
  ('Living-room styling hour', 'Lina Ortega', 5, 'One hour, one room, and a short list I have not bought yet.'),
  ('Living-room styling hour', 'Idris Cole', 3, 'Useful. I wanted more time on the storage wall.'),

  ('Film camera lesson', 'Owen Price', 5, 'Loaded a roll for the first time and metered by eye.'),
  ('Film camera lesson', 'Jules Martin', 4, 'I brought my own camera. Twelve frames, most of them meant.'),
  ('Film camera lesson', 'Sana Rahman', 5, 'Beginner-friendly. The lesson started with loading the film.'),

  ('Clay bowl throwing', 'Lina Ortega', 4, 'A first class. The bowl is drying at home.'),
  ('Clay bowl throwing', 'Amina Yusuf', 5, 'About an hour on the wheel, then the bowl was mine.'),
  ('Clay bowl throwing', 'Idris Cole', 4, 'Stoneware, and the tutor caught the wobble early.'),

  ('Travel speaker', 'Sana Rahman', 4, 'USB-C, and it lasted a Saturday in the kitchen.'),
  ('Travel speaker', 'Jules Martin', 5, 'Small enough for the bag. Loud enough that we stopped the other speaker.'),
  ('Travel speaker', 'Owen Price', 4, 'The battery made it through dinner and the walk home.')
) AS sample(listing_title, author_name, rating, body)
JOIN listings AS listing ON listing.title = sample.listing_title
JOIN users AS author ON author.name = sample.author_name;

