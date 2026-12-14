# Changelog

All notable changes to the Wild Rovers frontend. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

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
