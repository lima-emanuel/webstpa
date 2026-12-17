CREATE TABLE workspace_file_links (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  generation TEXT NOT NULL CHECK (length(generation) = 32)
) STRICT;

INSERT INTO workspace_file_links VALUES (1, lower(hex(randomblob(16))));
