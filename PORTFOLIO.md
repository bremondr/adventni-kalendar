+++
# Text for the advent calendar page on Ondřej Brém's personal site (personal-site/build.py reads it).
# Theme, role labels and whether it is shown are set in personal-site/projects.toml.
summary = "A puzzle game advent calendar for grafit.games: every day one small game and one word, 24 days and one finale."
period = "November – December 2026"
status = "Live"
team = "Honza Matoušek"
links = [
  { label = "Play the calendar", url = "https://grafit.games/calendar/" },
]
+++
A Czech puzzle advent calendar for the grafit.games community. Each day unlocks one small game and one word; the words of all 24 days lead to a finale.

- Each day's game is a Godot 4 web build inside the calendar page
- On phones the games get on-screen controls and a landscape full-screen mode
- Pictures and the final message are encrypted, so the public repository gives nothing away
- Promoted with posters, flyers and QR codes around the faculty, with an animated "advent window" behind the QR code

The calendar is built as a static site and deployed automatically into grafit.games.
