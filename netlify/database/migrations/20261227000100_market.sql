CREATE TABLE kj_users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 name text UNIQUE NOT NULL,
 password_hash text NOT NULL,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE kj_sessions (
 digest text PRIMARY KEY,
 uid uuid NOT NULL REFERENCES kj_users ON DELETE CASCADE,
 expires timestamptz NOT NULL DEFAULT now()+interval '14 days'
);
CREATE INDEX kj_expiry ON kj_sessions(expires);
CREATE TABLE kj_posts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner uuid NOT NULL REFERENCES kj_users ON DELETE CASCADE,
 category int NOT NULL CHECK(category BETWEEN 0 AND 3),
 title text NOT NULL, body text NOT NULL, place text NOT NULL,
 day date NOT NULL, info text NOT NULL,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX kj_recent ON kj_posts(created DESC);
CREATE TABLE kj_members (
 uid uuid REFERENCES kj_users ON DELETE CASCADE,
 post uuid REFERENCES kj_posts ON DELETE CASCADE,
 kind text CHECK(kind IN ('join','save')),
 PRIMARY KEY (uid,post,kind)
);
CREATE INDEX kj_roster ON kj_members(post,kind);
CREATE TABLE kj_messages (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 sender uuid NOT NULL REFERENCES kj_users ON DELETE CASCADE,
 recipient uuid NOT NULL REFERENCES kj_users ON DELETE CASCADE,
 body text NOT NULL,
 created timestamptz NOT NULL DEFAULT now(),
 CHECK(sender<>recipient)
);
CREATE INDEX kj_sent ON kj_messages(sender,id);
CREATE INDEX kj_inbox ON kj_messages(recipient,id);
CREATE TABLE kj_attempts (
 bucket text PRIMARY KEY, hits int NOT NULL, expires timestamptz NOT NULL
);
