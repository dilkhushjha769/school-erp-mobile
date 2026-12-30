-- A login that can open Finance and nothing else. Run after 0009. Safe to run again.
alter type user_role add value if not exists 'finance';
