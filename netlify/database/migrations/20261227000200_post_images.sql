CREATE TABLE kj_post_images (
  post uuid NOT NULL REFERENCES kj_posts(id) ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 0 AND 5),
  photo bytea NOT NULL CHECK (octet_length(photo) BETWEEN 4 AND 430080),
  thumbnail bytea CHECK (octet_length(thumbnail) BETWEEN 4 AND 49152),
  PRIMARY KEY (post, position)
);
