# Changelog

All notable changes to the Wild Rovers frontend. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

Deploy together with the backend of the same release: older frontends use endpoints and fields it no longer has.

### Changed
- Profile picture and banner are made smaller in the browser before the upload, so large phone photos work too.
  Transparent areas become white. The same file can be picked again after an error.
- The landing page shows the current number of members and Frischlinge instead of a fixed one.
- Error messages come from the backend also when a field is invalid; without a connection a German message appears
  instead of an invented error 500.
- "Regeln" is shown only to team members, who are the only ones allowed to open it.
- Privacy page: the list of stored data matches what is stored.
- Large components are split into smaller ones (profile, user management, events, Teamkasse, packing lists,
  collective orders), and helpers that existed several times (money, pictures, account status) only once.

### Removed
- Mentor, mentees and "Ops besucht" on the team and profile pages. No page ever filled them.
- The test page `/Forum/Texteditor`, unused styles, logos, scripts and types, and the cleanup of the login cookie of
  versions before OIDC.

### Fixed
- Polls: cancelling a new poll discards it. A vote that fails says so.
- Search: the spinner stops when a search is replaced or fails.
- Events and gallery: changing the year no longer shows the entries of the year before.
- Forum: the number of topics changes only once creating or deleting a topic worked.
- The container starts when an optional `VITE_*` variable is not set.

## [0.5.2] 26.12.2026

### Changed
- Forum: a post shows at once and its answers follow without blocking the page. Typing a reply no longer redraws
  all answers.
- The code for the date pickers loads only on pages that have one.

### Fixed
- The footer no longer jumps while a page is loading.
- Changed settings of the container (`VITE_*`) reach returning visitors on their next visit. They were written into
  JavaScript files that browsers keep for good; now they are in `index.html`. The variables stay the same.

## [0.5.1] 24.12.2026

### Changed
- Collective orders: order date, delivery date and tracking link are shown once above the tabs and apply to the
  whole order instead of single items. Items with different dates from before are still listed separately.
- Collective orders: handing out items moved from "Zahlungen" to its own tab "Ausgabe", which appears once
  something is delivered and also shows who still has to pay. "Zu bestellen" is now called "Bestellliste".
- Forum: every opening of a post counts as a view, also reloads and visitors without a login. Needs
  `POST /forum/post/view/visitor` of the backend.

### Fixed
- Link previews point to `www.wild-rovers.de` instead of the old `new.wild-rovers.de`.

## [0.5.0] 23.12.2026

Needs the backend of the same release (`removedItemIds` and `seen` on collective orders, partial
`POST /user`, plain-text event descriptions, `basedOn` for the rules, `revision` on packing lists).

### Added
- Collective orders: the organizer marks ordered items as delivered with the day and hands them out per
  member ("Zahlungen"). Members mark their items as received themselves once they are delivered.

### Changed
- Orders and polls: closing a dialog with unsaved input asks first.
- Events: events of several days stay in the list until they are over and show "Läuft gerade". The delete
  dialog says when the forum post goes too.
- Sign-up: names follow the rules of the backend (first and last name up to 100 characters, user name 3 to
  50). The page after it says how long the code is valid.
- User management: deleting a member pre-ticks only the account. The dialog says what stays when the
  other boxes are left empty. "Speichern" is active only after the role was changed.
- Content of deleted accounts shows "Gelöschtes Mitglied" as its author instead of "deleted" or "Unbekannt".
- Privacy page: describes what is removed and what stays when an account is deleted, and names the
  club correctly. The misspelled club name in the footer is fixed too.
- Collective orders: a new quantity or price sets the payment back to "Offen" and says so.

### Removed
- Unused code: the old sidebar, the old member page, the collapsible mode of the Teamkasse and types nobody read.

### Fixed
- Forum: deleting the last answer of a page shows the page before it, and a link to an answer no longer
  loads forever when loading fails.
- Forum: editing an Admin-only category no longer makes it public.
- Polls: emptying an option deleted its votes; it is refused now. Ticks not yet sent survive a reload, voter
  names stay correct after an edit, and a poll refused with a new post names the reason.
- Collective orders: a refused sign-up loads the current state, and load errors are shown.
- Events: a failed load is shown as an error instead of "no events".
- Logout says when the server cannot be reached; before, it only looked successful.
- User management: Vorstand no longer sees the role "Admin", which it cannot assign.
- Teamkasse: typing another name over a selected member still booked to that member and marked their
  fee as paid.
- Collective orders: editing loads the current order first and no longer deletes items others added
  meanwhile. Clearing an item's name is an error instead of deleting it with its entries.
- Collective orders: "Als bezahlt" is refused when the member's order changed since the page was
  loaded; the new amount is shown.
- Profile: when the notification settings cannot be loaded, the switches are locked and can be loaded
  again. Before, saving then switched everything off. Testing the webhook keeps unsaved switches.
- Forum: the `@` suggestions also find names with spaces while the second word is typed.
- Forum: editing a category on its own page and saving moved it to the top of the forum.
- Forum editor: dropped and pasted images are uploaded one by one like those of the image button. Large
  or many images disappeared on saving before; now every image that fails is named.
- Events: descriptions no longer show codes such as `&amp;`. The countdown was one day too high, so
  "Heute!" almost never appeared.
- Forum: visitors see their own answer to an event on its post.
- Expired session: protected pages (profile, rules, packing lists, new post, user management) keep their
  input until the login in the dialog. A click beside the dialog no longer closes it, and Authentik opens
  in a new tab.
- A lost connection while the session is renewed no longer logs out later; the renewal is repeated.
- Profile: changing the photo, or confirming a new e-mail address, keeps unsaved edits.
- Team: the page loads again after login and logout. It showed "undefined undefined" after a login and
  kept names and ages after a logout.
- Rules: a save is refused when someone else changed the rules meanwhile, and closing the editor with
  unsaved text asks first.
- Packing lists: a save is refused when the list changed meanwhile. Removing items with pledges asks first.
- User management: saving one setting no longer resets others that were changed elsewhere.
- Releases: tagging an older commit of `master` published nothing while the workflow stayed green. It
  publishes now, and a tag that is not on `master` fails.

### Development
- `bun lint` (built into Bun 1.5) replaces the unused `eslint-plugin-react-hooks`; the image build
  runs it and stops on any warning.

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
