-- Cover picture of a book, as a link to the book service it was found on.
alter table lib_books add column if not exists cover_url text not null default '' check (char_length(cover_url) <= 500);
