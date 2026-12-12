# Feature: song library picker (category keys + tape list)

**Goal:** 73+ songs stay easy to browse. A row of tape-deck keys picks a category; a VFD window lists only that category's songs.

## Acceptance criteria
- `select#song` stays the source of truth (its optgroups define categories) but is hidden; the picker is built from it at runtime.
- One key per optgroup, labelled with the category and its song count; the active key has `aria-pressed="true"`.
- The list shows only the active category's songs as buttons; the loaded song has `aria-current="true"`.
- Clicking a song sets `select#song` and fires `change`, so loading works as before.
- On load the active category is the one holding the selected song. A readout in the control deck shows the loaded song's title.
- Keyboard: keys and songs are native buttons with visible focus. Fits a 600px-wide phone.

## Out of scope
- Search, favourites, remembering the last category.
