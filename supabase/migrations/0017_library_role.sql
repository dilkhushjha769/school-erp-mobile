-- A login for the librarian: it opens the library panel and nothing else. Run after 0016. Safe to run again.
alter type user_role add value if not exists 'librarian';
