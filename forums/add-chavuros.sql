-- Adds one forum community per chavurah. Safe to run more than once.
insert into subreddits (name, title, description, created_by) values
  ('SeferHaMadda', 'Rambam: Mishneh Torah, Sefer HaMadda', 'Discussion for the Sefer HaMadda chavurah.', null),
  ('AvodahZarah', 'Talmud: Avodah Zarah, Chapter 5', 'Discussion for the Avodah Zarah chavurah: Gemara, commentaries and halacha.', null),
  ('BavaMetzia', 'Talmud: Bava Metzia', 'Discussion for the Bava Metzia chavurah.', null)
on conflict (name) do nothing;
