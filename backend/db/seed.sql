-- Development sample data for Marketspace.
-- Development only: empties the main tables, then inserts demo data.
-- Build the structure first with `npm run migrate up`, then run `npm run db:seed`.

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

-- Re-seeding starts with nobody banned (is_banned defaults to FALSE on insert,
-- but the upsert above keeps old values, so reset it explicitly).
UPDATE users SET is_banned = FALSE;

-- 20 extra sample users (so the admin Manage users page has enough rows to paginate). Password for all: marketspace123
INSERT INTO users (name, role, bio, location, email, password_hash)
VALUES

  ('Priya Nair', 'buyer', 'Always hunting for well-made kitchen tools.', 'Mumbai', 'priya@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$ZImwJBSVO26SM8r2aIbZ5A$/MbIs9JA5mdEkk6EJT9YQeC9tkuVSwiy9E7lFX6zJwE'),
  ('Tomas Berg', 'buyer', 'Vintage audio and quiet corners.', 'Stockholm', 'tomas@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$TO+PjWrJCpuzJX3S4TNZZQ$M/C0VnH8+Gc4ugEVqe1ok803PoNfysbVlKfbU5FhUx4'),
  ('Chloe Dubois', 'buyer', 'Likes handmade objects with a story.', 'Lyon', 'chloe@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$MjXPAOQr6crJvXaUq/euPA$Hd56nP8dnTojxNO9O9Jov8f/+ndDjqtJjpSRAhzuNuA'),
  ('Kwame Mensah', 'seller', 'Woodworker making small furniture and gifts.', 'Accra', 'kwame@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$14UecwnQAIBvecgOczWSFA$LZF/0buaU+N+9/Oy+h4sbgP/ILguP+I/m7zQfOZl66Q'),

  ('Hana Sato', 'seller', 'Ceramics and tea ware, made in small batches.', 'Kyoto', 'hana@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$LR4h85kbEIRi+wbYLtUp5A$HKRbeZ3eeDngsun2nERp60d5luepVAgFv4GkFJMD2w8'),
  ('Liam O''Connor', 'buyer', 'Collects travel gear that lasts.', 'Dublin', 'liam@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$343ulxp8xidBdKK78kUTXA$8r4tQ41A/DC7ZXSD7vq9jxQcnyZyQ42LCQ8WeBD3klg'),
  ('Sofia Rossi', 'buyer', 'Design-minded shopper, mostly lighting.', 'Milan', 'sofia@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$PH+bnTnge+sbHZKczzQXyA$7wePnwCYXdB6Cweo7l8NdvjuyOijELw6OOcrediW16c'),
  ('Ravi Patel', 'seller', 'Restores old watches and cameras.', 'Leicester', 'ravi@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$4VRx8y7/rJj417xfaHG9Lw$/A5o+MEc7vn0nDA/SCjtWBE6NVX/RRhYkOBvqwal0HU'),
  ('Elena Petrova', 'buyer', 'Plants, books and slow weekends.', 'Tallinn', 'elena@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$KFmIFuUKT+xM09Ofy5wDsA$2Cp2cC0coMUZdMVk3WQfHwTZqv1WYLeN00rgNIETzkY'),
  ('Diego Alvarez', 'seller', 'Leather goods stitched by hand.', 'Mexico City', 'diego@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$soAsikMhZxSSYCKEF2nHVg$6qyKq/5IBnIoXcZHQUH+/qDMJc8GB3N5JssMG9vJvkw'),
  ('Maya Johnson', 'buyer', 'Looking for gifts that feel personal.', 'Atlanta', 'maya@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$OG+g/NFjj/AepBCIo48tDA$rtNmxL22cYWiSbbuwVmAHPy7mWecBVnzh50/Hom6wc8'),
  ('Omar Haddad', 'seller', 'Textiles and woven home goods.', 'Amman', 'omar@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$0QxvNUMY2Da3LohgiUEwKA$zMnGNQpMnzwa+VxyTlDgv0ui52BcGOPJINC+MJ1p4+U'),
  ('Ingrid Larsen', 'buyer', 'Minimal interiors and good coffee.', 'Oslo', 'ingrid@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$iRjSgVvM2Ue62CvyXvpDuQ$MqLN3ECDM0t8UZNz3ayGH/Moh9QHcG2gs3t/tGk9rv0'),
  ('Yusuf Demir', 'buyer', 'Loves a bargain on quality tools.', 'Istanbul', 'yusuf@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$JBgKeMlCn4zltk8w+xPkjw$mF88W2D1moWI4GDVmOOWhfqVZE/Mve0TUaVAYCeW6qc'),
  ('Grace Kim', 'seller', 'Stationery and printed goods.', 'Seoul', 'grace@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$HoZzeTWCrcqfyC7uP3z5oQ$V3syX0wwmSIGiPkxnC5Fty6dAFn3Uquil2rqBkmSP18'),
  ('Ben Carter', 'buyer', 'Weekend maker and market regular.', 'Cardiff', 'ben@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$WiiHVRIxZJbMjZOUFUyw/g$NaN6AZ66JSULEkVBzxoLVthUbtxkEmLChivr8fTsaDA'),
  ('Zara Khan', 'seller', 'Embroidered clothing and accessories.', 'Lahore', 'zara@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$rstZ1NwaXt74dhDqBLRzVw$rxlXU7dMO/Vx00Q0OwcchkE+oiCrz4sgh0Z1C5Vlsuk'),
  ('Mateo Silva', 'buyer', 'Surf, sneakers and secondhand finds.', 'Lisbon', 'mateo@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$/2PqxatGmWKCIr30xb1RrQ$oos6FLy+DLcsUumjNOZAgzmxbEeFpwqQmTTy0JbEtGw'),
  ('Aisha Bello', 'seller', 'Natural soaps and candles.', 'Lagos', 'aisha@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$L9YL1FvaAvuHp+rp2RDo7w$Df9vehWnTp1fXU2hiGxMg2rqenl4lYi264vlSmcp/uU'),
  ('Felix Wagner', 'buyer', 'Vinyl, headphones and desk setups.', 'Berlin', 'felix@marketspace.test', '$argon2id$v=19$m=65536,p=4,t=3$0jVyF829+gfbOcGYAri5LQ$p9peOd9N3u/u4hV3Yhc/FtvFWUdp1nobwojPpFfPBro')
ON CONFLICT DO NOTHING;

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

TRUNCATE TABLE
  bookings,
  order_items,
  orders,
  cart_items,
  favorites,
  follows,
  reviews,
  comments,
  listing_photos,
  listings
RESTART IDENTITY;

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

-- ---------------------------------------------------------------------------------------------------------------------------------------------------
-- 30 sample orders spread across every account (needs the orders tables; run on an EMPTY orders table).
-- Deterministic: same data every run. Nobody buys their own listing. Prices/titles are COPIED from
-- listings into order_items, exactly like real checkout will do.

-- 1) Orders: order n goes to user number ((n-1) mod user_count)+1, so every account gets some.
--    Newest 3 are pending, then paid, shipped, the rest completed; every 10th is cancelled.
INSERT INTO orders (user_id, status, total_cents, shipping_address, created_at)
SELECT
  buyer.id,
  CASE
    WHEN n % 10 = 0 THEN 'cancelled'
    WHEN n <= 3 THEN 'pending'
    WHEN n <= 6 THEN 'paid'
    WHEN n <= 9 THEN 'shipped'
    ELSE 'completed'
  END,
  0,
  ((n * 7) % 90 + 1) || ' Sample Road, Bristol BS0 0AA',
  TIMESTAMPTZ '2026-11-15 12:00:00+00' - make_interval(hours => n * 36)
FROM generate_series(1, 30) AS n
JOIN (
  SELECT id, row_number() OVER (ORDER BY id) AS rn, count(*) OVER () AS cnt
  FROM users
) AS buyer ON buyer.rn = ((n - 1) % buyer.cnt) + 1
ORDER BY n;

-- 2) Lines: each order gets 1 to 3 different products (never the buyer's own), quantity 1 to 3.
INSERT INTO order_items (order_id, listing_id, title, quantity, unit_price_cents)
SELECT ord.id, pick.id, pick.title, 1 + (ord.n + line) % 3, pick.price
FROM (
  SELECT id, user_id, row_number() OVER (ORDER BY id) AS n
  FROM orders
) AS ord
CROSS JOIN LATERAL generate_series(0, ord.n % 3) AS line
CROSS JOIN LATERAL (
  SELECT l.id, l.title, l.price
  FROM listings AS l
  WHERE l.type = 'product' AND l.seller_id <> ord.user_id
  ORDER BY (l.id * 7 + ord.n * 13) % 101, l.id
  LIMIT 1 OFFSET line
) AS pick;

-- 3) Each order's total is the sum of its lines, so the two tables always agree.
UPDATE orders
SET total_cents = totals.total
FROM (
  SELECT order_id, SUM(quantity * unit_price_cents)::int AS total
  FROM order_items
  GROUP BY order_id
) AS totals
WHERE orders.id = totals.order_id;

-- CATALOGUE_EXPANSION_2026_11_16_BEGIN
-- Also safe to run this section alone on an existing database: no truncation,
-- no order/cart changes and no reset of stock on existing listings.
-- Size variants share the same representative generated product photograph.
INSERT INTO listings (seller_id, title, description, price, type, category_id, stock)
SELECT seller.id, sample.title, sample.description, sample.price, 'product', category.id, sample.stock
FROM (VALUES
  ('Nora Hale', 'Oatmeal linen throw', 'A softly washed oatmeal linen throw, 130 x 170 cm, with hand-finished fringes. An everyday layer for a reading chair.', 6800, 'home', 12),
  ('Nora Hale', 'Oatmeal linen throw — generous size', 'Our oatmeal linen weave in a generous 180 x 220 cm size. Representative photograph shows the same fabric and finish.', 9800, 'home', 2),
  ('Mostafa Adel', 'Cedar amber candle', 'A small-batch cedar-scented soy candle in reusable amber glass, 180 g. Cotton wick and metal lid.', 2400, 'home', 24),
  ('Mostafa Adel', 'Cedar amber candle — large', 'A longer-lasting 300 g pour of our cedar soy candle in amber glass. Representative photograph shows the same vessel style.', 3600, 'home', 0),
  ('Nora Hale', 'Moss ceramic matcha set', 'A hand-glazed moss-green bowl, bamboo whisk and scoop. A quiet morning ritual, packed as a set.', 5800, 'home', 7),
  ('Nora Hale', 'Moss matcha set — numbered edition', 'One final set from a numbered small batch. Includes the same bowl, whisk and scoop; representative photograph. Useful for practising the last-item checkout race.', 7800, 'home', 1),
  ('Mostafa Adel', 'Olive canvas daypack', 'Waxed olive canvas, tan leather straps and brass buckles. The 18 litre everyday size, with a padded inner sleeve.', 11800, 'wear', 6),
  ('Mostafa Adel', 'Olive canvas daypack — weekender', 'The roomier 26 litre version of our olive canvas pack. Same materials and finish as the representative photograph.', 14800, 'wear', 3)
) AS sample(seller_name, title, description, price, category_slug, stock)
JOIN users AS seller ON seller.name = sample.seller_name
JOIN categories AS category ON category.slug = sample.category_slug
WHERE NOT EXISTS (
  SELECT 1 FROM listings AS existing
  WHERE existing.seller_id = seller.id AND existing.title = sample.title
);

INSERT INTO listing_photos (listing_id, file_path, sort_order)
SELECT listing.id, sample.file_path, 0
FROM (VALUES
  ('Oatmeal linen throw', 'listings/ai-linen-throw.png'),
  ('Oatmeal linen throw — generous size', 'listings/ai-linen-throw-large.png'),
  ('Cedar amber candle', 'listings/ai-amber-candle.png'),
  ('Cedar amber candle — large', 'listings/ai-amber-candle-large.png'),
  ('Moss ceramic matcha set', 'listings/ai-matcha-set.png'),
  ('Moss matcha set — numbered edition', 'listings/ai-matcha-set-edition.png'),
  ('Olive canvas daypack', 'listings/ai-canvas-backpack.png'),
  ('Olive canvas daypack — weekender', 'listings/ai-canvas-backpack-weekender.png')
) AS sample(title, file_path)
JOIN listings AS listing ON listing.title = sample.title
WHERE NOT EXISTS (
  SELECT 1 FROM listing_photos AS photo WHERE photo.listing_id = listing.id AND photo.sort_order = 0
)
ON CONFLICT DO NOTHING;
-- CATALOGUE_EXPANSION_2026_11_16_END
