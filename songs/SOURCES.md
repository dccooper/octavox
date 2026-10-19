# Song sources

Every song is a public-domain melody and text. The 4-part settings come from the
[Mutopia Project](https://www.mutopiaproject.org) (public domain or CC BY), except
O Tannenbaum and Helan går, which are original harmonizations written for this
project. CPDL blocks automated access, so no CPDL files were used. Only the first verse is sung.

## Mutopia settings

| File | Song | Mutopia setting | License | Source | Text |
|------|------|-----------------|---------|--------|------|
| silent-night.mid | Silent Night (EN) | Stille Nacht (hymntune), F. X. Gruber (1787–1863) | Public Domain | https://www.mutopiaproject.org/ftp/GruberFX/stille_nacht/ | Joseph Mohr, tr. John F. Young (public domain), first verse |
| adeste-fideles.mid | Adeste Fideles (LA) | Adeste Fideles, J. F. Wade (1711–1786) | Public Domain | https://www.mutopiaproject.org/ftp/WadeJF/adeste/ | Latin, attr. John F. Wade (public domain), first verse |
| in-the-bleak-midwinter.mid | In the Bleak Midwinter (EN) | Cranham (hymntune), G. T. Holst (1874–1934) | Public Domain | https://www.mutopiaproject.org/ftp/HolstGT/cranham/ | Christina Rossetti (public domain), first verse |
| ein-feste-burg.mid | Ein feste Burg (DE) | Ein' Feste Burg (hymntune), M. Luther (1483–1546) | Public Domain | https://www.mutopiaproject.org/ftp/LutherM/ein_feste_burg/ | Martin Luther (public domain), first verse |
| es-ist-ein-ros.mid | Es ist ein Ros entsprungen (DE) | Es ist ein Ros’ entsprungen, Anonymous | Public Domain | https://www.mutopiaproject.org/ftp/Anonymous/es_ist_ein_ros_entsprungen/ | Traditional German (public domain), first verse |
| what-child-is-this.mid | What Child Is This (EN) | Greensleeves (hymntune), Traditional | Public Domain | https://www.mutopiaproject.org/ftp/Traditional/greensleeves/ | William Chatterton Dix (public domain), first verse |
| heidenroeslein.mid | Heidenröslein (DE) | Heidenröslein, H. Werner (1800–1833) | CC BY 4.0, typeset by Klaus Rettinghaus (Mutopia) | https://www.mutopiaproject.org/ftp/WernerH/HeidenroesleinM/ | Johann Wolfgang von Goethe (public domain), first verse; transposed +12 (men’s-choir setting) |
| o-haupt-voll-blut.mid | O Haupt voll Blut und Wunden (DE) | Matthäus Passion, Choral 'O Haupt voll Blut und Wunde', J. S. Bach (1685–1750) | Public Domain | https://www.mutopiaproject.org/ftp/BachJS/O_Haupt_voll_Blut/ | Paul Gerhardt (public domain), first verse |
| hark-the-herald.mid | Hark! The Herald Angels Sing (EN) | Mendelssohn (hymntune), F. Mendelssohn-Bartholdy (1809–1847) | Public Domain | https://www.mutopiaproject.org/ftp/Mendelssohn-BartholdyF/mendelssohn/ | Charles Wesley (public domain), first verse |
| amazing-grace.mid | Amazing Grace (EN) | New Britain (hymntune), Anonymous | Public Domain | https://www.mutopiaproject.org/ftp/Anonymous/new_britain/ | John Newton (public domain), first verse |
| ode-to-joy.mid | Ode to Joy (Freude, schöner Götterfunken) (DE) | Ode to Joy, L. V. Beethoven (1770–1827) | Public Domain | https://www.mutopiaproject.org/ftp/BeethovenLv/ode/ | Friedrich Schiller (public domain), first verse |
| o-little-town.mid | O Little Town of Bethlehem (EN) | St. Louis (hymntune), L. H. Redner (1830–1908) | Public Domain | https://www.mutopiaproject.org/ftp/RednerLH/st_louis/ | Phillips Brooks (public domain), first verse |
| the-first-noel.mid | The First Noel (EN) | The First Noel (hymntune), Traditional | Public Domain | https://www.mutopiaproject.org/ftp/Traditional/first_noel/ | Traditional English (public domain), first verse |
| tryggare-kan-ingen-vara.mid | Tryggare kan ingen vara (SV) | Tryggare Kan Ingen Vara (hymntune), Traditional | Public Domain | https://www.mutopiaproject.org/ftp/Traditional/tryggare_kan_ingen_vara/ | Lina Sandell (public domain), first verse |
| o-come-emmanuel.mid | O Come, O Come, Emmanuel (EN) | Veni Emmanuel (hymntune), Traditional | Public Domain | https://www.mutopiaproject.org/ftp/Traditional/veniemma/ | John Mason Neale (public domain), first verse |
| vom-himmel-hoch.mid | Vom Himmel hoch (DE) | Von Himmel Hoch (hymntune), Anonymous | Public Domain | https://www.mutopiaproject.org/ftp/Anonymous/von_himmel_hoch/ | Martin Luther (public domain), first verse |
| old-hundredth.mid | Old Hundredth (Doxology) (EN) | Old 100th, L. Bourgeois (c.1510–1560) | Public Domain | https://www.mutopiaproject.org/ftp/BourgeoisL/Old100/ | Thomas Ken, Doxology (public domain) |
| in-stiller-nacht.mid | In stiller Nacht (DE) | In stiller Nacht, J. Brahms (1833–1897) | CC BY 4.0, typeset by Klaus Rettinghaus (Mutopia) | https://www.mutopiaproject.org/ftp/BrahmsJ/InstillerNacht/ | Friedrich Spee (public domain), first verse |

Built with:

```
npx tsx tools/import.ts SOURCE.mid [--transpose 12] > tmp.mid
npx tsx tools/phonemize.ts tmp.mid songs/NAME.lyrics.txt --lang LANG > songs/NAME.mid
```

The lyric files give the soprano line only. The other parts follow the soprano's syllables
(`tools/phonemize.ts`), so only homophonic settings are used (`tests/songs.test.ts`).
Rejected as imitative: Come Again (Dowland), If Ye Love Me (Tallis), Antioch (Joy to the
World), El Grillo (Josquin). Il est de bonne heure né was dropped because its MIDI writes out repeats its text doesn't have.

## Original settings

| File | Melody | Lyrics | Notes |
|------|--------|--------|-------|
| o-tannenbaum.mid | traditional German melody (public domain) | German, first verse | C major, 3/4, 100 bpm |
| helan-gar.mid | traditional Swedish drinking song (public domain) | Swedish, first verse | C major, 4/4, 120 bpm |

These melodies were transcribed from memory, and their harmony comes from a simple chord-tone script.
No material from any firmware or copyrighted arrangement was used.
