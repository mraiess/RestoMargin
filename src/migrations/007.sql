ALTER TABLE accounts ADD COLUMN verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1));
CREATE TABLE account_links(
  email TEXT REFERENCES accounts(email), purpose TEXT CHECK(purpose IN ('verify','reset')),
  digest TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL, PRIMARY KEY(email,purpose)
) STRICT;
