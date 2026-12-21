# Changelog

All notable changes to the Wild Rovers frontend. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.4.6] 21.12.2026

Needs the backend with `directPayment` on treasury bookings (after 0.4.4, see its CHANGELOG), and
for the forum the backend with `creatorId` and `myVote` on posts (same release).

### Changed
- Forum: deleting a category or topic asks first and says what will be lost.
- Forum on phones: the new-post editor grows with its text (the bottom was hidden behind the
  wrapped toolbar), post lists use the full width for titles, topic rows show post count and last
  activity, icon buttons are 44 px, and the forms and poll dialogs open full screen.
- Forum: categories, topics and posts are real links (new tab, long press, keyboard); RSVP answers
  are buttons that say which one is yours. Pagination and other MUI texts are German.
- New posts are written at `/Forum/Topic/:id/neu` (works in a new tab or after login) and open the
  new post after saving. The forum home lists categories in their set order (no sort header).
- The post page loads its event separately: a failing event, poll, order or fee list shows a short
  notice instead of hiding the whole post; a loading error offers "Erneut versuchen".
- Unit tests (`bun test ./tests`) run in the Docker build.

### Fixed
- The category page's "Edit" button did nothing and "Delete" left the deleted category on screen.
- The category form's "Reihenfolge" sent a category id as the position; it now offers places
  ("2. vor „Touren“", "ans Ende"). The name label no longer covers the name when editing.
- Editors accept no reply that is only empty lines.


### Added
- Teamkasse: a spending can go "Direkt an Händler" instead of to a person, e.g. the shop where an
  order was placed. The form then asks where it was paid and suggests shops paid directly before;
  the booking shows a shop icon.

### Fixed
- A page that fails to load or render no longer leaves a blank page: it shows a message with
  "Erneut versuchen" and "Seite neu laden", and the error is reported to monitoring (with consent).
  A page chunk missing after a deploy reloads the page once by itself.
- Forum search: an unreadable answer (e.g. a proxy error page) or an unreachable backend shows an
  error with "Erneut versuchen" instead of a blank page.
- Monitoring never sends plain HTTP from an HTTPS page (the browser blocks it as mixed content), even
  with `VITE_OPENOBSERVE_INSECURE_HTTP=true`; the CSP now always allows the HTTPS origin of
  `VITE_OPENOBSERVE_SITE`. Production should set `VITE_OPENOBSERVE_INSECURE_HTTP=false`.

## [0.4.5] 19.12.2026

Needs the matching backend 0.4.4 (see its CHANGELOG): `POST /forum/order/items`,
`DELETE /forum/order/item`, item links and `allowMemberItems`, `PUT /forum/order/ordered` with item
`orderedOn` and `trackingLink`, `q` on `GET /user/page`, and `joinedOn`, `ribbon` and `ribbonColor` on
the user.

### Added
- Collective orders: "Mehrere Größen" creates one item per size (presets S–XL, XS–XXL, 36–46) with
  one price and link. Items can have their own link.
- Collective orders: the organizer can let members from Frischling up add items while the order is
  open ("Artikel hinzufügen"); members can remove items they added until someone else orders them.
- Collective orders: sizes of one product are grouped under a header with price and link, shown
  as a compact table on wider screens.
- Collective orders: the organizer marks items as ordered ("Als bestellt markieren" in "Zu bestellen",
  one item or several at once) with the order date and an optional tracking link. Everyone sees
  "Bestellt am …" with a "Sendung verfolgen" link at the item; members can no longer change their
  quantity for ordered items.
- Benutzerverwaltung: search by user name or name; it searches all users, not only the current page.
- Profil: everyone sets the banner of their team card ("Banner auf der Team-Seite"): up to 15
  characters of text and a color from 8 presets or a custom one, with a live preview. The Team page
  shows it with readable text on light and dark colors; admins without a banner keep "Admin".
- Profil: everyone can set "Mitglied seit"; the field is prefilled with the registration date, and
  leaving that or an empty field keeps following it. The Team page counts the time in the team from it.

### Fixed
- Benutzerverwaltung on phones: one card per user with labelled controls instead of an 800 px table.
- Collective orders on phones: item names keep the full width in the editor, dialogs open full
  screen and the order card uses less padding.
- Editing a collective order that the organizer closes by hand now keeps "Manuell durch den Organisator" selected
  instead of switching to a fixed date.
- Profil, Aktivitäten: each year of "Besuchte Events" is one line ("2026 · 3 Events") instead of
  breaking "3 Events" in the narrow card; the dialog of a year lists only that year's events (no
  chips to switch years).
- Team: the time in the team counts calendar months; 30-day months showed long memberships up to
  two months too long. "Mitglied seit" on the profile shows the date without the time.

### Changed
- Docker build stage on Bun 1.5.0 (was 1.4.5).
- Benutzerverwaltung: Aktiv, Gesperrt, Beitrag bezahlt and Kategorie & Thema are set in a status dialog
  opened from one button per user. The table fits from 1200 px without scrolling sideways (icon
  buttons for Speichern/Löschen below 1400 px); narrower screens get one card per user.
- Profil: Geburtsdatum sits directly under the e-mail address and the banner at the bottom of the
  card; the fee icon stays grey like the other icons. On phones the card has less padding, so date
  fields with a value fit next to their clear and calendar buttons.

## [0.4.4] 16.12.2026

Needs the matching backend (see its CHANGELOG): new endpoints for answer likes, answer positions,
moderation, search, mention suggestions and team rules.

### Added
- Forum: posts with new answers count as unread again; topic pages list pinned posts first, then
  the posts with the most recent activity, and show who answered last and when. Topic rows show
  the most recently active post.
- Forum: opening a post jumps to the first answer written since the last visit and marks new
  answers with "Neu". Answers have a "Link kopieren" entry; links to `#answer-…` open the right
  answer page and highlight the answer.
- Forum: likes and dislikes on answers.
- Forum: "Zitieren" on posts and answers adds a quote (with an @mention of its author) to the reply.
- Forum: typing `@` in the editor suggests team members; mentioned members are notified.
- Forum: search box on the forum page and a results page (`/Forum/Suche?q=`) that searches titles,
  posts and answers; results from answers link straight to the answer.
- Forum moderation (Vorstand, Admin): pin, lock (no new answers from members) and move posts to
  another topic from the post's menu. Locked posts show a notice instead of the reply editor.
- Categories can limit who creates topics and posts ("Wer darf Themen und Beiträge erstellen?");
  the "add topic" / "add post" buttons follow it.
- Profile: new notification setting "Antworten & Erwähnungen" (answers to your posts, posts you
  answered, and mentions), separate from "Forum (neue Beiträge)".
- Polls: every option can have its own link (link button next to the option), shown as an icon
  next to the option.
- Team rules are versioned: the page shows only the current version. "Änderungen anzeigen"
  compares it with the version before, or any two versions with each other, word by word (added,
  removed, changed sections; optionally only the changes). Vorstand and Admins publish new
  versions with "Neue Version", starting from the current text, and correct a published version
  in place with "Bearbeiten" (the version shows when and by whom it was last edited).
- Team rules: bylaw sections are numbered by their order (§1, §2 …) instead of a number typed
  into the heading, and can have sub-paragraphs (§5.1, §5.1.1). The editor indents and outdents
  sections and moves a section together with its sub-paragraphs. "PDF" downloads the shown version
  as an A4 PDF (jsPDF, loaded only on click). The comparison recognises a section whose number
  changed (by its id, its title or its text) and shows "Neue Nummer: §18 → §19" instead of
  removed + new.
- Dates and times are shown as dd.MM.yyyy and 24-hour HH:mm everywhere, whatever the browser's
  language. All date inputs (events, polls, orders, fees, treasury, gallery, profile, inventory,
  team rules) use German date pickers (`@mui/x-date-pickers`) instead of the browser's own, which
  showed mm/dd/yyyy and AM/PM in English browsers.

### Fixed
- Forum on phones: the post page no longer gets wider than the screen. Text written with the
  editor (which stores every space as a no-break space) wraps again, long words and links break,
  and the post header (author, pinned/locked chips, actions), the button row, the info chips, poll
  option and result rows, the topic page's paging bar and the order list ("Zu bestellen") wrap or
  shrink to fit instead of pushing the page sideways or being cut off.
- Quotes (blockquotes) in posts and answers are shown as quotes even before the editor was opened.
- Titles with "&" or "@" no longer show "&amp;" / "&#64;" (with the backend fix and migration).
- Forum categories: the header no longer nests buttons inside a button (invalid HTML, React
  warning). The expand arrow is a real button with "Themen ein-/ausblenden" for screen readers.

## [0.3.10] 14.12.2026

Needs the matching backend (see its CHANGELOG): it relies on the new poll fields `maxVotes` and
`link` and the new `/forum/order` endpoints.

### Added
- Polls with multiple choice can limit the votes per person ("Stimmen pro Person"; empty means no
  limit). The poll shows "Wähle bis zu N Optionen" with a counter and greys out the remaining
  options once the limit is reached.
- Polls can have an optional link (e.g. campsite or packing list), shown under the question and
  opened in a new tab.
- Collective orders ("Sammelbestellung") in forum posts. The post author, Vorstand and Admins add
  one with the new shopping-cart button next to "Umfrage hinzufügen". An order has a title,
  optional description, shop link, deadline, and a list of items with optional prices.
  - "Artikel": members choose their quantity per item with − / + and see who ordered what.
  - "Zu bestellen": what to order in total, per item, with prices and the grand total;
    "Liste kopieren" copies it as text.
  - "Zahlungen": each member's items, amount and status (Offen / Teilweise bezahlt / Bezahlt),
    with a progress bar of the money paid.
  - The organizer can mark members as paid, enter orders for other members ("Für Mitglied
    eintragen"), remove entries, and edit, close, reopen or delete the order.
  - Once paid, a member's items are locked for them; after the deadline or once closed, only the
    organizer can change the order.
  - Only visible when signed in, since it shows names and payments. It is hidden together with
    the polls by the post's show/hide toggle.

### Changed
- Events page: the window keeps a fixed height and the whole area between navbar and footer
  scrolls, header included, so the list can be scrolled anywhere on the page. The header spacing
  is back to how it was before 0.3.8.
- Events page: on load, the next event glides smoothly into the middle of the page.
- Events page: the packing list moved into the icon row next to the forum link, as a suitcase
  icon whose tooltip shows how much is packed. The packing progress is now drawn as the card's
  outline, filling clockwise (green when everything is packed). Team members only, and only for
  events that are not over.
- Profile: "Besuchte Events" shows one row per year (like "Forum-Aktivität"); a row opens a dialog
  listing that year's events with weekday and date, with chips to switch years.

## [0.3.8] 11.12.2026

Needs the matching backend (see its CHANGELOG): it relies on the new `/treasury/seen` endpoint and
the new `lastSeen` and `attendedEvents` fields.

### Added
- Receipts (Belege) can be pasted with Ctrl+V, both in the receipts dialog of a booking and in the
  new-booking form.
- The profile lists the attended events under "Besuchte Events", grouped by year; the newest year
  is expanded.
- User management has a "Zuletzt online" column: "online" (green) for activity in the last
  15 minutes, otherwise "vor 3 Std.", "gestern", … with the exact time and last login on hover.
- The Teamkasse topic shows whether it has unseen changes: the icon turns orange and reads "Neue
  Änderungen in der Teamkasse". Opening the Teamkasse marks it as seen.

### Changed
- Receipts are shown much larger: the dialog opens wide, a single receipt takes the full width,
  several share it, and images keep their proportions instead of being cropped.
- The events page fits the window between the navbar and footer: only the event list scrolls.
- When the events page loads, it scrolls so the next event sits in the middle of the list; for a
  past year it shows the year's last event.

### Fixed
- Past events can no longer be answered with Zusagen/Absagen/Vielleicht, either on the events page
  or in the event's forum post. An event is over the day after it ends (or the day after it
  starts, if it has no end). Vorstand and Admins still change participants through "Teilnehmer".
- Errors when saving an answer on the events page are now shown instead of failing silently.
