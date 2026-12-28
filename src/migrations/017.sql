CREATE TABLE comparison_access(
  home TEXT NOT NULL, owner TEXT NOT NULL, target TEXT NOT NULL REFERENCES restaurants,
  PRIMARY KEY(home,owner,target), FOREIGN KEY(home,owner) REFERENCES accounts(tenant,id),
  CHECK(home<>target)
) STRICT;
